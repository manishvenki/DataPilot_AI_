import { ColumnDataType, IColumnDefinition } from '../models/DatasetSchema.js';
import { ParsedColumnRaw } from './parserService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const PHONE_REGEX = /^[+]?[\d\s\-()]{7,18}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/;
const DMY_DATE_REGEX = /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/;
const BOOLEAN_VALUES = new Set(['true', 'false', 'yes', 'no', 'y', 'n', 'done', 'not done', '1', '0']);

const SENSITIVE_NAME_PATTERNS = [
  /email/i,
  /phone/i,
  /mobile/i,
  /\bnumber\b/i,
  /address/i,
  /aadhaar|aadhar/i,
  /\bpan\b/i,
  /account/i,
  /transaction\s*no/i,
  /password|secret|ssn/i,
];

export function isNullLike(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    const t = val.trim().toLowerCase();
    return t === '' || t === 'null' || t === 'undefined' || t === 'n/a' || t === 'na' || t === '-';
  }
  return false;
}

export function parseNumericValue(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[₹$€£,\s]/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

export function inferTypeFromColumnName(label: string): ColumnDataType {
  const lower = label.toLowerCase();

  if (/email|e-mail/.test(lower)) return 'email';
  if (/phone|mobile|contact\s*no|whatsapp|\bnumber\b/.test(lower) && !/flat|token|grn|prn|crn|transaction|wing/.test(lower)) {
    return 'phone';
  }
  if (/timestamp|created\s*at|updated\s*at/.test(lower)) return 'datetime';
  if (/date|registered\s*on|submitted.*on|completed\s*on|open\s*since/.test(lower)) return 'date';
  if (
    /amount|duty|fee|fees|charge|charges|price|cost|salary|revenue|budget|share|pending|collected|dhc|total\s*stamp|payment\s*value/.test(
      lower
    ) &&
    !/status|type|date|mode/.test(lower)
  ) {
    return 'currency';
  }
  if (/\btat\b|ageing|aging|\bcount\b|\bqty\b|quantity|\bage\b|\bscore\b|percent|\brate\b|\bdays\b|\bhours\b|duration/.test(lower)) {
    return 'number';
  }
  if (/bio\s*done|is_|has_|completed\?|verified|queried\s*by|active/.test(lower)) {
    return 'boolean';
  }
  if (/token\s*number|grn|prn|crn|transaction\s*no|invoice\s*id|\bid\b|code|ref/.test(lower)) {
    return 'identifier';
  }
  if (/status|type|city|slot|party|agreement|mode|category|stage|department|region|gender|tier/.test(lower)) {
    return 'category';
  }
  return 'string';
}

export function inferSchemaFromParsedData(
  columns: ParsedColumnRaw[],
  rows: Record<string, unknown>[]
): {
  schemaColumns: IColumnDefinition[];
  detectedRelationships: Array<{ sourceField: string; targetField: string; relationship: string }>;
} {
  const totalRows = rows.length;

  const schemaColumns: IColumnDefinition[] = columns.map((col) => {
    const rawValues = rows.map((r) => r[col.fieldId]);
    const nonEmptyValues = rawValues.filter((v) => !isNullLike(v));
    const missingCount = totalRows - nonEmptyValues.length;
    const strValues = nonEmptyValues.map((v) => String(v).trim());
    const uniqueSet = new Set(strValues);
    const sampleValues = Array.from(uniqueSet).slice(0, 6);

    const nameHint = inferTypeFromColumnName(col.originalLabel);
    let dataType: ColumnDataType = nameHint;

    if (nonEmptyValues.length > 0) {
      const sample = strValues.slice(0, 300);
      const n = sample.length;

      const emailMatches = sample.filter((s) => EMAIL_REGEX.test(s)).length;
      const dateTimeMatches = sample.filter((s) => ISO_DATETIME_REGEX.test(s)).length;
      const dateMatches = sample.filter((s) => ISO_DATE_REGEX.test(s) || DMY_DATE_REGEX.test(s)).length;
      const boolMatches = sample.filter((s) => BOOLEAN_VALUES.has(s.toLowerCase())).length;
      const numericVals = sample.map((s) => parseNumericValue(s)).filter((x): x is number => x !== null);
      const currencySymbolMatches = sample.filter((s) => /[₹$€£]/.test(s)).length;
      const phoneMatches = sample.filter((s) => PHONE_REGEX.test(s) && s.replace(/\D/g, '').length >= 7 && s.replace(/\D/g, '').length <= 15).length;

      if (emailMatches / n >= 0.7 || (nameHint === 'email' && emailMatches > 0)) {
        dataType = 'email';
      } else if (nameHint === 'phone' && phoneMatches / n >= 0.5) {
        dataType = 'phone';
      } else if (dateTimeMatches / n >= 0.7 || (nameHint === 'datetime' && (dateTimeMatches + dateMatches) / n >= 0.6)) {
        dataType = 'datetime';
      } else if (dateMatches / n >= 0.7 || (nameHint === 'date' && dateMatches / n >= 0.5)) {
        dataType = 'date';
      } else if (boolMatches / n >= 0.85 && uniqueSet.size <= 4) {
        dataType = 'boolean';
      } else if (numericVals.length / n >= 0.8 && nameHint !== 'phone' && nameHint !== 'identifier') {
        if (nameHint === 'currency' || currencySymbolMatches / n >= 0.2) {
          dataType = 'currency';
        } else {
          dataType = 'number';
        }
      } else if (nameHint === 'identifier' || (uniqueSet.size / Math.max(nonEmptyValues.length, 1) >= 0.92 && /id|no|token|grn|prn|crn|ref|code/i.test(col.originalLabel))) {
        dataType = 'identifier';
      } else if (
        uniqueSet.size <= Math.max(15, Math.floor(nonEmptyValues.length * 0.2)) &&
        uniqueSet.size >= 1 &&
        sample.every((s) => s.length <= 60)
      ) {
        dataType = 'category';
      } else {
        dataType = nameHint === 'category' || nameHint === 'string' ? nameHint : 'string';
      }
    }

    let min: number | undefined;
    let max: number | undefined;
    if (dataType === 'number' || dataType === 'currency') {
      const nums = nonEmptyValues.map((v) => parseNumericValue(v)).filter((x): x is number => x !== null);
      if (nums.length > 0) {
        min = Math.min(...nums);
        max = Math.max(...nums);
      }
    }

    const allowedValues =
      dataType === 'category' || dataType === 'boolean'
        ? Array.from(uniqueSet).slice(0, 30)
        : undefined;

    const isSensitive =
      dataType === 'email' ||
      dataType === 'phone' ||
      SENSITIVE_NAME_PATTERNS.some((rx) => rx.test(col.originalLabel));

    const required =
      totalRows > 0
        ? missingCount === 0
        : /name|email|type|status|date|timestamp|amount|id|token/i.test(col.originalLabel);

    return {
      fieldId: col.fieldId,
      originalLabel: col.originalLabel,
      displayLabel: col.displayLabel,
      groupHeading: col.groupHeading,
      sourceColumnIndex: col.sourceColumnIndex,
      dataType,
      required,
      nullable: !required,
      uniqueValuesCount: uniqueSet.size,
      missingCount,
      sampleValues,
      allowedValues,
      isSensitive,
      min,
      max,
      relationships: [],
    };
  });

  // Detect semantic relationships between columns
  const detectedRelationships: Array<{ sourceField: string; targetField: string; relationship: string }> = [];
  const findCol = (pattern: RegExp) => schemaColumns.find((c) => pattern.test(c.originalLabel));

  const stampDuty = findCol(/^stamp\s*duty$/i);
  const regFees = findCol(/^registration\s*fees?$/i);
  const totalStampReg = findCol(/total\s*stamp.*registration/i);
  const totalAmount = findCol(/^total\s*amount$/i);
  const amountCollected = findCol(/amount\s*collected/i);
  const pendingAmount = findCol(/pending\s*amount/i);
  const ownerShare = findCol(/owner\s*share/i);
  const tenantShare = findCol(/tenant\s*share/i);
  const paymentStatus = findCol(/payment\s*status/i);
  const regStatus = findCol(/^(registration\s*)?status$/i);
  const registeredOn = findCol(/registered\s*on/i);
  const submittedOn = findCol(/submitted\s*to\s*sro/i);
  const appointmentDate = findCol(/appointment\s*date/i);
  const approvalDate = findCol(/approval\s*date/i);

  const addRel = (a: IColumnDefinition | undefined, b: IColumnDefinition | undefined, rel: string) => {
    if (a && b && a.fieldId !== b.fieldId) {
      detectedRelationships.push({ sourceField: a.fieldId, targetField: b.fieldId, relationship: rel });
      a.relationships = Array.from(new Set([...(a.relationships || []), `${rel} -> ${b.displayLabel}`]));
    }
  };

  addRel(stampDuty, totalStampReg, 'sum_component');
  addRel(regFees, totalStampReg, 'sum_component');
  addRel(stampDuty, totalAmount, 'sum_component');
  addRel(regFees, totalAmount, 'sum_component');
  addRel(totalAmount, pendingAmount, 'balance_total');
  addRel(amountCollected, pendingAmount, 'balance_paid');
  addRel(ownerShare, tenantShare, 'split_share');
  addRel(pendingAmount, paymentStatus, 'determines_status');
  addRel(registeredOn, regStatus, 'completion_date');
  addRel(submittedOn, registeredOn, 'chronological_before');
  addRel(appointmentDate, approvalDate, 'chronological_before');

  return { schemaColumns, detectedRelationships };
}
