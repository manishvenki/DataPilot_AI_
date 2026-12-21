import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('maya_auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface ColumnDefinition {
  fieldId: string;
  originalLabel: string;
  displayLabel: string;
  groupHeading?: string;
  sourceColumnIndex: number;
  dataType:
    | 'string'
    | 'number'
    | 'currency'
    | 'date'
    | 'datetime'
    | 'email'
    | 'phone'
    | 'boolean'
    | 'category'
    | 'identifier';
  required: boolean;
  nullable: boolean;
  uniqueValuesCount: number;
  missingCount: number;
  sampleValues: string[];
  allowedValues?: string[];
  isSensitive?: boolean;
  relationships?: string[];
  min?: number;
  max?: number;
}

export interface DatasetItem {
  _id: string;
  name: string;
  description: string;
  sourceType: 'upload' | 'column_template' | 'synthetic' | 'manual';
  originalFileName?: string;
  fileFormat?: string;
  activeVersionId?: string;
  versionCount: number;
  totalColumns: number;
  totalRecords: number;
  ignoredColumns: string[];
  tags: string[];
  lastScannedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatasetVersionItem {
  _id: string;
  datasetId: string;
  versionNumber: number;
  label: string;
  sourceType: string;
  recordCount: number;
  originalRecordCount: number;
  syntheticRecordCount: number;
  manualRecordCount: number;
  notes: string;
  createdAt: string;
}

export interface DatasetRecordItem {
  _id: string;
  rowIndex: number;
  data: Record<string, unknown>;
  recordSource: 'original' | 'synthetic' | 'manual';
  isSynthetic: boolean;
  validationStatus: 'valid' | 'warning' | 'invalid';
  validationErrors: string[];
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
  category?: string;
}

export interface ScanIssue {
  issueId: string;
  columnFieldId: string;
  columnLabel: string;
  issueType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedRowCount: number;
  affectedRowIndices: number[];
  exampleValues: string[];
  description: string;
  recommendedCorrection: string;
  correctionAction?: string;
  approved?: boolean;
  applied?: boolean;
}

export interface ScanReportItem {
  _id: string;
  datasetId: string;
  versionId: string;
  totalRowsScanned: number;
  totalColumnsScanned: number;
  totalMissingCells: number;
  duplicateRowCount: number;
  validRowCount: number;
  completenessPercent: number;
  qualityScore: number;
  issues: ScanIssue[];
  summary: string;
  appliedVersionId?: string;
  createdAt: string;
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  // Auth
  createDemoSession: () => apiClient.post('/auth/session').then((r) => r.data),
  login: (email: string, password: string) => apiClient.post('/auth/login', { email, password }).then((r) => r.data),
  register: (payload: { name: string; email: string; password: string; organization?: string }) =>
    apiClient.post('/auth/register', payload).then((r) => r.data),
  getMe: () => apiClient.get('/auth/me').then((r) => r.data),
  updatePreferences: (payload: { preferredLanguage?: string; name?: string; organization?: string }) =>
    apiClient.patch('/auth/preferences', payload).then((r) => r.data),

  // Datasets
  listDatasets: (search?: string) => apiClient.get('/datasets', { params: { search } }).then((r) => r.data),
  previewUpload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiClient.post('/datasets/preview', fd).then((r) => r.data);
  },
  commitUpload: (payload: { previewId: string; name?: string; description?: string; columns?: ColumnDefinition[] }) =>
    apiClient.post('/datasets/commit', payload).then((r) => r.data),
  getDataset: (id: string, versionId?: string) =>
    apiClient.get(`/datasets/${id}`, { params: { versionId } }).then((r) => r.data),
  compareVersions: (datasetId: string, v1: string, v2: string) =>
    apiClient.get(`/datasets/${datasetId}/versions/compare`, { params: { v1, v2 } }).then((r) => r.data),
  getRecords: (
    datasetId: string,
    params: {
      versionId?: string;
      page?: number;
      limit?: number;
      search?: string;
      sortBy?: string;
      sortDir?: 'asc' | 'desc';
      recordSource?: string;
      filterField?: string;
      filterValue?: string;
    }
  ) => apiClient.get(`/datasets/${datasetId}/records`, { params }).then((r) => r.data),
  insertRecord: (datasetId: string, payload: { versionId?: string; data: Record<string, unknown>; enforceRequired?: boolean }) =>
    apiClient.post(`/datasets/${datasetId}/records`, payload).then((r) => r.data),
  updateRecord: (datasetId: string, recordId: string, data: Record<string, unknown>) =>
    apiClient.patch(`/datasets/${datasetId}/records/${recordId}`, { data }).then((r) => r.data),
  deleteRecord: (datasetId: string, recordId: string) =>
    apiClient.delete(`/datasets/${datasetId}/records/${recordId}`).then((r) => r.data),
  switchActiveVersion: (datasetId: string, versionId: string) =>
    apiClient.patch(`/datasets/${datasetId}/active-version`, { versionId }).then((r) => r.data),
  exportDataset: async (
    datasetId: string,
    format: 'csv' | 'xlsx' | 'json',
    versionId?: string,
    maskSensitive = false,
    filenameBase = 'maya_dataset'
  ) => {
    const response = await apiClient.post(
      `/datasets/${datasetId}/export`,
      { format, versionId, maskSensitive },
      { responseType: 'blob' }
    );
    triggerBlobDownload(response.data, `${filenameBase}.${format}`);
  },
  deleteDataset: (datasetId: string) => apiClient.delete(`/datasets/${datasetId}`).then((r) => r.data),

