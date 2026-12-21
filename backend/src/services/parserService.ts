import * as XLSX from 'xlsx';
import { parse as csvParse } from 'csv-parse/sync';

export interface ParsedColumnRaw {
  fieldId: string;
  originalLabel: string;
  displayLabel: string;
  groupHeading?: string;
  sourceColumnIndex: number;
}

export interface IgnoredColumnInfo {
  originalLabel: string;
  reason: string;
  sourceColumnIndex: number;
}

export interface ParsedDatasetResult {
  columns: ParsedColumnRaw[];
  ignoredColumns: IgnoredColumnInfo[];
  rows: Record<string, unknown>[];
  headerRowIndices: number[];
  totalRawRows: number;
  totalRawColumns: number;
  fileFormat: 'csv' | 'xlsx' | 'xls' | 'json' | 'template';
}

const IGNORED_EXACT_PATTERNS = [
  /amil\s*testing\s*\(\s*do\s*not\s*consider\s*this\s*\)/i,
  /amil\s*testing\s*\(\s*donot\s*consider\s*this\s*\)/i,
  /amil\s*testing/i,
];

export function cleanHeaderText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);
  // Strip HTML line breaks and HTML tags
  text = text.replace(/<br\s*\/?>/gi, ' ');
  text = text.replace(/<\/?[^>]+(>|$)/g, ' ');
  // Replace newlines/tabs with single space
  text = text.replace(/[\r\n\t]+/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

export function shouldIgnoreColumnByName(label: string): string | null {
  const normalized = label.trim();
  for (const pattern of IGNORED_EXACT_PATTERNS) {
    if (pattern.test(normalized)) {
      return 'Explicitly excluded testing column';
    }
  }
  return null;
}

export function generateUniqueFieldId(label: string, groupHeading: string | undefined, usedIds: Set<string>, index: number): string {
  const baseSource = label || `unnamed_column_${index + 1}`;
  let slug = baseSource
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!slug) {
    slug = `col_${index + 1}`;
  }
  if (/^\d/.test(slug)) {
    slug = `f_${slug}`;
  }
  // Truncate very long internal field IDs while keeping determinism
  if (slug.length > 48) {
    slug = slug.slice(0, 48).replace(/_+$/g, '');
  }

  let candidate = slug;
  if (usedIds.has(candidate) && groupHeading) {
    const groupSlug = groupHeading
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 20);
    if (groupSlug) {
      candidate = `${groupSlug}_${slug}`;
    }
  }

  let counter = 2;
  const baseCandidate = candidate;
  while (usedIds.has(candidate)) {
    candidate = `${baseCandidate}_${counter}`;
    counter++;
  }
  usedIds.add(candidate);
  return candidate;
}

export function normalizeDateValue(value: unknown): string | unknown {
  if (value === null || value === undefined || value === '') return value;

  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().split('T')[0];
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';

    // ISO date or datetime
    if (/^\d{4}-\d{2}-\d{2}([T\s]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(trimmed)) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        return trimmed.includes(':') ? d.toISOString() : d.toISOString().split('T')[0];
      }
    }

    // DD/MM/YYYY or DD-MM-YYYY with optional time
    const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?))?$/);
    if (dmy) {
      let a = parseInt(dmy[1], 10);
      let b = parseInt(dmy[2], 10);
      let year = parseInt(dmy[3], 10);
      if (year < 100) year += year >= 70 ? 1900 : 2000;
      let day = a;
      let month = b;
      // If second part > 12, assume MM/DD/YYYY
      if (b > 12 && a <= 12) {
        month = a;
        day = b;
      }
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        return dmy[4] ? `${isoDate} ${dmy[4]}` : isoDate;
      }
    }
  }

  return value;
}

function isRowEmpty(row: unknown[]): boolean {
  return !row || row.every((cell) => cell === null || cell === undefined || String(cell).trim() === '');
}

