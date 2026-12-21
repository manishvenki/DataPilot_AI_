import * as XLSX from 'xlsx';
import { IColumnDefinition } from '../models/DatasetSchema.js';

const FORMULA_PREFIXES = ['=', '+', '-', '@', '\t', '\r'];

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel injection).
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.length > 0 && FORMULA_PREFIXES.includes(str[0])) {
    // Allow plain negative numbers like -42.5 without breaking numeric analysis
    if (str[0] === '-' && /^-\d+(\.\d+)?$/.test(str.trim())) {
      return str;
    }
    return `'${str}`;
  }
  return str;
}

export function maskSensitiveValue(value: unknown, dataType: string): unknown {
  if (value === null || value === undefined || value === '') return value;
  const str = String(value);
  if (dataType === 'email' && str.includes('@')) {
    const [local, domain] = str.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
  if (dataType === 'phone') {
    const digits = str.replace(/\D/g, '');
    if (digits.length >= 4) {
      return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
    }
  }
  if (str.length > 6) {
    return `${str.slice(0, 2)}${'*'.repeat(Math.min(6, str.length - 4))}${str.slice(-2)}`;
  }
  return '***';
}

function escapeCsvField(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportRecordsToCsv(
  columns: IColumnDefinition[],
  rows: Array<Record<string, unknown>>,
  maskSensitive = false
): string {
  const headerLine = columns.map((c) => escapeCsvField(sanitizeSpreadsheetCell(c.originalLabel))).join(',');
  const dataLines = rows.map((row) =>
    columns
      .map((col) => {
        let val = row[col.fieldId];
        if (maskSensitive && col.isSensitive) {
          val = maskSensitiveValue(val, col.dataType);
        }
        return escapeCsvField(sanitizeSpreadsheetCell(val));
      })
      .join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
}

export function exportRecordsToXlsx(
  columns: IColumnDefinition[],
  rows: Array<Record<string, unknown>>,
  sheetName = 'MAYA_Export',
  maskSensitive = false
): Buffer {
  const headers = columns.map((c) => sanitizeSpreadsheetCell(c.originalLabel));
  const aoa: unknown[][] = [
    headers,
    ...rows.map((row) =>
      columns.map((col) => {
        let val = row[col.fieldId];
        if (maskSensitive && col.isSensitive) {
          val = maskSensitiveValue(val, col.dataType);
        }
        if (typeof val === 'number') return val;
        return sanitizeSpreadsheetCell(val);
      })
    ),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
