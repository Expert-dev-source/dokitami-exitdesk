import { describe, expect, it } from 'vitest';
import {
  accessComplete,
  assetsComplete,
  bottleneck,
  departmentRisk,
  netFinalPay,
  payRun,
  type ClearanceKey,
  type Employee,
} from '../src/domain';
import { parseEmployeeCsv, toCsv } from '../src/csv';

const ALL_CLEARANCES: Record<ClearanceKey, boolean> = {
  handover: true,
  manager: true,
  it: true,
  admin: true,
  finance: true,
  hr: true,
};

const NO_CLEARANCES: Record<ClearanceKey, boolean> = {
  handover: false,
  manager: false,
  it: false,
  admin: false,
  finance: false,
  hr: false,
};

const ALL_ACCESS = {
  email: true,
  patientSystems: true,
  messaging: true,
  crm: true,
  vpn: true,
};

const ALL_ASSETS = {
  idCard: true,
  keys: true,
  laptop: true,
  phone: true,
};

function employee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'emp-1',
    name: 'Adaeze Okafor',
    department: 'Clinical',
    exitType: 'Resignation',
    lastWorkingDay: '2026-12-10',
    clearances: { ...NO_CLEARANCES },
    finalPay: null,
    payDate: '',
    closed: false,
    accessChecklist: { ...ALL_ACCESS },
    assetChecklist: { ...ALL_ASSETS },
    grossPay: null,
    deductions: null,
    audit: [],
    ...overrides,
  };
}

describe('accessComplete', () => {
  it('is true only when every access item is closed', () => {
    expect(accessComplete(employee())).toBe(true);
  });

  it.each(Object.keys(ALL_ACCESS))(
    'is false when %s access is still open',
    (key) => {
      expect(
        accessComplete(
          employee({
            accessChecklist: { ...ALL_ACCESS, [key]: false },
          }),
        ),
      ).toBe(false);
    },
  );

  it('is false when the access checklist is undefined', () => {
    expect(accessComplete(employee({ accessChecklist: undefined }))).toBe(false);
  });

  it('is false for a partial checklist from older stored data', () => {
    const legacy = employee({
      accessChecklist: { email: true, patientSystems: true } as Employee['accessChecklist'],
    });
    expect(accessComplete(legacy)).toBe(false);
  });
});

describe('assetsComplete', () => {
  it('is true only when every asset is returned', () => {
    expect(assetsComplete(employee())).toBe(true);
  });

  it.each(Object.keys(ALL_ASSETS))(
    'is false when %s has not been returned',
    (key) => {
      expect(
        assetsComplete(
          employee({
            assetChecklist: { ...ALL_ASSETS, [key]: false },
          }),
        ),
      ).toBe(false);
    },
  );

  it('is false when the asset checklist is undefined', () => {
    expect(assetsComplete(employee({ assetChecklist: undefined }))).toBe(false);
  });

  it('is false for a partial checklist from older stored data', () => {
    const legacy = employee({
      assetChecklist: { idCard: true, keys: true } as Employee['assetChecklist'],
    });
    expect(assetsComplete(legacy)).toBe(false);
  });
});

describe('netFinalPay', () => {
  it('returns null when gross pay has not been entered', () => {
    expect(netFinalPay(employee({ grossPay: null, deductions: null }))).toBeNull();
    expect(netFinalPay(employee({ grossPay: null, deductions: 50000 }))).toBeNull();
    expect(netFinalPay(employee({ grossPay: undefined, deductions: 50000 }))).toBeNull();
  });

  it('treats blank deductions as zero', () => {
    expect(netFinalPay(employee({ grossPay: 850000, deductions: null }))).toBe(850000);
    expect(netFinalPay(employee({ grossPay: 850000, deductions: undefined }))).toBe(850000);
  });

  it('subtracts deductions from gross pay', () => {
    expect(netFinalPay(employee({ grossPay: 850000, deductions: 125000 }))).toBe(725000);
  });

  it('keeps an entered zero gross as zero, not blank', () => {
    expect(netFinalPay(employee({ grossPay: 0, deductions: null }))).toBe(0);
  });

  it('returns zero when deductions equal gross pay', () => {
    expect(netFinalPay(employee({ grossPay: 400000, deductions: 400000 }))).toBe(0);
  });

  it('never returns below zero when deductions exceed gross pay', () => {
    expect(netFinalPay(employee({ grossPay: 400000, deductions: 650000 }))).toBe(0);
  });

  it('preserves kobo-level decimal amounts', () => {
    expect(netFinalPay(employee({ grossPay: 100000.75, deductions: 250.25 }))).toBe(99750.5);
  });
});

