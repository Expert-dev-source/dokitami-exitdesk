export type ClearanceKey = 'handover' | 'manager' | 'it' | 'admin' | 'finance' | 'hr';

export type ExitStatus = 'Not Started' | 'In Progress' | 'Ready for Final Pay' | 'Closed';

export interface Employee {
  id: string;
  name: string;
  department: string;
  exitType: string;
  lastWorkingDay: string;
  clearances: Record<ClearanceKey, boolean>;
  finalPay: number | null;
  payDate: string;
  closed: boolean;
  accessChecklist?: Record<AccessKey, boolean>;
  assetChecklist?: Record<AssetKey, boolean>;
  grossPay?: number | null;
  deductions?: number | null;
  audit?: AuditEvent[];
  exitInterview?: ExitInterview;
  assetNotes?: string;
}

export interface ExitInterview {
  reason: string;
  rating: number;
  wouldReturn: boolean;
  comments: string;
  completedAt: string;
}

export type AccessKey = 'email' | 'patientSystems' | 'messaging' | 'crm' | 'vpn';
export type AssetKey = 'idCard' | 'keys' | 'laptop' | 'phone';

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
}

export const ACCESS_ITEMS: { key: AccessKey; label: string }[] = [
  { key: 'email', label: 'Email account' },
  { key: 'patientSystems', label: 'Patient systems' },
  { key: 'messaging', label: 'Slack / WhatsApp groups' },
  { key: 'crm', label: 'CRM and shared drives' },
  { key: 'vpn', label: 'VPN and remote access' },
];

export const ASSET_ITEMS: { key: AssetKey; label: string }[] = [
  { key: 'idCard', label: 'ID card' },
  { key: 'keys', label: 'Office keys' },
  { key: 'laptop', label: 'Laptop and charger' },
  { key: 'phone', label: 'Work phone / SIM' },
];

export function emptyAccessChecklist(): Record<AccessKey, boolean> {
  return { email: false, patientSystems: false, messaging: false, crm: false, vpn: false };
}

export function emptyAssetChecklist(): Record<AssetKey, boolean> {
  return { idCard: false, keys: false, laptop: false, phone: false };
}

export function accessComplete(employee: Employee): boolean {
  if (!employee.accessChecklist) return false;
  return ACCESS_ITEMS.every(({ key }) => employee.accessChecklist?.[key]);
}

export function assetsComplete(employee: Employee): boolean {
  if (!employee.assetChecklist) return false;
  return ASSET_ITEMS.every(({ key }) => employee.assetChecklist?.[key]);
}

export function netFinalPay(employee: Employee): number | null {
  if (employee.grossPay === null || employee.grossPay === undefined) return null;
  if (!Number.isFinite(employee.grossPay) || employee.grossPay < 0) return null;
  const deductions = employee.deductions && Number.isFinite(employee.deductions) && employee.deductions > 0 ? employee.deductions : 0;
  return Math.max(0, employee.grossPay - deductions);
}

export interface PayRunGroup {
  payDate: string;
  count: number;
  total: number;
  blockedTotal: number;
}

export function payRun(employees: Employee[]): PayRunGroup[] {
  const groups = new Map<string, PayRunGroup>();
  for (const employee of employees) {
    if (employee.finalPay === null || !Number.isFinite(employee.finalPay) || employee.finalPay < 0) continue;
    const payDate = employee.payDate.trim() || 'No pay date';
    const group = groups.get(payDate) ?? { payDate, count: 0, total: 0, blockedTotal: 0 };
    group.count += 1;
    group.total += employee.finalPay;
    if (!isFullyCleared(employee) || !employee.clearances.finance) group.blockedTotal += employee.finalPay;
    groups.set(payDate, group);
  }
  return Array.from(groups.values()).sort((a, b) => a.payDate.localeCompare(b.payDate));
}

