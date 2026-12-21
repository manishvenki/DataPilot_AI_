import crypto from 'crypto';
import { z } from 'zod';
import { IColumnDefinition } from '../models/DatasetSchema.js';
import { GenerationJob } from '../models/GenerationJob.js';
import { geminiGenerateSyntheticBatch } from './ai/geminiService.js';
import { isNullLike, parseNumericValue } from './schemaService.js';

export interface ValidatedGeneratedRecord {
  tempId: string;
  data: Record<string, unknown>;
  validationStatus: 'valid' | 'invalid';
  validationErrors: string[];
}

export interface GenerationConfigOptions {
  count: number;
  mode?: 'realistic' | 'diverse' | 'stress_test' | 'balanced';
  dateRange?: { start?: string; end?: string };
  missingValuePolicy?: 'none' | 'low' | 'realistic';
  categoryDistribution?: Record<string, string[]>;
  numericRanges?: Record<string, { min: number; max: number }>;
  batchSize?: number;
}

// Track active cancellation signals in memory
const cancelledJobs = new Set<string>();

export function requestJobCancellation(jobId: string): void {
  cancelledJobs.add(jobId);
}

/**
 * Dynamically builds a Zod validator for any arbitrary column schema.
 */
export function buildRecordZodSchema(columns: IColumnDefinition[]) {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const col of columns) {
    let fieldValidator: z.ZodTypeAny;
    switch (col.dataType) {
      case 'number':
      case 'currency':
        fieldValidator = z.preprocess(
          (v) => (isNullLike(v) ? null : parseNumericValue(v) ?? v),
          z.number({ invalid_type_error: `${col.displayLabel} must be a valid number` }).nullable()
        );
        break;
      case 'email':
        fieldValidator = z.preprocess(
          (v) => (isNullLike(v) ? null : String(v).trim()),
          z
            .string()
            .email(`${col.displayLabel} must be a valid email address`)
            .nullable()
        );
        break;
      case 'phone':
        fieldValidator = z.preprocess(
          (v) => (isNullLike(v) ? null : String(v).trim()),
          z
            .string()
            .refine(
              (s) => {
                const digits = s.replace(/\D/g, '');
                return digits.length >= 7 && digits.length <= 15;
              },
              { message: `${col.displayLabel} must contain 7-15 digits` }
            )
            .nullable()
        );
        break;
      case 'date':
      case 'datetime':
        fieldValidator = z.preprocess(
          (v) => (isNullLike(v) ? null : String(v).trim()),
          z
            .string()
            .refine((s) => !isNaN(new Date(s).getTime()) || /^\d{4}-\d{2}-\d{2}/.test(s), {
              message: `${col.displayLabel} must be a valid date`,
            })
            .nullable()
        );
        break;
      default:
        fieldValidator = z.preprocess(
          (v) => (isNullLike(v) ? null : String(v).trim()),
          z.string().nullable()
        );
    }

    if (col.required) {
      fieldValidator = fieldValidator.refine((val) => val !== null && val !== '', {
        message: `${col.displayLabel} is required`,
      });
    }

    shape[col.fieldId] = fieldValidator;
  }

  return z.object(shape);
}

/**
 * Strips any extra keys and validates a single record against the exact column schema.
 */
export function validateRecordAgainstSchema(
  columns: IColumnDefinition[],
  rawRecord: Record<string, unknown>,
  enforceRequired = false
): { sanitized: Record<string, unknown>; valid: boolean; errors: string[] } {
  // Preserve EXACT column keys & order, never silently adding extra columns
  const sanitized: Record<string, unknown> = {};
  for (const col of columns) {
    let val = rawRecord[col.fieldId];
    if (val === undefined) {
      // Fallback: check if model returned originalLabel instead of fieldId
      val = rawRecord[col.originalLabel];
    }
    if (val === undefined) val = null;
    if ((col.dataType === 'number' || col.dataType === 'currency') && !isNullLike(val)) {
      const num = parseNumericValue(val);
      val = num !== null ? num : val;
    }
    sanitized[col.fieldId] = val;
  }

  const adjustedCols = enforceRequired ? columns : columns.map((c) => ({ ...c, required: false }));
  const validator = buildRecordZodSchema(adjustedCols);
  const result = validator.safeParse(sanitized);

  if (result.success) {
    return { sanitized: result.data as Record<string, unknown>, valid: true, errors: [] };
  }

  return {
    sanitized,
    valid: false,
    errors: result.error.issues.map((i) => i.message),
  };
}

/**
 * High-fidelity deterministic synthetic generator used when retrying or complementing AI batches.
 * Always produces clearly fictional synthetic identifiers & contact info and maintains domain math.
 */