describe('payRun', () => {
  it('returns no groups for an empty list', () => {
    expect(payRun([])).toEqual([]);
  });

  it('excludes records with blank final pay entirely', () => {
    expect(
      payRun([
        employee({ id: 'a', finalPay: null, payDate: '2026-12-31' }),
        employee({ id: 'b', finalPay: null, payDate: '' }),
      ]),
    ).toEqual([]);
  });

  it('groups entered pay by pay date with count and total', () => {
    const run = payRun([
      employee({ id: 'a', clearances: { ...ALL_CLEARANCES }, finalPay: 500000, payDate: '2026-12-31' }),
      employee({ id: 'b', clearances: { ...ALL_CLEARANCES }, finalPay: 300000, payDate: '2026-12-31' }),
      employee({ id: 'c', clearances: { ...ALL_CLEARANCES }, finalPay: 200000, payDate: '2027-01-31' }),
    ]);
    expect(run).toHaveLength(2);
    expect(run.find((group) => group.payDate === '2026-12-31')).toEqual(
      expect.objectContaining({ count: 2, total: 800000, blockedTotal: 0 }),
    );
    expect(run.find((group) => group.payDate === '2027-01-31')).toEqual(
      expect.objectContaining({ count: 1, total: 200000, blockedTotal: 0 }),
    );
  });

  it('puts entered pay with a blank pay date in the No pay date group', () => {
    const run = payRun([
      employee({ id: 'a', clearances: { ...ALL_CLEARANCES }, finalPay: 450000, payDate: '' }),
      employee({ id: 'b', clearances: { ...ALL_CLEARANCES }, finalPay: 150000, payDate: '   ' }),
    ]);
    expect(run).toEqual([
      expect.objectContaining({
        payDate: 'No pay date',
        count: 2,
        total: 600000,
        blockedTotal: 0,
      }),
    ]);
  });

  it('includes an entered zero final pay in its pay date group', () => {
    const run = payRun([
      employee({ clearances: { ...ALL_CLEARANCES }, finalPay: 0, payDate: '2026-12-31' }),
    ]);
    expect(run).toEqual([
      expect.objectContaining({ payDate: '2026-12-31', count: 1, total: 0, blockedTotal: 0 }),
    ]);
  });

  it('counts pay as blocked while Finance clearance is pending', () => {
    const run = payRun([
      employee({
        clearances: { ...ALL_CLEARANCES, finance: false },
        finalPay: 620000,
        payDate: '2026-12-31',
      }),
    ]);
    expect(run[0]).toEqual(
      expect.objectContaining({ total: 620000, blockedTotal: 620000 }),
    );
  });

  it('counts pay as blocked when any other clearance is pending', () => {
    const run = payRun([
      employee({
        clearances: { ...ALL_CLEARANCES, it: false },
        finalPay: 620000,
        payDate: '2026-12-31',
      }),
    ]);
    expect(run[0].blockedTotal).toBe(620000);
  });

  it('separates blocked money from ready money inside one pay date', () => {
    const run = payRun([
      employee({ id: 'ready', clearances: { ...ALL_CLEARANCES }, finalPay: 500000, payDate: '2026-12-31' }),
      employee({ id: 'blocked', clearances: { ...NO_CLEARANCES }, finalPay: 200000, payDate: '2026-12-31' }),
    ]);
    expect(run).toEqual([
      expect.objectContaining({ count: 2, total: 700000, blockedTotal: 200000 }),
    ]);
  });

  it('does not count a fully cleared closed record as blocked', () => {
    const run = payRun([
      employee({
        clearances: { ...ALL_CLEARANCES },
        finalPay: 500000,
        payDate: '2026-12-31',
        closed: true,
      }),
    ]);
    expect(run[0]).toEqual(
      expect.objectContaining({ count: 1, total: 500000, blockedTotal: 0 }),
    );
  });
});

