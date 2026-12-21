import { GoogleGenAI, Type } from '@google/genai';
import { getEnv } from '../../config/env.js';
import { getLanguageInfo, MAYA_CORE_SYSTEM_INSTRUCTION } from './aiProvider.js';
import { IColumnDefinition } from '../../models/DatasetSchema.js';

let client: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const { GEMINI_API_KEY } = getEnv();
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  }
  return client;
}

export function getCandidateGeminiTtsModels(): string[] {
  const { GEMINI_TTS_MODEL } = getEnv();
  return Array.from(
    new Set(
      [
        GEMINI_TTS_MODEL,
        'gemini-2.5-flash-preview-tts',
        'gemini-3.1-flash-tts-preview',
        'gemini-2.5-pro-preview-tts',
      ].filter(Boolean)
    )
  );
}

function getCandidateModels(): string[] {
  const { GEMINI_MODEL } = getEnv();
  return Array.from(new Set([GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(Boolean)));
}

export async function geminiGenerateText(
  prompt: string,
  systemInstruction: string = MAYA_CORE_SYSTEM_INSTRUCTION,
  temperature = 0.25
): Promise<{ text: string; model: string }> {
  const ai = getGeminiClient();
  let lastError: unknown = null;

  for (const model of getCandidateModels()) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          temperature,
        },
      });
      const text = (response.text || '').trim();
      if (text) {
        return { text, model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini text generation failed.');
}

export async function geminiGenerateSyntheticBatch(
  columns: IColumnDefinition[],
  batchSize: number,
  options: {
    mode?: string;
    dateRange?: { start?: string; end?: string };
    categoryHints?: Record<string, string[]>;
    numericHints?: Record<string, { min: number; max: number }>;
    missingValuePolicy?: 'none' | 'low' | 'realistic';
    batchIndex?: number;
  } = {}
): Promise<Array<Record<string, unknown>>> {
  const ai = getGeminiClient();

  const properties: Record<string, { type: Type; description?: string }> = {};
  const requiredFields: string[] = [];

  for (const col of columns) {
    let schemaType: Type = Type.STRING;
    if (col.dataType === 'number' || col.dataType === 'currency') {
      schemaType = Type.NUMBER;
    }
    properties[col.fieldId] = {
      type: schemaType,
      description: `${col.originalLabel} (${col.dataType})${col.allowedValues?.length ? `; preferred values: ${col.allowedValues.slice(0, 8).join(', ')}` : ''}`,
    };
    requiredFields.push(col.fieldId);
  }

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      records: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties,
          required: requiredFields,
        },
      },
    },
    required: ['records'],
  };

  const schemaSummary = columns.map((c) => ({
    fieldId: c.fieldId,
    label: c.originalLabel,
    type: c.dataType,
    required: c.required,
    allowedValues: options.categoryHints?.[c.fieldId] || c.allowedValues?.slice(0, 8),
    range: options.numericHints?.[c.fieldId] || (c.min !== undefined && c.max !== undefined ? { min: c.min, max: c.max } : undefined),
  }));

  const prompt = `Generate exactly ${batchSize} realistic, diverse, clearly SYNTHETIC records matching the provided schema.

SCHEMA COLUMNS (use exact fieldId keys ONLY — do NOT add or omit keys):
${JSON.stringify(schemaSummary, null, 2)}

GENERATION RULES:
1. All records are SYNTHETIC test/analytics data (Batch #${(options.batchIndex || 0) + 1}).
2. Use clearly fictional identifiers: e.g. SYN-TXN-xxxx, SYN-TKN-xxxx, SYN-GRN-xxxx, SYN-PRN-xxxx, SYN-CRN-xxxx.
3. Use clearly fictional contact details: emails ending in "@synthetic.example", fictional phone numbers starting with "+9190000" or "+155501". Never use real personal contact info.
4. Preserve mathematical & logical field relationships:
   - If Stamp Duty, Registration Fees, DHC, Convenience Charges, etc. and Total Amount exist, make Total Amount consistent with the sum of fee components.
   - If Total Amount, Amount Collected, and Pending Amount exist, make Pending Amount = max(0, Total Amount - Amount Collected).
   - If Payment Status and Pending Amount exist, make Payment Status "Paid" when Pending Amount is 0, and "Partial" or "Pending" when Pending Amount > 0.
   - If Owner Share and Tenant Share exist, make them sum sensibly to Total Amount.
   - Keep dates in ISO YYYY-MM-DD format (or YYYY-MM-DD HH:mm:ss for datetime).
${options.dateRange?.start || options.dateRange?.end ? `5. Keep generated dates between ${options.dateRange.start || '2025-01-01'} and ${options.dateRange.end || '2026-12-31'}.` : '5. Keep dates realistic within 2025-2026.'}
6. Generation style: ${options.mode || 'realistic_balanced'}. Missing value policy: ${options.missingValuePolicy || 'none'}.
7. Make every row distinct — avoid duplicate rows or duplicate identifiers.

Return ONLY valid JSON matching the schema.`;

  let lastError: unknown = null;
  for (const model of getCandidateModels()) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: MAYA_CORE_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.7,
        },
      });
      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed?.records)) {
        return parsed.records as Array<Record<string, unknown>>;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini structured synthetic generation failed.');
}

export async function geminiTranslateText(
  text: string,
  targetLanguageCode: string
): Promise<{ translatedText: string; targetLanguage: string; locale: string; provider: string }> {
  const lang = getLanguageInfo(targetLanguageCode);
  if (lang.code === 'en') {
    return { translatedText: text, targetLanguage: lang.code, locale: lang.locale, provider: 'native' };
  }

  const languageRule =
    lang.code === 'la'
      ? 'Translate accurately into natural, clear Classical/Neo-Latin suitable for both reading and speech. Keep exact dataset column names, proper names, dates, and numbers intact.'
      : `Translate entirely into natural, conversational ${lang.name} (${lang.nativeName}, locale: ${lang.locale}). Avoid unnecessary English words except exact dataset column names, proper names, dates, numbers, and unavoidable technical terms.`;

  const prompt = `${languageRule}
Preserve all numbers, dates, names, technical terms, markdown formatting, and percentages accurately. Do not add extra commentary — return only the translated text.

TEXT TO TRANSLATE:
${text}`;

  const { text: translated, model } = await geminiGenerateText(
    prompt,
    `You are an expert multilingual translator for MAYA AI DataPilot. Translate faithfully into ${lang.name} (${lang.locale}) with natural phrasing suitable for both display and spoken audio. Never add English explanations.`,
    0.15
  );

  return {
    translatedText: translated,
    targetLanguage: lang.code,
    locale: lang.locale,
    provider: `gemini:${model}`,
  };
}

export async function geminiTestConnection(): Promise<{ ok: boolean; model?: string; error?: string }> {
  try {
    const res = await geminiGenerateText('Reply with "OK" only.', 'Reply with OK.', 0);
    return { ok: Boolean(res.text), model: res.model };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unknown Gemini error' };
  }
}