export function generateDeterministicSyntheticRows(
  columns: IColumnDefinition[],
  count: number,
  options: GenerationConfigOptions,
  startOffset = 0
): Array<Record<string, unknown>> {
  const firstNames = ['Aarav', 'Diya', 'Kabir', 'Ananya', 'Vivaan', 'Ishita', 'Arjun', 'Meera', 'Rohan', 'Neha', 'Siddharth', 'Kavya'];
  const lastNames = ['Desai', 'Mehta', 'Iyer', 'Kapoor', 'Nair', 'Kulkarni', 'Sharma', 'Rao', 'Verma', 'Bhatt'];
  const societies = ['Aurora Heights (Synthetic)', 'Emerald Park Residency', 'Crestview Towers', 'Horizon Enclave', 'Solstice Greens', 'Sterling Plaza'];
  const cities = ['Mumbai', 'Pune', 'Bengaluru', 'Hyderabad', 'Chennai', 'Thane'];
  const agreementTypes = ['Leave & License', 'Residential Lease', 'Commercial Lease', 'Renewal Agreement'];
  const visitTypes = ['Regular Visit', 'Extra Visit', 'Doorstep Biometric'];
  const partyTypes = ['Owner', 'Tenant', 'Authorized Representative'];
  const paymentTypes = ['UPI', 'NEFT', 'Bank Transfer', 'Online Portal'];
  const statuses = ['Registered', 'Submitted to SRO', 'In Progress', 'Approved', 'Pending Verification'];

  const startMs = options.dateRange?.start ? new Date(options.dateRange.start).getTime() : new Date('2025-06-01').getTime();
  const endMs = options.dateRange?.end ? new Date(options.dateRange.end).getTime() : new Date('2026-12-15').getTime();
  const spanMs = Math.max(86400000, endMs - startMs);

  const rows: Array<Record<string, unknown>> = [];

  for (let i = 0; i < count; i++) {
    const idx = startOffset + i + 1;
    const seedDate = new Date(startMs + ((idx * 17389) % spanMs));
    const isoDate = seedDate.toISOString().split('T')[0];
    const isoDateTime = `${isoDate} ${String(9 + (idx % 9)).padStart(2, '0')}:${String((idx * 7) % 60).padStart(2, '0')}:00`;
    const personName = `${firstNames[idx % firstNames.length]} ${lastNames[(idx * 3) % lastNames.length]}`;

    const stampDuty = 1500 + (idx % 8) * 500;
    const regFees = 1000;
    const dhc = 300;
    const conv = 750;
    const totalAmt = stampDuty + regFees + dhc + conv;
    const isPaid = idx % 4 !== 0;
    const collected = isPaid ? totalAmt : Math.round(totalAmt * 0.65);
    const pending = Math.max(0, totalAmt - collected);

    const rec: Record<string, unknown> = {};

    for (const col of columns) {
      const lower = col.originalLabel.toLowerCase();
      const allowed = options.categoryDistribution?.[col.fieldId] || col.allowedValues;
      const range = options.numericRanges?.[col.fieldId] || (col.min !== undefined && col.max !== undefined ? { min: col.min, max: col.max } : undefined);

      // Apply optional missing value policy for non-required fields
      if (
        !col.required &&
        ((options.missingValuePolicy === 'low' && idx % 17 === 0) ||
          (options.missingValuePolicy === 'realistic' && idx % 9 === 0))
      ) {
        rec[col.fieldId] = null;
        continue;
      }

      if (/^stamp\s*duty$/i.test(col.originalLabel)) {
        rec[col.fieldId] = stampDuty;
      } else if (/^registration\s*fees?$/i.test(col.originalLabel)) {
        rec[col.fieldId] = regFees;
      } else if (/total\s*stamp.*registration/i.test(col.originalLabel)) {
        rec[col.fieldId] = stampDuty + regFees;
      } else if (/^dhc$/i.test(col.originalLabel)) {
        rec[col.fieldId] = dhc;
      } else if (/convenience/i.test(col.originalLabel)) {
        rec[col.fieldId] = conv;
      } else if (/^total\s*amount$/i.test(col.originalLabel)) {
        rec[col.fieldId] = totalAmt;
      } else if (/amount\s*collected/i.test(col.originalLabel)) {
        rec[col.fieldId] = collected;
      } else if (/pending\s*amount/i.test(col.originalLabel)) {
        rec[col.fieldId] = pending;
      } else if (/owner\s*share/i.test(col.originalLabel)) {
        rec[col.fieldId] = Math.round(totalAmt * 0.5);
      } else if (/tenant\s*share/i.test(col.originalLabel)) {
        rec[col.fieldId] = totalAmt - Math.round(totalAmt * 0.5);
      } else if (/payment\s*status/i.test(col.originalLabel)) {
        rec[col.fieldId] = pending === 0 ? 'Paid' : 'Partial';
      } else if (col.dataType === 'email') {
        rec[col.fieldId] = `synthetic.user${idx}@synthetic.example`;
      } else if (col.dataType === 'phone') {
        rec[col.fieldId] = `+9190000${String(10000 + idx).slice(-5)}`;
      } else if (col.dataType === 'datetime') {
        rec[col.fieldId] = isoDateTime;
      } else if (col.dataType === 'date') {
        rec[col.fieldId] = isoDate;
      } else if (col.dataType === 'boolean') {
        rec[col.fieldId] = idx % 5 === 0 ? 'No' : 'Yes';
      } else if (col.dataType === 'identifier') {
        const prefix = col.originalLabel.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'ID';
        rec[col.fieldId] = `SYN-${prefix}-${String(100000 + idx)}`;
      } else if (col.dataType === 'currency' || col.dataType === 'number') {
        const min = range?.min ?? 100;
        const max = range?.max ?? 5000;
        const span = Math.max(1, max - min);
        rec[col.fieldId] = Math.round(min + ((idx * 379) % Math.max(1, Math.round(span))));
      } else if (allowed && allowed.length > 0) {
        rec[col.fieldId] = allowed[idx % allowed.length];
      } else if (/society/i.test(lower)) {
        rec[col.fieldId] = societies[idx % societies.length];
      } else if (/wing|flat/i.test(lower)) {
        rec[col.fieldId] = `${String.fromCharCode(65 + (idx % 6))}-${100 + (idx % 900)}`;
      } else if (/agreement\s*type/i.test(lower)) {
        rec[col.fieldId] = agreementTypes[idx % agreementTypes.length];
      } else if (/visit\s*type/i.test(lower)) {
        rec[col.fieldId] = visitTypes[idx % visitTypes.length];
      } else if (/party\s*type/i.test(lower)) {
        rec[col.fieldId] = partyTypes[idx % partyTypes.length];
      } else if (/payment\s*type/i.test(lower)) {
        rec[col.fieldId] = paymentTypes[idx % paymentTypes.length];
      } else if (/status/i.test(lower)) {
        rec[col.fieldId] = statuses[idx % statuses.length];
      } else if (/city/i.test(lower)) {
        rec[col.fieldId] = cities[idx % cities.length];
      } else if (/address/i.test(lower)) {
        rec[col.fieldId] = `Unit ${100 + idx}, Synthetic Avenue, ${cities[idx % cities.length]}`;
      } else if (/name/i.test(lower)) {
        rec[col.fieldId] = personName;
      } else {
        rec[col.fieldId] = `SYN-Sample-${col.originalLabel.slice(0, 12)}-${idx}`;
      }
    }

    rows.push(rec);
  }

  return rows;
}

