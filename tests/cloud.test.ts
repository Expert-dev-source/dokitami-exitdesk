import { describe, expect, it } from 'vitest';
import { auditToRow, employeeToRow, rowToEmployee } from '../src/cloud';
import type { AuditEvent, Employee } from '../src/domain';

const OWNER_ID = 'owner-1111-2222-3333-444444444444';
const OTHER_OWNER_ID = 'owner-9999-8888-7777-666666666666';

function fullEmployee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'exit-adaeze-001',
    name: 'Adaeze Okafor',
    department: 'Clinical',
    exitType: 'Resignation',
    lastWorkingDay: '2026-12-11',
    clearances: { handover: true, manager: true, it: false, admin: false, finance: false, hr: true },
    finalPay: 808000,
    payDate: '2026-12-24',
    closed: false,
    accessChecklist: { email: true, patientSystems: false, messaging: true, crm: false, vpn: false },
    assetChecklist: { idCard: true, keys: false, laptop: true, phone: false },
    grossPay: 850000,
    deductions: 42000,
    audit: [
      { id: 'audit-1', at: '2026-12-15T11:12:18.000Z', actor: 'HR Admin', action: 'IT clearance signed Done' },
    ],
    ...overrides,
  };
}

describe('employeeToRow', () => {
  it('maps every field to snake_case with the exact row keys', () => {
    const row = employeeToRow(fullEmployee(), OWNER_ID);
    expect(row).toEqual({
      id: 'exit-adaeze-001',
      owner_id: OWNER_ID,
      name: 'Adaeze Okafor',
      department: 'Clinical',
      exit_type: 'Resignation',
      last_working_day: '2026-12-11',
      clearances: { handover: true, manager: true, it: false, admin: false, finance: false, hr: true },
      access_checklist: { email: true, patientSystems: false, messaging: true, crm: false, vpn: false },
      asset_checklist: { idCard: true, keys: false, laptop: true, phone: false },
      gross_pay: 850000,
      deductions: 42000,
      final_pay: 808000,
      pay_date: '2026-12-24',
      closed: false,
    });
  });

  it('does not leak the audit trail or camelCase keys into the employee row', () => {
    const row = employeeToRow(fullEmployee(), OWNER_ID) as Record<string, unknown>;
    expect(row).not.toHaveProperty('audit');
    expect(row).not.toHaveProperty('exitType');
    expect(row).not.toHaveProperty('lastWorkingDay');
    expect(row).not.toHaveProperty('finalPay');
    expect(row).not.toHaveProperty('payDate');
    expect(row).not.toHaveProperty('ownerId');
  });

  it('sets owner_id from the argument, never from employee data', () => {
    const spoofed = {
      ...fullEmployee(),
      owner_id: OTHER_OWNER_ID,
      ownerId: OTHER_OWNER_ID,
    } as Employee;
    expect(employeeToRow(spoofed, OWNER_ID).owner_id).toBe(OWNER_ID);
    expect(employeeToRow(fullEmployee(), OTHER_OWNER_ID).owner_id).toBe(OTHER_OWNER_ID);
  });

  it('turns a blank pay date into null', () => {
    expect(employeeToRow(fullEmployee({ payDate: '' }), OWNER_ID).pay_date).toBeNull();
  });

  it('turns a whitespace-only pay date into null', () => {
    expect(employeeToRow(fullEmployee({ payDate: '   ' }), OWNER_ID).pay_date).toBeNull();
  });

  it('keeps blank gross pay, deductions and final pay as null, not zero', () => {
    const row = employeeToRow(fullEmployee({ grossPay: null, deductions: null, finalPay: null }), OWNER_ID);
    expect(row.gross_pay).toBeNull();
    expect(row.deductions).toBeNull();
    expect(row.final_pay).toBeNull();
  });

  it('maps undefined gross pay and deductions to null for the database', () => {
    const employee = fullEmployee();
    delete employee.grossPay;
    delete employee.deductions;
    const row = employeeToRow(employee, OWNER_ID);
    expect(row.gross_pay).toBeNull();
    expect(row.deductions).toBeNull();
  });

  it('preserves zero pay as zero, never null', () => {
    const row = employeeToRow(fullEmployee({ grossPay: 0, deductions: 0, finalPay: 0 }), OWNER_ID);
    expect(row.gross_pay).toBe(0);
    expect(row.deductions).toBe(0);
    expect(row.final_pay).toBe(0);
  });

  it('preserves the closed flag both ways', () => {
    expect(employeeToRow(fullEmployee({ closed: true }), OWNER_ID).closed).toBe(true);
    expect(employeeToRow(fullEmployee({ closed: false }), OWNER_ID).closed).toBe(false);
  });
});