describe('bottleneck', () => {
  it('returns all six clearances with zero pending for an empty list', () => {
    const result = bottleneck([]);
    expect(result).toHaveLength(6);
    expect(result.map((row) => row.key).sort()).toEqual(
      ['admin', 'finance', 'handover', 'hr', 'it', 'manager'].sort(),
    );
    expect(result.every((row) => row.pending === 0)).toBe(true);
    expect(result.find((row) => row.key === 'it')?.label).toBe('IT');
    expect(result.find((row) => row.key === 'handover')?.label).toBe('Handover');
  });

  it('counts pending clearances across open records, highest first', () => {
    const result = bottleneck([
      employee({ id: 'a', clearances: { ...NO_CLEARANCES } }),
      employee({
        id: 'b',
        clearances: { ...ALL_CLEARANCES, it: false, finance: false },
      }),
      employee({
        id: 'c',
        clearances: { ...ALL_CLEARANCES, it: false },
      }),
    ]);
    expect(result[0]).toEqual(expect.objectContaining({ key: 'it', pending: 3 }));
    expect(result[1]).toEqual(expect.objectContaining({ key: 'finance', pending: 2 }));
    const pendingCounts = result.map((row) => row.pending);
    expect(pendingCounts).toEqual([...pendingCounts].sort((a, b) => b - a));
  });

  it('excludes Closed records from pending counts', () => {
    const result = bottleneck([
      employee({ id: 'open', clearances: { ...ALL_CLEARANCES, hr: false } }),
      employee({
        id: 'closed',
        clearances: { ...ALL_CLEARANCES },
        finalPay: 500000,
        payDate: '2026-12-31',
        closed: true,
      }),
    ]);
    expect(result.find((row) => row.key === 'hr')?.pending).toBe(1);
    expect(result.filter((row) => row.key !== 'hr').every((row) => row.pending === 0)).toBe(true);
  });

  it('counts a fully cleared open record as blocking nothing', () => {
    const result = bottleneck([
      employee({ clearances: { ...ALL_CLEARANCES }, finalPay: null, payDate: '' }),
    ]);
    expect(result.every((row) => row.pending === 0)).toBe(true);
  });
});

describe('departmentRisk', () => {
  const today = '2026-12-15';

  it('returns no rows for an empty list', () => {
    expect(departmentRisk([], today)).toEqual([]);
  });

  it('counts open and overdue records and sums pay at risk for overdue open records only', () => {
    const result = departmentRisk(
      [
        employee({
          id: 'overdue-paid',
          department: 'Clinical',
          lastWorkingDay: '2026-12-10',
          clearances: { ...NO_CLEARANCES },
          finalPay: 800000,
        }),
        employee({
          id: 'overdue-blank',
          department: 'Clinical',
          lastWorkingDay: '2026-12-11',
          clearances: { ...NO_CLEARANCES },
          finalPay: null,
        }),
        employee({
          id: 'future',
          department: 'Clinical',
          lastWorkingDay: '2026-12-20',
          clearances: { ...NO_CLEARANCES },
          finalPay: 900000,
        }),
        employee({
          id: 'fully-cleared-past-day',
          department: 'Clinical',
          lastWorkingDay: '2026-12-01',
          clearances: { ...ALL_CLEARANCES },
          finalPay: 700000,
        }),
      ],
      today,
    );
    expect(result).toEqual([
      expect.objectContaining({
        department: 'Clinical',
        open: 4,
        overdue: 2,
        payAtRisk: 800000,
      }),
    ]);
  });

  it('does not count pay from a record due today as at risk', () => {
    const result = departmentRisk(
      [
        employee({
          department: 'Operations',
          lastWorkingDay: today,
          clearances: { ...NO_CLEARANCES },
          finalPay: 500000,
        }),
      ],
      today,
    );
    expect(result[0]).toEqual(
      expect.objectContaining({ open: 1, overdue: 0, payAtRisk: 0 }),
    );
  });

  it('excludes Closed records from open, overdue and pay at risk', () => {
    const result = departmentRisk(
      [
        employee({
          id: 'open',
          department: 'Finance',
          lastWorkingDay: '2026-12-20',
          clearances: { ...NO_CLEARANCES },
          finalPay: 100000,
        }),
        employee({
          id: 'closed',
          department: 'Finance',
          lastWorkingDay: '2026-12-01',
          clearances: { ...ALL_CLEARANCES },
          finalPay: 900000,
          payDate: '2026-12-05',
          closed: true,
        }),
      ],
      today,
    );
    expect(result).toEqual([
      expect.objectContaining({ department: 'Finance', open: 1, overdue: 0, payAtRisk: 0 }),
    ]);
  });

  it('sorts by overdue count first, then pay at risk', () => {
    const overdue = (id: string, department: string, finalPay: number) =>
      employee({
        id,
        department,
        lastWorkingDay: '2026-12-10',
        clearances: { ...NO_CLEARANCES },
        finalPay,
      });
    const result = departmentRisk(
      [
        overdue('a', 'Clinical', 100000),
        overdue('b', 'Clinical', 100000),
        overdue('c', 'Operations', 900000),
        overdue('d', 'Technology', 300000),
        employee({
          id: 'e',
          department: 'Human Resources',
          lastWorkingDay: '2026-12-20',
          clearances: { ...NO_CLEARANCES },
          finalPay: 1000000,
        }),
      ],
      today,
    );
    expect(result.map((row) => row.department)).toEqual([
      'Clinical',
      'Operations',
      'Technology',
      'Human Resources',
    ]);
  });

  it('keeps departments separate instead of merging similar names', () => {
    const result = departmentRisk(
      [
        employee({ id: 'a', department: 'Clinical', lastWorkingDay: '2026-12-20' }),
        employee({ id: 'b', department: 'Customer Support', lastWorkingDay: '2026-12-20' }),
      ],
      today,
    );
    expect(result.map((row) => row.department).sort()).toEqual([
      'Clinical',
      'Customer Support',
    ]);
  });
});

