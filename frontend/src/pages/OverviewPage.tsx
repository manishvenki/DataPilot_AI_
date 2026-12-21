import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  RefreshCw,
  Download,
  Upload,
  Database,
  Columns,
  AlertTriangle,
  Copy,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Filter,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { api, DashboardWidget, triggerBlobDownload } from '../lib/api';
import { DynamicChart } from '../components/DynamicChart';

export const OverviewPage: React.FC = () => {
  const { activeDatasetId, activeDataset, activeVersionId, t, language, pushNotification } = useApp();
  const navigate = useNavigate();

  const [dateField, setDateField] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterField, setFilterField] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [recordSource, setRecordSource] = useState('all');
  const [chartCategoryFilter, setChartCategoryFilter] = useState('all');
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'dashboard',
      activeDatasetId,
      activeVersionId,
      dateField,
      startDate,
      endDate,
      filterField,
      filterValue,
      recordSource,
    ],
    queryFn: () =>
      api.getDashboard(activeDatasetId!, {
        versionId: activeVersionId || undefined,
        dateField: dateField || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        filterField: filterField || undefined,
        filterValue: filterValue || undefined,
        recordSource: recordSource !== 'all' ? recordSource : undefined,
      }),
    enabled: Boolean(activeDatasetId),
  });

  const handleExportDashboard = async () => {
    if (!activeDatasetId || !data) return;
    setExporting(true);
    try {
      await api.saveDashboardSnapshot(activeDatasetId, {
        versionId: activeVersionId || activeDataset?.activeVersionId,
        title: `${activeDataset?.name || 'Dataset'} — Dashboard Report`,
        kpis: data.kpis,
        widgets: data.widgets,
        filters: { dateField, startDate, endDate, filterField, filterValue, recordSource },
        language,
      });

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const safeName = (activeDataset?.name || 'maya_dashboard').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerBlobDownload(blob, `${safeName}_dashboard_report.json`);
      pushNotification('Report Exported', 'Saved to History & Reports and downloaded.', 'success');
    } catch {
      pushNotification('Export Unavailable', 'Unable to export the report right now. Please try again.', 'error');
    } finally {
      setExporting(false);
    }
  };

  if (!activeDatasetId) {
    return (
      <div className="max-w-3xl mx-auto mt-14 matte-card p-10 text-center">
        <div className="w-12 h-12 rounded-lg bg-[#24272E] border border-[#D6A84B]/40 flex items-center justify-center mx-auto mb-4">
          <Database className="w-6 h-6 text-[#D6A84B]" />
        </div>
        <h1 className="text-xl font-semibold text-[#F2F3F5]">{t('overview_title')}</h1>
        <p className="text-sm text-[#A6AAB3] mt-2 max-w-lg mx-auto leading-relaxed">
          {t('empty_dataset_cta')}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => navigate('/workspace')} className="btn-primary">
            <Upload className="w-4 h-4" /> {t('btn_upload_dataset')}
          </button>
          <button type="button" onClick={() => navigate('/generate')} className="btn-secondary">
            <Sparkles className="w-4 h-4 text-[#D6A84B]" /> {t('nav_generate')}
          </button>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;
  const widgets: DashboardWidget[] = (data?.widgets || []).filter((w: DashboardWidget) =>
    chartCategoryFilter === 'all' ? true : w.category === chartCategoryFilter
  );
  const selectedFilterMeta = (data?.availableFilterFields || []).find(
    (f: { fieldId: string }) => f.fieldId === filterField
  );

  const kpiCards = [
    {
      label: t('kpi_total_records'),
      value: kpis ? kpis.totalRecords.toLocaleString() : '—',
      sub: kpis
        ? `${kpis.originalRecords} original · ${kpis.syntheticRecords} synthetic · ${kpis.manualRecords} manual`
        : '',
      icon: Database,
    },
    {
      label: t('kpi_total_columns'),
      value: kpis ? kpis.totalColumns.toLocaleString() : '—',
      sub: 'Active data columns',
      icon: Columns,
    },
    {
      label: t('kpi_missing_values'),
      value: kpis ? kpis.missingValues.toLocaleString() : '—',
      sub: 'Empty cells across dataset',
      icon: AlertTriangle,
    },
    {
      label: t('kpi_duplicates'),
      value: kpis ? kpis.duplicateRecords.toLocaleString() : '—',
      sub: 'Exact duplicate rows',
      icon: Copy,
    },
    {
      label: t('kpi_completeness'),
      value: kpis ? `${kpis.completenessPercent}%` : '—',
      sub: 'Filled data cells',
      icon: CheckCircle2,
      highlight: true,
    },
    {
      label: t('kpi_valid_records'),
      value: kpis ? kpis.validRecords.toLocaleString() : '—',
      sub: 'Verified valid rows',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#F2F3F5] tracking-tight">{t('overview_title')}</h1>
          <p className="text-xs sm:text-sm text-[#A6AAB3] mt-1">
            {activeDataset?.name}
            {data?.dataset?.versionLabel ? ` · ${data.dataset.versionLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {kpis?.lastUpdatedAt && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#191B20] border border-[#2A2D35] text-xs text-[#A6AAB3]">
              <Clock className="w-3.5 h-3.5 text-[#D6A84B]" />
              {t('kpi_last_updated')}: {new Date(kpis.lastUpdatedAt).toLocaleString()}
            </span>
          )}
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="btn-secondary text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('btn_refresh')}
          </button>
          <button
            type="button"
            onClick={handleExportDashboard}
            disabled={exporting || !data}
            className="btn-primary text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : t('btn_export_report')}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="matte-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-[#A6AAB3] font-medium">
                  {card.label}
                </span>
                <Icon className="w-4 h-4 text-[#D6A84B]" />
              </div>
              <div className={`mt-3 text-2xl font-semibold tracking-tight ${card.highlight ? 'text-[#D6A84B]' : 'text-[#F2F3F5]'}`}>
                {isLoading ? '...' : card.value}
              </div>
              <div className="mt-1.5 text-[11px] text-[#7A7F8A] truncate">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Dynamic Filters Bar */}
      <div className="matte-card p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#A6AAB3] mr-1">
          <Filter className="w-3.5 h-3.5 text-[#D6A84B]" /> Filters:
        </div>

        <select
          value={recordSource}
          onChange={(e) => setRecordSource(e.target.value)}
          className="matte-select py-1.5 text-xs"
          aria-label="Filter by record source"
        >
          <option value="all">All Record Sources</option>
          <option value="original">Original Records</option>
          <option value="synthetic">Synthetic Records</option>
          <option value="manual">Manual Records</option>
        </select>

        {(data?.availableFilterFields || []).length > 0 && (
          <>
            <select
              value={filterField}
              onChange={(e) => {
                setFilterField(e.target.value);
                setFilterValue('');
              }}
              className="matte-select py-1.5 text-xs max-w-[180px]"
              aria-label="Filter dimension"
            >
              <option value="">Dimension Filter...</option>
              {data.availableFilterFields.map((f: { fieldId: string; label: string }) => (
                <option key={f.fieldId} value={f.fieldId}>
                  {f.label}
                </option>
              ))}
            </select>

            {selectedFilterMeta && (
              <select
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
                className="matte-select py-1.5 text-xs max-w-[180px]"
                aria-label="Filter dimension value"
              >
                <option value="">All Values</option>
                {selectedFilterMeta.values.map((v: string) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          </>
        )}

        {(data?.availableDateFields || []).length > 0 && (
          <>
            <select
              value={dateField}
              onChange={(e) => setDateField(e.target.value)}
              className="matte-select py-1.5 text-xs max-w-[170px]"
              aria-label="Date field"
            >
              <option value="">Date Range Field...</option>
              {data.availableDateFields.map((df: { fieldId: string; label: string }) => (
                <option key={df.fieldId} value={df.fieldId}>
                  {df.label}
                </option>
              ))}
            </select>

            {dateField && (
              <>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="matte-input py-1.5 text-xs"
                  aria-label="Start date"
                />
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="matte-input py-1.5 text-xs"
                  aria-label="End date"
                />
              </>
            )}
          </>
        )}

        <select
          value={chartCategoryFilter}
          onChange={(e) => setChartCategoryFilter(e.target.value)}
          className="matte-select py-1.5 text-xs ml-auto"
          aria-label="Chart group filter"
        >
          <option value="all">All Chart Groups</option>
          <option value="operations">Operations & Status</option>
          <option value="financial">Financial & Fees</option>
          <option value="distribution">Category Distribution</option>
          <option value="trend">Time Trends</option>
          <option value="summary">Numeric Summaries</option>
        </select>

        {(dateField || filterField || recordSource !== 'all' || chartCategoryFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setDateField('');
              setStartDate('');
              setEndDate('');
              setFilterField('');
              setFilterValue('');
              setRecordSource('all');
              setChartCategoryFilter('all');
            }}
            className="text-xs text-[#D6A84B] hover:underline"
          >
            Reset
          </button>
        )}
      </div>

      {/* Dynamic Charts Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="matte-card h-[320px] animate-pulse bg-[#191B20]" />
          ))}
        </div>
      ) : widgets.length === 0 ? (
        <div className="matte-card p-10 text-center text-sm text-[#A6AAB3]">
          No visualizations match the active filters or column types.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {widgets.map((widget) => (
            <DynamicChart key={widget.id} widget={widget} />
          ))}
        </div>
      )}

      {/* Numeric Summaries Table */}
      {(data?.numericSummaries || []).length > 0 && (
        <div className="matte-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#2A2D35]">
            <h2 className="text-sm font-semibold text-[#F2F3F5]">Numeric Field Summaries</h2>
            <p className="text-xs text-[#A6AAB3] mt-0.5">Computed directly from non-empty numeric and currency columns</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#14161A] border-b border-[#2A2D35] text-[#A6AAB3]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Column</th>
                  <th className="py-2.5 px-4 font-medium text-right">Valid Count</th>
                  <th className="py-2.5 px-4 font-medium text-right">Sum</th>
                  <th className="py-2.5 px-4 font-medium text-right">Average</th>
                  <th className="py-2.5 px-4 font-medium text-right">Minimum</th>
                  <th className="py-2.5 px-4 font-medium text-right">Maximum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24272E]">
                {data.numericSummaries.map(
                  (row: { fieldId: string; label: string; count: number; sum: number; avg: number; min: number; max: number }) => (
                    <tr key={row.fieldId} className="hover:bg-[#24272E]/40">
                      <td className="py-2.5 px-4 font-medium text-[#F2F3F5]">{row.label}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#A6AAB3]">{row.count.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#F2F3F5]">{row.sum.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#D6A84B]">{row.avg.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#A6AAB3]">{row.min.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#A6AAB3]">{row.max.toLocaleString()}</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
