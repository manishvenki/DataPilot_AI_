import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Database,
  GitCompare,
  Sparkles,
  ShieldAlert,
  LayoutDashboard,
  MessageSquare,
  FileDown,
  Trash2,
  ExternalLink,
  Download,
  Languages,
  ClipboardList,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { api, triggerBlobDownload } from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LANGUAGES } from '../i18n/translations';

function formatAuditDetails(details: unknown): string {
  if (!details || typeof details !== 'object') return '—';
  const entries = Object.entries(details as Record<string, unknown>).filter(
    ([k, v]) => v !== undefined && v !== null && !/Id$/i.test(k) && k !== '_id'
  );
  if (entries.length === 0) return 'Completed';
  return entries
    .map(([k, v]) => {
      const label = k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim();
      const cap = label.charAt(0).toUpperCase() + label.slice(1);
      return `${cap}: ${typeof v === 'object' ? 'Updated' : String(v)}`;
    })
    .join(' · ');
}

export const HistoryReportsPage: React.FC = () => {
  const { setActiveDatasetId, refreshDatasets, pushNotification, t, globalSearch } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'datasets' | 'generations' | 'scans' | 'dashboards' | 'conversations' | 'reports' | 'audit'>('datasets');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Version Comparison state
  const [compareDatasetId, setCompareDatasetId] = useState('');
  const [v1Id, setV1Id] = useState('');
  const [v2Id, setV2Id] = useState('');
  const [comparison, setComparison] = useState<any>(null);

  // Report Viewer & Translation
  const [viewingReport, setViewingReport] = useState<any>(null);
  const [translatingReport, setTranslatingReport] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['history'],
    queryFn: () => api.getHistory(),
  });

  const q = globalSearch.trim().toLowerCase();
  const datasets = (data?.datasets || []).filter((d: any) => !q || d.name?.toLowerCase().includes(q));
  const versions = data?.versions || [];
  const compareVersionsList = versions.filter((v: any) => v.datasetId === compareDatasetId);

  const handleCompare = async () => {
    if (!compareDatasetId || !v1Id || !v2Id) return;
    try {
      const res = await api.compareVersions(compareDatasetId, v1Id, v2Id);
      setComparison(res);
    } catch {
      pushNotification('Comparison Failed', 'Could not compare selected versions.', 'error');
    }
  };

  const handleReopenDataset = (datasetId: string, versionId?: string) => {
    setActiveDatasetId(datasetId, versionId || null);
    navigate('/workspace');
  };

  const handleDeleteDataset = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.deleteDataset(deleteId);
      setDeleteId(null);
      await Promise.all([refreshDatasets(), refetch()]);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      pushNotification('Dataset Deleted', 'Dataset removed from workspace history.', 'info');
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadReport = (rep: any) => {
    const ext = rep.format === 'json' ? 'json' : 'md';
    const blob = new Blob([rep.content || ''], { type: rep.format === 'json' ? 'application/json' : 'text/markdown' });
    const safeName = (rep.title || 'maya_report').replace(/[^a-zA-Z0-9_-]+/g, '_');
    triggerBlobDownload(blob, `${safeName}.${ext}`);
  };

  const handleTranslateReport = async (targetLang: string) => {
    if (!viewingReport?.content) return;
    setTranslatingReport(true);
    try {
      const res = await api.translateText(viewingReport.content, targetLang);
      setViewingReport((prev: any) => ({ ...prev, content: res.translatedText, language: targetLang }));
      pushNotification('Report Translated', `Translated report to ${targetLang.toUpperCase()}.`, 'success');
    } finally {
      setTranslatingReport(false);
    }
  };

  const tabs = [
    { id: 'datasets', label: `Datasets & Versions (${datasets.length})`, icon: Database },
    { id: 'generations', label: `Generations (${data?.generationJobs?.length || 0})`, icon: Sparkles },
    { id: 'scans', label: `Scan Reports (${data?.scanReports?.length || 0})`, icon: ShieldAlert },
    { id: 'dashboards', label: `Dashboards (${data?.dashboardSnapshots?.length || 0})`, icon: LayoutDashboard },
    { id: 'conversations', label: `Conversations (${data?.conversations?.length || 0})`, icon: MessageSquare },
    { id: 'reports', label: `Reports & Exports (${data?.reports?.length || 0})`, icon: FileDown },
    { id: 'audit', label: `Activity Log (${data?.auditLogs?.length || 0})`, icon: ClipboardList },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#F2F3F5] tracking-tight">{t('history_title')}</h1>
        <p className="text-xs sm:text-sm text-[#A6AAB3] mt-1">{t('history_subtitle')}</p>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#2A2D35] pb-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                tab === item.id
                  ? 'bg-[#24272E] text-[#F2F3F5] border border-[#D6A84B]/50'
                  : 'text-[#A6AAB3] hover:text-[#F2F3F5] hover:bg-[#191B20]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[#D6A84B]" />
              {item.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="matte-card p-10 text-center text-xs text-[#A6AAB3]">Loading workspace history...</div>
      ) : (
        <>
          {/* TAB 1: Datasets & Version Comparison */}
          {tab === 'datasets' && (
            <div className="space-y-5">
              <div className="matte-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#2A2D35]">
                  <h2 className="text-sm font-semibold text-[#F2F3F5]">Saved Datasets & Versions</h2>
                </div>
                {datasets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#7A7F8A]">No datasets stored yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                        <tr>
                          <th className="py-2.5 px-4">Dataset</th>
                          <th className="py-2.5 px-4">Origin</th>
                          <th className="py-2.5 px-4 text-right">Records</th>
                          <th className="py-2.5 px-4 text-right">Columns</th>
                          <th className="py-2.5 px-4 text-right">Versions</th>
                          <th className="py-2.5 px-4">Last Updated</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#24272E]">
                        {datasets.map((ds: any) => (
                          <tr key={ds._id} className="hover:bg-[#24272E]/40">
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-[#F2F3F5]">{ds.name}</div>
                              <div className="text-[11px] text-[#7A7F8A]">{ds.originalFileName || ds.description}</div>
                            </td>
                            <td className="py-2.5 px-4 uppercase text-[11px] text-[#D6A84B]">{ds.sourceType}</td>
                            <td className="py-2.5 px-4 text-right font-mono">{ds.totalRecords?.toLocaleString()}</td>
                            <td className="py-2.5 px-4 text-right font-mono">{ds.totalColumns}</td>
                            <td className="py-2.5 px-4 text-right font-mono">{ds.versionCount}</td>
                            <td className="py-2.5 px-4 text-[#A6AAB3]">{new Date(ds.updatedAt).toLocaleString()}</td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleReopenDataset(ds._id)}
                                  className="btn-secondary py-1 px-2 text-xs"
                                >
                                  <ExternalLink className="w-3 h-3" /> Open
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    api.exportDataset(ds._id, 'csv', ds.activeVersionId, false, ds.name.replace(/\s+/g, '_'))
                                  }
                                  className="btn-secondary py-1 px-2 text-xs"
                                  title="Download CSV"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteId(ds._id)}
                                  className="btn-danger py-1 px-2 text-xs"
                                  title="Delete Dataset"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Version Comparison Tool */}
              <div className="matte-card p-5 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F2F3F5]">
                  <GitCompare className="w-4 h-4 text-[#D6A84B]" /> Compare Dataset Versions
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <select
                    value={compareDatasetId}
                    onChange={(e) => {
                      setCompareDatasetId(e.target.value);
                      setV1Id('');
                      setV2Id('');
                      setComparison(null);
                    }}
                    className="matte-select text-xs"
                  >
                    <option value="">Select dataset...</option>
                    {datasets.map((d: any) => (
                      <option key={d._id} value={d._id}>
                        {d.name} ({d.versionCount} versions)
                      </option>
                    ))}
                  </select>

                  <select value={v1Id} onChange={(e) => setV1Id(e.target.value)} className="matte-select text-xs">
                    <option value="">Base Version (V1)</option>
                    {compareVersionsList.map((v: any) => (
                      <option key={v._id} value={v._id}>
                        {v.label} ({v.recordCount} rows)
                      </option>
                    ))}
                  </select>

                  <select value={v2Id} onChange={(e) => setV2Id(e.target.value)} className="matte-select text-xs">
                    <option value="">Target Version (V2)</option>
                    {compareVersionsList.map((v: any) => (
                      <option key={v._id} value={v._id}>
                        {v.label} ({v.recordCount} rows)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={!compareDatasetId || !v1Id || !v2Id}
                    onClick={handleCompare}
                    className="btn-primary text-xs"
                  >
                    Compare Versions
                  </button>
                </div>

                {comparison && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    <div className="p-3 rounded bg-[#101114] border border-[#2A2D35]">
                      <div className="text-[11px] text-[#A6AAB3]">Record Delta</div>
                      <div className="text-lg font-semibold text-[#D6A84B] mt-0.5">
                        {comparison.comparison.recordDelta >= 0 ? '+' : ''}
                        {comparison.comparison.recordDelta}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-[#101114] border border-[#2A2D35]">
                      <div className="text-[11px] text-[#A6AAB3]">Original Rows Delta</div>
                      <div className="text-lg font-semibold text-[#F2F3F5] mt-0.5">
                        {comparison.comparison.originalDelta}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-[#101114] border border-[#2A2D35]">
                      <div className="text-[11px] text-[#A6AAB3]">Synthetic Rows Delta</div>
                      <div className="text-lg font-semibold text-[#F2F3F5] mt-0.5">
                        {comparison.comparison.syntheticDelta >= 0 ? '+' : ''}
                        {comparison.comparison.syntheticDelta}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-[#101114] border border-[#2A2D35]">
                      <div className="text-[11px] text-[#A6AAB3]">Manual Rows Delta</div>
                      <div className="text-lg font-semibold text-[#F2F3F5] mt-0.5">
                        {comparison.comparison.manualDelta >= 0 ? '+' : ''}
                        {comparison.comparison.manualDelta}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Generation Jobs */}
          {tab === 'generations' && (
            <div className="matte-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                    <tr>
                      <th className="py-2.5 px-4">Workflow</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Requested</th>
                      <th className="py-2.5 px-4 text-right">Generated</th>
                      <th className="py-2.5 px-4 text-right">Valid</th>
                      <th className="py-2.5 px-4">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#24272E]">
                    {(data?.generationJobs || []).map((job: any) => (
                      <tr key={job._id} className="hover:bg-[#24272E]/40">
                        <td className="py-2.5 px-4 font-medium text-[#F2F3F5] uppercase">{job.workflow?.replace('_', ' ')}</td>
                        <td className="py-2.5 px-4 text-[#D6A84B] uppercase">{job.status}</td>
                        <td className="py-2.5 px-4 text-right font-mono">{job.requestedCount}</td>
                        <td className="py-2.5 px-4 text-right font-mono">{job.generatedCount}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#5E9E8B]">{job.validCount}</td>
                        <td className="py-2.5 px-4 text-[#A6AAB3]">{new Date(job.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Scan Reports */}
          {tab === 'scans' && (
            <div className="matte-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                    <tr>
                      <th className="py-2.5 px-4">Summary</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                      <th className="py-2.5 px-4 text-right">Completeness</th>
                      <th className="py-2.5 px-4 text-right">Missing</th>
                      <th className="py-2.5 px-4 text-right">Duplicates</th>
                      <th className="py-2.5 px-4 text-right">Issues</th>
                      <th className="py-2.5 px-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#24272E]">
                    {(data?.scanReports || []).map((sc: any) => (
                      <tr key={sc._id} className="hover:bg-[#24272E]/40">
                        <td className="py-2.5 px-4 max-w-md truncate text-[#F2F3F5]">{sc.summary}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#D6A84B]">{sc.qualityScore}/100</td>
                        <td className="py-2.5 px-4 text-right font-mono">{sc.completenessPercent}%</td>
                        <td className="py-2.5 px-4 text-right font-mono">{sc.totalMissingCells}</td>
                        <td className="py-2.5 px-4 text-right font-mono">{sc.duplicateRowCount}</td>
                        <td className="py-2.5 px-4 text-right font-mono">{sc.issues?.length || 0}</td>
                        <td className="py-2.5 px-4 text-[#A6AAB3]">{new Date(sc.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Dashboard Snapshots */}
          {tab === 'dashboards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(data?.dashboardSnapshots || []).length === 0 ? (
                <div className="col-span-2 matte-card p-8 text-center text-xs text-[#7A7F8A]">
                  No dashboard snapshots exported yet. Export a report from the Overview page.
                </div>
              ) : (
                data.dashboardSnapshots.map((snap: any) => (
                  <div key={snap._id} className="matte-card p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-[#F2F3F5]">{snap.title}</div>
                      <div className="text-xs text-[#A6AAB3] mt-1">
                        {snap.widgets?.length || 0} charts · {new Date(snap.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
                        triggerBlobDownload(blob, `${snap.title.replace(/\s+/g, '_')}.json`);
                      }}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 5: AI Conversations */}
          {tab === 'conversations' && (
            <div className="matte-card overflow-hidden">
              <div className="divide-y divide-[#24272E]">
                {(data?.conversations || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#7A7F8A]">No conversations recorded yet.</div>
                ) : (
                  data.conversations.map((c: any) => (
                    <div key={c._id} className="p-4 flex items-center justify-between gap-4 hover:bg-[#24272E]/40">
                      <div>
                        <div className="text-sm font-medium text-[#F2F3F5]">{c.title}</div>
                        <div className="text-xs text-[#A6AAB3] mt-0.5">
                          Mode: <span className="uppercase text-[#D6A84B]">{c.mode}</span> · {c.messageCount} messages ·{' '}
                          {new Date(c.lastMessageAt).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/assistant?conversationId=${c._id}`)}
                        className="btn-secondary py-1.5 text-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Reopen
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 6: Reports & Exports */}
          {tab === 'reports' && (
            <div className="space-y-4">
              <div className="matte-card overflow-hidden">
                <div className="divide-y divide-[#24272E]">
                  {(data?.reports || []).length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#7A7F8A]">No reports or exports recorded yet.</div>
                  ) : (
                    data.reports.map((rep: any) => (
                      <div key={rep._id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#24272E]/40">
                        <div>
                          <div className="text-sm font-medium text-[#F2F3F5]">{rep.title}</div>
                          <div className="text-xs text-[#A6AAB3] mt-0.5">
                            {rep.reportType?.replace(/_/g, ' ')} · {rep.format?.toUpperCase()} · {rep.language?.toUpperCase()} ·{' '}
                            {new Date(rep.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingReport(rep)}
                            className="btn-secondary py-1.5 text-xs"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadReport(rep)}
                            className="btn-secondary py-1.5 text-xs"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {viewingReport && (
                <div className="matte-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2D35] pb-3">
                    <h3 className="text-sm font-semibold text-[#F2F3F5]">{viewingReport.title}</h3>
                    <div className="flex items-center gap-2">
                      <Languages className="w-3.5 h-3.5 text-[#D6A84B]" />
                      <select
                        disabled={translatingReport}
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handleTranslateReport(e.target.value);
                          e.target.value = '';
                        }}
                        className="matte-select py-1 text-xs"
                      >
                        <option value="">{translatingReport ? 'Translating...' : 'Translate Report...'}</option>
                        {LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.name} ({l.nativeName})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(viewingReport)}
                        className="btn-primary py-1 text-xs"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    </div>
                  </div>
                  <pre className="text-xs text-[#F2F3F5] whitespace-pre-wrap font-sans leading-relaxed max-h-96 overflow-y-auto">
                    {viewingReport.content}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* TAB 7: Manual Inserts & Audit Trail */}
          {tab === 'audit' && (
            <div className="matte-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                    <tr>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Summary</th>
                      <th className="py-2.5 px-4">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#24272E]">
                    {(data?.auditLogs || []).map((log: any) => (
                      <tr key={log._id} className="hover:bg-[#24272E]/40">
                        <td className="py-2.5 px-4 font-medium text-[#D6A84B] capitalize">{log.action?.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-4 capitalize text-[#A6AAB3]">{log.resourceType?.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-4 text-[#F2F3F5] max-w-md truncate">
                          {formatAuditDetails(log.details)}
                        </td>
                        <td className="py-2.5 px-4 text-[#A6AAB3]">{new Date(log.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete Dataset Permanently"
        description="This will remove the dataset and all its versions, records, scan reports, and dashboard snapshots."
        confirmLabel="Delete Dataset"
        loading={deleting}
        onConfirm={handleDeleteDataset}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
};
