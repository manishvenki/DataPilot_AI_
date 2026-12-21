import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Layers } from 'lucide-react';
import { ColumnDefinition } from '../lib/api';

const DATA_TYPES: ColumnDefinition['dataType'][] = [
  'string',
  'number',
  'currency',
  'date',
  'datetime',
  'email',
  'phone',
  'boolean',
  'category',
  'identifier',
];

interface SchemaReviewModalProps {
  open: boolean;
  preview: {
    previewId: string;
    fileName: string;
    fileFormat: string;
    totalRows: number;
    totalColumns: number;
    ignoredColumns: Array<{ originalLabel: string; reason: string }>;
    columns: ColumnDefinition[];
    detectedRelationships: Array<{ sourceField: string; targetField: string; relationship: string }>;
  } | null;
  committing: boolean;
  onCancel: () => void;
  onCommit: (payload: { previewId: string; name: string; description: string; columns: ColumnDefinition[] }) => void;
}

export const SchemaReviewModal: React.FC<SchemaReviewModalProps> = ({
  open,
  preview,
  committing,
  onCancel,
  onCommit,
}) => {
  const [name, setName] = useState(
    () => preview?.fileName.replace(/\.(csv|xlsx|xls|json)$/i, '').replace(/[_-]+/g, ' ') || ''
  );
  const [description, setDescription] = useState(() => (preview ? `Imported from ${preview.fileName}` : ''));
  const [columns, setColumns] = useState<ColumnDefinition[]>(() => preview?.columns || []);

  React.useEffect(() => {
    if (preview) {
      setName(preview.fileName.replace(/\.(csv|xlsx|xls|json)$/i, '').replace(/[_-]+/g, ' '));
      setDescription(`Imported from ${preview.fileName}`);
      setColumns(preview.columns);
    }
  }, [preview]);

  if (!open || !preview) return null;

  const updateCol = (index: number, patch: Partial<ColumnDefinition>) => {
    setColumns((prev) => prev.map((c, idx) => (idx === index ? { ...c, ...patch } : c)));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#191B20] border border-[#323640] rounded-lg shadow-matte flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2A2D35] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F2F3F5] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D6A84B]" />
              Review Detected Schema Before Import
            </h2>
            <p className="text-xs text-[#A6AAB3] mt-0.5">
              {preview.fileName} • {preview.totalRows.toLocaleString()} rows • {columns.length} active columns detected
            </p>
          </div>
          <button type="button" onClick={onCancel} className="text-[#A6AAB3] hover:text-[#F2F3F5]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Dataset Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="matte-input w-full" />
            </div>
            <div>
              <label className="block text-xs text-[#A6AAB3] mb-1">Description</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} className="matte-input w-full" />
            </div>
          </div>

          {preview.ignoredColumns.length > 0 && (
            <div className="p-3.5 rounded-md bg-[#24272E] border border-[#323640]">
              <div className="flex items-center gap-2 text-xs font-medium text-[#D6A84B]">
                <AlertCircle className="w-4 h-4" />
                {preview.ignoredColumns.length} column(s) automatically excluded
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {preview.ignoredColumns.map((ic, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 rounded text-[11px] bg-[#191B20] border border-[#2E323B] text-[#A6AAB3]"
                  >
                    {ic.originalLabel} — <span className="text-[#7A7F8A]">{ic.reason}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="border border-[#2A2D35] rounded-md overflow-hidden">
            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#14161A] sticky top-0 z-10 border-b border-[#2A2D35]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">#</th>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">Column Label</th>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">Group</th>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">Detected Type</th>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">Required</th>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">Missing</th>
                    <th className="py-2.5 px-3 font-medium text-[#A6AAB3]">Sample Values</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#24272E]">
                  {columns.map((col, idx) => (
                    <tr key={col.fieldId} className="hover:bg-[#24272E]/40">
                      <td className="py-2 px-3 text-[#7A7F8A] font-mono">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <input
                          value={col.displayLabel}
                          onChange={(e) => updateCol(idx, { displayLabel: e.target.value })}
                          className="bg-[#101114] border border-[#2E323B] rounded px-2 py-1 text-xs text-[#F2F3F5] w-48 focus:outline-none focus:border-[#D6A84B]"
                        />
                      </td>
                      <td className="py-2 px-3 text-[#A6AAB3]">{col.groupHeading || '—'}</td>
                      <td className="py-2 px-3">
                        <select
                          value={col.dataType}
                          onChange={(e) =>
                            updateCol(idx, { dataType: e.target.value as ColumnDefinition['dataType'] })
                          }
                          className="bg-[#101114] border border-[#2E323B] rounded px-2 py-1 text-xs text-[#F2F3F5] focus:outline-none focus:border-[#D6A84B]"
                        >
                          {DATA_TYPES.map((dt) => (
                            <option key={dt} value={dt}>
                              {dt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="checkbox"
                          checked={col.required}
                          onChange={(e) => updateCol(idx, { required: e.target.checked, nullable: !e.target.checked })}
                          className="accent-[#D6A84B]"
                        />
                      </td>
                      <td className="py-2 px-3 text-[#A6AAB3] font-mono">{col.missingCount}</td>
                      <td className="py-2 px-3 text-[#7A7F8A] max-w-[240px] truncate">
                        {col.sampleValues.slice(0, 3).join(', ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#2A2D35] bg-[#14161A] flex items-center justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={committing} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={committing || !name.trim()}
            onClick={() => onCommit({ previewId: preview.previewId, name: name.trim(), description, columns })}
            className="btn-primary"
          >
            <CheckCircle2 className="w-4 h-4" />
            {committing ? 'Importing to Workspace...' : `Confirm & Import (${preview.totalRows} rows)`}
          </button>
        </div>
      </div>
    </div>
  );
};
