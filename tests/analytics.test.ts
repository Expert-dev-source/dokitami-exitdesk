import { describe, expect, it } from 'vitest';
import {
  exitInterviewComplete,
  offboardingAnalytics,
  type ClearanceKey,
  type Employee,
} from '../src/domain';

// Agent 11, Analytics QA, wave 5. Tests encode the orchestrator contract:
// completionRate is closed/total as a whole-number percentage, ageing
// buckets cover open records (current = open and not overdue), overdue
// follows the existing isOverdue rule, and Closed follows derived status.

const TODAY = '2026-12-15';
const ALL_KEYS: ClearanceKey[] = ['handover', 'manager', 'it', 'admin', 'finance', 'hr'];

function clearances(done: ClearanceKey[] = []): Record<ClearanceKey, boolean> {
  const record = {} as Record<ClearanceKey, boolean>;
  for (const key of ALL_KEYS) record[key] = done.includes(key);
  return record;
}

let seq = 0;
function employee(overrides: Partial<Employee> = {}): Employee {
  seq += 1;
  return {
    id: `emp-${seq}`,
    name: `Employee ${seq}`,
    department: 'Clinical',
    exitType: 'Resignation',
    lastWorkingDay: '2026-12-20',
    clearances: clearances(),
    finalPay: null,
    payDate: '',
    closed: false,
    ...overrides,
  };
}

function closedEmployee(overrides: Partial<Employee> = {}): Employee {
  return employee({
    clearances: clearances(ALL_KEYS),
    finalPay: 500000,
    payDate: '2026-12-31',
    closed: true,
    lastWorkingDay: '2026-12-01',
    ...overrides,
  });
}

function overdueEmployee(lastWorkingDay: string, overrides: Partial<Employee> = {}): Employee {
  return employee({ lastWorkingDay, clearances: clearances(['handover']), ...overrides });
}

describe('offboardingAnalytics: empty and basic totals', () => {
  it('returns zeroes and empty breakdowns for no employees', () => {
    const result = offboardingAnalytics([], TODAY);
    expect(result.total).toBe(0);
    expect(result.closed).toBe(0);
    expect(result.completionRate).toBe(0);
    expect(result.overdue).toBe(0);
    expect(result.ageing).toEqual({
      current: 0,
      oneToThreeDays: 0,
      fourToSevenDays: 0,
      overSevenDays: 0,
    });
    expect(result.byDepartment).toEqual([]);
    expect(result.clearanceCompletion).toHaveLength(6);
    for (const row of result.clearanceCompletion) {
      expect(row.done).toBe(0);
      expect(row.total).toBe(0);
      expect(row.rate).toBe(0);
    }
  });

  it('counts total, closed and overdue across a mixed set', () => {
    const result = offboardingAnalytics(
      [
        closedEmployee(),
        closedEmployee(),
        overdueEmployee('2026-12-10'),
        employee({ lastWorkingDay: '2026-12-20' }),
      ],
      TODAY,
    );
    expect(result.total).toBe(4);
    expect(result.closed).toBe(2);
    expect(result.completionRate).toBe(50);
    expect(result.overdue).toBe(1);
  });

  it('does not count a stale closed flag on an incomplete record as closed', () => {
    const stale = employee({ closed: true, clearances: clearances(['handover']) });
    const result = offboardingAnalytics([stale], TODAY);
    expect(result.closed).toBe(0);
    expect(result.completionRate).toBe(0);
  });

  it('does not count fully cleared but unclosed records as closed', () => {
    const ready = employee({
      clearances: clearances(ALL_KEYS),
      finalPay: 1000,
      payDate: '2026-12-31',
      closed: false,
    });
    expect(offboardingAnalytics([ready], TODAY).closed).toBe(0);
  });

  it('counts a closed record with zero final pay as closed', () => {
    const zeroPay = closedEmployee({ finalPay: 0 });
    const result = offboardingAnalytics([zeroPay], TODAY);
    expect(result.closed).toBe(1);
    expect(result.completionRate).toBe(100);
  });
});

describe('offboardingAnalytics: completionRate rounding', () => {
  it.each([
    [1, 3, 33],
    [2, 3, 67],
    [1, 8, 13],
    [1, 6, 17],
    [5, 6, 83],
    [0, 4, 0],
    [4, 4, 100],
  ])('%i closed of %i total is %i%%', (closedCount, totalCount, expected) => {
    const employees = [
      ...Array.from({ length: closedCount }, () => closedEmployee()),
      ...Array.from({ length: totalCount - closedCount }, () => employee()),
    ];
    expect(offboardingAnalytics(employees, TODAY).completionRate).toBe(expected);
  });
});