/**
 * Executes batched synthetic data generation with Gemini structured JSON,
 * retry logic, deduplication, Zod validation, and cancellation support.
 */
export async function executeBatchedGeneration(
  jobId: string,
  columns: IColumnDefinition[],
  options: GenerationConfigOptions
): Promise<{
  records: ValidatedGeneratedRecord[];
  validCount: number;
  invalidCount: number;
  status: 'completed' | 'cancelled' | 'failed';
  aiProvider: string;
}> {
  const totalRequested = Math.min(500, Math.max(1, options.count));
  const batchSize = Math.min(25, Math.max(5, options.batchSize || 25));
  const totalBatches = Math.ceil(totalRequested / batchSize);

  await GenerationJob.findByIdAndUpdate(jobId, {
    status: 'running',
    totalBatches,
    batchSize,
    startedAt: new Date(),
  });

  const collected: ValidatedGeneratedRecord[] = [];
  const seenSignatures = new Set<string>();
  let aiProvider = 'gemini';

  for (let b = 0; b < totalBatches; b++) {
    const persistedJob = b > 0 ? await GenerationJob.findById(jobId).select('status').lean() : null;
    if (cancelledJobs.has(jobId) || persistedJob?.status === 'cancelled') {
      cancelledJobs.delete(jobId);
      await GenerationJob.findByIdAndUpdate(jobId, {
        status: 'cancelled',
        generatedCount: collected.length,
        generatedRecordsPreview: collected,
        completedAt: new Date(),
      });
      return {
        records: collected,
        validCount: collected.filter((r) => r.validationStatus === 'valid').length,
        invalidCount: collected.filter((r) => r.validationStatus === 'invalid').length,
        status: 'cancelled',
        aiProvider,
      };
    }

    const remaining = totalRequested - collected.length;
    const currentBatchCount = Math.min(batchSize, remaining);
    if (currentBatchCount <= 0) break;

    let batchRaw: Array<Record<string, unknown>> = [];
    let succeededWithAi = false;

    // Attempt Gemini structured JSON generation with 1 retry
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        batchRaw = await geminiGenerateSyntheticBatch(columns, currentBatchCount, {
          mode: options.mode,
          dateRange: options.dateRange,
          categoryHints: options.categoryDistribution,
          numericHints: options.numericRanges,
          missingValuePolicy: options.missingValuePolicy,
          batchIndex: b,
        });
        if (batchRaw.length > 0) {
          succeededWithAi = true;
          break;
        }
      } catch {
        // Retry once, then fall back cleanly
      }
    }

    if (!succeededWithAi || batchRaw.length < currentBatchCount) {
      const shortfall = currentBatchCount - batchRaw.length;
      if (shortfall > 0) {
        const supplemental = generateDeterministicSyntheticRows(
          columns,
          shortfall,
          options,
          collected.length + batchRaw.length
        );
        batchRaw = [...batchRaw, ...supplemental];
        if (!succeededWithAi) aiProvider = 'hybrid-schema-engine';
      }
    }

    for (const rawRow of batchRaw) {
      if (collected.length >= totalRequested) break;
      const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, rawRow, false);

      // Deduplicate generated rows
      const sig = columns.map((c) => String(sanitized[c.fieldId] ?? '').toLowerCase()).join('|');
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);

      collected.push({
        tempId: `syn_${crypto.randomBytes(4).toString('hex')}`,
        data: sanitized,
        validationStatus: valid ? 'valid' : 'invalid',
        validationErrors: errors,
      });
    }

    await GenerationJob.findByIdAndUpdate(jobId, {
      completedBatches: b + 1,
      generatedCount: collected.length,
      validCount: collected.filter((r) => r.validationStatus === 'valid').length,
      invalidCount: collected.filter((r) => r.validationStatus === 'invalid').length,
      aiProvider,
    });
  }

  // Top up if deduplication dropped any rows
  if (collected.length < totalRequested) {
    const extra = generateDeterministicSyntheticRows(
      columns,
      totalRequested - collected.length,
      options,
      collected.length + 500
    );
    for (const rawRow of extra) {
      const { sanitized, valid, errors } = validateRecordAgainstSchema(columns, rawRow, false);
      collected.push({
        tempId: `syn_${crypto.randomBytes(4).toString('hex')}`,
        data: sanitized,
        validationStatus: valid ? 'valid' : 'invalid',
        validationErrors: errors,
      });
    }
  }

  const validCount = collected.filter((r) => r.validationStatus === 'valid').length;
  const invalidCount = collected.length - validCount;

  await GenerationJob.findByIdAndUpdate(jobId, {
    status: 'completed',
    generatedCount: collected.length,
    validCount,
    invalidCount,
    generatedRecordsPreview: collected,
    aiProvider,
    completedAt: new Date(),
  });

  return {
    records: collected,
    validCount,
    invalidCount,
    status: 'completed',
    aiProvider,
  };
}

