import crypto from 'crypto';
import { IColumnDefinition } from '../models/DatasetSchema.js';
import { IScanIssue } from '../models/ScanReport.js';
import { isNullLike, parseNumericValue } from './schemaService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const PHONE_REGEX = /^[+]?[\d\s\-()]{7,18}$/;

export interface ScanAnalysisResult {
  totalRowsScanned: number;
  totalColumnsScanned: number;
  totalMissingCells: number;
  duplicateRowCount: number;
  validRowCount: number;
  completenessPercent: number;
  qualityScore: number;
  issues: IScanIssue[];
  summary: string;
}

function makeIssueId(): string {
  return `iss_${crypto.randomBytes(5).toString('hex')}`;
}

export function runDatasetScan(
  columns: IColumnDefinition[],
  records: Array<{ rowIndex: number; data: Record<string, unknown> }>
): ScanAnalysisResult {
  const totalRows = records.length;
  const totalCols = columns.length;
  const issues: IScanIssue[] = [];
  const rowsWithIssues = new Set<number>();

  let totalMissingCells = 0;

  // 1. Per-column checks: missing, null strings, emails, phones, dates, numerics, outliers, inconsistent categories, duplicate IDs
  for (const col of columns) {
    const missingRows: number[] = [];
    const nullStringRows: number[] = [];
    const nullStringExamples: string[] = [];
    const invalidEmailRows: number[] = [];
    const invalidEmailExamples: string[] = [];
    const invalidPhoneRows: number[] = [];
    const invalidPhoneExamples: string[] = [];
    const invalidDateRows: number[] = [];
    const invalidDateExamples: string[] = [];
    const unexpectedNumericRows: number[] = [];
    const unexpectedNumericExamples: string[] = [];
    const numericPairs: Array<{ rowIndex: number; val: number }> = [];
    const valueCounts = new Map<string, number>();
    const lowerToVariants = new Map<string, Set<string>>();
    const idSeen = new Map<string, number[]>();

    for (const rec of records) {
      const raw = rec.data?.[col.fieldId];
      if (raw === null || raw === undefined || raw === '') {
        missingRows.push(rec.rowIndex);
        totalMissingCells++;
        continue;
      }

      const str = String(raw).trim();
      if (['null', 'undefined', 'n/a', 'na', '-', 'none'].includes(str.toLowerCase())) {
        nullStringRows.push(rec.rowIndex);
        if (nullStringExamples.length < 5) nullStringExamples.push(str);
        totalMissingCells++;
        continue;
      }

      if (col.dataType === 'email') {
        if (!EMAIL_REGEX.test(str)) {
          invalidEmailRows.push(rec.rowIndex);
          if (invalidEmailExamples.length < 5) invalidEmailExamples.push(str);
          rowsWithIssues.add(rec.rowIndex);
        }
      }

      if (col.dataType === 'phone') {
        const digits = str.replace(/\D/g, '');
        if (!PHONE_REGEX.test(str) || digits.length < 7 || digits.length > 15) {
          invalidPhoneRows.push(rec.rowIndex);
          if (invalidPhoneExamples.length < 5) invalidPhoneExamples.push(str);
          rowsWithIssues.add(rec.rowIndex);
        }
      }

      if (col.dataType === 'date' || col.dataType === 'datetime') {
        const parsed = new Date(str);
        const valid =
          !isNaN(parsed.getTime()) ||
          /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(str);
        if (!valid) {
          invalidDateRows.push(rec.rowIndex);
          if (invalidDateExamples.length < 5) invalidDateExamples.push(str);
          rowsWithIssues.add(rec.rowIndex);
        }
      }

      if (col.dataType === 'number' || col.dataType === 'currency') {
        const num = parseNumericValue(raw);
        if (num === null) {
          unexpectedNumericRows.push(rec.rowIndex);
          if (unexpectedNumericExamples.length < 5) unexpectedNumericExamples.push(str);
          rowsWithIssues.add(rec.rowIndex);
        } else {
          numericPairs.push({ rowIndex: rec.rowIndex, val: num });
        }
      }

      if (col.dataType === 'category' || col.dataType === 'boolean') {
        const normalizedKey = str.toLowerCase().replace(/\s+/g, ' ');
        valueCounts.set(str, (valueCounts.get(str) || 0) + 1);
        if (!lowerToVariants.has(normalizedKey)) lowerToVariants.set(normalizedKey, new Set());
        lowerToVariants.get(normalizedKey)!.add(str);
      }

      if (col.dataType === 'identifier') {
        const key = str.toLowerCase();
        if (!idSeen.has(key)) idSeen.set(key, []);
        idSeen.get(key)!.push(rec.rowIndex);
      }
    }

    if (missingRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'missing_values',
        severity: missingRows.length / Math.max(totalRows, 1) > 0.3 ? 'high' : 'medium',
        affectedRowCount: missingRows.length,
        affectedRowIndices: missingRows.slice(0, 100),
        exampleValues: ['(empty)'],
        description: `${missingRows.length} row(s) have blank/missing values in "${col.displayLabel}".`,
        recommendedCorrection:
          col.dataType === 'number' || col.dataType === 'currency'
            ? 'Impute missing numeric values with 0 or median value.'
            : col.dataType === 'category'
              ? 'Standardize empty cells to "Unspecified" or verify source records.'
              : 'Review and populate missing values or mark column optional.',
        correctionAction:
          col.dataType === 'number' || col.dataType === 'currency'
            ? 'fill_zero'
            : col.dataType === 'category'
              ? 'fill_unspecified'
              : 'flag_only',
      });
    }

    if (nullStringRows.length > 0) {
      nullStringRows.forEach((idx) => rowsWithIssues.add(idx));
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'null_values',
        severity: 'low',
        affectedRowCount: nullStringRows.length,
        affectedRowIndices: nullStringRows.slice(0, 100),
        exampleValues: nullStringExamples,
        description: `${nullStringRows.length} row(s) contain placeholder null tokens (e.g. N/A, -, null) in "${col.displayLabel}".`,
        recommendedCorrection: 'Normalize placeholder tokens to proper null values.',
        correctionAction: 'normalize_nulls',
      });
    }

    if (invalidEmailRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'invalid_email',
        severity: 'high',
        affectedRowCount: invalidEmailRows.length,
        affectedRowIndices: invalidEmailRows.slice(0, 100),
        exampleValues: invalidEmailExamples,
        description: `${invalidEmailRows.length} invalid email address format(s) detected in "${col.displayLabel}".`,
        recommendedCorrection: 'Trim whitespace, fix domain formatting, or clear invalid entries for review.',
        correctionAction: 'trim_and_lowercase',
      });
    }

    if (invalidPhoneRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'invalid_phone',
        severity: 'medium',
        affectedRowCount: invalidPhoneRows.length,
        affectedRowIndices: invalidPhoneRows.slice(0, 100),
        exampleValues: invalidPhoneExamples,
        description: `${invalidPhoneRows.length} invalid phone number(s) detected in "${col.displayLabel}".`,
        recommendedCorrection: 'Strip non-numeric artifacts and standardize phone digit length.',
        correctionAction: 'clean_phone',
      });
    }

    if (invalidDateRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'invalid_date',
        severity: 'high',
        affectedRowCount: invalidDateRows.length,
        affectedRowIndices: invalidDateRows.slice(0, 100),
        exampleValues: invalidDateExamples,
        description: `${invalidDateRows.length} unparseable date value(s) detected in "${col.displayLabel}".`,
        recommendedCorrection: 'Convert dates to ISO YYYY-MM-DD format and verify malformed entries.',
        correctionAction: 'normalize_dates',
      });
    }

    if (unexpectedNumericRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'unexpected_numeric',
        severity: 'high',
        affectedRowCount: unexpectedNumericRows.length,
        affectedRowIndices: unexpectedNumericRows.slice(0, 100),
        exampleValues: unexpectedNumericExamples,
        description: `${unexpectedNumericRows.length} non-numeric value(s) found in numeric column "${col.displayLabel}".`,
        recommendedCorrection: 'Strip currency symbols/text or replace invalid entries with null.',
        correctionAction: 'coerce_numeric',
      });
    }

    // Outliers (IQR method when >= 10 numeric values)
    if (numericPairs.length >= 10) {
      const sorted = [...numericPairs].map((p) => p.val).sort((a, b) => a - b);
      const q1 = sorted[Math.floor(sorted.length * 0.25)];
      const q3 = sorted[Math.floor(sorted.length * 0.75)];
      const iqr = q3 - q1;
      if (iqr > 0) {
        const lowerBound = q1 - 2.5 * iqr;
        const upperBound = q3 + 2.5 * iqr;
        const outliers = numericPairs.filter((p) => p.val < lowerBound || p.val > upperBound);
        if (outliers.length > 0) {
          issues.push({
            issueId: makeIssueId(),
            columnFieldId: col.fieldId,
            columnLabel: col.displayLabel,
            issueType: 'numeric_outlier',
            severity: 'low',
            affectedRowCount: outliers.length,
            affectedRowIndices: outliers.slice(0, 100).map((o) => o.rowIndex),
            exampleValues: outliers.slice(0, 5).map((o) => String(o.val)),
            description: `${outliers.length} extreme numeric outlier(s) detected in "${col.displayLabel}" (expected range ${Math.round(lowerBound)} to ${Math.round(upperBound)}).`,
            recommendedCorrection: 'Verify outlier records against source documentation before adjusting.',
            correctionAction: 'flag_only',
          });
        }
      }
    }

    // Inconsistent categorical casing/spacing
    const inconsistentVariants: string[] = [];
    for (const variants of lowerToVariants.values()) {
      if (variants.size > 1) {
        inconsistentVariants.push(Array.from(variants).join(' / '));
      }
    }
    if (inconsistentVariants.length > 0) {
      const affectedIndices = records
        .filter((r) => {
          const val = r.data?.[col.fieldId];
          if (isNullLike(val)) return false;
          const key = String(val).trim().toLowerCase().replace(/\s+/g, ' ');
          return (lowerToVariants.get(key)?.size || 0) > 1;
        })
        .map((r) => r.rowIndex);
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: col.fieldId,
        columnLabel: col.displayLabel,
        issueType: 'inconsistent_category',
        severity: 'medium',
        affectedRowCount: affectedIndices.length,
        affectedRowIndices: affectedIndices.slice(0, 100),
        exampleValues: inconsistentVariants.slice(0, 5),
        description: `Inconsistent casing or formatting detected in "${col.displayLabel}" (${inconsistentVariants.length} conflicting group(s)).`,
        recommendedCorrection: 'Standardize category labels to consistent Title Case.',
        correctionAction: 'standardize_category',
      });
    }

    // Duplicate identifiers
    if (col.dataType === 'identifier') {
      const dupIndices: number[] = [];
      const dupExamples: string[] = [];
      for (const [idVal, indices] of idSeen.entries()) {
        if (indices.length > 1) {
          dupIndices.push(...indices.slice(1));
          if (dupExamples.length < 5) dupExamples.push(`${idVal} (${indices.length}x)`);
        }
      }
      if (dupIndices.length > 0) {
        dupIndices.forEach((idx) => rowsWithIssues.add(idx));
        issues.push({
          issueId: makeIssueId(),
          columnFieldId: col.fieldId,
          columnLabel: col.displayLabel,
          issueType: 'duplicate_identifiers',
          severity: 'high',
          affectedRowCount: dupIndices.length,
          affectedRowIndices: dupIndices.slice(0, 100),
          exampleValues: dupExamples,
          description: `${dupIndices.length} duplicate identifier value(s) detected in "${col.displayLabel}".`,
          recommendedCorrection: 'Inspect duplicate identifier rows and deduplicate or reassign unique references.',
          correctionAction: 'flag_only',
        });
      }
    }
  }

  // 2. Duplicate full rows
  const rowSignatures = new Map<string, number[]>();
  for (const rec of records) {
    const sig = columns
      .map((c) => {
        const v = rec.data?.[c.fieldId];
        return isNullLike(v) ? '' : String(v).trim().toLowerCase();
      })
      .join('||');
    if (!rowSignatures.has(sig)) rowSignatures.set(sig, []);
    rowSignatures.get(sig)!.push(rec.rowIndex);
  }

  const duplicateRowIndices: number[] = [];
  for (const indices of rowSignatures.values()) {
    if (indices.length > 1) {
      duplicateRowIndices.push(...indices.slice(1));
    }
  }

  if (duplicateRowIndices.length > 0) {
    duplicateRowIndices.forEach((idx) => rowsWithIssues.add(idx));
    issues.push({
      issueId: makeIssueId(),
      columnFieldId: '__all__',
      columnLabel: 'Entire Record',
      issueType: 'duplicate_rows',
      severity: 'critical',
      affectedRowCount: duplicateRowIndices.length,
      affectedRowIndices: duplicateRowIndices.slice(0, 100),
      exampleValues: duplicateRowIndices.slice(0, 5).map((r) => `Row #${r + 1}`),
      description: `${duplicateRowIndices.length} exact duplicate record(s) found across all columns.`,
      recommendedCorrection: 'Remove duplicate rows while retaining the earliest occurrence in a new dataset version.',
      correctionAction: 'remove_duplicate_rows',
    });
  }

  // 3. Payment calculation & cross-field consistency checks
  const findCol = (pattern: RegExp) => columns.find((c) => pattern.test(c.originalLabel));
  const totalAmountCol = findCol(/^total\s*amount$/i);
  const amountCollectedCol = findCol(/amount\s*collected/i);
  const pendingAmountCol = findCol(/pending\s*amount/i);
  const stampDutyCol = findCol(/^stamp\s*duty$/i);
  const regFeesCol = findCol(/^registration\s*fees?$/i);
  const totalStampRegCol = findCol(/total\s*stamp.*registration/i);
  const paymentStatusCol = findCol(/payment\s*status/i);
  const statusCol = findCol(/^(registration\s*)?status$/i);
  const registeredOnCol = findCol(/registered\s*on/i);

  if (totalAmountCol && amountCollectedCol && pendingAmountCol) {
    const mismatchRows: number[] = [];
    const examples: string[] = [];
    for (const rec of records) {
      const total = parseNumericValue(rec.data?.[totalAmountCol.fieldId]);
      const collected = parseNumericValue(rec.data?.[amountCollectedCol.fieldId]);
      const pending = parseNumericValue(rec.data?.[pendingAmountCol.fieldId]);
      if (total !== null && collected !== null && pending !== null) {
        const expectedPending = Math.max(0, total - collected);
        if (Math.abs(expectedPending - pending) > 1) {
          mismatchRows.push(rec.rowIndex);
          rowsWithIssues.add(rec.rowIndex);
          if (examples.length < 5) {
            examples.push(`Row #${rec.rowIndex + 1}: Total ${total} - Collected ${collected} != Pending ${pending}`);
          }
        }
      }
    }
    if (mismatchRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: pendingAmountCol.fieldId,
        columnLabel: pendingAmountCol.displayLabel,
        issueType: 'payment_mismatch',
        severity: 'high',
        affectedRowCount: mismatchRows.length,
        affectedRowIndices: mismatchRows.slice(0, 100),
        exampleValues: examples,
        description: `${mismatchRows.length} row(s) have Pending Amount that does not equal (Total Amount - Amount Collected).`,
        recommendedCorrection: 'Recalculate Pending Amount as max(0, Total Amount - Amount Collected).',
        correctionAction: 'recalculate_pending_amount',
      });
    }
  }

  if (stampDutyCol && regFeesCol && totalStampRegCol) {
    const mismatchRows: number[] = [];
    const examples: string[] = [];
    for (const rec of records) {
      const sd = parseNumericValue(rec.data?.[stampDutyCol.fieldId]);
      const rf = parseNumericValue(rec.data?.[regFeesCol.fieldId]);
      const tot = parseNumericValue(rec.data?.[totalStampRegCol.fieldId]);
      if (sd !== null && rf !== null && tot !== null && Math.abs(sd + rf - tot) > 1) {
        mismatchRows.push(rec.rowIndex);
        rowsWithIssues.add(rec.rowIndex);
        if (examples.length < 5) {
          examples.push(`Row #${rec.rowIndex + 1}: ${sd} + ${rf} != ${tot}`);
        }
      }
    }
    if (mismatchRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: totalStampRegCol.fieldId,
        columnLabel: totalStampRegCol.displayLabel,
        issueType: 'payment_mismatch',
        severity: 'medium',
        affectedRowCount: mismatchRows.length,
        affectedRowIndices: mismatchRows.slice(0, 100),
        exampleValues: examples,
        description: `${mismatchRows.length} row(s) have Total Stamp + Registration inconsistent with Stamp Duty + Registration Fees.`,
        recommendedCorrection: 'Recalculate Total Stamp + Registration from Stamp Duty and Registration Fees.',
        correctionAction: 'recalculate_stamp_reg_total',
      });
    }
  }

  // 4. Suspicious cross-field relationships
  if (paymentStatusCol && pendingAmountCol) {
    const suspiciousRows: number[] = [];
    const examples: string[] = [];
    for (const rec of records) {
      const ps = String(rec.data?.[paymentStatusCol.fieldId] || '').toLowerCase();
      const pending = parseNumericValue(rec.data?.[pendingAmountCol.fieldId]);
      if ((ps === 'paid' || ps === 'completed') && pending !== null && pending > 0) {
        suspiciousRows.push(rec.rowIndex);
        rowsWithIssues.add(rec.rowIndex);
        if (examples.length < 5) {
          examples.push(`Row #${rec.rowIndex + 1}: Status "${rec.data?.[paymentStatusCol.fieldId]}" with Pending ${pending}`);
        }
      }
    }
    if (suspiciousRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: paymentStatusCol.fieldId,
        columnLabel: paymentStatusCol.displayLabel,
        issueType: 'suspicious_relationship',
        severity: 'medium',
        affectedRowCount: suspiciousRows.length,
        affectedRowIndices: suspiciousRows.slice(0, 100),
        exampleValues: examples,
        description: `${suspiciousRows.length} row(s) are marked Paid/Completed while still carrying a positive Pending Amount.`,
        recommendedCorrection: 'Update Payment Status to "Partial" where Pending Amount > 0, or reconcile payment records.',
        correctionAction: 'reconcile_payment_status',
      });
    }
  }

  if (statusCol && registeredOnCol) {
    const suspiciousRows: number[] = [];
    const examples: string[] = [];
    for (const rec of records) {
      const st = String(rec.data?.[statusCol.fieldId] || '').toLowerCase();
      const regDate = rec.data?.[registeredOnCol.fieldId];
      if (st.includes('registered') && !st.includes('unregistered') && !st.includes('not') && isNullLike(regDate)) {
        suspiciousRows.push(rec.rowIndex);
        if (examples.length < 5) examples.push(`Row #${rec.rowIndex + 1}: Status "${rec.data?.[statusCol.fieldId]}" missing Registered On date`);
      }
    }
    if (suspiciousRows.length > 0) {
      issues.push({
        issueId: makeIssueId(),
        columnFieldId: registeredOnCol.fieldId,
        columnLabel: registeredOnCol.displayLabel,
        issueType: 'suspicious_relationship',
        severity: 'low',
        affectedRowCount: suspiciousRows.length,
        affectedRowIndices: suspiciousRows.slice(0, 100),
        exampleValues: examples,
        description: `${suspiciousRows.length} row(s) indicate Registered status without a Registered On date.`,
        recommendedCorrection: 'Verify registration completion dates with SRO records.',
        correctionAction: 'flag_only',
      });
    }
  }

  const totalCells = Math.max(totalRows * totalCols, 1);
  const completenessPercent = Number((((totalCells - totalMissingCells) / totalCells) * 100).toFixed(2));
  const validRowCount = Math.max(0, totalRows - rowsWithIssues.size);
  const issuePenalty = Math.min(40, issues.reduce((acc, i) => acc + (i.severity === 'critical' ? 12 : i.severity === 'high' ? 6 : i.severity === 'medium' ? 3 : 1), 0));
  const qualityScore = Math.max(0, Math.min(100, Math.round(completenessPercent * 0.65 + (validRowCount / Math.max(totalRows, 1)) * 35 - issuePenalty * 0.25)));

  const summary = `Scanned ${totalRows} records across ${totalCols} active columns. Data completeness is ${completenessPercent}%, with ${totalMissingCells} missing/null cells, ${duplicateRowIndices.length} duplicate rows, and ${issues.length} total quality findings.`;

  return {
    totalRowsScanned: totalRows,
    totalColumnsScanned: totalCols,
    totalMissingCells,
    duplicateRowCount: duplicateRowIndices.length,
    validRowCount,
    completenessPercent,
    qualityScore,
    issues,
    summary,
  };
}

