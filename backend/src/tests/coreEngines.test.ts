import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseUploadedFile, parseColumnListText, cleanHeaderText } from '../services/parserService.js';
import { inferSchemaFromParsedData } from '../services/schemaService.js';
import { runDatasetScan, applyApprovedCorrectionsToRecords } from '../services/scannerService.js';
import { computeDashboardAnalytics } from '../services/analyticsService.js';
import { sanitizeSpreadsheetCell, exportRecordsToCsv } from '../services/exportService.js';
import { validateRecordAgainstSchema, extractSafePatternsFromExistingRecords } from '../services/generatorService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_DIR = path.resolve(__dirname, '../../../sample-data');

describe('MAYA Core Data Engines', () => {
  it('cleans HTML line breaks and whitespace in column headers', () => {
    expect(cleanHeaderText('Stamp Duty<br/>(INR)\n  ')).toBe('Stamp Duty (INR)');
    expect(cleanHeaderText('<b>Registration</b><br>Fees')).toBe('Registration Fees');
  });

  it('parses multi-row merged Excel headers, disambiguates duplicate columns, and ignores empty & Amil Testing columns', () => {
    const xlsxPath = path.join(SAMPLE_DIR, 'property_registration_assessment.xlsx');
    const buffer = fs.readFileSync(xlsxPath);
    const parsed = parseUploadedFile(buffer, 'property_registration_assessment.xlsx');

    expect(parsed.columns.length).toBe(60);
    expect(parsed.rows.length).toBe(62);
    expect(parsed.headerRowIndices).toEqual([0, 1]);

    // Explicitly ignored columns must be captured in ignoredColumns and NOT in active columns
    const ignoredLabels = parsed.ignoredColumns.map((i) => i.originalLabel.toLowerCase());
    expect(ignoredLabels.some((l) => l.includes('amil testing'))).toBe(true);
    expect(parsed.columns.some((c) => c.originalLabel.toLowerCase().includes('amil testing'))).toBe(false);

    // Duplicate column names (e.g. Name under Owner Details vs Tenant Details) get unique fieldIds & contextual displayLabels
    const nameCols = parsed.columns.filter((c) => c.originalLabel === 'Name');
    expect(nameCols.length).toBe(2);
    expect(nameCols[0].fieldId).not.toBe(nameCols[1].fieldId);
    expect(nameCols[0].groupHeading).toBe('Owner Details');
    expect(nameCols[1].groupHeading).toBe('Tenant Details');
  });

  it('infers column types and relationships for column-only templates', () => {
    const parsed = parseColumnListText(
      'Timestamp\nEmail Address\nAgreement Type\nStamp Duty\nRegistration Fees\nTotal Amount\nPayment Status'
    );
    const { schemaColumns, detectedRelationships } = inferSchemaFromParsedData(parsed.columns, parsed.rows);
    const byLabel = new Map(schemaColumns.map((c) => [c.originalLabel, c]));

    expect(byLabel.get('Timestamp')?.dataType).toBe('datetime');
    expect(byLabel.get('Email Address')?.dataType).toBe('email');
    expect(byLabel.get('Stamp Duty')?.dataType).toBe('currency');
    expect(byLabel.get('Total Amount')?.dataType).toBe('currency');
    expect(byLabel.get('Payment Status')?.dataType).toBe('category');
    expect(detectedRelationships.length).toBeGreaterThanOrEqual(2);
  });

  it('detects missing values, duplicate rows, invalid emails/phones, inconsistent categories, and payment mismatches', () => {
    const xlsxPath = path.join(SAMPLE_DIR, 'property_registration_assessment.xlsx');
    const parsed = parseUploadedFile(fs.readFileSync(xlsxPath), 'property_registration_assessment.xlsx');
    const { schemaColumns } = inferSchemaFromParsedData(parsed.columns, parsed.rows);

    const indexedRows = parsed.rows.map((data, rowIndex) => ({ rowIndex, data }));
    const scan = runDatasetScan(schemaColumns, indexedRows);

    expect(scan.totalRowsScanned).toBe(62);
    expect(scan.duplicateRowCount).toBe(2);
    expect(scan.totalMissingCells).toBeGreaterThan(0);

    const issueTypes = new Set(scan.issues.map((i) => i.issueType));
    expect(issueTypes.has('duplicate_rows')).toBe(true);
    expect(issueTypes.has('invalid_email')).toBe(true);
    expect(issueTypes.has('invalid_phone')).toBe(true);
    expect(issueTypes.has('inconsistent_category')).toBe(true);
    expect(issueTypes.has('payment_mismatch')).toBe(true);

    // Apply duplicate removal & payment recalculation without mutating source
    const approved = scan.issues.filter(
      (i) => i.correctionAction === 'remove_duplicate_rows' || i.correctionAction === 'recalculate_pending_amount'
    );
    const cleaned = applyApprovedCorrectionsToRecords(
      schemaColumns,
      indexedRows.map((r) => ({ ...r, recordSource: 'original', isSynthetic: false })),
      approved
    );
    expect(cleaned.length).toBe(60);
    expect(parsed.rows.length).toBe(62); // Original untouched!
  });

  it('computes real dynamic dashboard KPIs and widgets strictly from actual records', () => {
    const xlsxPath = path.join(SAMPLE_DIR, 'property_registration_assessment.xlsx');
    const parsed = parseUploadedFile(fs.readFileSync(xlsxPath), 'property_registration_assessment.xlsx');
    const { schemaColumns } = inferSchemaFromParsedData(parsed.columns, parsed.rows);

    const dashboard = computeDashboardAnalytics(
      schemaColumns,
      parsed.rows.map((data) => ({ data, recordSource: 'original' }))
    );

    expect(dashboard.kpis.totalRecords).toBe(62);
    expect(dashboard.kpis.totalColumns).toBe(60);
    expect(dashboard.kpis.duplicateRecords).toBe(2);
    expect(dashboard.widgets.length).toBeGreaterThanOrEqual(5);
    expect(dashboard.numericSummaries.length).toBeGreaterThan(0);
  });

  it('sanitizes malicious spreadsheet formulas and masks PII on export', () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe(`'=CMD("calc")`);
    expect(sanitizeSpreadsheetCell('+SUM(A1:A5)')).toBe(`'+SUM(A1:A5)`);
    expect(sanitizeSpreadsheetCell('-150.5')).toBe('-150.5');

    const parsed = parseColumnListText('Email Address,Total Amount,Notes');
    const { schemaColumns } = inferSchemaFromParsedData(parsed.columns, []);
    const csv = exportRecordsToCsv(
      schemaColumns,
      [{ email_address: 'alice@example.com', total_amount: 1200, notes: '=1+1' }],
      true
    );
    expect(csv).toContain('al***@example.com');
    expect(csv).toContain(`'=1+1`);
  });

  it('strips sensitive PII columns when extracting patterns for Workflow B generation and preserves exact columns', () => {
    const parsed = parseColumnListText('Email Address,Phone Number,Payment Status,Stamp Duty');
    const { schemaColumns } = inferSchemaFromParsedData(parsed.columns, []);
    const patterns = extractSafePatternsFromExistingRecords(schemaColumns, [
      {
        data: {
          email_address: 'real.person@private.com',
          phone_number: '+919999988888',
          payment_status: 'Paid',
          stamp_duty: 2500,
        },
      },
    ]);
    expect(patterns.categoryDistribution['email_address']).toBeUndefined();
    expect(patterns.categoryDistribution['phone_number']).toBeUndefined();
    expect(patterns.categoryDistribution['payment_status']).toEqual(['Paid']);

    // Validate extra columns are never silently added
    const validated = validateRecordAgainstSchema(schemaColumns, {
      email_address: 'syn@synthetic.example',
      phone_number: '+919000012345',
      payment_status: 'Paid',
      stamp_duty: 2500,
      unwanted_extra_col: 'should_be_removed',
    });
    expect(validated.valid).toBe(true);
    expect(Object.keys(validated.sanitized)).toEqual(schemaColumns.map((c) => c.fieldId));
  });
});