describe('parseEmployeeCsv', () => {
  it('parses canonical headers', () => {
    const result = parseEmployeeCsv(
      [
        'name,department,exitType,lastWorkingDay',
        'Adaeze Okafor,Clinical,Resignation,2026-12-10',
        'Tunde Bello,Operations,End of contract,2026-12-18',
      ].join('\n'),
    );
    expect(result.errors).toEqual([]);
    expect(result.employees).toEqual([
      {
        name: 'Adaeze Okafor',
        department: 'Clinical',
        exitType: 'Resignation',
        lastWorkingDay: '2026-12-10',
      },
      {
        name: 'Tunde Bello',
        department: 'Operations',
        exitType: 'End of contract',
        lastWorkingDay: '2026-12-18',
      },
    ]);
  });

  it('accepts the alias headers', () => {
    const result = parseEmployeeCsv(
      [
        'full name,dept,exit type,last working day',
        'Maryam Yusuf,Customer Support,Resignation,2026-12-22',
      ].join('\n'),
    );
    expect(result.errors).toEqual([]);
    expect(result.employees).toEqual([
      {
        name: 'Maryam Yusuf',
        department: 'Customer Support',
        exitType: 'Resignation',
        lastWorkingDay: '2026-12-22',
      },
    ]);
  });

  it('accepts title-case alias headers and reordered columns', () => {
    const result = parseEmployeeCsv(
      [
        'Last Working Day,Exit Type,Dept,Full Name',
        '2026-12-22,Retirement,Finance,Chiamaka Eze',
      ].join('\n'),
    );
    expect(result.errors).toEqual([]);
    expect(result.employees[0]).toEqual({
      name: 'Chiamaka Eze',
      department: 'Finance',
      exitType: 'Retirement',
      lastWorkingDay: '2026-12-22',
    });
  });

  it('trims whitespace around headers and values', () => {
    const result = parseEmployeeCsv(
      ' name , department , exitType , lastWorkingDay \n  Ibrahim Sule , Technology , Resignation , 2026-12-09 ',
    );
    expect(result.errors).toEqual([]);
    expect(result.employees[0]).toEqual({
      name: 'Ibrahim Sule',
      department: 'Technology',
      exitType: 'Resignation',
      lastWorkingDay: '2026-12-09',
    });
  });

  it('skips blank rows without reporting errors', () => {
    const result = parseEmployeeCsv(
      [
        'name,department,exitType,lastWorkingDay',
        '',
        'Adaeze Okafor,Clinical,Resignation,2026-12-10',
        '   ',
        ',,,',
        'Tunde Bello,Operations,Resignation,2026-12-18',
        '',
      ].join('\n'),
    );
    expect(result.errors).toEqual([]);
    expect(result.employees.map((row) => row.name)).toEqual([
      'Adaeze Okafor',
      'Tunde Bello',
    ]);
  });

  it('handles CRLF line endings and quoted commas', () => {
    const result = parseEmployeeCsv(
      'name,department,exitType,lastWorkingDay\r\n"Okafor, Adaeze","Clinical, Main",Resignation,2026-12-10\r\n',
    );
    expect(result.errors).toEqual([]);
    expect(result.employees[0]).toEqual({
      name: 'Okafor, Adaeze',
      department: 'Clinical, Main',
      exitType: 'Resignation',
      lastWorkingDay: '2026-12-10',
    });
  });

  it('reports and skips a row missing a name, keeping valid rows', () => {
    const result = parseEmployeeCsv(
      [
        'name,department,exitType,lastWorkingDay',
        ',Clinical,Resignation,2026-12-10',
        'Tunde Bello,Operations,Resignation,2026-12-18',
      ].join('\n'),
    );
    expect(result.employees.map((row) => row.name)).toEqual(['Tunde Bello']);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatch(/name/i);
  });

  it('reports and skips rows with invalid last working day values', () => {
    const result = parseEmployeeCsv(
      [
        'name,department,exitType,lastWorkingDay',
        'Adaeze Okafor,Clinical,Resignation,10/12/2026',
        'Tunde Bello,Operations,Resignation,2026-02-30',
        'Maryam Yusuf,Customer Support,Resignation,',
        'Ibrahim Sule,Technology,Resignation,2026-12-09',
      ].join('\n'),
    );
    expect(result.employees.map((row) => row.name)).toEqual(['Ibrahim Sule']);
    expect(result.errors).toHaveLength(3);
    expect(result.errors.join(' ')).toMatch(/date/i);
  });

  it('returns no employees and no row errors for a header-only file', () => {
    const result = parseEmployeeCsv('name,department,exitType,lastWorkingDay\n');
    expect(result.employees).toEqual([]);
    expect(result.errors).toEqual([]);
  });
});

