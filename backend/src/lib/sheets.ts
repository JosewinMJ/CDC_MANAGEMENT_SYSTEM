import * as XLSX from 'xlsx';

export interface ParsedSheetRow {
  [key: string]: string;
}

const KEY_ALIASES: Record<string, string> = {
  reg_no: 'reg_number',
  reg_number: 'reg_number',
  registration_number: 'reg_number',
  name: 'full_name',
  full_name: 'full_name',
  student_name: 'full_name',
  email: 'email',
  institutional_email: 'email',
  department: 'department',
  branch: 'branch',
  cgpa: 'current_cgpa',
  current_cgpa: 'current_cgpa',
  active_backlogs: 'active_backlogs',
  backlogs: 'active_backlogs',
  graduation_year: 'graduation_year',
  semester: 'semester',
  phone: 'phone',
  placement_status: 'placement_status',
  emp_id: 'employee_id',
  employee_id: 'employee_id',
  designation: 'designation',
  coordinator_role: 'coordinator_role',
  assigned_batches: 'assigned_batches',
  company_name: 'company_name',
  industry: 'industry',
  tier: 'tier',
  role_title: 'role_title',
  package_lpa: 'package_lpa',
  min_cgpa: 'min_cgpa',
  application_deadline: 'application_deadline',
};

function normalizeHeader(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return KEY_ALIASES[clean] || clean;
}

export function parseSpreadsheetBuffer(buffer: Buffer): ParsedSheetRow[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  return rawRows.map((row) => {
    const normalized: ParsedSheetRow = {};
    for (const [k, v] of Object.entries(row)) {
      normalized[normalizeHeader(k)] = String(v ?? '').trim();
    }
    return normalized;
  });
}

export function buildSpreadsheetBuffer(
  rows: Record<string, unknown>[],
  sheetName: string,
  format: 'xlsx' | 'csv' = 'xlsx'
): Buffer {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return Buffer.from(csv, 'utf8');
  }
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}
