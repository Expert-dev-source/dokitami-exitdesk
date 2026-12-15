import type { AuditEvent, Employee } from './domain';

export interface EmployeeRow {
  id: string;
  owner_id: string;
  name: string;
  department: string;
  exit_type: string;
  last_working_day: string;
  clearances: Employee['clearances'];
  access_checklist: Employee['accessChecklist'];
  asset_checklist: Employee['assetChecklist'];
  gross_pay: number | null;
  deductions: number | null;
  final_pay: number | null;
  pay_date: string | null;
  closed: boolean;
}

export function employeeToRow(employee: Employee, ownerId: string): EmployeeRow {
  return {
    id: employee.id,
    owner_id: ownerId,
    name: employee.name,
    department: employee.department,
    exit_type: employee.exitType,
    last_working_day: employee.lastWorkingDay,
    clearances: employee.clearances,
    access_checklist: employee.accessChecklist,
    asset_checklist: employee.assetChecklist,
    gross_pay: employee.grossPay ?? null,
    deductions: employee.deductions ?? null,
    final_pay: employee.finalPay,
    pay_date: employee.payDate.trim() || null,
    closed: employee.closed,
  };
}

export function rowToEmployee(row: EmployeeRow): Employee {
  return {
    id: row.id,
    name: row.name,
    department: row.department,
    exitType: row.exit_type,
    lastWorkingDay: row.last_working_day,
    clearances: row.clearances,
    accessChecklist: row.access_checklist,
    assetChecklist: row.asset_checklist,
    grossPay: row.gross_pay === null ? null : Number(row.gross_pay),
    deductions: row.deductions === null ? null : Number(row.deductions),
    finalPay: row.final_pay === null ? null : Number(row.final_pay),
    payDate: row.pay_date ?? '',
    closed: row.closed,
    audit: [],
  };
}

export function auditToRow(event: AuditEvent, employeeId: string, ownerId: string) {
  return {
    id: event.id,
    owner_id: ownerId,
    employee_id: employeeId,
    actor: event.actor,
    action: event.action,
    created_at: event.at,
  };
}

export function rowToAudit(row: {
  id: string;
  actor: string;
  action: string;
  created_at: string;
}): AuditEvent {
  return { id: row.id, actor: row.actor, action: row.action, at: row.created_at };
}
