import { IColumnDefinition } from '../models/DatasetSchema.js';
import { isNullLike, parseNumericValue } from './schemaService.js';

export interface DashboardKPIs {
  totalRecords: number;
  totalColumns: number;
  missingValues: number;
  duplicateRecords: number;
  completenessPercent: number;
  validRecords: number;
  originalRecords: number;
  syntheticRecords: number;
  manualRecords: number;
  lastUpdatedAt: string;
}

export interface DashboardWidget {
  id: string;
  title: string;
  subtitle: string;
  chartType: 'bar' | 'line' | 'pie' | 'donut' | 'area' | 'metric_summary';
  sourceColumns: string[];
  data: Array<Record<string, unknown>>;
  xKey?: string;
  yKeys?: string[];
  category?: 'distribution' | 'trend' | 'financial' | 'operations' | 'summary';
}

export interface DashboardFilterOptions {
  dateField?: string;
  startDate?: string;
  endDate?: string;
  filterField?: string;
  filterValue?: string;
  recordSource?: string;
}

export interface DashboardAnalyticsResult {
  kpis: DashboardKPIs;
  widgets: DashboardWidget[];
  availableDateFields: Array<{ fieldId: string; label: string }>;
  availableFilterFields: Array<{ fieldId: string; label: string; values: string[] }>;
  numericSummaries: Array<{
    fieldId: string;
    label: string;
    count: number;
    sum: number;
    avg: number;
    min: number;
    max: number;
  }>;
}

function parseDateSafe(val: unknown): Date | null {
  if (isNullLike(val)) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  const s = String(val).trim();
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    let year = parseInt(dmy[3], 10);
    if (year < 100) year += 2000;
    const month = parseInt(dmy[2], 10) - 1;
    const day = parseInt(dmy[1], 10);
    const dt = new Date(year, month, day);
    if (!isNaN(dt.getTime())) return dt;
  }
  return null;
}