describe('toCsv', () => {
  it('writes a header row plus one row per employee', () => {
    const csv = toCsv([
      employee({ id: 'a', name: 'Adaeze Okafor', department: 'Clinical' }),
      employee({ id: 'b', name: 'Tunde Bello', department: 'Operations' }),
    ]);
    const lines = csv.trim().split(/\r?\n/);
    expect(lines).toHaveLength(3);
    expect(lines[0].toLowerCase()).toContain('name');
    expect(lines[0].toLowerCase()).toContain('department');
    expect(lines[1]).toContain('Adaeze Okafor');
    expect(lines[1]).toContain('Clinical');
    expect(lines[2]).toContain('Tunde Bello');
    expect(lines[2]).toContain('Operations');
  });

  it('writes only the header row for an empty list', () => {
    const lines = toCsv([]).trim().split(/\r?\n/);
    expect(lines).toHaveLength(1);
    expect(lines[0].toLowerCase()).toContain('name');
  });

  it.each(['=2+2', '+2+2', '-2+2', '@SUM(A1:A2)'])(
    'sanitises a name cell starting with a formula character: %s',
    (name) => {
      const csv = toCsv([employee({ name })]);
      expect(csv).toContain(`'${name}`);
      expect(csv).not.toMatch(new RegExp(`(^|,)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(,|$)`, 'm'));
    },
  );

  it('sanitises formula-leading department and exit type cells too', () => {
    const csv = toCsv([
      employee({ department: '=Clinical', exitType: '@Resignation' }),
    ]);
    expect(csv).toContain("'=Clinical");
    expect(csv).toContain("'@Resignation");
  });

  it('quotes cells containing commas, quotes and newlines', () => {
    const csv = toCsv([
      employee({
        name: 'Okafor, "Adaeze"',
        department: 'Clinical\nMain',
      }),
    ]);
    expect(csv).toContain('"Okafor, ""Adaeze"""');
    expect(csv).toContain('"Clinical\nMain"');
  });

  it('does not prefix ordinary cells with a quote', () => {
    const csv = toCsv([employee({ name: 'Adaeze Okafor' })]);
    expect(csv).toContain('Adaeze Okafor');
    expect(csv).not.toContain("'Adaeze Okafor");
  });
});
