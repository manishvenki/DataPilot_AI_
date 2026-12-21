import React, { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  ShieldAlert,
  Download,
  Trash2,
  Plus,
  Layers,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  GitBranch,
  EyeOff,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { api, ColumnDefinition, DatasetVersionItem, ScanReportItem } from '../lib/api';
import { DataGrid } from '../components/DataGrid';
import { SchemaReviewModal } from '../components/SchemaReviewModal';
import { ConfirmDialog } from '../components/ConfirmDialog';

export const DataWorkspacePage: React.FC = () => {
  const {
    activeDatasetId,
    activeDataset,
    activeVersionId,
    setActiveDatasetId,
    setActiveVersionId,
    refreshDatasets,
    pushNotification,
    t,
  } = useApp();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [subTab, setSubTab] = useState<'records' | 'scanner' | 'schema'>('records');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);

  // Records query state
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [recordSource, setRecordSource] = useState('');
  const [filterField, setFilterField] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [maskSensitiveExport, setMaskSensitiveExport] = useState(false);

  // Scanner state
  const [scanning, setScanning] = useState(false);
  const [selectedIssues, setSelectedIssues] = useState<string[]>([]);
  const [applyingFixes, setApplyingFixes] = useState(false);

  // Confirmations
  const [deleteRecordId, setDeleteRecordId] = useState<string | null>(null);
  const [confirmDeleteDataset, setConfirmDeleteDataset] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: datasetDetail, refetch: refetchDetail } = useQuery({
    queryKey: ['dataset-detail', activeDatasetId, activeVersionId],
    queryFn: () => api.getDataset(activeDatasetId!, activeVersionId || undefined),
    enabled: Boolean(activeDatasetId),
  });

  const effectiveVersionId = activeVersionId || datasetDetail?.activeVersionId || undefined;

  const { data: recordsData, isLoading: recordsLoading, refetch: refetchRecords } = useQuery({
    queryKey: [
      'dataset-records',
      activeDatasetId,
      effectiveVersionId,
      page,
      search,
      sortBy,
      sortDir,
      recordSource,
      filterField,
      filterValue,
    ],
    queryFn: () =>
      api.getRecords(activeDatasetId!, {
        versionId: effectiveVersionId,
        page,
        limit: 50,
        search,
        sortBy,
        sortDir,
        recordSource,
        filterField,
        filterValue,
      }),
    enabled: Boolean(activeDatasetId && effectiveVersionId),
  });

  const { data: scansData, refetch: refetchScans } = useQuery({
    queryKey: ['dataset-scans', activeDatasetId],
    queryFn: () => api.listScans(activeDatasetId!),
    enabled: Boolean(activeDatasetId),
  });

  const latestScan: ScanReportItem | undefined = scansData?.scanReports?.[0];
  const columns: ColumnDefinition[] = datasetDetail?.schema?.columns || [];
  const versions: DatasetVersionItem[] = datasetDetail?.versions || [];

  const handleFileSelected = async (file: File) => {
    setUploading(true);
    try {
      const preview = await api.previewUpload(file);
      setPreviewData(preview);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to parse file.';
      pushNotification('Upload Error', msg, 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCommitSchema = async (payload: {
    previewId: string;
    name: string;
    description: string;
    columns: ColumnDefinition[];
  }) => {
    setCommitting(true);
    try {
      const res = await api.commitUpload(payload);
      setPreviewData(null);
      await refreshDatasets();
      setActiveDatasetId(res.dataset._id, res.version._id);
      pushNotification(
        'Dataset Imported',
        `${res.dataset.name}: ${res.dataset.totalRecords} rows and ${res.dataset.totalColumns} active columns imported.`,
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to import dataset.';
      pushNotification('Import Error', msg, 'error');
    } finally {
      setCommitting(false);
    }
  };

  const handleRunScan = async () => {
    if (!activeDatasetId) return;
    setScanning(true);
    setSubTab('scanner');
    try {
      const res = await api.runScan(activeDatasetId, effectiveVersionId);
      setSelectedIssues([]);
      await refetchScans();
      pushNotification(
        'Quality Scan Completed',
        `Score ${res.scanReport.qualityScore}/100 · ${res.scanReport.issues.length} issue(s) found.`,
        'info'
      );
    } catch {
      pushNotification('Scan Failed', 'Unable to run data quality scan.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleApplyFixes = async () => {
    if (!latestScan || selectedIssues.length === 0) return;
    setApplyingFixes(true);
    try {
      const res = await api.applyScanCorrections(latestScan._id, selectedIssues);
      setSelectedIssues([]);
      await refreshDatasets();
      setActiveVersionId(res.newVersion._id);
      await Promise.all([refetchDetail(), refetchRecords(), refetchScans()]);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      pushNotification(
        'Corrections Applied',
        `Created ${res.newVersion.label}. Original dataset version remains preserved.`,
        'success'
      );
    } catch {
      pushNotification('Correction Error', 'Could not apply selected corrections.', 'error');
    } finally {
      setApplyingFixes(false);
    }
  };

  const handleSaveInlineEdit = async (recordId: string, updatedData: Record<string, unknown>) => {
    if (!activeDatasetId) return;
    await api.updateRecord(activeDatasetId, recordId, updatedData);
    await refetchRecords();
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    pushNotification('Record Updated', 'Inline cell edits saved to database.', 'success');
  };

  const handleConfirmDeleteRecord = async () => {
    if (!activeDatasetId || !deleteRecordId) return;
    setDeleting(true);
    try {
      await api.deleteRecord(activeDatasetId, deleteRecordId);
      setDeleteRecordId(null);
      await Promise.all([refetchRecords(), refetchDetail(), refreshDatasets()]);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      pushNotification('Record Deleted', 'Selected row removed from active version.', 'info');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteDataset = async () => {
    if (!activeDatasetId) return;
    setDeleting(true);
    try {
      await api.deleteDataset(activeDatasetId);
      setConfirmDeleteDataset(false);
      await refreshDatasets();
      pushNotification('Dataset Deleted', 'Dataset and all associated versions removed.', 'info');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx' | 'json') => {
    if (!activeDatasetId) return;
    try {
      const safeName = (activeDataset?.name || 'maya_dataset').replace(/[^a-zA-Z0-9_-]+/g, '_');
      await api.exportDataset(activeDatasetId, format, effectiveVersionId, maskSensitiveExport, safeName);
      pushNotification('Export Ready', `Downloaded ${safeName}.${format}`, 'success');
    } catch {
      pushNotification('Export Failed', 'Could not export dataset.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#F2F3F5] tracking-tight">{t('workspace_title')}</h1>
          <p className="text-xs sm:text-sm text-[#A6AAB3] mt-1">{t('workspace_subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelected(f);
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="btn-primary text-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Parsing File...' : t('btn_upload_dataset')}
          </button>
          {activeDatasetId && (
            <>
              <button type="button" onClick={handleRunScan} disabled={scanning} className="btn-secondary text-xs">
                <ShieldAlert className="w-3.5 h-3.5 text-[#D6A84B]" />
                {scanning ? 'Scanning...' : t('btn_scan_dataset')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/generate?tab=direct')}
                className="btn-secondary text-xs"
              >
                <Plus className="w-3.5 h-3.5 text-[#D6A84B]" />
                {t('btn_insert_record')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFileSelected(f);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-lg border border-dashed p-5 transition-colors flex flex-col sm:flex-row items-center justify-between gap-4 ${
          dragging
            ? 'border-[#D6A84B] bg-[#D6A84B]/10'
            : 'border-[#323640] bg-[#191B20] hover:border-[#4A4F5E]'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-md bg-[#24272E] border border-[#323640] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-[#D6A84B]" />
          </div>
          <div>
            <div className="text-sm font-medium text-[#F2F3F5]">
              Drag & drop CSV, XLSX, XLS, or JSON files here
            </div>
            <div className="text-xs text-[#A6AAB3] mt-0.5">
              Automatic multi-row & merged header detection, type inference, empty column removal, and schema review.
            </div>
          </div>
        </div>
        <span className="btn-secondary text-xs shrink-0">Browse Files</span>
      </div>

      {/* Active Dataset Controls */}
      {activeDataset && (
        <>
          <div className="matte-card p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-[#D6A84B]" />
                <select
                  aria-label="Select Dataset Version"
                  value={effectiveVersionId || ''}
                  onChange={(e) => {
                    setActiveVersionId(e.target.value);
                    setPage(1);
                  }}
                  className="matte-select py-1.5 text-xs"
                >
                  {versions.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.label} ({v.recordCount} rows)
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-xs text-[#A6AAB3] flex items-center gap-3">
                <span>
                  <strong className="text-[#F2F3F5]">{columns.length}</strong> active columns
                </span>
                <span>•</span>
                <span>
                  <strong className="text-[#F2F3F5]">{recordsData?.total ?? activeDataset.totalRecords}</strong> records
                </span>
                {(datasetDetail?.schema?.ignoredColumns?.length || 0) > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-[#D6A84B]">
                      {datasetDetail.schema.ignoredColumns.length} ignored column(s)
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-[#A6AAB3] mr-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maskSensitiveExport}
                  onChange={(e) => setMaskSensitiveExport(e.target.checked)}
                  className="accent-[#D6A84B]"
                />
                <EyeOff className="w-3.5 h-3.5" /> Mask PII
              </label>
              <button type="button" onClick={() => handleExport('csv')} className="btn-secondary py-1.5 text-xs">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={() => handleExport('xlsx')} className="btn-secondary py-1.5 text-xs">
                <Download className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteDataset(true)}
                className="btn-danger py-1.5 text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>

          {/* Workspace Sub-Tabs */}
          <div className="flex items-center gap-2 border-b border-[#2A2D35]">
            {[
              { id: 'records', label: 'Records Table' },
              { id: 'scanner', label: `Data Quality Scanner${latestScan ? ` (${latestScan.issues.length})` : ''}` },
              { id: 'schema', label: `Detected Schema (${columns.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as typeof subTab)}
                className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                  subTab === tab.id
                    ? 'border-[#D6A84B] text-[#F2F3F5]'
                    : 'border-transparent text-[#A6AAB3] hover:text-[#F2F3F5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Sub-Tab 1: Records Grid */}
          {subTab === 'records' && (
            <DataGrid
              columns={columns}
              records={recordsData?.records || []}
              total={recordsData?.total || 0}
              page={page}
              totalPages={recordsData?.totalPages || 1}
              loading={recordsLoading}
              search={search}
              onSearchChange={(q) => {
                setSearch(q);
                setPage(1);
              }}
              sortBy={sortBy}
              sortDir={sortDir}
              onSortChange={(fieldId) => {
                if (sortBy === fieldId) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                else {
                  setSortBy(fieldId);
                  setSortDir('asc');
                }
              }}
              recordSource={recordSource}
              onRecordSourceChange={(src) => {
                setRecordSource(src);
                setPage(1);
              }}
              filterField={filterField}
              filterValue={filterValue}
              onFilterChange={(f, v) => {
                setFilterField(f);
                setFilterValue(v);
                setPage(1);
              }}
              onPageChange={setPage}
              onSaveEdit={handleSaveInlineEdit}
              onRequestDelete={(id) => setDeleteRecordId(id)}
            />
          )}

          {/* Sub-Tab 2: Data Scanning Engine */}
          {subTab === 'scanner' && (
            <div className="space-y-5">
              {!latestScan ? (
                <div className="matte-card p-10 text-center">
                  <ShieldAlert className="w-8 h-8 text-[#D6A84B] mx-auto mb-3" />
                  <h3 className="text-sm font-semibold text-[#F2F3F5]">No Quality Scan Run Yet</h3>
                  <p className="text-xs text-[#A6AAB3] mt-1 max-w-md mx-auto">
                    Scan for missing cells, null placeholders, duplicate rows, duplicate identifiers, invalid emails/phones/dates, outliers, inconsistent categories, and payment calculation mismatches.
                  </p>
                  <button type="button" onClick={handleRunScan} disabled={scanning} className="btn-primary mt-5 text-xs">
                    {scanning ? 'Scanning Dataset...' : 'Run Full Data Quality Scan'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="matte-card p-4">
                      <div className="text-[11px] uppercase text-[#A6AAB3]">Quality Score</div>
                      <div className="text-2xl font-semibold text-[#D6A84B] mt-1">{latestScan.qualityScore}/100</div>
                    </div>
                    <div className="matte-card p-4">
                      <div className="text-[11px] uppercase text-[#A6AAB3]">Completeness</div>
                      <div className="text-2xl font-semibold text-[#F2F3F5] mt-1">{latestScan.completenessPercent}%</div>
                    </div>
                    <div className="matte-card p-4">
                      <div className="text-[11px] uppercase text-[#A6AAB3]">Missing / Null Cells</div>
                      <div className="text-2xl font-semibold text-[#F2F3F5] mt-1">
                        {latestScan.totalMissingCells.toLocaleString()}
                      </div>
                    </div>
                    <div className="matte-card p-4">
                      <div className="text-[11px] uppercase text-[#A6AAB3]">Duplicate Rows</div>
                      <div className="text-2xl font-semibold text-[#F2F3F5] mt-1">{latestScan.duplicateRowCount}</div>
                    </div>
                    <div className="matte-card p-4">
                      <div className="text-[11px] uppercase text-[#A6AAB3]">Findings</div>
                      <div className="text-2xl font-semibold text-[#F2F3F5] mt-1">{latestScan.issues.length}</div>
                    </div>
                  </div>

                  <div className="matte-card overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#2A2D35] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F2F3F5]">Detected Quality Issues</h3>
                        <p className="text-xs text-[#A6AAB3] mt-0.5">{latestScan.summary}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={selectedIssues.length === 0 || applyingFixes}
                          onClick={handleApplyFixes}
                          className="btn-primary text-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {applyingFixes
                            ? 'Creating Clean Version...'
                            : `Approve & Apply (${selectedIssues.length}) to New Version`}
                        </button>
                      </div>
                    </div>

                    {latestScan.issues.length === 0 ? (
                      <div className="p-8 text-center text-sm text-[#5E9E8B]">
                        Zero data quality issues detected in this version.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                            <tr>
                              <th className="py-2.5 px-3 w-10">Approve</th>
                              <th className="py-2.5 px-3">Column</th>
                              <th className="py-2.5 px-3">Issue Type</th>
                              <th className="py-2.5 px-3">Severity</th>
                              <th className="py-2.5 px-3 text-right">Affected Rows</th>
                              <th className="py-2.5 px-3">Examples</th>
                              <th className="py-2.5 px-3">Recommended Correction</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#24272E]">
                            {latestScan.issues.map((issue) => {
                              const canAutoFix = Boolean(issue.correctionAction && issue.correctionAction !== 'flag_only');
                              const checked = selectedIssues.includes(issue.issueId);
                              return (
                                <tr key={issue.issueId} className="hover:bg-[#24272E]/40">
                                  <td className="py-2.5 px-3 text-center">
                                    {canAutoFix ? (
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={issue.applied}
                                        onChange={(e) => {
                                          setSelectedIssues((prev) =>
                                            e.target.checked
                                              ? [...prev, issue.issueId]
                                              : prev.filter((id) => id !== issue.issueId)
                                          );
                                        }}
                                        className="accent-[#D6A84B]"
                                      />
                                    ) : (
                                      <span className="text-[10px] text-[#7A7F8A]">Manual</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 font-medium text-[#F2F3F5]">{issue.columnLabel}</td>
                                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#A6AAB3]">
                                    {issue.issueType.replace(/_/g, ' ')}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] uppercase font-medium ${
                                        issue.severity === 'critical' || issue.severity === 'high'
                                          ? 'bg-[#3B1E22] text-[#F5A3A9]'
                                          : issue.severity === 'medium'
                                            ? 'bg-[#D6A84B]/15 text-[#D6A84B]'
                                            : 'bg-[#24272E] text-[#A6AAB3]'
                                      }`}
                                    >
                                      {issue.severity}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-[#F2F3F5]">
                                    {issue.affectedRowCount.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-3 text-[#A6AAB3] max-w-[200px] truncate" title={issue.exampleValues.join(', ')}>
                                    {issue.exampleValues.slice(0, 3).join(', ') || '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-[#A6AAB3]">
                                    <div>{issue.recommendedCorrection}</div>
                                    {issue.applied && (
                                      <span className="inline-flex items-center gap-1 text-[10px] text-[#5E9E8B] mt-1">
                                        <CheckCircle2 className="w-3 h-3" /> Applied
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Sub-Tab 3: Schema Intelligence */}
          {subTab === 'schema' && (
            <div className="space-y-4">
              {(datasetDetail?.schema?.ignoredColumns?.length || 0) > 0 && (
                <div className="matte-card p-4 border-[#D6A84B]/30">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#D6A84B]">
                    <AlertTriangle className="w-4 h-4" /> Ignored Source Columns
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {datasetDetail.schema.ignoredColumns.map(
                      (ic: { originalLabel: string; reason: string }, idx: number) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded bg-[#24272E] text-xs text-[#A6AAB3] border border-[#323640]"
                        >
                          {ic.originalLabel} — <span className="text-[#7A7F8A]">{ic.reason}</span>
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}

              <div className="matte-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#2A2D35] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#D6A84B]" />
                  <h3 className="text-sm font-semibold text-[#F2F3F5]">Detected Column Catalog</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Display Label</th>
                        <th className="py-2.5 px-3">Group Heading</th>
                        <th className="py-2.5 px-3">Data Type</th>
                        <th className="py-2.5 px-3">Sensitive</th>
                        <th className="py-2.5 px-3 text-right">Unique</th>
                        <th className="py-2.5 px-3 text-right">Missing</th>
                        <th className="py-2.5 px-3">Sample Values</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#24272E]">
                      {columns.map((col, idx) => (
                        <tr key={col.fieldId} className="hover:bg-[#24272E]/40">
                          <td className="py-2 px-3 font-mono text-[#7A7F8A]">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium text-[#F2F3F5]">{col.displayLabel}</td>
                          <td className="py-2 px-3 text-[#A6AAB3]">{col.groupHeading || '—'}</td>
                          <td className="py-2 px-3">
                            <span className="px-2 py-0.5 rounded bg-[#24272E] border border-[#323640] text-[#D6A84B] font-mono text-[11px]">
                              {col.dataType}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[#A6AAB3]">{col.isSensitive ? 'PII Protected' : 'Standard'}</td>
                          <td className="py-2 px-3 text-right font-mono text-[#A6AAB3]">{col.uniqueValuesCount}</td>
                          <td className="py-2 px-3 text-right font-mono text-[#A6AAB3]">{col.missingCount}</td>
                          <td className="py-2 px-3 text-[#7A7F8A] max-w-[260px] truncate">
                            {col.sampleValues.slice(0, 3).join(', ') || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modals */}
      <SchemaReviewModal
        open={Boolean(previewData)}
        preview={previewData}
        committing={committing}
        onCancel={() => setPreviewData(null)}
        onCommit={handleCommitSchema}
      />

      <ConfirmDialog
        open={Boolean(deleteRecordId)}
        title="Delete Record"
        description="Are you sure you want to delete this record from the active dataset version? This action cannot be undone."
        confirmLabel="Delete Record"
        loading={deleting}
        onConfirm={handleConfirmDeleteRecord}
        onCancel={() => setDeleteRecordId(null)}
      />

      <ConfirmDialog
        open={confirmDeleteDataset}
        title="Delete Dataset Permanently"
        description={`This will permanently delete "${activeDataset?.name || ''}" along with all its versions, records, scan reports, and dashboard snapshots.`}
        confirmLabel="Delete Dataset"
        loading={deleting}
        onConfirm={handleConfirmDeleteDataset}
        onCancel={() => setConfirmDeleteDataset(false)}
      />
    </div>
  );
};