/**
 * Extracts safe, privacy-preserving schema patterns from an existing dataset
 * (strips all PII columns so real emails/phones/names/addresses are NEVER leaked to AI or copied).
 */
export function extractSafePatternsFromExistingRecords(
  columns: IColumnDefinition[],
  records: Array<{ data: Record<string, unknown> }>
): {
  categoryDistribution: Record<string, string[]>;
  numericRanges: Record<string, { min: number; max: number }>;
} {
  const categoryDistribution: Record<string, string[]> = {};
  const numericRanges: Record<string, { min: number; max: number }> = {};

  for (const col of columns) {
    // NEVER extract values from sensitive PII or identifier columns
    if (col.isSensitive || col.dataType === 'email' || col.dataType === 'phone' || col.dataType === 'identifier') {
      continue;
    }

    if (col.dataType === 'category' || col.dataType === 'boolean') {
      const counts = new Map<string, number>();
      for (const rec of records) {
        const v = rec.data?.[col.fieldId];
        if (!isNullLike(v)) {
          const s = String(v).trim();
          counts.set(s, (counts.get(s) || 0) + 1);
        }
      }
      const topVals = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([k]) => k);
      if (topVals.length > 0) {
        categoryDistribution[col.fieldId] = topVals;
      }
    }

    if (col.dataType === 'number' || col.dataType === 'currency') {
      const nums = records
        .map((r) => parseNumericValue(r.data?.[col.fieldId]))
        .filter((n): n is number => n !== null);
      if (nums.length > 0) {
        numericRanges[col.fieldId] = {
          min: Math.min(...nums),
          max: Math.max(...nums),
        };
      }
    }
  }

  return { categoryDistribution, numericRanges };
}
