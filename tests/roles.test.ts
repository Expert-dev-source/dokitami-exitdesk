import { describe, expect, it } from 'vitest';
import {
  canSignClearance,
  clearanceGuard,
  type AccessKey,
  type AssetKey,
  type ClearanceKey,
  type Employee,
  type OperatorRole,
} from '../src/domain';

// Agent 10, Production QA, wave 4: role-enforced sign-off.
// Contract: hr can sign every clearance; every other role can sign only its
// matching clearance. clearanceGuard returns a blocking reason for marking
// IT Done without a complete access checklist, Admin Done without a
// complete asset checklist, or any clearance change on a Closed record, and
// null otherwise. A failing test here is a merge finding, not a test to
// quietly weaken.

const ALL_KEYS: ClearanceKey[] = [
  'handover',
  'manager',
  'it',
  'admin',
  'finance',
  'hr',
];

const ALL_ROLES: OperatorRole[] = [
  'hr',
  'manager',
  'it',
  'admin',
  'finance',
  'handover',
];

const ACCESS_KEYS: AccessKey[] = [
  'email',
  'patientSystems',
  'messaging',
  'crm',
  'vpn',
];

const ASSET_KEYS: AssetKey[] = ['idCard', 'keys', 'laptop', 'phone'];

function clearances(
  done: Partial<Record<ClearanceKey, boolean>> = {},
): Record<ClearanceKey, boolean> {
  return {
    handover: false,
    manager: false,
    it: false,
    admin: false,
    finance: false,
    hr: false,
    ...done,
  };
}

function accessChecklist(
  overrides: Partial<Record<AccessKey, boolean>> = {},
): Record<AccessKey, boolean> {
  return {
    email: true,
    patientSystems: true,
    messaging: true,
    crm: true,
    vpn: true,
    ...overrides,
  };
}

function assetChecklist(
  overrides: Partial<Record<AssetKey, boolean>> = {},
): Record<AssetKey, boolean> {
  return {
    idCard: true,
    keys: true,
    laptop: true,
    phone: true,
    ...overrides,
  };
}

function employee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'emp-1',
    name: 'Adaeze Okafor',
    department: 'Clinical',
    exitType: 'Resignation',
    lastWorkingDay: '2026-12-10',
    clearances: clearances(),
    finalPay: null,
    payDate: '',
    closed: false,
    accessChecklist: accessChecklist(),
    assetChecklist: assetChecklist(),
    ...overrides,
  };
}

function closedEmployee(overrides: Partial<Employee> = {}): Employee {
  return employee({
    clearances: clearances({
      handover: true,
      manager: true,
      it: true,
      admin: true,
      finance: true,
      hr: true,
    }),
    finalPay: 808000,
    payDate: '2026-12-24',
    closed: true,
    ...overrides,
  });
}

describe('canSignClearance: every role against every clearance', () => {
  for (const role of ALL_ROLES) {
    for (const key of ALL_KEYS) {
      const expected = role === 'hr' || role === key;
      it(`${role} ${expected ? 'can' : 'cannot'} sign ${key}`, () => {
        expect(canSignClearance(role, key)).toBe(expected);
      });
    }
  }

  it('hr is the only role that can sign all six clearances', () => {
    const counts = ALL_ROLES.map(
      (role) => ALL_KEYS.filter((key) => canSignClearance(role, key)).length,
    );
    expect(counts).toEqual([6, 1, 1, 1, 1, 1]);
  });

  it('no non-hr role can sign the hr clearance', () => {
    for (const role of ALL_ROLES.filter((r) => r !== 'hr')) {
      expect(canSignClearance(role, 'hr')).toBe(false);
    }
  });

  it('finance and it cannot sign each other off', () => {
    expect(canSignClearance('finance', 'it')).toBe(false);
    expect(canSignClearance('it', 'finance')).toBe(false);
    expect(canSignClearance('finance', 'finance')).toBe(true);
    expect(canSignClearance('it', 'it')).toBe(true);
  });

  it('manager, admin and handover are confined to their own clearance', () => {
    expect(canSignClearance('manager', 'handover')).toBe(false);
    expect(canSignClearance('handover', 'manager')).toBe(false);
    expect(canSignClearance('admin', 'it')).toBe(false);
    expect(canSignClearance('manager', 'manager')).toBe(true);
    expect(canSignClearance('admin', 'admin')).toBe(true);
    expect(canSignClearance('handover', 'handover')).toBe(true);
  });
});