describe('offboardingAnalytics: overdue rule', () => {
  it('last working day today is not overdue', () => {
    const result = offboardingAnalytics([overdueEmployee(TODAY)], TODAY);
    expect(result.overdue).toBe(0);
    expect(result.ageing.current).toBe(1);
  });

  it('future last working day is not overdue', () => {
    const result = offboardingAnalytics([employee({ lastWorkingDay: '2027-01-05' })], TODAY);
    expect(result.overdue).toBe(0);
    expect(result.ageing.current).toBe(1);
  });

  it('fully cleared record past last working day is not overdue', () => {
    const ready = employee({
      lastWorkingDay: '2026-12-01',
      clearances: clearances(ALL_KEYS),
      finalPay: null,
      payDate: '',
    });
    const result = offboardingAnalytics([ready], TODAY);
    expect(result.overdue).toBe(0);
    expect(result.ageing.current).toBe(1);
  });

  it('closed record past last working day is neither overdue nor ageing', () => {
    const result = offboardingAnalytics([closedEmployee()], TODAY);
    expect(result.overdue).toBe(0);
    expect(result.ageing).toEqual({
      current: 0,
      oneToThreeDays: 0,
      fourToSevenDays: 0,
      overSevenDays: 0,
    });
  });

  it('invalid last working day does not crash and is not overdue', () => {
    const broken = employee({ lastWorkingDay: 'not-a-date' });
    const result = offboardingAnalytics([broken], TODAY);
    expect(result.total).toBe(1);
    expect(result.overdue).toBe(0);
  });
});

describe('offboardingAnalytics: ageing buckets', () => {
  it.each([
    ['2026-12-14', 'oneToThreeDays'],
    ['2026-12-12', 'oneToThreeDays'],
    ['2026-12-11', 'fourToSevenDays'],
    ['2026-12-08', 'fourToSevenDays'],
    ['2026-12-07', 'overSevenDays'],
    ['2026-11-01', 'overSevenDays'],
  ] as const)('last day %s lands in %s', (lastWorkingDay, bucket) => {
    const result = offboardingAnalytics([overdueEmployee(lastWorkingDay)], TODAY);
    expect(result.overdue).toBe(1);
    expect(result.ageing[bucket]).toBe(1);
    const bucketSum = Object.values(result.ageing).reduce((sum, n) => sum + n, 0);
    expect(bucketSum).toBe(1);
  });

  it('buckets sum to the open record count, closed excluded', () => {
    const result = offboardingAnalytics(
      [
        closedEmployee(),
        employee({ lastWorkingDay: '2026-12-20' }),
        overdueEmployee('2026-12-14'),
        overdueEmployee('2026-12-13'),
        overdueEmployee('2026-12-10'),
        overdueEmployee('2026-12-01'),
      ],
      TODAY,
    );
    expect(result.ageing).toEqual({
      current: 1,
      oneToThreeDays: 2,
      fourToSevenDays: 1,
      overSevenDays: 1,
    });
    expect(result.overdue).toBe(4);
  });

  it('ageing overdue buckets sum to the overdue total', () => {
    const result = offboardingAnalytics(
      [
        overdueEmployee('2026-12-14'),
        overdueEmployee('2026-12-09'),
        overdueEmployee('2026-11-20'),
        employee({ lastWorkingDay: '2026-12-31' }),
      ],
      TODAY,
    );
    const { oneToThreeDays, fourToSevenDays, overSevenDays } = result.ageing;
    expect(oneToThreeDays + fourToSevenDays + overSevenDays).toBe(result.overdue);
  });
});

describe('offboardingAnalytics: byDepartment', () => {
  it('groups totals, closed, overdue and rate per department', () => {
    const result = offboardingAnalytics(
      [
        closedEmployee({ department: 'Clinical' }),
        overdueEmployee('2026-12-10', { department: 'Clinical' }),
        employee({ department: 'Clinical' }),
        closedEmployee({ department: 'Finance' }),
        closedEmployee({ department: 'Finance' }),
        overdueEmployee('2026-12-01', { department: 'Technology' }),
      ],
      TODAY,
    );
    const byName = new Map(result.byDepartment.map((row) => [row.department, row]));
    expect(result.byDepartment).toHaveLength(3);
    expect(byName.get('Clinical')).toEqual({
      department: 'Clinical',
      total: 3,
      closed: 1,
      overdue: 1,
      completionRate: 33,
    });
    expect(byName.get('Finance')).toEqual({
      department: 'Finance',
      total: 2,
      closed: 2,
      overdue: 0,
      completionRate: 100,
    });
    expect(byName.get('Technology')).toEqual({
      department: 'Technology',
      total: 1,
      closed: 0,
      overdue: 1,
      completionRate: 0,
    });
  });

  it('department totals add up to the overall total and closed count', () => {
    const employees = [
      closedEmployee({ department: 'Clinical' }),
      employee({ department: 'Operations' }),
      overdueEmployee('2026-12-10', { department: 'Operations' }),
      employee({ department: 'Finance' }),
    ];
    const result = offboardingAnalytics(employees, TODAY);
    expect(result.byDepartment.reduce((sum, row) => sum + row.total, 0)).toBe(result.total);
    expect(result.byDepartment.reduce((sum, row) => sum + row.closed, 0)).toBe(result.closed);
    expect(result.byDepartment.reduce((sum, row) => sum + row.overdue, 0)).toBe(result.overdue);
  });

  it('single department with no closed records reports 0 percent', () => {
    const result = offboardingAnalytics(
      [employee({ department: 'Admin' }), employee({ department: 'Admin' })],
      TODAY,
    );
    expect(result.byDepartment).toEqual([
      { department: 'Admin', total: 2, closed: 0, overdue: 0, completionRate: 0 },
    ]);
  });
});