export function bottleneck(employees: Employee[]): { key: ClearanceKey; label: string; pending: number }[] {
  const open = employees.filter((e) => getStatus(e) !== 'Closed');
  return CLEARANCES.map(({ key, label }) => ({
    key,
    label,
    pending: open.filter((e) => !e.clearances[key]).length,
  })).sort((a, b) => b.pending - a.pending);
}

export function departmentRisk(
  employees: Employee[],
  today: string | Date = new Date(),
): { department: string; open: number; overdue: number; payAtRisk: number }[] {
  const rows = new Map<string, { department: string; open: number; overdue: number; payAtRisk: number }>();
  for (const employee of employees) {
    if (getStatus(employee) === 'Closed') continue;
    const row = rows.get(employee.department) ?? { department: employee.department, open: 0, overdue: 0, payAtRisk: 0 };
    row.open += 1;
    if (isOverdue(employee, today)) {
      row.overdue += 1;
      if (employee.finalPay !== null && Number.isFinite(employee.finalPay) && employee.finalPay > 0) row.payAtRisk += employee.finalPay;
    }
    rows.set(employee.department, row);
  }
  return Array.from(rows.values()).sort((a, b) => b.overdue - a.overdue || b.payAtRisk - a.payAtRisk);
}

export const CLEARANCES: { key: ClearanceKey; label: string; hint: string }[] = [
  { key: 'handover', label: 'Handover', hint: 'Work and files handed over' },
  { key: 'manager', label: 'Manager', hint: 'Manager sign-off' },
  { key: 'it', label: 'IT', hint: 'Email, systems and access removed' },
  { key: 'admin', label: 'Admin', hint: 'Assets, ID card and keys returned' },
  { key: 'finance', label: 'Finance', hint: 'Loans and final figures checked' },
  { key: 'hr', label: 'HR', hint: 'Exit interview and file complete' },
];

export const FINAL_PAY_NOTE =
  'Final pay will be paid when salaries are paid, except where stated otherwise by Management.';

export function emptyClearances(): Record<ClearanceKey, boolean> {
  return { handover: false, manager: false, it: false, admin: false, finance: false, hr: false };
}

export function clearedCount(employee: Employee): number {
  return CLEARANCES.filter(({ key }) => employee.clearances[key]).length;
}

export function isFullyCleared(employee: Employee): boolean {
  return clearedCount(employee) === CLEARANCES.length;
}

export function canClose(employee: Employee): boolean {
  return (
    !employee.closed &&
    isFullyCleared(employee) &&
    employee.finalPay !== null &&
    Number.isFinite(employee.finalPay) &&
    employee.finalPay >= 0 &&
    employee.payDate.trim() !== ''
  );
}

export function getStatus(employee: Employee): ExitStatus {
  const count = clearedCount(employee);
  if (
    employee.closed &&
    count === CLEARANCES.length &&
    employee.finalPay !== null &&
    employee.finalPay >= 0 &&
    employee.payDate.trim() !== ''
  ) {
    return 'Closed';
  }
  if (count === 0) return 'Not Started';
  if (count < CLEARANCES.length) return 'In Progress';
  return 'Ready for Final Pay';
}

function toDateOnly(value: string | Date): string {
  if (typeof value === 'string') return value.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function isOverdue(employee: Employee, today: string | Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}/.test(employee.lastWorkingDay) || getStatus(employee) === 'Closed') return false;
  if (isFullyCleared(employee)) return false;
  return employee.lastWorkingDay.slice(0, 10) < toDateOnly(today);
}

export interface DashboardTotals {
  totalExits: number;
  total: number;
  fullyCleared: number;
  totalFinalPay: number;
  closed: number;
  overdue: number;
}

export function dashboardTotals(employees: Employee[], today: string | Date = new Date()): DashboardTotals {
  return {
    totalExits: employees.length,
    total: employees.length,
    fullyCleared: employees.filter(isFullyCleared).length,
    totalFinalPay: employees.reduce(
      (sum, e) => sum + (e.finalPay !== null && Number.isFinite(e.finalPay) && e.finalPay >= 0 ? e.finalPay : 0),
      0,
    ),
    closed: employees.filter((e) => getStatus(e) === 'Closed').length,
    overdue: employees.filter((e) => isOverdue(e, today)).length,
  };
}