function detectMultiRowHeaders(
  matrix: unknown[][],
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = []
): { headerRowIndex: number; groupRowIndex: number | null; groupMap: Map<number, string> } {
  const groupMap = new Map<number, string>();
  if (matrix.length === 0) {
    return { headerRowIndex: 0, groupRowIndex: null, groupMap };
  }

  // Find first non-empty row
  let firstRow = 0;
  while (firstRow < Math.min(matrix.length, 10) && isRowEmpty(matrix[firstRow])) {
    firstRow++;
  }

  if (firstRow + 1 < matrix.length) {
    const row0 = matrix[firstRow] || [];
    const row1 = matrix[firstRow + 1] || [];

    // Check if row0 has horizontal merges spanning multiple columns -> group heading row
    const row0HorizontalMerges = merges.filter((m) => m.s.r === firstRow && m.e.c > m.s.c);
    const row0NonEmpty = row0.filter((c) => cleanHeaderText(c) !== '').length;
    const row1NonEmpty = row1.filter((c) => cleanHeaderText(c) !== '').length;

    const row1LooksLikeHeaders =
      row1NonEmpty > row0NonEmpty &&
      row1NonEmpty >= 3 &&
      row1.filter((c) => typeof c === 'string' && cleanHeaderText(c).length > 0).length / Math.max(row1NonEmpty, 1) >= 0.7;

    if (row0HorizontalMerges.length > 0 && row1NonEmpty >= 2) {
      for (const m of row0HorizontalMerges) {
        const label = cleanHeaderText(row0[m.s.c]);
        if (label) {
          for (let c = m.s.c; c <= m.e.c; c++) {
            groupMap.set(c, label);
          }
        }
      }
      // Also capture any single-cell non-empty values in row0 that sit above non-empty row1 cells
      for (let c = 0; c < row0.length; c++) {
        if (!groupMap.has(c)) {
          const val0 = cleanHeaderText(row0[c]);
          const val1 = cleanHeaderText(row1[c]);
          if (val0 && val1 && val0 !== val1) {
            groupMap.set(c, val0);
          }
        }
      }
      return { headerRowIndex: firstRow + 1, groupRowIndex: firstRow, groupMap };
    }

    // Heuristic: row0 has significantly fewer non-empty labels than row1, and row1 is mostly text headers
    if (row0NonEmpty > 0 && row0NonEmpty <= Math.floor(row1NonEmpty * 0.5) && row1LooksLikeHeaders) {
      let currentGroup = '';
      for (let c = 0; c < Math.max(row0.length, row1.length); c++) {
        const val0 = cleanHeaderText(row0[c]);
        if (val0) currentGroup = val0;
        if (currentGroup && cleanHeaderText(row1[c])) {
          groupMap.set(c, currentGroup);
        }
      }
      return { headerRowIndex: firstRow + 1, groupRowIndex: firstRow, groupMap };
    }
  }

  return { headerRowIndex: firstRow, groupRowIndex: null, groupMap };
}

function buildColumnsAndRowsFromMatrix(
  matrix: unknown[][],
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
  fileFormat: 'csv' | 'xlsx' | 'xls' | 'json' | 'template'
): ParsedDatasetResult {
  if (matrix.length === 0) {
    return {
      columns: [],
      ignoredColumns: [],
      rows: [],
      headerRowIndices: [],
      totalRawRows: 0,
      totalRawColumns: 0,
      fileFormat,
    };
  }

  const { headerRowIndex, groupRowIndex, groupMap } = detectMultiRowHeaders(matrix, merges);
  const headerRowIndices = groupRowIndex !== null ? [groupRowIndex, headerRowIndex] : [headerRowIndex];

  const headerRow = matrix[headerRowIndex] || [];
  const groupRow = groupRowIndex !== null ? matrix[groupRowIndex] || [] : [];
  const dataRowsRaw = matrix.slice(headerRowIndex + 1).filter((r) => !isRowEmpty(r));

  const maxCols = Math.max(
    headerRow.length,
    groupRow.length,
    ...dataRowsRaw.slice(0, 200).map((r) => (r ? r.length : 0)),
    0
  );

  const ignoredColumns: IgnoredColumnInfo[] = [];
  const rawActiveCols: Array<{
    sourceColumnIndex: number;
    originalLabel: string;
    groupHeading?: string;
  }> = [];

  for (let c = 0; c < maxCols; c++) {
    let headerLabel = cleanHeaderText(headerRow[c]);
    let groupHeading = groupMap.get(c);

    // If header cell is empty (e.g., vertical merge from groupRow), promote groupRow label
    if (!headerLabel && groupRowIndex !== null) {
      const parentLabel = cleanHeaderText(groupRow[c]);
      if (parentLabel) {
        headerLabel = parentLabel;
        groupHeading = undefined;
      }
    }

    // Check explicit ignore list (e.g. "Amil Testing (Donot Consider This)")
    const ignoreReason = headerLabel ? shouldIgnoreColumnByName(headerLabel) : null;
    if (ignoreReason) {
      ignoredColumns.push({
        originalLabel: headerLabel,
        reason: ignoreReason,
        sourceColumnIndex: c,
      });
      continue;
    }

    // Check if column is completely empty across data rows
    const hasAnyData = dataRowsRaw.some((r) => {
      const val = r?.[c];
      return val !== null && val !== undefined && String(val).trim() !== '';
    });

    if (dataRowsRaw.length > 0 && !hasAnyData) {
      ignoredColumns.push({
        originalLabel: headerLabel || `(Empty Column ${c + 1})`,
        reason: 'Completely empty column with no data values',
        sourceColumnIndex: c,
      });
      continue;
    }

    // Column-only template with blank header and no data
    if (dataRowsRaw.length === 0 && !headerLabel) {
      ignoredColumns.push({
        originalLabel: `(Blank Column ${c + 1})`,
        reason: 'Blank header with no data',
        sourceColumnIndex: c,
      });
      continue;
    }

    rawActiveCols.push({
      sourceColumnIndex: c,
      originalLabel: headerLabel || `Unnamed Column ${c + 1}`,
      groupHeading,
    });
  }

  // Detect duplicate labels to create clean displayLabels while preserving originalLabel
  const labelCounts = new Map<string, number>();
  for (const col of rawActiveCols) {
    const key = col.originalLabel.toLowerCase();
    labelCounts.set(key, (labelCounts.get(key) || 0) + 1);
  }

  const labelSeen = new Map<string, number>();
  const usedIds = new Set<string>();
  const columns: ParsedColumnRaw[] = rawActiveCols.map((col) => {
    const key = col.originalLabel.toLowerCase();
    const total = labelCounts.get(key) || 1;
    const occurrence = (labelSeen.get(key) || 0) + 1;
    labelSeen.set(key, occurrence);

    let displayLabel = col.originalLabel;
    if (total > 1) {
      displayLabel = col.groupHeading
        ? `${col.originalLabel} (${col.groupHeading})`
        : `${col.originalLabel} (${occurrence})`;
    }
    if (displayLabel.length > 90) {
      displayLabel = `${displayLabel.slice(0, 87)}...`;
    }

    const fieldId = generateUniqueFieldId(col.originalLabel, col.groupHeading, usedIds, col.sourceColumnIndex);
    return {
      fieldId,
      originalLabel: col.originalLabel,
      displayLabel,
      groupHeading: col.groupHeading,
      sourceColumnIndex: col.sourceColumnIndex,
    };
  });

  // Map data rows using unique fieldId
  const rows: Record<string, unknown>[] = dataRowsRaw.map((rawRow) => {
    const record: Record<string, unknown> = {};
    for (const col of columns) {
      let val = rawRow[col.sourceColumnIndex];
      if (val === undefined) val = null;
      if (typeof val === 'string') {
        val = val.trim();
        if (val === '') val = null;
      }
      if (val instanceof Date) {
        val = normalizeDateValue(val);
      }
      record[col.fieldId] = val;
    }
    return record;
  });

  return {
    columns,
    ignoredColumns,
    rows,
    headerRowIndices,
    totalRawRows: dataRowsRaw.length,
    totalRawColumns: maxCols,
    fileFormat,
  };
}

