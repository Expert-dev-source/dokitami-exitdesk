import { describe, expect, it } from 'vitest';
import {
  canClose,
  dashboardTotals,
  getStatus,
  isOverdue,
  type ClearanceKey,
  type Employee,
} from '../src/domain';

// QA Agent 3 tests for Dokitami ExitDesk.
// These encode the behaviour the brief requires, written before seeing the
// Build agent's implementation. If a test fails at merge time, that is a
// finding for the orchestrator to resolve, not a test to quietly weaken.

const ALL_KEYS: ClearanceKey[] = [
  'handover',
  'manager',
  'it',
  'admin',
  'finance',
  'hr',
];

function clearances(doneCount: number): Record<ClearanceKey, boolean> {
  const record = {} as Record<ClearanceKey, boolean>;
  ALL_KEYS.forEach((key, index) => {
    record[key] = index < doneCount;
  });
  return record;
}

function employee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'emp-1',
    name: 'Adaeze Okafor',
    department: 'Clinical',
    exitType: 'Resignation',
    lastWorkingDay: '2026-12-10',
    clearances: clearances(0),
    finalPay: null,
    payDate: '',
    closed: false,
    ...overrides,
  };
}

describe('getStatus: automatic status from clearance count', () => {
  it('0 of 6 done is Not Started', () => {
    expect(getStatus(employee({ clearances: clearances(0) }))).toBe(
      'Not Started',
    );
  });

  it('1 of 6 done is In Progress', () => {
    expect(getStatus(employee({ clearances: clearances(1) }))).toBe(
      'In Progress',
    );
  });

  it('5 of 6 done is still In Progress, not Ready', () => {
    expect(getStatus(employee({ clearances: clearances(5) }))).toBe(
      'In Progress',
    );
  });

  it('6 of 6 done is Ready for Final Pay, never automatically Closed', () => {
    expect(getStatus(employee({ clearances: clearances(6) }))).toBe(
      'Ready for Final Pay',
    );
  });

  it('6 of 6 done with pay and pay date is still Ready until HR closes it', () => {
    const ready = employee({
      clearances: clearances(6),
      finalPay: 850000,
      payDate: '2026-12-31',
      closed: false,
    });
    expect(getStatus(ready)).toBe('Ready for Final Pay');
  });

  it('status depends on count, not which departments are done', () => {
    const onlyHr = employee({
      clearances: { ...clearances(0), hr: true },
    });
    expect(getStatus(onlyHr)).toBe('In Progress');
  });
});

describe('Closed: explicit HR action, gated on pay and pay date', () => {
  it('is Closed only when 6 of 6, pay entered, pay date entered, and closed flag set', () => {
    const closed = employee({
      clearances: clearances(6),
      finalPay: 850000,
      payDate: '2026-12-31',
      closed: true,
    });
    expect(getStatus(closed)).toBe('Closed');
  });

  it('closed flag alone does not close a record with blank pay', () => {
    // A stale or hand-edited closed=true must not paper over missing pay.
    const bad = employee({
      clearances: clearances(6),
      finalPay: null,
      payDate: '2026-12-31',
      closed: true,
    });
    expect(getStatus(bad)).not.toBe('Closed');
  });

  it('closed flag alone does not close a record with no pay date', () => {
    const bad = employee({
      clearances: clearances(6),
      finalPay: 850000,
      payDate: '',
      closed: true,
    });
    expect(getStatus(bad)).not.toBe('Closed');
  });

  it('closed flag alone does not close a record with pending clearances', () => {
    const bad = employee({
      clearances: clearances(3),
      finalPay: 850000,
      payDate: '2026-12-31',
      closed: true,
    });
    expect(getStatus(bad)).toBe('In Progress');
  });
});