  // Scans
  runScan: (datasetId: string, versionId?: string) =>
    apiClient.post(`/scans/${datasetId}`, { versionId }).then((r) => r.data),
  listScans: (datasetId: string) => apiClient.get(`/scans/${datasetId}`).then((r) => r.data),
  applyScanCorrections: (scanId: string, approvedIssueIds: string[]) =>
    apiClient.post(`/scans/${scanId}/apply`, { approvedIssueIds }).then((r) => r.data),

  // Dashboards
  getDashboard: (
    datasetId: string,
    params?: {
      versionId?: string;
      dateField?: string;
      startDate?: string;
      endDate?: string;
      filterField?: string;
      filterValue?: string;
      recordSource?: string;
    }
  ) => apiClient.get(`/dashboards/${datasetId}`, { params }).then((r) => r.data),
  saveDashboardSnapshot: (datasetId: string, payload: Record<string, unknown>) =>
    apiClient.post(`/dashboards/${datasetId}/snapshot`, payload).then((r) => r.data),

  // Generate Data
  analyzeColumns: (input: { file?: File; columnsText?: string }) => {
    if (input.file) {
      const fd = new FormData();
      fd.append('file', input.file);
      return apiClient.post('/generate/analyze-columns', fd).then((r) => r.data);
    }
    return apiClient.post('/generate/analyze-columns', { columnsText: input.columnsText }).then((r) => r.data);
  },
  generateColumnOnly: (payload: {
    columns: ColumnDefinition[];
    count: number;
    mode: string;
    dateRange?: { start?: string; end?: string };
    missingValuePolicy: string;
  }) => apiClient.post('/generate/column-only', payload).then((r) => r.data),
  generateFromExisting: (payload: {
    datasetId: string;
    versionId?: string;
    count: number;
    mode: string;
    dateRange?: { start?: string; end?: string };
    missingValuePolicy: string;
  }) => apiClient.post('/generate/from-existing', payload).then((r) => r.data),
  regenerateInvalidRows: (jobId: string, records: unknown[]) =>
    apiClient.post(`/generate/jobs/${jobId}/regenerate-invalid`, { records }).then((r) => r.data),
  saveGeneratedDataset: (
    jobId: string,
    payload: {
      datasetName?: string;
      targetDatasetId?: string;
      appendToExisting?: boolean;
      records: Array<Record<string, unknown>>;
      columns?: ColumnDefinition[];
    }
  ) => apiClient.post(`/generate/jobs/${jobId}/save`, payload).then((r) => r.data),
  exportGeneratedPreview: async (
    columns: ColumnDefinition[],
    records: Array<Record<string, unknown>>,
    format: 'csv' | 'xlsx',
    fileName = 'maya_synthetic_dataset'
  ) => {
    const response = await apiClient.post(
      '/generate/export-preview',
      { columns, records, format, fileName },
      { responseType: 'blob' }
    );
    triggerBlobDownload(response.data, `${fileName}.${format}`);
  },

  // Assistant & Voice & Multilingual
  listConversations: () => apiClient.get('/assistant/conversations').then((r) => r.data),
  getConversationMessages: (id: string) => apiClient.get(`/assistant/conversations/${id}/messages`).then((r) => r.data),
  deleteConversation: (id: string) => apiClient.delete(`/assistant/conversations/${id}`).then((r) => r.data),
  chatWithMaya: (payload: {
    question: string;
    mode: 'dataset' | 'global';
    datasetId?: string;
    versionId?: string;
    conversationId?: string;
    language: string;
    inputSource?: 'text' | 'voice';
  }) => apiClient.post('/assistant/chat', payload).then((r) => r.data),
  transcribeVoice: (audioBlob: Blob, language?: string) => {
    const fd = new FormData();
    fd.append('audio', audioBlob, 'voice-input.webm');
    if (language) fd.append('language', language);
    return apiClient.post('/assistant/voice/transcribe', fd).then((r) => r.data);
  },
  translateText: (text: string, targetLanguage: string) =>
    apiClient.post('/assistant/translate', { text, targetLanguage }).then((r) => r.data),
  getTtsStatus: () => apiClient.get('/assistant/tts/status').then((r) => r.data),
  synthesizeSpeech: async (
    text: string,
    language: string,
    signal?: AbortSignal
  ): Promise<{ blob: Blob; provider: string; locale: string; truncated: boolean }> => {
    const response = await apiClient.post(
      '/assistant/tts/speak',
      { text, language },
      {
        responseType: 'blob',
        signal,
        timeout: 45000,
      }
    );
    return {
      blob: response.data,
      provider: String(response.headers?.['x-tts-provider'] || 'backend-tts'),
      locale: String(response.headers?.['x-tts-locale'] || language),
      truncated: response.headers?.['x-tts-truncated'] === 'true',
    };
  },
  generateExecutiveReport: (datasetId: string, language: string, versionId?: string) =>
    apiClient.post('/assistant/report', { datasetId, language, versionId }).then((r) => r.data),

  // History
  getHistory: () => apiClient.get('/history').then((r) => r.data),
};
