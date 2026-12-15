import { getStatus, type Employee } from './domain';

export interface CsvEmployeeRow {
  name: string;
  department: string;
  exitType: string;
  lastWorkingDay: string;
}

const HEADER_ALIASES: Record<string, keyof CsvEmployeeRow> = {
  name: 'name',
  'full name': 'name',
  employee: 'name',
  department: 'department',
  dept: 'department',
  exittype: 'exitType',
  'exit type': 'exitType',
  type: 'exitType',
  lastworkingday: 'lastWorkingDay',
  'last working day': 'lastWorkingDay',
  'last day': 'lastWorkingDay',
};

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseEmployeeCsv(text: string): { employees: CsvEmployeeRow[]; errors: string[] } {
  const allLines = text.split(/\r?\n/);
  const lines = allLines.filter((line) => line.trim() !== '');
  if (lines.length === 0) return { employees: [], errors: ['The file is empty.'] };
  const headers = splitCsvLine(lines[0]).map((header) => {
    const normalised = header.trim().toLowerCase();
    return HEADER_ALIASES[normalised] ?? HEADER_ALIASES[normalised.replace(/[^a-z]/g, '')] ?? null;
  });
  if (!headers.includes('name') || !headers.includes('lastWorkingDay')) {
    return { employees: [], errors: ['Header row must include name and lastWorkingDay columns.'] };
  }
  const employees: CsvEmployeeRow[] = [];
  const errors: string[] = [];
  allLines.slice(allLines.indexOf(lines[0]) + 1).forEach((line, index) => {
    if (line.trim() === '') return;
    const cells = splitCsvLine(line);
    if (cells.every((cell) => cell === '')) return;
    const row: CsvEmployeeRow = { name: '', department: '', exitType: 'Resignation', lastWorkingDay: '' };
    headers.forEach((field, cellIndex) => {
      if (field) row[field] = cells[cellIndex] ?? '';
    });
    if (!row.name) {
      errors.push(`Row ${index + allLines.indexOf(lines[0]) + 2}: missing name, skipped.`);
      return;
    }
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row.lastWorkingDay);
    const parsedDate = dateMatch
      ? new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]))
      : null;
    const realDate =
      parsedDate !== null &&
      parsedDate.getFullYear() === Number(dateMatch?.[1]) &&
      parsedDate.getMonth() === Number(dateMatch?.[2]) - 1 &&
      parsedDate.getDate() === Number(dateMatch?.[3]);
    if (!realDate) {
      errors.push(`Row ${index + allLines.indexOf(lines[0]) + 2}: lastWorkingDay must be a real YYYY-MM-DD date, skipped.`);
      return;
    }
    if (!row.department) row.department = 'Operations';
    employees.push(row);
  });
  return { employees, errors };
}

function safeCell(value: string | number): string {
  const text = String(value);
  const guarded = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function toCsv(employees: Employee[]): string {
  const header = 'name,department,exitType,lastWorkingDay,status,clearancesDone,finalPay,payDate';
  const rows = employees.map((employee) => {
    const done = Object.values(employee.clearances).filter(Boolean).length;
    return [
      safeCell(employee.name),
      safeCell(employee.department),
      safeCell(employee.exitType),
      safeCell(employee.lastWorkingDay),
      safeCell(getStatus(employee)),
      done,
      employee.finalPay === null ? '' : employee.finalPay,
      safeCell(employee.payDate),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

export const CSV_TEMPLATE =
  'name,department,exitType,lastWorkingDay\nAdaeze Okafor,Clinical,Resignation,2026-12-31\nTunde Bello,Operations,End of contract,2026-12-31\n';
