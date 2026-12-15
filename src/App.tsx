import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCESS_ITEMS,
  ASSET_ITEMS,
  CLEARANCES,
  FINAL_PAY_NOTE,
  accessComplete,
  assetsComplete,
  bottleneck,
  canClose,
  canSignClearance,
  clearanceGuard,
  clearedCount,
  dashboardTotals,
  departmentRisk,
  emptyAccessChecklist,
  emptyAssetChecklist,
  emptyClearances,
  formatNGN,
  getStatus,
  isOverdue,
  netFinalPay,
  offboardingAnalytics,
  exitInterviewComplete,
  tasksForEmployee,
  nextActions,
  payRun,
  type AccessKey,
  type AssetKey,
  type AuditEvent,
  type ClearanceKey,
  type Employee,
  type ExitStatus,
  type OperatorRole,
} from './domain';
import { CSV_TEMPLATE, parseEmployeeCsv, toCsv } from './csv';
import { auditToRow, employeeToRow, rowToAudit, rowToEmployee, type EmployeeRow } from './cloud';

const STORAGE_KEY = 'dokitami-exitdesk-v1';
const OPERATOR_KEY = 'dokitami-exitdesk-operator';
const DEPARTMENTS = ['Clinical', 'Operations', 'Finance', 'Human Resources', 'Technology', 'Customer Support', 'Administration'];
const EXIT_TYPES = ['Resignation', 'End of contract', 'Retirement', 'Dismissal', 'Redundancy', 'Other'];
const STATUSES: ExitStatus[] = ['Not Started', 'In Progress', 'Ready for Final Pay', 'Closed'];

function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function demoEmployees(): Employee[] {
  return [
    {
      id: 'demo-adaeze',
      name: 'Demo: Adaeze Okafor',
      department: 'Clinical',
      exitType: 'Resignation',
      lastWorkingDay: dateOffset(-4),
      clearances: { handover: true, manager: true, it: false, admin: false, finance: false, hr: true },
      finalPay: 808000,
      payDate: '',
      closed: false,
    },
    {
      id: 'demo-tunde',
      name: 'Demo: Tunde Bello',
      department: 'Operations',
      exitType: 'End of contract',
      lastWorkingDay: dateOffset(-1),
      clearances: { handover: true, manager: true, it: true, admin: true, finance: false, hr: true },
      finalPay: 620000,
      payDate: dateOffset(9),
      closed: false,
    },
    {
      id: 'demo-maryam',
      name: 'Demo: Maryam Yusuf',
      department: 'Customer Support',
      exitType: 'Resignation',
      lastWorkingDay: dateOffset(6),
      clearances: { handover: true, manager: false, it: false, admin: false, finance: false, hr: false },
      finalPay: null,
      payDate: '',
      closed: false,
    },
    {
      id: 'demo-chiamaka',
      name: 'Demo: Chiamaka Eze',
      department: 'Finance',
      exitType: 'Retirement',
      lastWorkingDay: dateOffset(-2),
      clearances: { handover: true, manager: true, it: true, admin: true, finance: true, hr: true },
      finalPay: null,
      payDate: '',
      closed: false,
    },
    {
      id: 'demo-ibrahim',
      name: 'Demo: Ibrahim Sule',
      department: 'Technology',
      exitType: 'Resignation',
      lastWorkingDay: dateOffset(-12),
      clearances: { handover: true, manager: true, it: true, admin: true, finance: true, hr: true },
      finalPay: 1140000,
      payDate: dateOffset(-3),
      closed: true,
    },
  ];
}

function auditEvent(actor: string, action: string): AuditEvent {
  return { id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString(), actor, action };
}

function normalise(employee: Employee): Employee {
  const access = employee.accessChecklist ?? (employee.clearances.it
    ? { email: true, patientSystems: true, messaging: true, crm: true, vpn: true }
    : { email: true, patientSystems: false, messaging: false, crm: false, vpn: false });
  const assets = employee.assetChecklist ?? (employee.clearances.admin
    ? { idCard: true, keys: true, laptop: true, phone: true }
    : { idCard: false, keys: false, laptop: false, phone: false });
  return {
    ...employee,
    accessChecklist: access,
    assetChecklist: assets,
    grossPay: employee.grossPay === undefined ? employee.finalPay : employee.grossPay,
    deductions: employee.deductions === undefined ? (employee.finalPay === null ? null : 0) : employee.deductions,
    audit: employee.audit ?? [auditEvent('System', 'Record created')],
  };
}

function isEmployee(value: unknown): value is Employee {
  if (!value || typeof value !== 'object') return false;
  const e = value as Partial<Employee>;
  return (
    typeof e.id === 'string' &&
    typeof e.name === 'string' &&
    typeof e.department === 'string' &&
    typeof e.exitType === 'string' &&
    typeof e.lastWorkingDay === 'string' &&
    typeof e.payDate === 'string' &&
    typeof e.closed === 'boolean' &&
    (e.finalPay === null || typeof e.finalPay === 'number') &&
    !!e.clearances &&
    CLEARANCES.every(({ key }) => typeof e.clearances?.[key] === 'boolean')
  );
}

function loadEmployees(): Employee[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return demoEmployees().map(normalise);
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(isEmployee).map(normalise);
    return [];
  } catch {
    return [];
  }
}

interface FormState {
  name: string;
  department: string;
  exitType: string;
  lastWorkingDay: string;
}

const blankForm = (): FormState => ({ name: '', department: 'Clinical', exitType: 'Resignation', lastWorkingDay: dateOffset(14) });

