import { Types } from 'mongoose';
import { Dataset } from '../../models/Dataset.js';
import { DatasetSchema, IColumnDefinition } from '../../models/DatasetSchema.js';
import { DatasetRecord } from '../../models/DatasetRecord.js';
import { DatasetVersion } from '../../models/DatasetVersion.js';
import { runDatasetScan } from '../scannerService.js';
import { computeDashboardAnalytics, DashboardWidget } from '../analyticsService.js';
import { isNullLike, parseNumericValue } from '../schemaService.js';
import { geminiGenerateText } from './geminiService.js';
import {
  buildLanguageResponseDirective,
  buildMayaSystemInstruction,
  getLanguageInfo,
} from './aiProvider.js';
import { groqFastInference } from './groqService.js';

export interface MayaAssistantResponse {
  answer: string;
  spokenText: string;
  mode: 'dataset' | 'global';
  language: string;
  locale: string;
  toolsUsed: string[];
  computedMetrics?: Record<string, unknown>;
  chartData?: DashboardWidget;
  suggestedAction?: { type: string; params: Record<string, unknown> };
  aiProvider: string;
}

export function formatTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[#*>|~]+/g, ' ')
    .replace(/\s+([.,;:!?।。！？])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingColumns(question: string, columns: IColumnDefinition[]): IColumnDefinition[] {
  const q = question.toLowerCase();
  const scored = columns
    .map((col) => {
      const label = col.originalLabel.toLowerCase();
      const display = col.displayLabel.toLowerCase();
      let score = 0;
      if (q.includes(label) || q.includes(display)) score += 10;
      const tokens = label.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
      for (const token of tokens) {
        if (q.includes(token)) score += 3;
      }
      return { col, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 5).map((s) => s.col);
}

/**
 * Backend analytical tool executor so MAYA NEVER fabricates statistics.
 * Computes exact answers from MongoDB DatasetSchema & DatasetRecords before calling Gemini.
 */
async function executeBackendAnalyticsTools(
  question: string,
  datasetId: string,
  versionId?: string
): Promise<{
  datasetName: string;
  versionLabel: string;
  toolsUsed: string[];
  computedContext: Record<string, unknown>;
  chartWidget?: DashboardWidget;
  suggestedAction?: { type: string; params: Record<string, unknown> };
}> {
  const dataset = await Dataset.findById(datasetId);
  if (!dataset) {
    throw new Error('Selected dataset not found.');
  }

  const targetVersionId = versionId || (dataset.activeVersionId ? String(dataset.activeVersionId) : undefined);
  const version = targetVersionId
    ? await DatasetVersion.findById(targetVersionId)
    : await DatasetVersion.findOne({ datasetId: dataset._id }).sort({ versionNumber: -1 });

  if (!version) {
    throw new Error('No dataset version found.');
  }

  const schemaDoc = await DatasetSchema.findOne({
    datasetId: dataset._id,
    $or: [{ versionId: version._id }, { versionId: { $exists: false } }],
  }).sort({ createdAt: -1 });

  const columns: IColumnDefinition[] = schemaDoc?.columns || [];
  const records = await DatasetRecord.find({
    datasetId: new Types.ObjectId(datasetId),
    versionId: version._id,
  })
    .select('rowIndex data recordSource validationStatus updatedAt')
    .lean();

  const q = question.toLowerCase();
  const toolsUsed: string[] = ['inspect_schema_metadata'];
  const computedContext: Record<string, unknown> = {
    datasetName: dataset.name,
    versionNumber: version.versionNumber,
    versionLabel: version.label,
    totalDetectedColumns: columns.length,
    totalRows: records.length,
    ignoredColumnsCount: schemaDoc?.ignoredColumns?.length || 0,
    ignoredColumns: (schemaDoc?.ignoredColumns || []).map((c) => `${c.originalLabel} (${c.reason})`),
    columnNames: columns.map((c) => c.displayLabel),
    columnTypeBreakdown: columns.reduce<Record<string, number>>((acc, c) => {
      acc[c.dataType] = (acc[c.dataType] || 0) + 1;
      return acc;
    }, {}),
    recordSources: {
      original: records.filter((r) => r.recordSource === 'original').length,
      synthetic: records.filter((r) => r.recordSource === 'synthetic').length,
      manual: records.filter((r) => r.recordSource === 'manual').length,
    },
  };

  let chartWidget: DashboardWidget | undefined;
  let suggestedAction: { type: string; params: Record<string, unknown> } | undefined;

  // Check if user wants synthetic generation
  const genMatch = q.match(/generate\s+(\d+)\s*(synthetic|fake|sample|dummy|more)?\s*(records?|rows?)?/i);
  if (genMatch) {
    const count = Math.min(500, Math.max(1, parseInt(genMatch[1], 10)));
    suggestedAction = {
      type: 'navigate_generate',
      params: { count, datasetId },
    };
    toolsUsed.push('prepare_generation_recommendation');
  }

  // Missing values / duplicate / scan quality query
  if (/missing|null|blank|empty|duplicate|quality|scan|error|invalid|issue|clean|outlier|anomal|inconsisten/.test(q)) {
    toolsUsed.push('run_data_quality_scan');
    const scan = runDatasetScan(
      columns,
      records.map((r) => ({ rowIndex: r.rowIndex, data: r.data as Record<string, unknown> }))
    );
    const missingByColumn = columns
      .map((col) => {
        const missing = records.filter((r) => isNullLike((r.data as Record<string, unknown>)?.[col.fieldId])).length;
        return { column: col.displayLabel, missingCount: missing };
      })
      .filter((x) => x.missingCount > 0)
      .sort((a, b) => b.missingCount - a.missingCount);

    const duplicateColumns = scan.issues
      .filter((i) => i.issueType === 'duplicate_identifiers' || i.issueType === 'duplicate_rows')
      .map((i) => ({ column: i.columnLabel, affectedRows: i.affectedRowCount, examples: i.exampleValues }));

    computedContext.dataQuality = {
      completenessPercent: scan.completenessPercent,
      qualityScore: scan.qualityScore,
      totalMissingCells: scan.totalMissingCells,
      duplicateRowCount: scan.duplicateRowCount,
      validRowCount: scan.validRowCount,
      missingByColumn: missingByColumn.slice(0, 15),
      duplicateFindings: duplicateColumns,
      topIssues: scan.issues.slice(0, 12).map((i) => ({
        column: i.columnLabel,
        type: i.issueType,
        severity: i.severity,
        affectedRows: i.affectedRowCount,
        recommendation: i.recommendedCorrection,
      })),
    };

    if (missingByColumn.length > 0 && /chart|visual|graph|missing/.test(q)) {
      chartWidget = {
        id: 'chat_missing_chart',
        title: 'Missing Values by Column',
        subtitle: 'Top columns with missing or null cells',
        chartType: 'bar',
        sourceColumns: missingByColumn.slice(0, 8).map((m) => m.column),
        data: missingByColumn.slice(0, 8).map((m) => ({ name: m.column, Missing: m.missingCount })),
        xKey: 'name',
        yKeys: ['Missing'],
      };
    }
  }

  // Matched columns detailed distributions & numeric aggregations
  const matchedCols = findMatchingColumns(question, columns);
  if (matchedCols.length > 0) {
    toolsUsed.push('compute_column_analytics');
    const colAnalytics: Record<string, unknown> = {};

    for (const col of matchedCols) {
      const vals = records.map((r) => (r.data as Record<string, unknown>)?.[col.fieldId]);
      const nonEmpty = vals.filter((v) => !isNullLike(v));

      if (col.dataType === 'number' || col.dataType === 'currency') {
        const nums = nonEmpty.map((v) => parseNumericValue(v)).filter((n): n is number => n !== null);
        if (nums.length > 0) {
          const sum = nums.reduce((a, b) => a + b, 0);
          colAnalytics[col.displayLabel] = {
            type: col.dataType,
            count: nums.length,
            missing: records.length - nums.length,
            sum: Number(sum.toFixed(2)),
            average: Number((sum / nums.length).toFixed(2)),
            min: Math.min(...nums),
            max: Math.max(...nums),
          };
        }
      } else {
        const counts = new Map<string, number>();
        for (const v of nonEmpty) {
          const k = String(v).trim();
          counts.set(k, (counts.get(k) || 0) + 1);
        }
        const distribution = Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 15)
          .map(([name, value]) => ({ name, value }));

        colAnalytics[col.displayLabel] = {
          type: col.dataType,
          nonEmptyCount: nonEmpty.length,
          missing: records.length - nonEmpty.length,
          uniqueCount: counts.size,
          distribution,
        };

        // Attach chart if user asked for distribution/chart/breakdown
        if (
          !chartWidget &&
          distribution.length > 0 &&
          /chart|graph|plot|distribut|breakdown|show|visual|pie|bar|donut|payment|status|society|agreement|registration|visit|completed/.test(q)
        ) {
          chartWidget = {
            id: `chat_chart_${col.fieldId}`,
            title: `${col.displayLabel} Distribution`,
            subtitle: `Computed from ${nonEmpty.length} non-empty records`,
            chartType: distribution.length <= 5 ? 'donut' : 'bar',
            sourceColumns: [col.fieldId],
            data: distribution.slice(0, 10),
            xKey: 'name',
            yKeys: ['value'],
          };
        }
      }
    }

    computedContext.matchedColumnAnalytics = colAnalytics;
  }

  // Always compute high-level dashboard stats & key status counts for general dataset questions / summaries / reports
  if (
    /summary|report|explain|overview|dashboard|chart|recommend|how many|completed|registered|average|total|payment|status|stamp|pending/.test(q) ||
    matchedCols.length === 0
  ) {
    toolsUsed.push('compute_dashboard_summary');
    const dashboard = computeDashboardAnalytics(
      columns,
      records.map((r) => ({
        data: r.data as Record<string, unknown>,
        recordSource: r.recordSource,
        validationStatus: r.validationStatus,
        updatedAt: r.updatedAt,
      })),
      {},
      dataset.updatedAt
    );
    computedContext.kpis = dashboard.kpis;
    computedContext.numericSummaries = dashboard.numericSummaries.slice(0, 10);
    computedContext.keyDistributions = dashboard.widgets.slice(0, 6).map((w) => ({
      title: w.title,
      chartType: w.chartType,
      data: w.data.slice(0, 8),
    }));

    if (!chartWidget && /chart|graph|plot|distribut|payment|dashboard/.test(q) && dashboard.widgets.length > 0) {
      const paymentWidget = dashboard.widgets.find((w) => /payment/i.test(w.title));
      chartWidget = paymentWidget || dashboard.widgets[0];
    }
  }

  return {
    datasetName: dataset.name,
    versionLabel: version.label,
    toolsUsed,
    computedContext,
    chartWidget,
    suggestedAction,
  };
}

export async function askMayaAssistant(params: {
  question: string;
  mode: 'dataset' | 'global';
  datasetId?: string;
  versionId?: string;
  language?: string;
  conversationHistory?: Array<{ role: string; content: string }>;
}): Promise<MayaAssistantResponse> {
  const lang = getLanguageInfo(params.language);
  const systemInstruction = buildMayaSystemInstruction(lang.code);
  const languageDirective = buildLanguageResponseDirective(lang);

  const historySnippet = (params.conversationHistory || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'MAYA'}: ${m.content.slice(0, 400)}`)
    .join('\n');

  // GLOBAL MODE (general knowledge or no dataset selected)
  if (params.mode === 'global' || !params.datasetId) {
    const globalPrompt = `${historySnippet ? `RECENT CONVERSATION:\n${historySnippet}\n\n` : ''}SELECTED LANGUAGE: ${lang.name} (${lang.nativeName})
SELECTED LOCALE: ${lang.locale}

USER QUESTION (Global Knowledge Mode — no active dataset context):
${params.question}

RESPONSE RULES:
- ${languageDirective}
- Keep your response clear, accurate, conversational, and suitable for both reading and voice playback.`;

    try {
      const res = await geminiGenerateText(globalPrompt, systemInstruction, 0.35);
      return {
        answer: res.text,
        spokenText: formatTextForSpeech(res.text),
        mode: 'global',
        language: lang.code,
        locale: lang.locale,
        toolsUsed: ['gemini_global_knowledge'],
        aiProvider: `gemini:${res.model}`,
      };
    } catch {
      const fallback = await groqFastInference(globalPrompt, systemInstruction);
      return {
        answer: fallback,
        spokenText: formatTextForSpeech(fallback),
        mode: 'global',
        language: lang.code,
        locale: lang.locale,
        toolsUsed: ['groq_global_knowledge'],
        aiProvider: 'groq',
      };
    }
  }

  // DATASET MODE — compute verified analytics from MongoDB first!
  const analytics = await executeBackendAnalyticsTools(params.question, params.datasetId, params.versionId);

  const datasetPrompt = `${historySnippet ? `RECENT CONVERSATION:\n${historySnippet}\n\n` : ''}SELECTED LANGUAGE: ${lang.name} (${lang.nativeName})
SELECTED LOCALE: ${lang.locale}

ACTIVE DATASET VERIFIED BACKEND ANALYTICS (100% REAL COMPUTED DATA — USE ONLY THESE EXACT NUMBERS):
${JSON.stringify(analytics.computedContext, null, 2)}

USER QUESTION:
${params.question}

INSTRUCTIONS:
1. Answer directly using ONLY the verified numbers and schema above. Never guess or invent any statistic.
2. When asked for column count or row count, state the exact number clearly in the very first sentence.
3. If the user asks for a summary report, structure it with clean Markdown headings, key KPIs, notable distributions, data quality observations, and recommended next actions.
4. Preserve dataset column names, proper names, dates, numbers, and technical terms accurately.
5. ${languageDirective}
6. Ensure the written answer contains the exact same information suitable for spoken playback.`;

  try {
    const res = await geminiGenerateText(datasetPrompt, systemInstruction, 0.2);
    return {
      answer: res.text,
      spokenText: formatTextForSpeech(res.text),
      mode: 'dataset',
      language: lang.code,
      locale: lang.locale,
      toolsUsed: analytics.toolsUsed,
      computedMetrics: {
        datasetName: analytics.datasetName,
        totalRows: analytics.computedContext.totalRows,
        totalColumns: analytics.computedContext.totalDetectedColumns,
      },
      chartData: analytics.chartWidget,
      suggestedAction: analytics.suggestedAction,
      aiProvider: `gemini:${res.model}`,
    };
  } catch {
    const fallback = await groqFastInference(datasetPrompt, systemInstruction);
    return {
      answer: fallback,
      spokenText: formatTextForSpeech(fallback),
      mode: 'dataset',
      language: lang.code,
      locale: lang.locale,
      toolsUsed: analytics.toolsUsed,
      computedMetrics: {
        datasetName: analytics.datasetName,
        totalRows: analytics.computedContext.totalRows,
        totalColumns: analytics.computedContext.totalDetectedColumns,
      },
      chartData: analytics.chartWidget,
      suggestedAction: analytics.suggestedAction,
      aiProvider: 'groq',
    };
  }
}