export function computeDashboardAnalytics(
  columns: IColumnDefinition[],
  allRecords: Array<{
    data: Record<string, unknown>;
    recordSource: 'original' | 'synthetic' | 'manual';
    validationStatus?: string;
    updatedAt?: Date;
  }>,
  filters: DashboardFilterOptions = {},
  datasetUpdatedAt?: Date
): DashboardAnalyticsResult {
  // Apply filters
  let records = allRecords;

  if (filters.recordSource && filters.recordSource !== 'all') {
    records = records.filter((r) => r.recordSource === filters.recordSource);
  }

  if (filters.filterField && filters.filterValue && filters.filterValue !== 'all') {
    records = records.filter((r) => {
      const val = r.data?.[filters.filterField!];
      return !isNullLike(val) && String(val).trim().toLowerCase() === filters.filterValue!.toLowerCase();
    });
  }

  if (filters.dateField && (filters.startDate || filters.endDate)) {
    const start = filters.startDate ? new Date(filters.startDate) : null;
    const end = filters.endDate ? new Date(filters.endDate) : null;
    if (end) end.setHours(23, 59, 59, 999);
    records = records.filter((r) => {
      const dt = parseDateSafe(r.data?.[filters.dateField!]);
      if (!dt) return false;
      if (start && dt < start) return false;
      if (end && dt > end) return false;
      return true;
    });
  }

  // Compute exact KPIs from actual records
  const totalRecords = records.length;
  const totalColumns = columns.length;
  let missingValues = 0;
  let validRecords = 0;
  let originalRecords = 0;
  let syntheticRecords = 0;
  let manualRecords = 0;

  const seenSigs = new Set<string>();
  let duplicateRecords = 0;

  for (const rec of records) {
    if (rec.recordSource === 'synthetic') syntheticRecords++;
    else if (rec.recordSource === 'manual') manualRecords++;
    else originalRecords++;

    let rowMissing = 0;
    const parts: string[] = [];
    for (const col of columns) {
      const val = rec.data?.[col.fieldId];
      if (isNullLike(val)) {
        missingValues++;
        rowMissing++;
        parts.push('');
      } else {
        parts.push(String(val).trim().toLowerCase());
      }
    }
    const sig = parts.join('||');
    if (seenSigs.has(sig)) duplicateRecords++;
    else seenSigs.add(sig);

    if (rec.validationStatus !== 'invalid' && rowMissing < totalColumns) {
      validRecords++;
    }
  }

  const totalCells = Math.max(totalRecords * totalColumns, 1);
  const completenessPercent =
    totalRecords === 0 || totalColumns === 0
      ? 0
      : Number((((totalCells - missingValues) / totalCells) * 100).toFixed(1));

  const lastUpdatedAt = (datasetUpdatedAt || new Date()).toISOString();

  const kpis: DashboardKPIs = {
    totalRecords,
    totalColumns,
    missingValues,
    duplicateRecords,
    completenessPercent,
    validRecords,
    originalRecords,
    syntheticRecords,
    manualRecords,
    lastUpdatedAt,
  };

  // Available date & category filter fields
  const dateCols = columns.filter((c) => c.dataType === 'date' || c.dataType === 'datetime');
  const availableDateFields = dateCols.map((c) => ({ fieldId: c.fieldId, label: c.displayLabel }));

  const catCols = columns.filter((c) => c.dataType === 'category' || c.dataType === 'boolean');
  const availableFilterFields = catCols.slice(0, 12).map((c) => {
    const vals = new Set<string>();
    for (const rec of allRecords) {
      const v = rec.data?.[c.fieldId];
      if (!isNullLike(v)) vals.add(String(v).trim());
    }
    return {
      fieldId: c.fieldId,
      label: c.displayLabel,
      values: Array.from(vals).sort().slice(0, 40),
    };
  });

  // Compute numeric summaries for numeric/currency columns
  const numericCols = columns.filter((c) => c.dataType === 'number' || c.dataType === 'currency');
  const numericSummaries = numericCols
    .map((col) => {
      const nums = records
        .map((r) => parseNumericValue(r.data?.[col.fieldId]))
        .filter((v): v is number => v !== null);
      if (nums.length === 0) return null;
      const sum = nums.reduce((a, b) => a + b, 0);
      return {
        fieldId: col.fieldId,
        label: col.displayLabel,
        count: nums.length,
        sum: Number(sum.toFixed(2)),
        avg: Number((sum / nums.length).toFixed(2)),
        min: Number(Math.min(...nums).toFixed(2)),
        max: Number(Math.max(...nums).toFixed(2)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Build dynamic widgets strictly from columns with usable data
  const widgets: DashboardWidget[] = [];
  const usedCols = new Set<string>();

  const buildDistribution = (col: IColumnDefinition, limit = 10) => {
    const counts = new Map<string, number>();
    for (const rec of records) {
      const v = rec.data?.[col.fieldId];
      if (isNullLike(v)) continue;
      const key = String(v).trim();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const entries = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, value]) => ({ name, value }));
    return entries;
  };

  // Property-registration domain-aware priority widgets (only shown if columns actually exist with data!)
  const findCol = (rx: RegExp) => columns.find((c) => rx.test(c.originalLabel));

  const statusCol = findCol(/^(registration\s*)?status$/i);
  if (statusCol) {
    const dist = buildDistribution(statusCol, 8);
    if (dist.length > 0) {
      usedCols.add(statusCol.fieldId);
      widgets.push({
        id: `widget_${statusCol.fieldId}`,
        title: `${statusCol.displayLabel} Distribution`,
        subtitle: `Breakdown across ${dist.reduce((s, d) => s + d.value, 0)} records`,
        chartType: 'donut',
        sourceColumns: [statusCol.fieldId],
        data: dist,
        xKey: 'name',
        yKeys: ['value'],
        category: 'operations',
      });
    }
  }

  const paymentStatusCol = findCol(/payment\s*status/i);
  if (paymentStatusCol && !usedCols.has(paymentStatusCol.fieldId)) {
    const dist = buildDistribution(paymentStatusCol, 8);
    if (dist.length > 0) {
      usedCols.add(paymentStatusCol.fieldId);
      widgets.push({
        id: `widget_${paymentStatusCol.fieldId}`,
        title: `${paymentStatusCol.displayLabel} Breakdown`,
        subtitle: 'Distribution by payment completion state',
        chartType: 'pie',
        sourceColumns: [paymentStatusCol.fieldId],
        data: dist,
        xKey: 'name',
        yKeys: ['value'],
        category: 'financial',
      });
    }
  }

  const agreementCol = findCol(/agreement\s*type/i);
  if (agreementCol && !usedCols.has(agreementCol.fieldId)) {
    const dist = buildDistribution(agreementCol, 10);
    if (dist.length > 0) {
      usedCols.add(agreementCol.fieldId);
      widgets.push({
        id: `widget_${agreementCol.fieldId}`,
        title: `${agreementCol.displayLabel} Mix`,
        subtitle: 'Count of records by agreement classification',
        chartType: 'bar',
        sourceColumns: [agreementCol.fieldId],
        data: dist,
        xKey: 'name',
        yKeys: ['value'],
        category: 'distribution',
      });
    }
  }

  const societyCol = findCol(/society\s*name/i);
  if (societyCol && !usedCols.has(societyCol.fieldId)) {
    const dist = buildDistribution(societyCol, 10);
    if (dist.length > 0) {
      usedCols.add(societyCol.fieldId);
      widgets.push({
        id: `widget_${societyCol.fieldId}`,
        title: `Top Societies (${societyCol.displayLabel})`,
        subtitle: 'Volume distribution across leading societies',
        chartType: 'bar',
        sourceColumns: [societyCol.fieldId],
        data: dist,
        xKey: 'name',
        yKeys: ['value'],
        category: 'distribution',
      });
    }
  }

  // Biometric completion multi-series widget if bio columns exist
  const landlordBio = findCol(/landlord\s*bio/i);
  const tenantBio = findCol(/tenant\s*bio/i);
  const witnessBio = findCol(/witness\s*bio/i);
  const bioCols = [landlordBio, tenantBio, witnessBio].filter((c): c is IColumnDefinition => Boolean(c));
  if (bioCols.length >= 2) {
    const bioData = bioCols.map((c) => {
      let done = 0;
      let pending = 0;
      for (const rec of records) {
        const v = String(rec.data?.[c.fieldId] || '').toLowerCase().trim();
        if (!v) continue;
        if (['yes', 'done', 'true', 'completed', '1', 'y'].includes(v)) done++;
        else pending++;
      }
      return { name: c.displayLabel.replace(/\s*Done$/i, ''), Completed: done, Pending: pending };
    });
    if (bioData.some((d) => d.Completed + d.Pending > 0)) {
      bioCols.forEach((c) => usedCols.add(c.fieldId));
      widgets.push({
        id: 'widget_biometric_completion',
        title: 'Biometric Verification Progress',
        subtitle: 'Completed vs pending biometric capture across parties',
        chartType: 'bar',
        sourceColumns: bioCols.map((c) => c.fieldId),
        data: bioData,
        xKey: 'name',
        yKeys: ['Completed', 'Pending'],
        category: 'operations',
      });
    }
  }

  // Financial Comparison widget (Owner Share vs Tenant Share, or Stamp Duty / Registration / Total / Collected / Pending)
  const ownerShareCol = findCol(/owner\s*share/i);
  const tenantShareCol = findCol(/tenant\s*share/i);
  const stampDutyCol = findCol(/^stamp\s*duty$/i);
  const regFeesCol = findCol(/^registration\s*fees?$/i);
  const collectedCol = findCol(/amount\s*collected/i);
  const pendingCol = findCol(/pending\s*amount/i);

  const finCols = [stampDutyCol, regFeesCol, collectedCol, pendingCol, ownerShareCol, tenantShareCol].filter(
    (c): c is IColumnDefinition => Boolean(c)
  );
  if (finCols.length >= 2) {
    const finData = finCols
      .map((c) => {
        const sum = records.reduce((acc, r) => acc + (parseNumericValue(r.data?.[c.fieldId]) || 0), 0);
        return { name: c.displayLabel, Total: Math.round(sum) };
      })
      .filter((d) => d.Total > 0);
    if (finData.length >= 2) {
      widgets.push({
        id: 'widget_financial_breakdown',
        title: 'Financial Components Summary',
        subtitle: 'Aggregated totals across detected payment & fee columns',
        chartType: 'bar',
        sourceColumns: finCols.map((c) => c.fieldId),
        data: finData,
        xKey: 'name',
        yKeys: ['Total'],
        category: 'financial',
      });
    }
  }

  // Visit Type, Approval Status, PI Status
  const extraPriorityCols = [
    findCol(/visit\s*type/i),
    findCol(/approval\s*status/i),
    findCol(/pi\s*status/i),
    findCol(/appointment\s*city/i),
  ].filter((c): c is IColumnDefinition => Boolean(c && !usedCols.has(c.fieldId)));

  for (const col of extraPriorityCols) {
    if (widgets.length >= 9) break;
    const dist = buildDistribution(col, 8);
    if (dist.length > 0) {
      usedCols.add(col.fieldId);
      widgets.push({
        id: `widget_${col.fieldId}`,
        title: `${col.displayLabel} Distribution`,
        subtitle: `Category count across ${dist.reduce((s, d) => s + d.value, 0)} records`,
        chartType: dist.length <= 5 ? 'donut' : 'bar',
        sourceColumns: [col.fieldId],
        data: dist,
        xKey: 'name',
        yKeys: ['value'],
        category: 'operations',
      });
    }
  }

  // Time-based Trend widget from best available date column
  const primaryDateCol =
    findCol(/created\s*date/i) ||
    findCol(/timestamp/i) ||
    findCol(/appointment\s*date/i) ||
    findCol(/payment\s*date/i) ||
    dateCols[0];

  if (primaryDateCol) {
    const bucketMap = new Map<string, number>();
    for (const rec of records) {
      const dt = parseDateSafe(rec.data?.[primaryDateCol.fieldId]);
      if (!dt) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      bucketMap.set(key, (bucketMap.get(key) || 0) + 1);
    }
    const trendData = Array.from(bucketMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-24)
      .map(([period, count]) => ({ period, Records: count }));

    if (trendData.length >= 2) {
      widgets.push({
        id: `widget_trend_${primaryDateCol.fieldId}`,
        title: `Time-Based Trend (${primaryDateCol.displayLabel})`,
        subtitle: 'Monthly record volume over time',
        chartType: 'line',
        sourceColumns: [primaryDateCol.fieldId],
        data: trendData,
        xKey: 'period',
        yKeys: ['Records'],
        category: 'trend',
      });
    }
  }

  // TAT / Ageing summary chart if present
  const tatAgeCols = [
    findCol(/ra\s*tat/i),
    findCol(/pi\s*tat/i),
    findCol(/ra\s*ageing|ra\s*aging/i),
    findCol(/pi\s*ageing|pi\s*aging/i),
  ].filter((c): c is IColumnDefinition => Boolean(c));

  if (tatAgeCols.length > 0) {
    const tatData = tatAgeCols
      .map((c) => {
        const nums = records.map((r) => parseNumericValue(r.data?.[c.fieldId])).filter((v): v is number => v !== null);
        if (nums.length === 0) return null;
        return {
          name: c.displayLabel,
          Average: Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)),
          Max: Number(Math.max(...nums).toFixed(1)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (tatData.length > 0) {
      widgets.push({
        id: 'widget_tat_ageing',
        title: 'Turnaround Time & Ageing Metrics',
        subtitle: 'Average vs maximum days across SLA tracking fields',
        chartType: 'bar',
        sourceColumns: tatAgeCols.map((c) => c.fieldId),
        data: tatData,
        xKey: 'name',
        yKeys: ['Average', 'Max'],
        category: 'operations',
      });
    }
  }

  // Generic dynamic charts for ANY arbitrary dataset (ensure rich dashboards even for non-property datasets!)
  const remainingCatCols = catCols.filter((c) => !usedCols.has(c.fieldId));
  for (const col of remainingCatCols) {
    if (widgets.length >= 8) break;
    const dist = buildDistribution(col, 10);
    if (dist.length >= 2) {
      usedCols.add(col.fieldId);
      widgets.push({
        id: `widget_${col.fieldId}`,
        title: `${col.displayLabel} Distribution`,
        subtitle: `Top ${dist.length} categories across active dataset`,
        chartType: dist.length <= 5 ? (widgets.length % 2 === 0 ? 'donut' : 'pie') : 'bar',
        sourceColumns: [col.fieldId],
        data: dist,
        xKey: 'name',
        yKeys: ['value'],
        category: 'distribution',
      });
    }
  }

  // Generic numeric summary bar chart if we have numeric columns and haven't added a financial breakdown
  if (!widgets.some((w) => w.id === 'widget_financial_breakdown') && numericSummaries.length > 0) {
    widgets.push({
      id: 'widget_numeric_averages',
      title: 'Numeric Field Averages',
      subtitle: 'Computed averages across detected numeric columns',
      chartType: 'bar',
      sourceColumns: numericSummaries.slice(0, 8).map((n) => n.fieldId),
      data: numericSummaries.slice(0, 8).map((n) => ({ name: n.label, Average: n.avg, Max: n.max })),
      xKey: 'name',
      yKeys: ['Average'],
      category: 'summary',
    });
  }

  return {
    kpis,
    widgets,
    availableDateFields,
    availableFilterFields,
    numericSummaries: numericSummaries.slice(0, 12),
  };
}