export default function App() {
  const [employees, setEmployees] = useState<Employee[]>(loadEmployees);
  const [form, setForm] = useState<FormState>(blankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ExitStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [notice, setNotice] = useState('');
  const [operator, setOperator] = useState(() => window.localStorage.getItem(OPERATOR_KEY) || 'HR Admin');
  const [roleFilter, setRoleFilter] = useState<'All' | ClearanceKey>('All');
  const [lastDeleted, setLastDeleted] = useState<Employee | null>(null);
  const [certificateId, setCertificateId] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<{ id: string; email: string } | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState('Demo workspace');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [operatorRole, setOperatorRole] = useState<OperatorRole>('hr');
  const [outbox, setOutbox] = useState<{ id: string; subject: string; body: string; status: string }[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [selfServiceId, setSelfServiceId] = useState('');
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const syncedRef = useRef(new Map<string, string>());
  const auditSyncedRef = useRef(new Set<string>());

  useEffect(() => {
    window.localStorage.setItem(OPERATOR_KEY, operator);
  }, [operator]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 150);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    const hasStoredSession = Object.keys(window.localStorage).some((key) => key.includes('auth-token'));
    if (!hasStoredSession) return;
    void (async () => {
      const { supabase } = await import('./supabaseClient');
      const client = supabase();
      if (!client) return;
      const { data } = await client.auth.getSession();
      if (!cancelled && data.session?.user) {
        setCloudUser({ id: data.session.user.id, email: data.session.user.email ?? '' });
      }
      client.auth.onAuthStateChange((_event, session) => {
        setCloudUser(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null);
        if (!session?.user) {
          setCloudReady(false);
          setSyncStatus('Demo workspace');
        }
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!cloudUser || cloudReady) return;
    void (async () => {
      const { supabase } = await import('./supabaseClient');
      const client = supabase();
      if (!client) return;
      setSyncStatus('Loading cloud workspace');
      const { data: profile } = await client
        .from('exitdesk_profiles')
        .select('role,display_name')
        .eq('user_id', cloudUser.id)
        .maybeSingle();
      if (profile?.role) setOperatorRole(profile.role as OperatorRole);
      if (profile?.display_name) setOperator(profile.display_name);
      const { data: rows, error } = await client
        .from('exitdesk_employees')
        .select('*')
        .order('last_working_day', { ascending: true });
      if (error) {
        setSyncStatus(`Cloud load failed: ${error.message}`);
        return;
      }
      if (!rows || rows.length === 0) {
        setCloudReady(true);
        setSyncStatus('Cloud workspace ready, seeding demo records');
        return;
      }
      const { data: memberships } = await client
        .from('exitdesk_workspace_members')
        .select('workspace_id,role')
        .eq('user_id', cloudUser.id)
        .limit(1);
      if (memberships?.[0]) {
        setWorkspaceId(memberships[0].workspace_id);
        if (memberships[0].role) setOperatorRole(memberships[0].role as OperatorRole);
      }
      const { data: payRows } = await client.from('exitdesk_final_pay').select('*');
      const { data: auditRows } = await client
        .from('exitdesk_audit_events')
        .select('*')
        .order('created_at', { ascending: false });
      const loaded = (rows as EmployeeRow[]).map((row) => {
        const employee = normalise(rowToEmployee(row));
        const rawRow = row as EmployeeRow & { exit_interview?: Employee['exitInterview']; asset_notes?: string };
        if (rawRow.exit_interview) employee.exitInterview = rawRow.exit_interview;
        if (rawRow.asset_notes) employee.assetNotes = rawRow.asset_notes;
        const pay = (payRows ?? []).find(
          (payRow: { employee_id: string }) => payRow.employee_id === row.id,
        ) as
          | { gross_pay: number | null; deductions: number | null; final_pay: number | null; pay_date: string | null }
          | undefined;
        if (pay) {
          employee.grossPay = pay.gross_pay === null ? null : Number(pay.gross_pay);
          employee.deductions = pay.deductions === null ? null : Number(pay.deductions);
          employee.finalPay = pay.final_pay === null ? null : Number(pay.final_pay);
          employee.payDate = pay.pay_date ?? '';
        }
        employee.audit = (auditRows ?? [])
          .filter((event: { employee_id: string }) => event.employee_id === row.id)
          .map(rowToAudit);
        return employee;
      });
      setEmployees(loaded);
      setCloudReady(true);
      setSyncStatus('Cloud saved');
    })();
  }, [cloudUser, cloudReady]);

  useEffect(() => {
    if (!cloudUser || !cloudReady) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        const { supabase } = await import('./supabaseClient');
        const client = supabase();
        if (!client) return;
        setSyncStatus('Syncing to cloud');
        const changed = employees.filter(
          (employee) => syncedRef.current.get(employee.id) !== JSON.stringify(employee),
        );
        if (changed.length === 0) {
          setSyncStatus('Cloud saved');
          return;
        }
        const { error } = await client.from('exitdesk_employees').upsert(
          changed.map((employee) => ({
            ...employeeToRow(employee, cloudUser.id),
            workspace_id: workspaceId,
            gross_pay: null,
            deductions: null,
            final_pay: null,
            pay_date: null,
            exit_interview: employee.exitInterview ?? null,
            asset_notes: employee.assetNotes ?? '',
          })),
          { onConflict: 'id,owner_id' },
        );
        if (error) {
          setSyncStatus(`Cloud sync failed: ${error.message}`);
          return;
        }
        if (operatorRole === 'hr' || operatorRole === 'finance') {
          const { error: payError } = await client.from('exitdesk_final_pay').upsert(
            changed.map((employee) => ({
              employee_id: employee.id,
              owner_id: cloudUser.id,
              workspace_id: workspaceId,
              gross_pay: employee.grossPay ?? null,
              deductions: employee.deductions ?? null,
              final_pay: employee.finalPay,
              pay_date: employee.payDate || null,
            })),
            { onConflict: 'employee_id,owner_id' },
          );
          if (payError) {
            setSyncStatus(`Final pay sync failed: ${payError.message}`);
            return;
          }
        }
        for (const employee of changed) {
          for (const event of employee.audit ?? []) {
            if (auditSyncedRef.current.has(event.id)) continue;
            const row = auditToRow(event, employee.id, cloudUser.id);
            const { error: auditError } = await client.rpc('exitdesk_log_audit', {
              p_id: row.id,
              p_employee_id: row.employee_id,
              p_actor: row.actor,
              p_action: row.action,
              p_workspace_id: workspaceId,
            });
            if (auditError) {
              setSyncStatus(`Audit sync failed: ${auditError.message}`);
              return;
            }
            auditSyncedRef.current.add(event.id);
          }
        }
        changed.forEach((employee) => syncedRef.current.set(employee.id, JSON.stringify(employee)));
        setSyncStatus('Cloud saved');
      })();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [employees, cloudUser, cloudReady, workspaceId, operatorRole]);

  async function generateReminders() {
    const queued = actions.slice(0, 8).map((action) => ({
      id: `reminder-${action.id}-${Date.now()}`,
      subject: action.title,
      body: `${action.detail} Owner: ${action.owner}. Please sign off in ExitDesk or tell HR what is blocking it today.`,
      status: 'queued',
      employeeId: action.employeeId,
      recipientRole: action.owner,
    }));
    setOutbox((prev) => {
      const existing = new Set(prev.filter((item) => item.status === 'queued').map((item) => item.subject));
      return [...queued.filter((item) => !existing.has(item.subject)), ...prev];
    });
    if (cloudUser) {
      const { supabase } = await import('./supabaseClient');
      const client = supabase();
      if (client) {
        await client.from('exitdesk_notification_outbox').insert(
          queued.map((item) => ({
            id: item.id,
            owner_id: cloudUser.id,
            workspace_id: workspaceId,
            employee_id: item.employeeId,
            channel: 'email',
            recipient_role: item.recipientRole,
            subject: item.subject,
            body: item.body,
            status: 'queued',
          })),
        );
      }
    }
    setNotice(`${queued.length} reminder${queued.length === 1 ? '' : 's'} queued in the notification outbox.`);
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    const { supabase } = await import('./supabaseClient');
    const client = supabase();
    if (!client) return setNotice('Cloud workspace is not configured in this build.');
    const { error } = await client.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
    if (error) setNotice(`Sign in failed: ${error.message}`);
    else {
      setAuthPassword('');
      setNotice('Signed in. Loading your cloud workspace.');
    }
  }

  async function signOut() {
    const { supabase } = await import('./supabaseClient');
    await supabase()?.auth.signOut();
    setEmployees(demoEmployees().map(normalise));
    setNotice('Signed out. Demo workspace restored.');
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(employees));
    } catch {
      setNotice('This browser could not save to local storage. Changes may not survive a refresh.');
    }
  }, [employees]);

  const totals = useMemo(() => dashboardTotals(employees), [employees]);
  const actions = useMemo(() => nextActions(employees), [employees]);
  const analytics = useMemo(() => offboardingAnalytics(employees, new Date().toLocaleDateString('en-CA')), [employees]);
  const bottlenecks = useMemo(() => bottleneck(employees), [employees]);
  const payGroups = useMemo(() => payRun(employees), [employees]);
  const deptRisk = useMemo(() => departmentRisk(employees), [employees]);
  const certificateEmployee = employees.find((e) => e.id === certificateId) ?? null;
  const departments = useMemo(
    () => Array.from(new Set([...DEPARTMENTS, ...employees.map((e) => e.department).filter(Boolean)])).sort(),
    [employees],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (statusFilter !== 'All' && getStatus(e) !== statusFilter) return false;
      if (departmentFilter !== 'All' && e.department !== departmentFilter) return false;
      if (roleFilter !== 'All' && (e.clearances[roleFilter] || getStatus(e) === 'Closed')) return false;
      if (q && !`${e.name} ${e.department} ${e.exitType}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [employees, search, statusFilter, departmentFilter, roleFilter]);

  function update(id: string, patch: Partial<Employee>) {
    setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function updateWithAudit(employee: Employee, patch: Partial<Employee>, action: string) {
    update(employee.id, { ...patch, audit: [auditEvent(operator || 'HR Admin', action), ...(employee.audit ?? [])] });
  }

  function download(filename: string, content: string, type = 'text/csv') {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importCsv(file: File) {
    const parsed = parseEmployeeCsv(await file.text());
    if (parsed.employees.length === 0) {
      setNotice(`Import failed. ${parsed.errors.join(' ')}`);
      return;
    }
    const imported = parsed.employees.map((row) =>
      normalise({
        id: `exit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ...row,
        clearances: emptyClearances(),
        finalPay: null,
        payDate: '',
        closed: false,
        accessChecklist: emptyAccessChecklist(),
        assetChecklist: emptyAssetChecklist(),
        grossPay: null,
        deductions: null,
        audit: [auditEvent(operator || 'HR Admin', 'Imported from CSV')],
      }),
    );
    setEmployees((prev) => [...imported, ...prev]);
    setNotice(
      `Imported ${imported.length} employee${imported.length === 1 ? '' : 's'}.` +
        (parsed.errors.length ? ` Skipped: ${parsed.errors.join(' ')}` : ''),
    );
  }

  async function copyReminder(employee: Employee) {
    const pending = CLEARANCES.filter(({ key }) => !employee.clearances[key]).map(({ label }) => label);
    const text =
      pending.length === 0
        ? `Hello, ${employee.name} is fully cleared. HR can close the exit record once final pay and pay date are confirmed.`
        : `Hello, clearance reminder for ${employee.name} (${employee.department}, last working day ${employee.lastWorkingDay}). Still pending: ${pending.join(', ')}. Please sign off or tell HR what is blocking it today.`;
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`Reminder copied for ${employee.name}. Paste it into email or WhatsApp.`);
    } catch {
      setNotice(text);
    }
  }

  function submitForm(event: React.FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return setFormError('Enter the employee name.');
    if (!form.department.trim()) return setFormError('Enter the department.');
    if (!form.lastWorkingDay) return setFormError('Enter the last working day.');
    setFormError('');

    if (editingId) {
      update(editingId, {
        name,
        department: form.department.trim(),
        exitType: form.exitType,
        lastWorkingDay: form.lastWorkingDay,
      });
      setNotice(`Updated ${name}. Clearances and final pay were left unchanged.`);
      setEditingId(null);
    } else {
      const duplicate = employees.some(
        (e) => e.name.toLowerCase() === name.toLowerCase() && e.department.toLowerCase() === form.department.trim().toLowerCase(),
      );
      if (duplicate && !window.confirm(`${name} already has an exit record in ${form.department.trim()}. Add another record anyway?`)) return;
      const employee: Employee = normalise({
        id: `exit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        department: form.department.trim(),
        exitType: form.exitType,
        lastWorkingDay: form.lastWorkingDay,
        clearances: emptyClearances(),
        finalPay: null,
        payDate: '',
        closed: false,
        accessChecklist: emptyAccessChecklist(),
        assetChecklist: emptyAssetChecklist(),
        grossPay: null,
        deductions: null,
        audit: [auditEvent(operator || 'HR Admin', 'Exit record created')],
      });
      setEmployees((prev) => [employee, ...prev]);
      setNotice(`Added ${name}. Status starts at Not Started until the first clearance is signed.`);
    }
    setForm(blankForm());
  }

  function startEdit(employee: Employee) {
    if (getStatus(employee) === 'Closed') {
      setNotice('Closed records are locked. Reopen the record before editing it.');
      return;
    }
    setEditingId(employee.id);
    setForm({
      name: employee.name,
      department: employee.department,
      exitType: employee.exitType,
      lastWorkingDay: employee.lastWorkingDay,
    });
    setFormError('');
    document.getElementById('employee-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleClearance(employee: Employee, key: ClearanceKey) {
    if (getStatus(employee) === 'Closed') return;
    const markingDone = !employee.clearances[key];
    if (!canSignClearance(operatorRole, key)) {
      setNotice(`Your role is ${operatorRole.toUpperCase()}. Only ${key.toUpperCase()} or HR can sign this clearance.`);
      return;
    }
    const guard = clearanceGuard(employee, key);
    if (markingDone && guard) {
      setNotice(`${employee.name}: ${guard}`);
      return;
    }
    if (markingDone && key === 'it' && !accessComplete(employee)) {
      setNotice(`IT clearance is blocked for ${employee.name}. Complete every access revocation item first, especially patient systems.`);
      return;
    }
    if (markingDone && key === 'admin' && !assetsComplete(employee)) {
      setNotice(`Admin clearance is blocked for ${employee.name}. Confirm ID card, keys, laptop and phone first.`);
      return;
    }
    const label = CLEARANCES.find((c) => c.key === key)?.label ?? key;
    setNotice('');
    updateWithAudit(
      employee,
      { clearances: { ...employee.clearances, [key]: markingDone } },
      `${label} clearance ${markingDone ? 'signed Done' : 'reopened to Pending'}`,
    );
  }

  function toggleAccess(employee: Employee, key: AccessKey) {
    if (getStatus(employee) === 'Closed') return;
    if (!canSignClearance(operatorRole, 'it')) {
      setNotice('Only IT or HR can change access revocation evidence.');
      return;
    }
    const next = { ...(employee.accessChecklist ?? emptyAccessChecklist()), [key]: !employee.accessChecklist?.[key] };
    const label = ACCESS_ITEMS.find((item) => item.key === key)?.label ?? key;
    const patch: Partial<Employee> = { accessChecklist: next };
    if (!next[key] && employee.clearances.it) patch.clearances = { ...employee.clearances, it: false };
    updateWithAudit(employee, patch, `Access ${next[key] ? 'revoked' : 'restored'}: ${label}`);
  }

  function toggleAsset(employee: Employee, key: AssetKey) {
    if (getStatus(employee) === 'Closed') return;
    if (!canSignClearance(operatorRole, 'admin')) {
      setNotice('Only Admin or HR can change asset return evidence.');
      return;
    }
    const next = { ...(employee.assetChecklist ?? emptyAssetChecklist()), [key]: !employee.assetChecklist?.[key] };
    const label = ASSET_ITEMS.find((item) => item.key === key)?.label ?? key;
    const patch: Partial<Employee> = { assetChecklist: next };
    if (!next[key] && employee.clearances.admin) patch.clearances = { ...employee.clearances, admin: false };
    updateWithAudit(employee, patch, `Asset ${next[key] ? 'returned' : 'marked outstanding'}: ${label}`);
  }

  function setPayField(employee: Employee, field: 'grossPay' | 'deductions', raw: string) {
    if (getStatus(employee) === 'Closed') return;
    const value = raw === '' ? null : Number(raw);
    if (value !== null && (!Number.isFinite(value) || value < 0)) return;
    const next = { ...employee, [field]: value };
    update(employee.id, { [field]: value, finalPay: netFinalPay(next) });
  }

  function jumpTo(employee: Employee) {
    setSearch(employee.name);
    setSearchInput(employee.name);
    setRoleFilter('All');
    setStatusFilter('All');
    setDepartmentFilter('All');
    window.setTimeout(() => {
      cardRefs.current.get(employee.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function resetDemo() {
    if (cloudUser) {
      setNotice('Sign out before resetting demo data. Cloud workspace records are not touched.');
      return;
    }
    if (!window.confirm('Reset to the labelled demo records? Your current records in this browser will be replaced.')) return;
    setEmployees(demoEmployees());
    setEditingId(null);
    setForm(blankForm());
    setSearch(''); setSearchInput('');
    setStatusFilter('All');
    setDepartmentFilter('All');
    setNotice('Demo records restored.');
  }

  function clearWorkspace() {
    if (cloudUser) {
      setNotice('Sign out before clearing. Cloud workspace records are not deleted from here.');
      return;
    }
    if (!window.confirm('Clear every exit record from this browser? This cannot be undone.')) return;
    setEmployees([]);
    setEditingId(null);
    setForm(blankForm());
    setNotice('Workspace cleared. Add your first exit below.');
  }

  return (
    <div className="page">
      <header className="hero">
        <div className="hero-inner">
          <div className="wordmark" aria-label="Dokitami">
            <span className="wordmark-dokita">Dokita</span>
            <span className="wordmark-mi">mi</span>
          </div>
          <p className="eyebrow">ExitDesk</p>
          <h1>Mini Employee Offboarding Tracker</h1>
          <p className="hero-copy">
            Every clearance signed. Every access closed. Every final pay guarded. Records save in this
            browser and survive a refresh.
          </p>
          <div className="hero-actions">
            <a className="pill pill-mint" href="#employee-form">Add an exit</a>
            <button type="button" className="pill pill-ghost" onClick={resetDemo}>Reset demo data</button>
            <button type="button" className="pill pill-ghost" onClick={clearWorkspace}>Clear workspace</button>
          </div>
        </div>
      </header>

      <main className="container">
        {notice && (
          <p className="notice" role="status">
            {notice}
            {lastDeleted && (
              <button
                type="button"
                className="pill pill-small"
                onClick={() => {
                  setEmployees((prev) => [lastDeleted, ...prev]);
                  setNotice(`Restored ${lastDeleted.name}.`);
                  setLastDeleted(null);
                }}
              >
                Undo delete
              </button>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>×</button>
          </p>
        )}

        <section className="stats" aria-label="Dashboard">
          <article className="stat">
            <span>Total exits</span>
            <strong>{totals.totalExits}</strong>
            <small>{totals.closed} closed</small>
          </article>
          <article className="stat">
            <span>Fully cleared</span>
            <strong>{totals.fullyCleared}</strong>
            <small>All six clearances Done</small>
          </article>
          <article className="stat">
            <span>Total final pay</span>
            <strong>{formatNGN(totals.totalFinalPay)}</strong>
            <small>Blank pay counts as nothing</small>
          </article>
          <article className={`stat ${totals.overdue > 0 ? 'stat-alert' : ''}`}>
            <span>Overdue</span>
            <strong>{totals.overdue}</strong>
            <small>Past last day, clearance open</small>
          </article>
        </section>

        <section className="card actions-card" aria-label="Next Actions">
          <div className="section-head">
            <div>
              <p className="eyebrow eyebrow-green">Next Actions</p>
              <h2>What HR must do next</h2>
            </div>
            <span className="count-badge">{actions.length} open</span>
          </div>
          <p className="muted">
            Overdue IT and Admin access removal comes first, then blocked final pay, then the next
            pending clearance for each open exit.
          </p>
          {actions.length === 0 ? (
            <p className="empty">Nothing is waiting. Every exit is closed or fully handled.</p>
          ) : (
            <ol className="action-list">
              {actions.slice(0, 8).map((action) => {
                const employee = employees.find((e) => e.id === action.employeeId);
                return (
                  <li key={action.id} className={`action severity-${action.severity}`}>
                    <span className="action-owner">{action.owner}</span>
                    <div>
                      <strong>{action.title}</strong>
                      <p>{action.detail}</p>
                    </div>
                    {employee && (
                      <button type="button" className="pill pill-small" onClick={() => jumpTo(employee)}>
                        Open record
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {actions.length > 8 && <p className="muted">Showing the first 8 of {actions.length} actions.</p>}
        </section>

        <section className="card actions-card" aria-label="Employee self-service exit view">
          <div className="section-head">
            <div>
              <p className="eyebrow eyebrow-green">Self-service</p>
              <h2>My exit view</h2>
            </div>
            <select value={selfServiceId} onChange={(event) => setSelfServiceId(event.target.value)} aria-label="Choose employee for self-service view">
              <option value="">Choose employee</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.name}</option>
              ))}
            </select>
          </div>
          {(() => {
            const person = employees.find((employee) => employee.id === selfServiceId);
            if (!person) return <p className="muted">Choose an employee to see only their exit tasks, assets and final pay status.</p>;
            const personTasks = tasksForEmployee(person);
            return (
              <div>
                <p><strong>{person.name}</strong> · {person.department} · {getStatus(person)} · Last day {person.lastWorkingDay}</p>
                <ul className="ops-list">
                  {personTasks.length === 0 && <li><span>Open tasks</span><strong>None</strong></li>}
                  {personTasks.map((task) => (
                    <li key={task.id}><span>{task.title}</span><strong>{task.owner} · due {task.dueDate} · {task.escalation}</strong></li>
                  ))}
                  <li><span>Assets</span><strong>{person.assetNotes || 'No serials recorded yet'}</strong></li>
                  <li><span>Exit interview</span><strong>{exitInterviewComplete(person) ? 'Complete' : 'Pending'}</strong></li>
                  <li><span>Final pay</span><strong>{operatorRole === 'hr' || operatorRole === 'finance' ? (person.finalPay === null ? 'Not entered' : `${formatNGN(person.finalPay)} · ${person.payDate || 'no pay date'}`) : 'Visible to HR and Finance only'}</strong></li>
                </ul>
              </div>
            );
          })()}
        </section>

        <section className="card actions-card" aria-label="Offboarding analytics">
          <div className="section-head">
            <div>
              <p className="eyebrow eyebrow-green">Analytics</p>
              <h2>Exit completion and ageing</h2>
            </div>
            <span className="count-badge">{analytics.completionRate}% closed</span>
          </div>
          <div className="ops-grid">
            <div className="ops-panel">
              <h3>Overdue ageing</h3>
              <ul className="ops-list">
                <li><span>Not overdue</span><strong>{analytics.ageing.current}</strong></li>
                <li><span>1 to 3 days</span><strong>{analytics.ageing.oneToThreeDays}</strong></li>
                <li><span>4 to 7 days</span><strong>{analytics.ageing.fourToSevenDays}</strong></li>
                <li><span>Over 7 days</span><strong>{analytics.ageing.overSevenDays}</strong></li>
              </ul>
            </div>
            <div className="ops-panel">
              <h3>Clearance completion</h3>
              <ul className="ops-list">
                {analytics.clearanceCompletion.map((item) => (
                  <li key={item.key}><span>{item.key.toUpperCase()}</span><strong>{item.done}/{item.total} · {item.rate}%</strong></li>
                ))}
              </ul>
            </div>
            <div className="ops-panel">
              <h3>Department completion</h3>
              <ul className="ops-list">
                {analytics.byDepartment.map((item) => (
                  <li key={item.department}><span>{item.department}</span><strong>{item.completionRate}% · {item.overdue} overdue</strong></li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="ops-grid" aria-label="Operations panels">
          <article className="card ops-card">
            <p className="eyebrow eyebrow-green">Clearance bottleneck</p>
            <h2>Who is blocking exits</h2>
            {bottlenecks.map((row) => (
              <div key={row.key} className="ops-row">
                <span>{row.label}</span>
                <span className="ops-bar"><span style={{ width: `${employees.length ? (row.pending / Math.max(1, employees.length)) * 100 : 0}%` }} /></span>
                <strong>{row.pending} pending</strong>
              </div>
            ))}
          </article>
          <article className="card ops-card">
            <p className="eyebrow eyebrow-green">Final pay run</p>
            <h2>Money by pay date</h2>
            {payGroups.length === 0 ? <p className="muted">No final pay entered yet.</p> : payGroups.map((group) => (
              <div key={group.payDate} className="ops-row ops-row-text">
                <span>{group.payDate} · {group.count} record{group.count === 1 ? '' : 's'}</span>
                <strong>{formatNGN(group.total)}</strong>
                {group.blockedTotal > 0 && <small className="blocked">{formatNGN(group.blockedTotal)} blocked</small>}
              </div>
            ))}
          </article>
          <article className="card ops-card">
            <p className="eyebrow eyebrow-green">Department risk</p>
            <h2>Where exits are stuck</h2>
            {deptRisk.length === 0 ? <p className="muted">No open exits.</p> : deptRisk.map((row) => (
              <div key={row.department} className="ops-row ops-row-text">
                <span>{row.department}</span>
                <strong>{row.open} open · {row.overdue} overdue</strong>
                {row.payAtRisk > 0 && <small className="blocked">{formatNGN(row.payAtRisk)} at risk</small>}
              </div>
            ))}
          </article>
        </section>

        <section className="card toolbar" aria-label="Workspace tools">
          <div className="auth-box">
            <strong>{syncStatus}</strong>
            {cloudUser ? (
              <>
                <span className="muted">{cloudUser.email}</span>
                <button type="button" className="pill pill-outline" onClick={() => void signOut()}>
                  Sign out
                </button>
              </>
            ) : (
              <form className="auth-form" onSubmit={signIn}>
                <input
                  type="email"
                  required
                  placeholder="Cloud workspace email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                />
                <input
                  type="password"
                  required
                  placeholder="Password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                />
                <button type="submit" className="pill pill-primary">Sign in</button>
              </form>
            )}
          </div>
          <label className="operator-field">
            Signed by
            <input value={operator} onChange={(e) => setOperator(e.target.value)} placeholder="Your name" />
          </label>
          <label className="operator-field">
            Your role
            <select value={operatorRole} onChange={(e) => setOperatorRole(e.target.value as OperatorRole)} disabled={!!cloudUser}>
              <option value="hr">HR</option>
              <option value="manager">Manager</option>
              <option value="it">IT</option>
              <option value="admin">Admin</option>
              <option value="finance">Finance</option>
              <option value="handover">Handover</option>
            </select>
          </label>
          <button type="button" className="pill pill-outline" onClick={() => void generateReminders()}>
            Queue reminders
          </button>
          <label className="pill pill-outline file-pill">
            Import CSV
            <input
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importCsv(file);
                e.target.value = '';
              }}
            />
          </label>
          <button type="button" className="pill pill-outline" onClick={() => download('exitdesk-template.csv', CSV_TEMPLATE)}>
            CSV template
          </button>
          <button type="button" className="pill pill-outline" onClick={() => download('exitdesk-export.csv', toCsv(employees))}>
            Export CSV
          </button>
          <span className="muted">Clearance sign-offs are signed with this name and timestamped in each record audit trail.</span>
        </section>

        {outbox.length > 0 && (
          <section className="card actions-card" aria-label="Notification outbox">
            <div className="section-head">
              <div>
                <p className="eyebrow eyebrow-green">Notification outbox</p>
                <h2>Reminders ready to send</h2>
              </div>
              <span className="count-badge">{outbox.filter((item) => item.status === 'queued').length} queued</span>
            </div>
            <ol className="action-list">
              {outbox.slice(0, 8).map((item) => (
                <li key={item.id} className="action severity-normal">
                  <span className="action-owner">{item.status}</span>
                  <div>
                    <strong>{item.subject}</strong>
                    <p>{item.body}</p>
                  </div>
                  {item.status === 'queued' && (
                    <button
                      type="button"
                      className="pill pill-small"
                      onClick={() => {
                        setOutbox((prev) => prev.map((row) => (row.id === item.id ? { ...row, status: 'sent' } : row)));
                        if (cloudUser) {
                          void import('./supabaseClient').then(async ({ supabase }) => {
                            const client = supabase();
                            if (client) await client.from('exitdesk_notification_outbox').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', item.id).eq('owner_id', cloudUser.id);
                          });
                        }
                      }}
                    >
                      Mark sent
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="layout">
          <section className="card form-card" id="employee-form" aria-label={editingId ? 'Edit employee' : 'Add employee'}>
            <p className="eyebrow eyebrow-green">{editingId ? 'Edit employee' : 'Add employee'}</p>
            <h2>{editingId ? 'Update exit details' : 'Start a new exit'}</h2>
            {editingId && <p className="muted">Editing never wipes clearances, final pay or closed state.</p>}
            <form onSubmit={submitForm} noValidate>
              <label>
                Full name
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Adaeze Okafor"
                  autoComplete="off"
                />
              </label>
              <label>
                Department
                <input
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  list="department-options"
                  autoComplete="off"
                />
                <datalist id="department-options">
                  {departments.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </label>
              <label>
                Exit type
                <select value={form.exitType} onChange={(e) => setForm({ ...form, exitType: e.target.value })}>
                  {EXIT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Last working day
                <input
                  type="date"
                  value={form.lastWorkingDay}
                  onChange={(e) => setForm({ ...form, lastWorkingDay: e.target.value })}
                />
              </label>
              {formError && <p className="error" role="alert">{formError}</p>}
              <div className="form-actions">
                <button type="submit" className="pill pill-primary">
                  {editingId ? 'Save changes' : 'Add employee'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    className="pill pill-outline"
                    onClick={() => {
                      setEditingId(null);
                      setForm(blankForm());
                    }}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="records" aria-label="Exit records">
            <div className="card filters">
              <label>
                Search
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Name, department or exit type"
                />
              </label>
              <label>
                Status
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | ExitStatus)}>
                  <option>All</option>
                  {STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Department
                <select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}>
                  <option>All</option>
                  {departments.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <div className="role-chips" aria-label="Role queues">
                <button type="button" className={`chip ${roleFilter === 'All' ? 'chip-active' : ''}`} onClick={() => setRoleFilter('All')}>
                  All roles
                </button>
                {CLEARANCES.map(({ key, label }) => {
                  const pending = employees.filter((e) => !e.clearances[key] && getStatus(e) !== 'Closed').length;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`chip ${roleFilter === key ? 'chip-active' : ''}`}
                      onClick={() => setRoleFilter(key)}
                    >
                      {label} queue · {pending}
                    </button>
                  );
                })}
              </div>
              <p className="muted filter-count">
                Showing {visible.length} of {employees.length}
              </p>
            </div>

            {employees.length === 0 && (
              <div className="card empty-card">
                <h2>No exits yet</h2>
                <p className="muted">Add your first exit with the form, or reset the demo data to see the workflow.</p>
              </div>
            )}
            {employees.length > 0 && visible.length === 0 && (
              <div className="card empty-card">
                <h2>No records match</h2>
                <p className="muted">Try a different search, status or department.</p>
                <button
                  type="button"
                  className="pill pill-outline"
                  onClick={() => {
                    setSearch(''); setSearchInput('');
                    setStatusFilter('All');
                    setDepartmentFilter('All');
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}

            {visible.map((employee) => {
              const status = getStatus(employee);
              const overdue = isOverdue(employee);
              const count = clearedCount(employee);
              const closeReady = canClose(employee);
              const locked = status === 'Closed';
              return (
                <article
                  key={employee.id}
                  className="card employee"
                  ref={(node) => {
                    if (node) cardRefs.current.set(employee.id, node);
                    else cardRefs.current.delete(employee.id);
                  }}
                >
                  <div className="employee-head">
                    <div>
                      <h3>{employee.name}</h3>
                      <p className="muted">
                        {employee.department} · {employee.exitType} · Last day {employee.lastWorkingDay || 'not set'}
                      </p>
                    </div>
                    <div className="badges">
                      {overdue && <span className="badge badge-overdue">Overdue</span>}
                      <span className={`badge status-${status.replace(/ /g, '-').toLowerCase()}`}>{status}</span>
                    </div>
                  </div>

                  <div className="progress" aria-label={`${count} of 6 clearances done`}>
                    <span style={{ width: `${(count / 6) * 100}%` }} />
                  </div>
                  <p className="muted progress-label">{count} of 6 clearances Done</p>

                  <div className="clearances">
                    {CLEARANCES.map(({ key, label, hint }) => {
                      const done = employee.clearances[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`clearance ${done ? 'is-done' : ''}`}
                          aria-pressed={done}
                          disabled={locked}
                          onClick={() => toggleClearance(employee, key)}
                          title={hint}
                        >
                          <span className="clearance-label">{done ? '✓ ' : ''}{label}</span>
                          <span className="clearance-state">{done ? 'Done' : 'Pending'}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="checklist-grid">
                    <fieldset className="checklist">
                      <legend>IT access revocation {accessComplete(employee) ? '· complete' : '· blocks IT sign-off'}</legend>
                      {ACCESS_ITEMS.map(({ key, label }) => (
                        <label key={key} className="check-row">
                          <input
                            type="checkbox"
                            checked={!!employee.accessChecklist?.[key]}
                            disabled={locked}
                            onChange={() => toggleAccess(employee, key)}
                          />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                    <fieldset className="checklist">
                      <legend>Admin assets {assetsComplete(employee) ? '· complete' : '· blocks Admin sign-off'}</legend>
                      {ASSET_ITEMS.map(({ key, label }) => (
                        <label key={key} className="check-row">
                          <input
                            type="checkbox"
                            checked={!!employee.assetChecklist?.[key]}
                            disabled={locked}
                            onChange={() => toggleAsset(employee, key)}
                          />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                  </div>

                  {(operatorRole === 'hr' || operatorRole === 'finance') ? (
                  <div className="pay-grid">
                    <label>
                      Gross final pay (NGN)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Blank if not entered"
                        disabled={locked}
                        value={employee.grossPay === null || employee.grossPay === undefined ? '' : employee.grossPay}
                        onChange={(e) => setPayField(employee, 'grossPay', e.target.value)}
                      />
                    </label>
                    <label>
                      Deductions (NGN)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="0"
                        disabled={locked}
                        value={employee.deductions === null || employee.deductions === undefined ? '' : employee.deductions}
                        onChange={(e) => setPayField(employee, 'deductions', e.target.value)}
                      />
                    </label>
                    <label>
                      Pay date
                      <input
                        type="date"
                        disabled={locked}
                        value={employee.payDate}
                        onChange={(e) => update(employee.id, { payDate: e.target.value })}
                      />
                    </label>
                    <div className="pay-summary">
                      <span>Net final pay</span>
                      <strong>{formatNGN(employee.finalPay)}</strong>
                      <small>{employee.payDate ? `Pay date: ${employee.payDate}` : 'No pay date entered'}</small>
                    </div>
                  </div>
                  ) : (
                    <p className="muted">Final pay details are visible to HR and Finance only.</p>
                  )}
                  <p className="pay-note">{FINAL_PAY_NOTE}</p>
                  {(operatorRole === 'hr' || operatorRole === 'finance') && employee.finalPay !== null && employee.finalPay > 0 && !employee.clearances.finance && (
                    <p className="error" role="alert">
                      Final Pay Guard: {formatNGN(employee.finalPay)} is entered while Finance clearance is Pending. Do not release this pay yet.
                    </p>
                  )}

                  <div className="employee-actions">
                    {status === 'Closed' ? (
                      <button
                        type="button"
                        className="pill pill-outline"
                        onClick={() => {
                          const reason = window.prompt(`Why is ${employee.name} being reopened?`);
                          if (reason === null) return;
                          updateWithAudit(employee, { closed: false }, `Record reopened: ${reason.trim() || 'no reason given'}`);
                          setNotice(`Reopened ${employee.name}.`);
                        }}
                      >
                        Reopen record
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="pill pill-primary"
                        disabled={!closeReady}
                        title={
                          closeReady
                            ? 'Close this record'
                            : 'Closing needs all six clearances, a final pay amount and a pay date'
                        }
                        onClick={() => {
                          updateWithAudit(employee, { closed: true }, 'Record closed after all clearances, final pay and pay date confirmed');
                          setNotice(`Closed ${employee.name}.`);
                        }}
                      >
                        Close record
                      </button>
                    )}
                    <button
                      type="button"
                      className="pill pill-outline"
                      disabled={locked}
                      title={locked ? 'Reopen the record before editing it' : 'Edit exit details'}
                      onClick={() => startEdit(employee)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="pill pill-danger"
                      disabled={locked}
                      title={locked ? 'Reopen the record before deleting it' : 'Delete this exit record'}
                      onClick={() => {
                        if (window.confirm(`Delete the exit record for ${employee.name}?`)) {
                          setLastDeleted(employee);
                          setEmployees((prev) => prev.filter((e) => e.id !== employee.id));
                          if (cloudUser) {
                            void import('./supabaseClient').then(async ({ supabase }) => {
                              await supabase()
                                ?.from('exitdesk_employees')
                                .delete()
                                .eq('id', employee.id)
                                .eq('owner_id', cloudUser.id);
                            });
                          }
                          if (editingId === employee.id) setEditingId(null);
                          setNotice(`Deleted ${employee.name}.`);
                        }
                      }}
                    >
                      Delete
                    </button>
                    <button type="button" className="pill pill-outline" onClick={() => void copyReminder(employee)}>
                      Copy reminder
                    </button>
                    <button
                      type="button"
                      className="pill pill-outline"
                      onClick={() => {
                        setCertificateId(employee.id);
                        window.setTimeout(() => window.print(), 80);
                      }}
                    >
                      Print certificate
                    </button>
                    {!closeReady && status !== 'Closed' && (
                      <small className="muted">
                        Close unlocks at 6 of 6 clearances with final pay and pay date entered.
                      </small>
                    )}
                  </div>

                  <div className="checklist-box">
                    <h4>Exit interview {exitInterviewComplete(employee) ? '· complete' : '· pending'}</h4>
                    {operatorRole !== 'hr' && <p className="muted">Exit interview details are visible to HR only.</p>}
                    {operatorRole === 'hr' && (<>
                    <label>
                      Reason for leaving
                      <input
                        value={employee.exitInterview?.reason ?? ''}
                        disabled={locked}
                        onChange={(event) => update(employee.id, { exitInterview: { reason: event.target.value, rating: employee.exitInterview?.rating ?? 0, wouldReturn: employee.exitInterview?.wouldReturn ?? false, comments: employee.exitInterview?.comments ?? '', completedAt: new Date().toISOString() } })}
                        placeholder="Career growth, relocation, pay..."
                      />
                    </label>
                    <label>
                      Experience rating (1 to 5)
                      <input
                        type="number" min="1" max="5"
                        value={employee.exitInterview?.rating || ''}
                        disabled={locked}
                        onChange={(event) => update(employee.id, { exitInterview: { reason: employee.exitInterview?.reason ?? '', rating: Number(event.target.value), wouldReturn: employee.exitInterview?.wouldReturn ?? false, comments: employee.exitInterview?.comments ?? '', completedAt: new Date().toISOString() } })}
                      />
                    </label>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={employee.exitInterview?.wouldReturn ?? false}
                        disabled={locked}
                        onChange={(event) => update(employee.id, { exitInterview: { reason: employee.exitInterview?.reason ?? '', rating: employee.exitInterview?.rating ?? 0, wouldReturn: event.target.checked, comments: employee.exitInterview?.comments ?? '', completedAt: new Date().toISOString() } })}
                      />
                      Would return to Dokitami
                    </label>
                    </>)}
                    <label>
                      Asset serials and condition
                      <input
                        value={employee.assetNotes ?? ''}
                        disabled={locked}
                        onChange={(event) => update(employee.id, { assetNotes: event.target.value })}
                        placeholder="Laptop serial, phone IMEI, condition..."
                      />
                    </label>
                  </div>

                  <details className="audit">
                    <summary>Audit trail · {(employee.audit ?? []).length} signed events</summary>
                    <ul>
                      {(employee.audit ?? []).slice(0, 12).map((event) => (
                        <li key={event.id}>
                          <strong>{event.actor}</strong> · {event.action}
                          <small>{new Date(event.at).toLocaleString('en-NG')}</small>
                        </li>
                      ))}
                    </ul>
                  </details>
                </article>
              );
            })}
          </section>
        </div>

        {certificateEmployee && (
          <section className="certificate" aria-label="Clearance certificate">
            <p className="eyebrow eyebrow-green">Dokitami ExitDesk</p>
            <h2>Employee Clearance Certificate</h2>
            <p><strong>{certificateEmployee.name}</strong> · {certificateEmployee.department} · {certificateEmployee.exitType}</p>
            <p>Last working day: {certificateEmployee.lastWorkingDay} · Status: {getStatus(certificateEmployee)}</p>
            <ul>
              {CLEARANCES.map(({ key, label }) => (
                <li key={key}>{label}: {certificateEmployee.clearances[key] ? 'Done' : 'Pending'}</li>
              ))}
            </ul>
            <p>Net final pay: {formatNGN(certificateEmployee.finalPay)} · Pay date: {certificateEmployee.payDate || 'not entered'}</p>
            <p>{FINAL_PAY_NOTE}</p>
            <p>Signed events: {(certificateEmployee.audit ?? []).length}. Latest: {(certificateEmployee.audit ?? [])[0]?.action ?? 'none'} by {(certificateEmployee.audit ?? [])[0]?.actor ?? 'unknown'}.</p>
          </section>
        )}

        <footer className="footer">
          <p>
            Dokitami ExitDesk demo workspace. Demo records are labelled and can be reset or cleared.
            Data is stored only in this browser under local storage.
          </p>
        </footer>
      </main>
    </div>
  );
}