describe('canClose', () => {
  it('allows closing when all clearances done, pay and pay date present', () => {
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: 850000,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(true);
  });

  it('blocks closing while any clearance is pending', () => {
    expect(
      canClose(
        employee({
          clearances: clearances(5),
          finalPay: 850000,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(false);
  });

  it('blocks closing when final pay is blank (null)', () => {
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: null,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(false);
  });

  it('blocks closing when pay date is missing or only whitespace', () => {
    expect(
      canClose(
        employee({ clearances: clearances(6), finalPay: 850000, payDate: '' }),
      ),
    ).toBe(false);
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: 850000,
          payDate: '   ',
        }),
      ),
    ).toBe(false);
  });

  it('allows closing with zero final pay: zero is a decision, blank is unknown', () => {
    // Deductions can legitimately wipe final pay to NGN 0. HR must be able
    // to close that record instead of being forced to invent an amount.
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: 0,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(true);
  });

  it('zero pay still needs a pay date and all clearances', () => {
    expect(
      canClose(employee({ clearances: clearances(6), finalPay: 0, payDate: '' })),
    ).toBe(false);
    expect(
      canClose(
        employee({
          clearances: clearances(4),
          finalPay: 0,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(false);
  });

  it('blocks closing with negative or NaN final pay', () => {
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: -5000,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(false);
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: Number.NaN,
          payDate: '2026-12-31',
        }),
      ),
    ).toBe(false);
  });

  it('an already closed record cannot be closed again', () => {
    expect(
      canClose(
        employee({
          clearances: clearances(6),
          finalPay: 850000,
          payDate: '2026-12-31',
          closed: true,
        }),
      ),
    ).toBe(false);
  });
});

describe('isOverdue', () => {
  const today = '2026-12-15';

  it('flags an exit past its last working day with clearances pending', () => {
    expect(
      isOverdue(
        employee({ lastWorkingDay: '2026-12-10', clearances: clearances(2) }),
        today,
      ),
    ).toBe(true);
  });

  it('is not overdue on the last working day itself', () => {
    // The person still works that day; access removal is due after it.
    expect(
      isOverdue(
        employee({ lastWorkingDay: '2026-12-15', clearances: clearances(0) }),
        today,
      ),
    ).toBe(false);
  });

  it('is overdue the day after the last working day', () => {
    expect(
      isOverdue(
        employee({ lastWorkingDay: '2026-12-14', clearances: clearances(0) }),
        today,
      ),
    ).toBe(true);
  });

  it('is not overdue before the last working day', () => {
    expect(
      isOverdue(
        employee({ lastWorkingDay: '2026-12-20', clearances: clearances(0) }),
        today,
      ),
    ).toBe(false);
  });

  it('is not overdue once all six clearances are done, even past the date', () => {
    // Clearance overdue means access or sign-off risk remains. A fully
    // cleared record waiting on pay is Ready for Final Pay, not overdue.
    expect(
      isOverdue(
        employee({ lastWorkingDay: '2026-12-01', clearances: clearances(6) }),
        today,
      ),
    ).toBe(false);
  });

  it('a closed record is never overdue', () => {
    expect(
      isOverdue(
        employee({
          lastWorkingDay: '2026-12-01',
          clearances: clearances(6),
          finalPay: 1000,
          payDate: '2026-12-31',
          closed: true,
        }),
        today,
      ),
    ).toBe(false);
  });

  it('a missing or invalid last working day is not flagged overdue', () => {
    // Better no flag than a false alarm or a crash on bad stored data.
    expect(isOverdue(employee({ lastWorkingDay: '' }), today)).toBe(false);
    expect(isOverdue(employee({ lastWorkingDay: 'not-a-date' }), today)).toBe(
      false,
    );
  });
});

describe('editing an employee preserves clearances at the data level', () => {
  it('changing name, department and dates leaves clearances untouched', () => {
    const original = employee({
      clearances: clearances(4),
      finalPay: 500000,
      payDate: '2026-12-31',
    });
    const edited: Employee = {
      ...original,
      name: 'Adaeze Okafor-Bello',
      department: 'Operations',
      exitType: 'End of Contract',
      lastWorkingDay: '2026-12-18',
    };
    expect(edited.clearances).toEqual(original.clearances);
    expect(getStatus(edited)).toBe(getStatus(original));
    expect(edited.finalPay).toBe(500000);
    expect(edited.payDate).toBe('2026-12-31');
    expect(edited.id).toBe(original.id);
  });

  it('toggling one clearance does not mutate the original record', () => {
    const original = employee({ clearances: clearances(0) });
    const toggled: Employee = {
      ...original,
      clearances: { ...original.clearances, it: true },
    };
    expect(original.clearances.it).toBe(false);
    expect(toggled.clearances.it).toBe(true);
    expect(getStatus(original)).toBe('Not Started');
    expect(getStatus(toggled)).toBe('In Progress');
  });
});

