import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  Upload,
  FileSpreadsheet,
  Download,
  Save,
  RefreshCw,
  PlusCircle,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { api, ColumnDefinition } from '../lib/api';

const EXAMPLE_TEMPLATE_COLUMNS = `Timestamp
Email Address
Agreement Type
Society Name
Wing + Flat Number
Visit Type
Party Type
Name
Number
Email ID
Address
Payment Type
Stamp Duty
Registration Fees
Total Amount
Payment Status
Registration Status`;

interface GeneratedRowItem {
  tempId: string;
  data: Record<string, unknown>;
  validationStatus: 'valid' | 'invalid';
  validationErrors: string[];
}

export const GenerateDataPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'direct'
    ? 'direct'
    : searchParams.get('tab') === 'existing'
      ? 'existing'
      : 'column_only';

  const { datasets, activeDatasetId, activeVersionId, setActiveDatasetId, refreshDatasets, pushNotification, t } = useApp();
  const queryClient = useQueryClient();
  const templateFileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'column_only' | 'existing' | 'direct'>(initialTab);

  // Workflow A state
  const [columnsText, setColumnsText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [templateColumns, setTemplateColumns] = useState<ColumnDefinition[]>([]);
  const [detectedRels, setDetectedRels] = useState<Array<{ sourceField: string; targetField: string; relationship: string }>>([]);

  // Shared generation config
  const [recordCount, setRecordCount] = useState<number>(25);
  const [genMode, setGenMode] = useState<'realistic' | 'balanced' | 'diverse' | 'stress_test'>('realistic');
  const [missingPolicy, setMissingPolicy] = useState<'none' | 'low' | 'realistic'>('none');
  const [startDate, setStartDate] = useState('2025-06-01');
  const [endDate, setEndDate] = useState('2026-12-15');
  const [sourceDatasetId, setSourceDatasetId] = useState<string>(activeDatasetId || '');
  const [appendToExisting, setAppendToExisting] = useState(true);

  // Generation job result & editable preview
  const [generating, setGenerating] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [resultColumns, setResultColumns] = useState<ColumnDefinition[]>([]);
  const [generatedRows, setGeneratedRows] = useState<GeneratedRowItem[]>([]);
  const [saveDatasetName, setSaveDatasetName] = useState('Synthetic Property Dataset');
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [previewPage, setPreviewPage] = useState(1);

  // Workflow C: Direct Insert state
  const [directFormValues, setDirectFormValues] = useState<Record<string, string>>({});
  const [inserting, setInserting] = useState(false);
  const [directErrors, setDirectErrors] = useState<string[]>([]);

  useEffect(() => {
    if (activeDatasetId && !sourceDatasetId) {
      setSourceDatasetId(activeDatasetId);
    }
  }, [activeDatasetId, sourceDatasetId]);

  const { data: activeDatasetDetail } = useQuery({
    queryKey: ['dataset-detail', activeDatasetId, activeVersionId],
    queryFn: () => api.getDataset(activeDatasetId!, activeVersionId || undefined),
    enabled: Boolean(activeDatasetId),
  });

  const activeSchemaCols: ColumnDefinition[] = activeDatasetDetail?.schema?.columns || [];

  const handleAnalyzeText = async (overrideText?: string) => {
    const txt = (overrideText ?? columnsText).trim();
    if (!txt) return;
    setAnalyzing(true);
    try {
      const res = await api.analyzeColumns({ columnsText: txt });
      setTemplateColumns(res.columns || []);
      setDetectedRels(res.detectedRelationships || []);
      pushNotification('Schema Detected', `Analyzed ${res.totalColumns} columns and inferred data types.`, 'success');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not analyze columns.';
      pushNotification('Analysis Failed', msg, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleTemplateUpload = async (file: File) => {
    setAnalyzing(true);
    try {
      const res = await api.analyzeColumns({ file });
      setTemplateColumns(res.columns || []);
      setDetectedRels(res.detectedRelationships || []);
      setColumnsText((res.columns || []).map((c: ColumnDefinition) => c.originalLabel).join('\n'));
      setSaveDatasetName(`Synthetic - ${file.name.replace(/\.(csv|xlsx|xls|json)$/i, '')}`);
      pushNotification('Template Analyzed', `Detected ${res.totalColumns} columns from ${file.name}.`, 'success');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to parse template.';
      pushNotification('Template Error', msg, 'error');
    } finally {
      setAnalyzing(false);
      if (templateFileRef.current) templateFileRef.current.value = '';
    }
  };

  const handleGenerateColumnOnly = async () => {
    if (templateColumns.length === 0) return;
    setGenerating(true);
    setPreviewPage(1);
    try {
      const res = await api.generateColumnOnly({
        columns: templateColumns,
        count: recordCount,
        mode: genMode,
        dateRange: { start: startDate, end: endDate },
        missingValuePolicy: missingPolicy,
      });
      setJobId(res.jobId);
      setResultColumns(res.columns);
      setGeneratedRows(res.records || []);
      pushNotification(
        'Synthetic Data Ready',
        `Generated ${res.generatedCount} synthetic records (${res.validCount} valid).`,
        'success'
      );
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Generation failed.';
      pushNotification('Generation Error', msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateFromExisting = async () => {
    if (!sourceDatasetId) return;
    setGenerating(true);
    setPreviewPage(1);
    try {
      const res = await api.generateFromExisting({
        datasetId: sourceDatasetId,
        count: recordCount,
        mode: genMode,
        dateRange: { start: startDate, end: endDate },
        missingValuePolicy: missingPolicy,
      });
      setJobId(res.jobId);
      setResultColumns(res.columns);
      setGeneratedRows(res.records || []);
      pushNotification(
        'Synthetic Augmentation Ready',
        `Generated ${res.generatedCount} privacy-safe synthetic records.`,
        'success'
      );
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Generation failed.';
      pushNotification('Generation Error', msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCellEdit = (rowIndexGlobal: number, fieldId: string, value: string) => {
    setGeneratedRows((prev) =>
      prev.map((row, idx) =>
        idx === rowIndexGlobal
          ? { ...row, data: { ...row.data, [fieldId]: value } }
          : row
      )
    );
  };

  const handleRegenerateInvalid = async () => {
    if (!jobId) return;
    setRegenerating(true);
    try {
      const res = await api.regenerateInvalidRows(jobId, generatedRows);
      setGeneratedRows(res.records || []);
      pushNotification('Invalid Rows Regenerated', `Replaced ${res.regeneratedCount} invalid record(s).`, 'success');
    } finally {
      setRegenerating(false);
    }
  };

  const handleSaveGenerated = async () => {
    if (!jobId || generatedRows.length === 0) return;
    setSaving(true);
    try {
      const res = await api.saveGeneratedDataset(jobId, {
        datasetName: tab === 'column_only' ? saveDatasetName : undefined,
        targetDatasetId: tab === 'existing' ? sourceDatasetId : undefined,
        appendToExisting: tab === 'existing' ? appendToExisting : false,
        records: generatedRows.map((r) => r.data),
        columns: resultColumns,
      });
      await refreshDatasets();
      setActiveDatasetId(res.dataset._id, res.version._id);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['dataset-records'] });
      pushNotification(
        'Saved to MongoDB Atlas',
        `Saved ${res.version.recordCount} records in "${res.dataset.name}" (${res.version.label}).`,
        'success'
      );
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to save dataset.';
      pushNotification('Save Error', msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadGenerated = async (format: 'csv' | 'xlsx') => {
    if (resultColumns.length === 0 || generatedRows.length === 0) return;
    try {
      await api.exportGeneratedPreview(
        resultColumns,
        generatedRows.map((r) => r.data),
        format,
        saveDatasetName || 'maya_synthetic_dataset'
      );
      pushNotification('Download Started', `Exported ${generatedRows.length} synthetic rows as ${format.toUpperCase()}.`, 'success');
    } catch {
      pushNotification('Export Error', 'Could not download generated dataset.', 'error');
    }
  };

  const handleDirectInsertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDatasetId) return;
    setInserting(true);
    setDirectErrors([]);
    try {
      await api.insertRecord(activeDatasetId, {
        versionId: activeVersionId || activeDatasetDetail?.activeVersionId,
        data: directFormValues,
        enforceRequired: true,
      });
      setDirectFormValues({});
      await refreshDatasets();
      queryClient.invalidateQueries({ queryKey: ['dataset-records'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      pushNotification('Record Inserted', 'Manual record validated and inserted into active version.', 'success');
    } catch (err: unknown) {
      const details = (err as { response?: { data?: { details?: string[]; error?: string } } })?.response?.data;
      setDirectErrors(details?.details || [details?.error || 'Validation failed.']);
    } finally {
      setInserting(false);
    }
  };

  const invalidCount = generatedRows.filter((r) => r.validationStatus === 'invalid').length;
  const rowsPerPage = 25;
  const totalPreviewPages = Math.max(1, Math.ceil(generatedRows.length / rowsPerPage));
  const pagedGeneratedRows = generatedRows.slice((previewPage - 1) * rowsPerPage, previewPage * rowsPerPage);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-[#F2F3F5] tracking-tight">{t('generate_title')}</h1>
        <p className="text-xs sm:text-sm text-[#A6AAB3] mt-1">{t('generate_subtitle')}</p>
      </div>

      {/* Workflow Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#2A2D35]">
        {[
          { id: 'column_only', label: `Workflow A: ${t('tab_column_only')}` },
          { id: 'existing', label: `Workflow B: ${t('tab_from_existing')}` },
          { id: 'direct', label: `Workflow C: ${t('tab_direct_insert')}` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
              tab === item.id
                ? 'border-[#D6A84B] text-[#F2F3F5]'
                : 'border-transparent text-[#A6AAB3] hover:text-[#F2F3F5]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* WORKFLOW A: Column-Only Generation */}
      {tab === 'column_only' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="matte-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F2F3F5]">1. Supply Columns or Template</h2>
                <button
                  type="button"
                  onClick={() => {
                    setColumnsText(EXAMPLE_TEMPLATE_COLUMNS);
                    handleAnalyzeText(EXAMPLE_TEMPLATE_COLUMNS);
                  }}
                  className="text-xs text-[#D6A84B] hover:underline"
                >
                  Load Example Template
                </button>
              </div>

              <textarea
                rows={7}
                value={columnsText}
                onChange={(e) => setColumnsText(e.target.value)}
                placeholder="Paste column names (one per line or comma-separated)..."
                className="matte-input w-full font-mono text-xs"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  ref={templateFileRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleTemplateUpload(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => templateFileRef.current?.click()}
                  className="btn-secondary text-xs"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Empty CSV/Excel Template
                </button>
                <button
                  type="button"
                  disabled={analyzing || !columnsText.trim()}
                  onClick={() => handleAnalyzeText()}
                  className="btn-primary text-xs"
                >
                  <Layers className="w-3.5 h-3.5" />
                  {analyzing ? 'Scanning Columns...' : 'Scan & Detect Schema'}
                </button>
              </div>
            </div>

            {/* Generation Controls */}
            <div className="matte-card p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#F2F3F5]">2. Generation Parameters</h2>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-[#A6AAB3] mb-1">Number of Records (1–500)</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={recordCount}
                    onChange={(e) => setRecordCount(Math.min(500, Math.max(1, Number(e.target.value) || 1)))}
                    className="matte-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A6AAB3] mb-1">Generation Mode</label>
                  <select
                    value={genMode}
                    onChange={(e) => setGenMode(e.target.value as typeof genMode)}
                    className="matte-select w-full"
                  >
                    <option value="realistic">Realistic Enterprise</option>
                    <option value="balanced">Balanced Distribution</option>
                    <option value="diverse">High Diversity</option>
                    <option value="stress_test">Edge-Case Stress Test</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#A6AAB3] mb-1">Date Range Start</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="matte-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A6AAB3] mb-1">Date Range End</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="matte-input w-full"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs text-[#A6AAB3] mb-1">Missing Value Policy</label>
                  <select
                    value={missingPolicy}
                    onChange={(e) => setMissingPolicy(e.target.value as typeof missingPolicy)}
                    className="matte-select w-full"
                  >
                    <option value="none">None (100% populated)</option>
                    <option value="low">Low (~5% optional blanks)</option>
                    <option value="realistic">Realistic (~10% optional blanks)</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-md bg-[#101114] border border-[#2A2D35] flex items-start gap-2.5 text-xs text-[#A6AAB3]">
                <ShieldCheck className="w-4 h-4 text-[#D6A84B] shrink-0 mt-0.5" />
                <span>
                  Exact column names and order are preserved. All generated records are tagged{' '}
                  <strong className="text-[#F2F3F5]">Synthetic</strong> with clearly fictional identifiers and contact info.
                </span>
              </div>

              <button
                type="button"
                disabled={generating || templateColumns.length === 0}
                onClick={handleGenerateColumnOnly}
                className="btn-primary w-full"
              >
                <Sparkles className="w-4 h-4" />
                {generating
                  ? `Generating ${recordCount} Records in Validated Batches...`
                  : `Generate ${recordCount} Synthetic Records`}
              </button>
            </div>
          </div>

          {/* Detected Schema Preview */}
          {templateColumns.length > 0 && (
            <div className="matte-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F2F3F5]">
                  Detected Schema Preview ({templateColumns.length} columns)
                </h3>
                {detectedRels.length > 0 && (
                  <span className="text-xs text-[#D6A84B]">
                    {detectedRels.length} field relationship(s) detected
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {templateColumns.map((col, idx) => (
                  <div
                    key={col.fieldId}
                    className="p-2.5 rounded-md bg-[#101114] border border-[#2A2D35] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F2F3F5] truncate">{col.originalLabel}</div>
                      <div className="text-[10px] text-[#7A7F8A] mt-0.5">
                        {col.required ? 'Required' : 'Optional'}
                        {col.isSensitive ? ' · Fictional PII' : ''}
                      </div>
                    </div>
                    <select
                      value={col.dataType}
                      onChange={(e) =>
                        setTemplateColumns((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, dataType: e.target.value as ColumnDefinition['dataType'] } : c
                          )
                        )
                      }
                      className="bg-[#191B20] border border-[#323640] rounded px-1.5 py-0.5 text-[11px] text-[#D6A84B]"
                    >
                      {['string', 'number', 'currency', 'date', 'datetime', 'email', 'phone', 'boolean', 'category', 'identifier'].map(
                        (dt) => (
                          <option key={dt} value={dt}>
                            {dt}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* WORKFLOW B: Generate Using Existing Data */}
      {tab === 'existing' && (
        <div className="matte-card p-6 space-y-5">
          <div className="flex items-start gap-3 p-3.5 rounded-md bg-[#101114] border border-[#D6A84B]/30 text-xs text-[#A6AAB3]">
            <ShieldCheck className="w-4 h-4 text-[#D6A84B] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#F2F3F5]">Zero PII Copying Safeguard:</strong> MAYA learns only safe non-PII
              categorical distributions, numeric bounds, and column relationships. Real emails, phone numbers, addresses,
              and transaction numbers are stripped and never copied into synthetic rows.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Source Dataset</label>
              <select
                value={sourceDatasetId}
                onChange={(e) => setSourceDatasetId(e.target.value)}
                className="matte-select w-full"
              >
                <option value="">Select dataset...</option>
                {datasets.map((ds) => (
                  <option key={ds._id} value={ds._id}>
                    {ds.name} ({ds.totalRecords} rows · {ds.totalColumns} cols)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Synthetic Records to Generate</label>
              <input
                type="number"
                min={1}
                max={500}
                value={recordCount}
                onChange={(e) => setRecordCount(Math.min(500, Math.max(1, Number(e.target.value) || 1)))}
                className="matte-input w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Generation Mode</label>
              <select
                value={genMode}
                onChange={(e) => setGenMode(e.target.value as typeof genMode)}
                className="matte-select w-full"
              >
                <option value="realistic">Match Source Patterns</option>
                <option value="balanced">Balanced Categories</option>
                <option value="diverse">High Diversity</option>
                <option value="stress_test">Stress Test Extremes</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Date Range Start</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="matte-input w-full" />
            </div>
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Date Range End</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="matte-input w-full" />
            </div>
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Missing Value Policy</label>
              <select
                value={missingPolicy}
                onChange={(e) => setMissingPolicy(e.target.value as typeof missingPolicy)}
                className="matte-select w-full"
              >
                <option value="none">None (Fully Populated)</option>
                <option value="low">Low Optional Blanks</option>
                <option value="realistic">Realistic Sparsity</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#A6AAB3] cursor-pointer">
              <input
                type="checkbox"
                checked={appendToExisting}
                onChange={(e) => setAppendToExisting(e.target.checked)}
                className="accent-[#D6A84B]"
              />
              Append synthetic records alongside source rows when saving new version
            </label>
            <button
              type="button"
              disabled={generating || !sourceDatasetId}
              onClick={handleGenerateFromExisting}
              className="btn-primary"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? `Generating ${recordCount} Records...` : `Generate ${recordCount} Records from Schema`}
            </button>
          </div>
        </div>
      )}

      {/* WORKFLOW C: Direct Insert Dynamic Form */}
      {tab === 'direct' && (
        <div className="matte-card p-6 space-y-5">
          {!activeDatasetId || activeSchemaCols.length === 0 ? (
            <div className="text-center py-8 text-sm text-[#A6AAB3]">
              Select an active dataset from the top bar to dynamically generate its insertion form.
            </div>
          ) : (
            <form onSubmit={handleDirectInsertSubmit} className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#2A2D35] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#F2F3F5]">
                    Dynamic Schema Form — {activeDatasetDetail?.dataset?.name}
                  </h2>
                  <p className="text-xs text-[#A6AAB3] mt-0.5">
                    {activeSchemaCols.length} detected fields · Validated before insertion into active dataset version
                  </p>
                </div>
                <button type="submit" disabled={inserting} className="btn-primary text-xs">
                  <PlusCircle className="w-4 h-4" />
                  {inserting ? 'Inserting...' : 'Validate & Insert Record'}
                </button>
              </div>

              {directErrors.length > 0 && (
                <div className="p-3.5 rounded-md bg-[#3B1E22] border border-[#5C2B31] text-xs text-[#F5A3A9] space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Validation Errors:
                  </div>
                  {directErrors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[520px] overflow-y-auto pr-1">
                {activeSchemaCols.map((col) => {
                  const val = directFormValues[col.fieldId] || '';
                  const onChange = (v: string) =>
                    setDirectFormValues((prev) => ({ ...prev, [col.fieldId]: v }));

                  return (
                    <div key={col.fieldId} className="space-y-1">
                      <label className="flex items-center justify-between text-xs text-[#A6AAB3]">
                        <span className="truncate font-medium text-[#F2F3F5]">
                          {col.displayLabel}
                          {col.required && <span className="text-[#D6A84B] ml-1">*</span>}
                        </span>
                        <span className="text-[10px] font-mono text-[#7A7F8A]">{col.dataType}</span>
                      </label>

                      {col.dataType === 'boolean' ? (
                        <select
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          className="matte-select w-full py-1.5 text-xs"
                        >
                          <option value="">Select...</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      ) : col.dataType === 'category' && col.allowedValues && col.allowedValues.length > 0 ? (
                        <select
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          className="matte-select w-full py-1.5 text-xs"
                        >
                          <option value="">Select {col.displayLabel}...</option>
                          {col.allowedValues.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : col.dataType === 'date' ? (
                        <input
                          type="date"
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          className="matte-input w-full py-1.5 text-xs"
                        />
                      ) : col.dataType === 'datetime' ? (
                        <input
                          type="datetime-local"
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          className="matte-input w-full py-1.5 text-xs"
                        />
                      ) : col.dataType === 'number' || col.dataType === 'currency' ? (
                        <input
                          type="number"
                          step="any"
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          placeholder={`Enter ${col.displayLabel}`}
                          className="matte-input w-full py-1.5 text-xs"
                        />
                      ) : col.dataType === 'email' ? (
                        <input
                          type="email"
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          placeholder="name@company.com"
                          className="matte-input w-full py-1.5 text-xs"
                        />
                      ) : col.dataType === 'phone' ? (
                        <input
                          type="tel"
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          placeholder="+919800000000"
                          className="matte-input w-full py-1.5 text-xs"
                        />
                      ) : (
                        <input
                          type="text"
                          value={val}
                          required={col.required}
                          onChange={(e) => onChange(e.target.value)}
                          placeholder={`Enter ${col.displayLabel}`}
                          className="matte-input w-full py-1.5 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </form>
          )}
        </div>
      )}

      {/* Editable Generated Spreadsheet Preview (shared for Workflow A & B) */}
      {tab !== 'direct' && generatedRows.length > 0 && resultColumns.length > 0 && (
        <div className="matte-card overflow-hidden">
          <div className="p-4 border-b border-[#2A2D35] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-4 h-4 text-[#D6A84B]" />
              <div>
                <h3 className="text-sm font-semibold text-[#F2F3F5]">
                  Generated Synthetic Records ({generatedRows.length} rows)
                </h3>
                <p className="text-xs text-[#A6AAB3]">
                  Click any cell to edit before saving ·{' '}
                  <span className="text-[#5E9E8B]">{generatedRows.length - invalidCount} valid</span>
                  {invalidCount > 0 && <span className="text-[#F5A3A9] ml-2">{invalidCount} invalid</span>}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === 'column_only' && (
                <input
                  value={saveDatasetName}
                  onChange={(e) => setSaveDatasetName(e.target.value)}
                  placeholder="Dataset Name"
                  className="matte-input py-1.5 text-xs w-52"
                />
              )}
              {invalidCount > 0 && (
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerateInvalid}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                  Regenerate Invalid ({invalidCount})
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveGenerated}
                className="btn-primary py-1.5 text-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : t('btn_save_version')}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadGenerated('csv')}
                className="btn-secondary py-1.5 text-xs"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => handleDownloadGenerated('xlsx')}
                className="btn-secondary py-1.5 text-xs"
              >
                <Download className="w-3.5 h-3.5" /> Excel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#14161A] sticky top-0 z-10 border-b border-[#2A2D35]">
                <tr>
                  <th className="py-2.5 px-3 text-[#A6AAB3] font-medium">#</th>
                  <th className="py-2.5 px-3 text-[#A6AAB3] font-medium">Status</th>
                  {resultColumns.map((col) => (
                    <th key={col.fieldId} className="py-2.5 px-3 text-[#A6AAB3] font-medium whitespace-nowrap">
                      {col.originalLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24272E]">
                {pagedGeneratedRows.map((row, localIdx) => {
                  const globalIdx = (previewPage - 1) * rowsPerPage + localIdx;
                  return (
                    <tr key={row.tempId} className="hover:bg-[#24272E]/40">
                      <td className="py-1.5 px-3 font-mono text-[#7A7F8A]">{globalIdx + 1}</td>
                      <td className="py-1.5 px-3 whitespace-nowrap">
                        {row.validationStatus === 'valid' ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#D6A84B]/15 text-[#D6A84B] text-[10px]">
                            <CheckCircle2 className="w-3 h-3" /> Synthetic
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#3B1E22] text-[#F5A3A9] text-[10px]"
                            title={row.validationErrors.join('; ')}
                          >
                            <AlertTriangle className="w-3 h-3" /> Invalid
                          </span>
                        )}
                      </td>
                      {resultColumns.map((col) => (
                        <td key={col.fieldId} className="py-1 px-2">
                          <input
                            value={
                              row.data[col.fieldId] === null || row.data[col.fieldId] === undefined
                                ? ''
                                : String(row.data[col.fieldId])
                            }
                            onChange={(e) => handleCellEdit(globalIdx, col.fieldId, e.target.value)}
                            className="bg-transparent hover:bg-[#101114] focus:bg-[#101114] border border-transparent focus:border-[#D6A84B] rounded px-2 py-1 text-xs text-[#F2F3F5] min-w-[120px] w-full focus:outline-none"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#2A2D35] bg-[#14161A] flex items-center justify-between text-xs text-[#A6AAB3]">
            <span>
              Page {previewPage} of {totalPreviewPages} ({generatedRows.length} synthetic rows)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={previewPage <= 1}
                onClick={() => setPreviewPage((p) => p - 1)}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={previewPage >= totalPreviewPages}
                onClick={() => setPreviewPage((p) => p + 1)}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