export function parseUploadedFile(buffer: Buffer, originalFileName: string): ParsedDatasetResult {
  const lower = originalFileName.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = buffer.toString('utf-8').trim();
    const parsed = JSON.parse(text);
    const arr: Record<string, unknown>[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.data)
        ? parsed.data
        : Array.isArray(parsed?.records)
          ? parsed.records
          : [parsed];

    if (arr.length === 0) {
      return {
        columns: [],
        ignoredColumns: [],
        rows: [],
        headerRowIndices: [],
        totalRawRows: 0,
        totalRawColumns: 0,
        fileFormat: 'json',
      };
    }

    // Collect ordered union of keys
    const keySet = new Set<string>();
    for (const item of arr) {
      if (item && typeof item === 'object') {
        for (const k of Object.keys(item)) keySet.add(k);
      }
    }
    const headers = Array.from(keySet);
    const matrix: unknown[][] = [
      headers,
      ...arr.map((item) => headers.map((h) => (item && typeof item === 'object' ? (item as Record<string, unknown>)[h] ?? null : null))),
    ];
    return buildColumnsAndRowsFromMatrix(matrix, [], 'json');
  }

  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf-8').replace(/^\uFEFF/, '');
    const records: unknown[][] = csvParse(text, {
      relax_column_count: true,
      skip_empty_lines: false,
      trim: false,
    });
    return buildColumnsAndRowsFromMatrix(records, [], 'csv');
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const workbook = XLSX.read(buffer, {
      type: 'buffer',
      cellDates: true,
      cellNF: false,
      cellText: false,
    });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error('Spreadsheet contains no sheets.');
    }
    const sheet = workbook.Sheets[sheetName];
    const matrix: unknown[][] = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: null,
      raw: true,
      blankrows: false,
    });
    const merges = (sheet['!merges'] || []) as Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>;
    return buildColumnsAndRowsFromMatrix(matrix, merges, lower.endsWith('.xls') ? 'xls' : 'xlsx');
  }

  throw new Error('Unsupported file format. Please upload CSV, XLSX, XLS, or JSON.');
}

export function parseColumnListText(rawText: string): ParsedDatasetResult {
  const lines = rawText
    .split(/[\r\n,;]+/)
    .map((s) => cleanHeaderText(s))
    .filter((s) => s.length > 0);

  if (lines.length === 0) {
    throw new Error('No valid column names found.');
  }

  return buildColumnsAndRowsFromMatrix([lines], [], 'template');
}