export interface NextAction {
  id: string;
  employeeId: string;
  employeeName: string;
  priority: number;
  owner: string;
  title: string;
  detail: string;
  severity: 'critical' | 'high' | 'normal';
}

export function nextActions(employees: Employee[], today: string | Date = new Date()): NextAction[] {
  const actions: NextAction[] = [];

  for (const employee of employees) {
    if (getStatus(employee) === 'Closed') continue;
    const overdue = isOverdue(employee, today);

    if (overdue && !employee.clearances.it) {
      actions.push({
        id: `${employee.id}-it`,
        employeeId: employee.id,
        employeeName: employee.name,
        priority: 1,
        owner: 'IT',
        title: `Revoke access now: ${employee.name}`,
        detail: `Last working day was ${employee.lastWorkingDay}. Email, systems and patient data access must be closed.`,
        severity: 'critical',
      });
    }
    if (overdue && !employee.clearances.admin) {
      actions.push({
        id: `${employee.id}-admin`,
        employeeId: employee.id,
        employeeName: employee.name,
        priority: 2,
        owner: 'Admin',
        title: `Recover assets now: ${employee.name}`,
        detail: `Last working day was ${employee.lastWorkingDay}. ID card, keys and equipment are still outstanding.`,
        severity: 'critical',
      });
    }

    if (isFullyCleared(employee) && (employee.finalPay === null || employee.payDate.trim() === '')) {
      actions.push({
        id: `${employee.id}-pay-blocked`,
        employeeId: employee.id,
        employeeName: employee.name,
        priority: 3,
        owner: 'Finance / HR',
        title: `Final pay blocked: ${employee.name}`,
        detail:
          employee.finalPay === null
            ? 'All six clearances are done, but no final pay amount is entered, so this record cannot close.'
            : 'All six clearances are done, but no pay date is entered, so this record cannot close.',
        severity: 'high',
      });
    } else if (employee.finalPay !== null && employee.finalPay > 0 && !employee.clearances.finance) {
      actions.push({
        id: `${employee.id}-pay-finance`,
        employeeId: employee.id,
        employeeName: employee.name,
        priority: 4,
        owner: 'Finance',
        title: `Pay entered before Finance clearance: ${employee.name}`,
        detail: 'A final pay amount is already entered while Finance clearance is still Pending. Do not release it yet.',
        severity: 'high',
      });
    }

    const firstPending = CLEARANCES.find(
      ({ key }) => !employee.clearances[key] && !(overdue && (key === 'it' || key === 'admin')),
    );
    if (firstPending && !isFullyCleared(employee)) {
      actions.push({
        id: `${employee.id}-next-${firstPending.key}`,
        employeeId: employee.id,
        employeeName: employee.name,
        priority: overdue ? 5 : 6,
        owner: firstPending.label,
        title: `${firstPending.label} clearance pending: ${employee.name}`,
        detail: `${firstPending.hint}. Last working day: ${employee.lastWorkingDay || 'not set'}.`,
        severity: overdue ? 'high' : 'normal',
      });
    }
  }

  const byId = new Map(employees.map((e) => [e.id, e]));
  return actions.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const dayA = byId.get(a.employeeId)?.lastWorkingDay ?? '';
    const dayB = byId.get(b.employeeId)?.lastWorkingDay ?? '';
    return dayA.localeCompare(dayB) || a.employeeName.localeCompare(b.employeeName);
  });
}

export function formatNGN(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return 'Not entered';
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
}

export type OperatorRole = 'hr' | 'manager' | 'it' | 'admin' | 'finance' | 'handover';

export function canSignClearance(role: OperatorRole, key: ClearanceKey): boolean {
  return role === 'hr' || role === key;
}