export function applyApprovedCorrectionsToRecords(
  columns: IColumnDefinition[],
  records: Array<{ rowIndex: number; data: Record<string, unknown>; recordSource: 'original' | 'synthetic' | 'manual'; isSynthetic: boolean }>,
  approvedIssues: IScanIssue[]
): Array<{ data: Record<string, unknown>; recordSource: 'original' | 'synthetic' | 'manual'; isSynthetic: boolean }> {
  let working = records.map((r) => ({
    rowIndex: r.rowIndex,
    data: { ...r.data },
    recordSource: r.recordSource,
    isSynthetic: r.isSynthetic,
  }));

  const findCol = (pattern: RegExp) => columns.find((c) => pattern.test(c.originalLabel));

  for (const issue of approvedIssues) {
    const action = issue.correctionAction;
    if (!action || action === 'flag_only') continue;

    if (action === 'remove_duplicate_rows') {
      const seen = new Set<string>();
      working = working.filter((rec) => {
        const sig = columns
          .map((c) => {
            const v = rec.data?.[c.fieldId];
            return isNullLike(v) ? '' : String(v).trim().toLowerCase();
          })
          .join('||');
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
    } else if (action === 'normalize_nulls') {
      for (const rec of working) {
        const val = rec.data[issue.columnFieldId];
        if (typeof val === 'string' && ['null', 'undefined', 'n/a', 'na', '-', 'none'].includes(val.trim().toLowerCase())) {
          rec.data[issue.columnFieldId] = null;
        }
      }
    } else if (action === 'fill_zero') {
      for (const rec of working) {
        if (isNullLike(rec.data[issue.columnFieldId])) {
          rec.data[issue.columnFieldId] = 0;
        }
      }
    } else if (action === 'fill_unspecified') {
      for (const rec of working) {
        if (isNullLike(rec.data[issue.columnFieldId])) {
          rec.data[issue.columnFieldId] = 'Unspecified';
        }
      }
    } else if (action === 'trim_and_lowercase') {
      for (const rec of working) {
        const val = rec.data[issue.columnFieldId];
        if (typeof val === 'string') {
          rec.data[issue.columnFieldId] = val.trim().toLowerCase().replace(/\s+/g, '');
        }
      }
    } else if (action === 'clean_phone') {
      for (const rec of working) {
        const val = rec.data[issue.columnFieldId];
        if (typeof val === 'string') {
          rec.data[issue.columnFieldId] = val.replace(/[^\d+]/g, '');
        }
      }
    } else if (action === 'standardize_category') {
      for (const rec of working) {
        const val = rec.data[issue.columnFieldId];
        if (typeof val === 'string' && val.trim()) {
          rec.data[issue.columnFieldId] = val
            .trim()
            .replace(/\s+/g, ' ')
            .replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase());
        }
      }
    } else if (action === 'coerce_numeric') {
      for (const rec of working) {
        const val = rec.data[issue.columnFieldId];
        if (!isNullLike(val)) {
          const num = parseNumericValue(val);
          rec.data[issue.columnFieldId] = num;
        }
      }
    } else if (action === 'recalculate_pending_amount') {
      const totalCol = findCol(/^total\s*amount$/i);
      const collCol = findCol(/amount\s*collected/i);
      const pendCol = findCol(/pending\s*amount/i);
      if (totalCol && collCol && pendCol) {
        for (const rec of working) {
          const t = parseNumericValue(rec.data[totalCol.fieldId]);
          const c = parseNumericValue(rec.data[collCol.fieldId]);
          if (t !== null && c !== null) {
            rec.data[pendCol.fieldId] = Math.max(0, Number((t - c).toFixed(2)));
          }
        }
      }
    } else if (action === 'recalculate_stamp_reg_total') {
      const sdCol = findCol(/^stamp\s*duty$/i);
      const rfCol = findCol(/^registration\s*fees?$/i);
      const totCol = findCol(/total\s*stamp.*registration/i);
      if (sdCol && rfCol && totCol) {
        for (const rec of working) {
          const sd = parseNumericValue(rec.data[sdCol.fieldId]);
          const rf = parseNumericValue(rec.data[rfCol.fieldId]);
          if (sd !== null && rf !== null) {
            rec.data[totCol.fieldId] = Number((sd + rf).toFixed(2));
          }
        }
      }
    } else if (action === 'reconcile_payment_status') {
      const psCol = findCol(/payment\s*status/i);
      const pendCol = findCol(/pending\s*amount/i);
      if (psCol && pendCol) {
        for (const rec of working) {
          const ps = String(rec.data[psCol.fieldId] || '').toLowerCase();
          const pend = parseNumericValue(rec.data[pendCol.fieldId]);
          if ((ps === 'paid' || ps === 'completed') && pend !== null && pend > 0) {
            rec.data[psCol.fieldId] = 'Partial';
          }
        }
      }
    }
  }

  return working.map(({ data, recordSource, isSynthetic }) => ({ data, recordSource, isSynthetic }));
}