describe('clearanceGuard: IT sign-off needs complete access revocation', () => {
  it('blocks IT when the access checklist is missing entirely', () => {
    const reason = clearanceGuard(employee({ accessChecklist: undefined }), 'it');
    expect(reason).toBeTypeOf('string');
    expect(reason).toMatch(/access/i);
  });

  it('blocks IT when no access item is revoked', () => {
    const emp = employee({
      accessChecklist: {
        email: false,
        patientSystems: false,
        messaging: false,
        crm: false,
        vpn: false,
      },
    });
    expect(clearanceGuard(emp, 'it')).toMatch(/access/i);
  });

  for (const missing of ACCESS_KEYS) {
    it(`blocks IT when only ${missing} is still outstanding`, () => {
      const emp = employee({
        accessChecklist: accessChecklist({ [missing]: false }),
      });
      expect(clearanceGuard(emp, 'it')).toMatch(/access/i);
    });
  }

  it('allows IT when every access item is revoked', () => {
    expect(clearanceGuard(employee(), 'it')).toBeNull();
  });

  it('allows IT when access is complete even if assets are outstanding', () => {
    const emp = employee({
      assetChecklist: assetChecklist({ laptop: false }),
    });
    expect(clearanceGuard(emp, 'it')).toBeNull();
  });

  it('does not block unmarking IT that is already Done', () => {
    const emp = employee({
      clearances: clearances({ it: true }),
      accessChecklist: accessChecklist({ patientSystems: false }),
    });
    expect(clearanceGuard(emp, 'it')).toBeNull();
  });
});

describe('clearanceGuard: Admin sign-off needs complete asset return', () => {
  it('blocks Admin when the asset checklist is missing entirely', () => {
    const reason = clearanceGuard(employee({ assetChecklist: undefined }), 'admin');
    expect(reason).toBeTypeOf('string');
    expect(reason).toMatch(/asset|id card/i);
  });

  it('blocks Admin when no asset is returned', () => {
    const emp = employee({
      assetChecklist: { idCard: false, keys: false, laptop: false, phone: false },
    });
    expect(clearanceGuard(emp, 'admin')).toMatch(/asset|id card/i);
  });

  for (const missing of ASSET_KEYS) {
    it(`blocks Admin when only ${missing} is still outstanding`, () => {
      const emp = employee({
        assetChecklist: assetChecklist({ [missing]: false }),
      });
      expect(clearanceGuard(emp, 'admin')).toMatch(/asset|id card/i);
    });
  }

  it('allows Admin when every asset is returned', () => {
    expect(clearanceGuard(employee(), 'admin')).toBeNull();
  });

  it('allows Admin when assets are complete even if access is outstanding', () => {
    const emp = employee({
      accessChecklist: accessChecklist({ vpn: false }),
    });
    expect(clearanceGuard(emp, 'admin')).toBeNull();
  });

  it('does not block unmarking Admin that is already Done', () => {
    const emp = employee({
      clearances: clearances({ admin: true }),
      assetChecklist: assetChecklist({ keys: false }),
    });
    expect(clearanceGuard(emp, 'admin')).toBeNull();
  });
});

describe('clearanceGuard: other clearances are not checklist-gated', () => {
  for (const key of ['handover', 'manager', 'finance', 'hr'] as ClearanceKey[]) {
    it(`allows ${key} with both checklists incomplete`, () => {
      const emp = employee({
        accessChecklist: accessChecklist({ email: false }),
        assetChecklist: assetChecklist({ idCard: false }),
      });
      expect(clearanceGuard(emp, key)).toBeNull();
    });

    it(`allows ${key} with both checklists missing`, () => {
      const emp = employee({
        accessChecklist: undefined,
        assetChecklist: undefined,
      });
      expect(clearanceGuard(emp, key)).toBeNull();
    });
  }

  it('allows every clearance on an open record with complete checklists', () => {
    for (const key of ALL_KEYS) {
      expect(clearanceGuard(employee(), key)).toBeNull();
    }
  });
});

describe('clearanceGuard: Closed records reject every clearance change', () => {
  for (const key of ALL_KEYS) {
    it(`blocks ${key} on a Closed record`, () => {
      const reason = clearanceGuard(closedEmployee(), key);
      expect(reason).toBeTypeOf('string');
      expect(reason).toMatch(/closed|locked|reopen/i);
    });
  }

  it('blocks IT on a Closed record even with complete access revocation', () => {
    expect(clearanceGuard(closedEmployee(), 'it')).toMatch(
      /closed|locked|reopen/i,
    );
  });

  it('still blocks a Closed record whose checklists were later damaged', () => {
    const emp = closedEmployee({
      accessChecklist: accessChecklist({ patientSystems: false }),
      assetChecklist: assetChecklist({ laptop: false }),
    });
    for (const key of ALL_KEYS) {
      expect(clearanceGuard(emp, key)).toBeTypeOf('string');
    }
  });

  it('allows changes on a fully cleared record that is not yet Closed', () => {
    const emp = closedEmployee({ closed: false });
    for (const key of ALL_KEYS) {
      expect(clearanceGuard(emp, key)).toBeNull();
    }
  });

  it('does not trap a stale closed flag on an incomplete record', () => {
    const emp = employee({ closed: true, finalPay: null, payDate: '' });
    expect(clearanceGuard(emp, 'handover')).toBeNull();
    expect(clearanceGuard(emp, 'finance')).toBeNull();
  });

  it('does not trap a stale closed flag missing a pay date', () => {
    const emp = closedEmployee({ payDate: '' });
    expect(clearanceGuard(emp, 'manager')).toBeNull();
  });

  it('zero final pay with a pay date still counts as Closed and locked', () => {
    const emp = closedEmployee({ finalPay: 0 });
    expect(clearanceGuard(emp, 'hr')).toMatch(/closed|locked|reopen/i);
  });
});