describe('offboardingAnalytics: clearanceCompletion', () => {
  it('reports all six clearances with done, total and rounded rate', () => {
    const result = offboardingAnalytics(
      [
        employee({ clearances: clearances(ALL_KEYS) }),
        employee({ clearances: clearances(['handover', 'manager', 'it']) }),
        employee({ clearances: clearances(['handover']) }),
      ],
      TODAY,
    );
    const byKey = new Map(result.clearanceCompletion.map((row) => [row.key, row]));
    expect([...byKey.keys()].sort()).toEqual([...ALL_KEYS].sort());
    expect(byKey.get('handover')).toEqual({ key: 'handover', done: 3, total: 3, rate: 100 });
    expect(byKey.get('manager')).toEqual({ key: 'manager', done: 2, total: 3, rate: 67 });
    expect(byKey.get('it')).toEqual({ key: 'it', done: 2, total: 3, rate: 67 });
    expect(byKey.get('admin')).toEqual({ key: 'admin', done: 1, total: 3, rate: 33 });
    expect(byKey.get('finance')).toEqual({ key: 'finance', done: 1, total: 3, rate: 33 });
    expect(byKey.get('hr')).toEqual({ key: 'hr', done: 1, total: 3, rate: 33 });
  });

  it('includes closed records in clearance completion', () => {
    const result = offboardingAnalytics([closedEmployee(), employee()], TODAY);
    for (const row of result.clearanceCompletion) {
      expect(row).toMatchObject({ done: 1, total: 2, rate: 50 });
    }
  });

  it('no clearances done anywhere reports 0 percent per clearance', () => {
    const result = offboardingAnalytics([employee(), employee()], TODAY);
    for (const row of result.clearanceCompletion) {
      expect(row.done).toBe(0);
      expect(row.total).toBe(2);
      expect(row.rate).toBe(0);
    }
  });
});

describe('offboardingAnalytics: default today', () => {
  it('works without an explicit today argument', () => {
    const future = employee({ lastWorkingDay: '2999-01-01' });
    const ancient = overdueEmployee('2000-01-01');
    const result = offboardingAnalytics([future, ancient]);
    expect(result.total).toBe(2);
    expect(result.overdue).toBe(1);
    expect(result.ageing.overSevenDays).toBe(1);
    expect(result.ageing.current).toBe(1);
  });
});

function withInterview(
  exitInterview: Employee['exitInterview'],
): Employee {
  return employee({ exitInterview });
}

const completeInterview = {
  reason: 'Relocating abroad',
  rating: 4,
  wouldReturn: true,
  comments: 'Good team',
  completedAt: '2026-12-14T10:00:00.000Z',
};

describe('exitInterviewComplete', () => {
  it('true for a complete interview', () => {
    expect(exitInterviewComplete(withInterview(completeInterview))).toBe(true);
  });

  it('false when exitInterview is missing', () => {
    expect(exitInterviewComplete(employee())).toBe(false);
    expect(exitInterviewComplete(withInterview(undefined))).toBe(false);
  });

  it.each(['', '   ', '\n\t'])('false for blank reason %j', (reason) => {
    expect(exitInterviewComplete(withInterview({ ...completeInterview, reason }))).toBe(false);
  });

  it('true when reason has surrounding whitespace but real content', () => {
    expect(
      exitInterviewComplete(withInterview({ ...completeInterview, reason: '  Career growth  ' })),
    ).toBe(true);
  });

  it.each([1, 2, 3, 4, 5])('true for rating %i', (rating) => {
    expect(exitInterviewComplete(withInterview({ ...completeInterview, rating }))).toBe(true);
  });

  it.each([0, 6, -1, 100, Number.NaN])('false for rating %s', (rating) => {
    expect(exitInterviewComplete(withInterview({ ...completeInterview, rating }))).toBe(false);
  });

  it('comments, wouldReturn and completedAt do not affect completeness', () => {
    expect(
      exitInterviewComplete(
        withInterview({ reason: 'Pay', rating: 2, wouldReturn: false, comments: '', completedAt: '' }),
      ),
    ).toBe(true);
  });

  it('false when both reason and rating are invalid', () => {
    expect(
      exitInterviewComplete(
        withInterview({ reason: '', rating: 0, wouldReturn: false, comments: 'x', completedAt: 'y' }),
      ),
    ).toBe(false);
  });
});