describe('dashboardTotals', () => {
  it('empty list gives zeroes, not NaN or a crash', () => {
    // objectContaining: Build may return extra counts (closed, overdue);
    // QA pins the three dashboard figures the brief requires.
    expect(dashboardTotals([])).toEqual(
      expect.objectContaining({
        totalExits: 0,
        fullyCleared: 0,
        totalFinalPay: 0,
      }),
    );
  });

  it('counts total exits, fully cleared, and sums final pay', () => {
    const totals = dashboardTotals([
      employee({ id: 'a', clearances: clearances(6), finalPay: 850000 }),
      employee({ id: 'b', clearances: clearances(2), finalPay: 200000 }),
      employee({ id: 'c', clearances: clearances(0), finalPay: null }),
    ]);
    expect(totals.totalExits).toBe(3);
    expect(totals.fullyCleared).toBe(1);
    expect(totals.totalFinalPay).toBe(1050000);
  });

  it('blank pay contributes nothing and never poisons the total with NaN', () => {
    const totals = dashboardTotals([
      employee({ id: 'a', finalPay: null }),
      employee({ id: 'b', finalPay: null }),
    ]);
    expect(totals.totalFinalPay).toBe(0);
    expect(Number.isNaN(totals.totalFinalPay)).toBe(false);
  });

  it('zero pay adds zero and is not treated as blank or missing', () => {
    const totals = dashboardTotals([
      employee({ id: 'a', clearances: clearances(6), finalPay: 0 }),
      employee({ id: 'b', clearances: clearances(6), finalPay: 100000 }),
    ]);
    expect(totals.totalFinalPay).toBe(100000);
    expect(totals.fullyCleared).toBe(2);
  });

  it('a closed record still counts as fully cleared and keeps its pay in the total', () => {
    const totals = dashboardTotals([
      employee({
        id: 'a',
        clearances: clearances(6),
        finalPay: 300000,
        payDate: '2026-12-31',
        closed: true,
      }),
    ]);
    expect(totals.totalExits).toBe(1);
    expect(totals.fullyCleared).toBe(1);
    expect(totals.totalFinalPay).toBe(300000);
  });

  it('5 of 6 done does not count as fully cleared', () => {
    const totals = dashboardTotals([
      employee({ id: 'a', clearances: clearances(5), finalPay: 100000 }),
    ]);
    expect(totals.fullyCleared).toBe(0);
  });
});

describe('filtering by status and department (via getStatus)', () => {
  const people = [
    employee({ id: 'a', department: 'Clinical', clearances: clearances(0) }),
    employee({ id: 'b', department: 'Clinical', clearances: clearances(3) }),
    employee({
      id: 'c',
      department: 'Finance',
      clearances: clearances(6),
      finalPay: 100000,
      payDate: '2026-12-31',
    }),
    employee({
      id: 'd',
      department: 'Finance',
      clearances: clearances(6),
      finalPay: 100000,
      payDate: '2026-12-31',
      closed: true,
    }),
  ];

  it('status filter separates Ready for Final Pay from Closed', () => {
    const ready = people.filter((p) => getStatus(p) === 'Ready for Final Pay');
    const closed = people.filter((p) => getStatus(p) === 'Closed');
    expect(ready.map((p) => p.id)).toEqual(['c']);
    expect(closed.map((p) => p.id)).toEqual(['d']);
  });

  it('department filter returns only that department', () => {
    const clinical = people.filter((p) => p.department === 'Clinical');
    expect(clinical.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('a filter with no matches returns an empty list and zero totals', () => {
    const none = people.filter((p) => p.department === 'Legal');
    expect(none).toEqual([]);
    expect(dashboardTotals(none).totalExits).toBe(0);
  });
});