describe('rowToEmployee', () => {
  it('maps a database row back to camelCase with an empty audit array', () => {
    const employee = rowToEmployee(employeeToRow(fullEmployee(), OWNER_ID));
    expect(employee.audit).toEqual([]);
    expect(employee.exitType).toBe('Resignation');
    expect(employee.lastWorkingDay).toBe('2026-12-11');
    expect(employee.finalPay).toBe(808000);
    expect(employee.payDate).toBe('2026-12-24');
    expect(employee.grossPay).toBe(850000);
    expect(employee.deductions).toBe(42000);
  });

  it('turns a null pay_date back into an empty string', () => {
    const row = { ...employeeToRow(fullEmployee(), OWNER_ID), pay_date: null };
    expect(rowToEmployee(row).payDate).toBe('');
  });

  it('keeps null gross pay, deductions and final pay as null', () => {
    const row = { ...employeeToRow(fullEmployee(), OWNER_ID), gross_pay: null, deductions: null, final_pay: null };
    const employee = rowToEmployee(row);
    expect(employee.grossPay).toBeNull();
    expect(employee.deductions).toBeNull();
    expect(employee.finalPay).toBeNull();
  });

  it('keeps zero pay as zero coming back from the database', () => {
    const row = { ...employeeToRow(fullEmployee(), OWNER_ID), gross_pay: 0, deductions: 0, final_pay: 0 };
    const employee = rowToEmployee(row);
    expect(employee.grossPay).toBe(0);
    expect(employee.deductions).toBe(0);
    expect(employee.finalPay).toBe(0);
  });
});

describe('round trip employee to row to employee', () => {
  it('preserves every field including checklists', () => {
    const original = fullEmployee();
    const restored = rowToEmployee(employeeToRow(original, OWNER_ID));
    expect(restored).toEqual({ ...original, audit: [] });
  });

  it('preserves zero pay through the round trip', () => {
    const original = fullEmployee({ grossPay: 0, deductions: 0, finalPay: 0, closed: true });
    const restored = rowToEmployee(employeeToRow(original, OWNER_ID));
    expect(restored).toEqual({ ...original, audit: [] });
    expect(restored.finalPay).toBe(0);
  });

  it('preserves blank pay date and blank pay through the round trip', () => {
    const original = fullEmployee({ payDate: '', grossPay: null, deductions: null, finalPay: null });
    const restored = rowToEmployee(employeeToRow(original, OWNER_ID));
    expect(restored).toEqual({ ...original, audit: [] });
    expect(restored.payDate).toBe('');
  });

  it('preserves an all-pending, nothing-entered record', () => {
    const original = fullEmployee({
      clearances: { handover: false, manager: false, it: false, admin: false, finance: false, hr: false },
      accessChecklist: { email: false, patientSystems: false, messaging: false, crm: false, vpn: false },
      assetChecklist: { idCard: false, keys: false, laptop: false, phone: false },
      grossPay: null,
      deductions: null,
      finalPay: null,
      payDate: '',
    });
    expect(rowToEmployee(employeeToRow(original, OWNER_ID))).toEqual({ ...original, audit: [] });
  });

  it('preserves a fully cleared closed record', () => {
    const original = fullEmployee({
      clearances: { handover: true, manager: true, it: true, admin: true, finance: true, hr: true },
      accessChecklist: { email: true, patientSystems: true, messaging: true, crm: true, vpn: true },
      assetChecklist: { idCard: true, keys: true, laptop: true, phone: true },
      closed: true,
    });
    expect(rowToEmployee(employeeToRow(original, OWNER_ID))).toEqual({ ...original, audit: [] });
  });
});

describe('auditToRow', () => {
  const event: AuditEvent = {
    id: 'audit-42',
    at: '2026-12-15T11:12:18.000Z',
    actor: 'HR Admin',
    action: 'Record reopened: Finance corrected deductions',
  };

  it('maps the event with owner and employee ids from the arguments', () => {
    expect(auditToRow(event, 'exit-adaeze-001', OWNER_ID)).toEqual({
      id: 'audit-42',
      owner_id: OWNER_ID,
      employee_id: 'exit-adaeze-001',
      actor: 'HR Admin',
      action: 'Record reopened: Finance corrected deductions',
      created_at: '2026-12-15T11:12:18.000Z',
    });
  });

  it('preserves actor, action and timestamp exactly', () => {
    const row = auditToRow(event, 'exit-adaeze-001', OWNER_ID);
    expect(row.actor).toBe(event.actor);
    expect(row.action).toBe(event.action);
    expect(row.created_at).toBe(event.at);
  });

  it('never takes owner or employee ids from the event data', () => {
    const spoofed = {
      ...event,
      owner_id: OTHER_OWNER_ID,
      employee_id: 'exit-someone-else',
    } as AuditEvent;
    const row = auditToRow(spoofed, 'exit-adaeze-001', OWNER_ID);
    expect(row.owner_id).toBe(OWNER_ID);
    expect(row.employee_id).toBe('exit-adaeze-001');
  });

  it('produces no camelCase or extra keys', () => {
    const row = auditToRow(event, 'exit-adaeze-001', OWNER_ID) as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(
      ['action', 'actor', 'created_at', 'employee_id', 'id', 'owner_id'].sort(),
    );
  });
});