export function clearanceGuard(employee: Employee, key: ClearanceKey): string | null {
  if (getStatus(employee) === 'Closed') return 'Closed records are locked. Reopen the record first.';
  if (!employee.clearances[key] && key === 'it' && !accessComplete(employee)) {
    return 'Complete every access revocation item before IT sign-off.';
  }
  if (!employee.clearances[key] && key === 'admin' && !assetsComplete(employee)) {
    return 'Confirm every asset return before Admin sign-off.';
  }
  return null;
}


export function exitInterviewComplete(employee: Employee): boolean {
  const interview = employee.exitInterview;
  return !!interview && interview.reason.trim().length > 0 && interview.rating >= 1 && interview.rating <= 5;
}

export function offboardingAnalytics(employees: Employee[], today = new Date().toISOString().slice(0, 10)) {
  const total = employees.length;
  const closed = employees.filter((employee) => getStatus(employee) === 'Closed').length;
  const overdueEmployees = employees.filter((employee) => isOverdue(employee, today));
  const ageing = { current: 0, oneToThreeDays: 0, fourToSevenDays: 0, overSevenDays: 0 };
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  for (const employee of employees) {
    if (getStatus(employee) === 'Closed') continue;
    const lastMs = Date.parse(`${employee.lastWorkingDay}T00:00:00Z`);
    if (!isOverdue(employee, today) || !Number.isFinite(lastMs) || lastMs >= todayMs) {
      ageing.current += 1;
      continue;
    }
    const days = Math.round((todayMs - lastMs) / 86400000);
    if (days <= 3) ageing.oneToThreeDays += 1;
    else if (days <= 7) ageing.fourToSevenDays += 1;
    else ageing.overSevenDays += 1;
  }
  const departments = new Map<string, Employee[]>();
  for (const employee of employees) {
    const list = departments.get(employee.department) ?? [];
    list.push(employee);
    departments.set(employee.department, list);
  }
  const byDepartment = [...departments.entries()]
    .map(([department, list]) => {
      const deptClosed = list.filter((employee) => getStatus(employee) === 'Closed').length;
      return {
        department,
        total: list.length,
        closed: deptClosed,
        overdue: list.filter((employee) => isOverdue(employee, today)).length,
        completionRate: list.length ? Math.round((deptClosed / list.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.overdue - a.overdue || a.department.localeCompare(b.department));
  const clearanceCompletion = CLEARANCES.map(({ key }) => {
    const done = employees.filter((employee) => employee.clearances[key]).length;
    return { key, done, total, rate: total ? Math.round((done / total) * 100) : 0 };
  });
  return {
    total,
    closed,
    completionRate: total ? Math.round((closed / total) * 100) : 0,
    overdue: overdueEmployees.length,
    ageing,
    byDepartment,
    clearanceCompletion,
  };
}

export interface ExitTask {
  id: string;
  employeeId: string;
  title: string;
  owner: string;
  dueDate: string;
  escalation: 'normal' | 'due-soon' | 'overdue' | 'escalated';
}

export function tasksForEmployee(employee: Employee, today = new Date().toISOString().slice(0, 10)): ExitTask[] {
  if (getStatus(employee) === 'Closed') return [];
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const dueMs = Date.parse(`${employee.lastWorkingDay}T00:00:00Z`);
  const days = Number.isFinite(dueMs) && Number.isFinite(todayMs) ? Math.round((todayMs - dueMs) / 86400000) : 0;
  const escalation: ExitTask['escalation'] = days > 3 ? 'escalated' : days > 0 ? 'overdue' : days >= -2 ? 'due-soon' : 'normal';
  return CLEARANCES.filter(({ key }) => !employee.clearances[key]).map(({ key, label }) => ({
    id: `${employee.id}-${key}`,
    employeeId: employee.id,
    title: `${label} clearance for ${employee.name}`,
    owner: key.toUpperCase(),
    dueDate: employee.lastWorkingDay,
    escalation,
  }));
}
