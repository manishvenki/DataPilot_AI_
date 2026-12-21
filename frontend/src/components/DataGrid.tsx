import React, { useState, useMemo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  ColumnDef,
  VisibilityState,
} from '@tanstack/react-table';
import {
  Search,
  Columns,
  ArrowUpDown,
  Edit3,
  Trash2,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { ColumnDefinition, DatasetRecordItem } from '../lib/api';

interface DataGridProps {
  columns: ColumnDefinition[];
  records: DatasetRecordItem[];
  total: number;
  page: number;
  totalPages: number;
  loading?: boolean;
  search: string;
  onSearchChange: (q: string) => void;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  onSortChange: (fieldId: string) => void;
  recordSource: string;
  onRecordSourceChange: (src: string) => void;
  filterField: string;
  filterValue: string;
  onFilterChange: (field: string, value: string) => void;
  onPageChange: (page: number) => void;
  onSaveEdit: (recordId: string, updatedData: Record<string, unknown>) => Promise<void>;
  onRequestDelete: (recordId: string) => void;
}

export const DataGrid: React.FC<DataGridProps> = ({
  columns,
  records,
  total,
  page,
  totalPages,
  loading,
  search,
  onSearchChange,
  sortBy,
  sortDir,
  onSortChange,
  recordSource,
  onRecordSourceChange,
  filterField,
  filterValue,
  onFilterChange,
  onPageChange,
  onSaveEdit,
  onRequestDelete,
}) => {
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [draftRow, setDraftRow] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);

  const startEdit = (rec: DatasetRecordItem) => {
    setEditingRowId(rec._id);
    setDraftRow({ ...rec.data });
  };

  const cancelEdit = () => {
    setEditingRowId(null);
    setDraftRow({});
  };

  const commitEdit = async (recordId: string) => {
    setSaving(true);
    try {
      await onSaveEdit(recordId, draftRow);
      setEditingRowId(null);
      setDraftRow({});
    } finally {
      setSaving(false);
    }
  };

  const tableColumns = useMemo<ColumnDef<DatasetRecordItem>[]>(() => {
    const metaCols: ColumnDef<DatasetRecordItem>[] = [
      {
        id: '__rowNum',
        header: '#',
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[#7A7F8A]">{row.original.rowIndex + 1}</span>
        ),
        enableHiding: false,
      },
      {
        id: '__source',
        header: 'Origin',
        cell: ({ row }) => {
          const src = row.original.recordSource;
          const badgeClass =
            src === 'synthetic'
              ? 'bg-[#D6A84B]/15 text-[#D6A84B] border-[#D6A84B]/35'
              : src === 'manual'
                ? 'bg-[#5E9E8B]/15 text-[#7DC7B1] border-[#5E9E8B]/35'
                : 'bg-[#24272E] text-[#A6AAB3] border-[#323640]';
          return (
            <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider border ${badgeClass}`}>
              {src}
            </span>
          );
        },
        enableHiding: true,
      },
    ];

    const dynamicCols: ColumnDef<DatasetRecordItem>[] = columns.map((col) => ({
      id: col.fieldId,
      header: () => (
        <button
          type="button"
          onClick={() => onSortChange(col.fieldId)}
          className="inline-flex items-center gap-1.5 text-left font-medium text-[#A6AAB3] hover:text-[#F2F3F5] whitespace-nowrap"
          title={`${col.displayLabel} (${col.dataType})`}
        >
          <span>{col.displayLabel}</span>
          <ArrowUpDown
            className={`w-3 h-3 ${sortBy === col.fieldId ? 'text-[#D6A84B]' : 'text-[#5A5F6B]'}`}
          />
        </button>
      ),
      cell: ({ row }) => {
        const isEditing = editingRowId === row.original._id;
        const val = isEditing ? draftRow[col.fieldId] : row.original.data?.[col.fieldId];

        if (isEditing) {
          return (
            <input
              value={val === null || val === undefined ? '' : String(val)}
              onChange={(e) => setDraftRow((prev) => ({ ...prev, [col.fieldId]: e.target.value }))}
              className="bg-[#101114] border border-[#D6A84B] rounded px-2 py-1 text-xs text-[#F2F3F5] min-w-[110px] w-full focus:outline-none"
            />
          );
        }

        if (val === null || val === undefined || val === '') {
          return <span className="text-[#5A5F6B] italic text-[11px]">Empty</span>;
        }
        return (
          <span className="text-xs text-[#F2F3F5] whitespace-nowrap max-w-[240px] truncate block" title={String(val)}>
            {String(val)}
          </span>
        );
      },
    }));

    const actionCol: ColumnDef<DatasetRecordItem> = {
      id: '__actions',
      header: 'Actions',
      enableHiding: false,
      cell: ({ row }) => {
        const isEditing = editingRowId === row.original._id;
        if (isEditing) {
          return (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => commitEdit(row.original._id)}
                className="p-1 rounded bg-[#D6A84B] text-[#101114] hover:bg-[#B9924B]"
                title="Save"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={cancelEdit}
                className="p-1 rounded bg-[#24272E] text-[#A6AAB3] hover:text-[#F2F3F5]"
                title="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        }
        return (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => startEdit(row.original)}
              className="p-1 rounded text-[#A6AAB3] hover:text-[#D6A84B] hover:bg-[#24272E]"
              title="Edit Row"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(row.original._id)}
              className="p-1 rounded text-[#A6AAB3] hover:text-[#F5A3A9] hover:bg-[#3B1E22]"
              title="Delete Row"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      },
    };

    return [...metaCols, ...dynamicCols, actionCol];
  }, [columns, editingRowId, draftRow, saving, sortBy, sortDir]);

  const table = useReactTable({
    data: records,
    columns: tableColumns,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="matte-card overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-[#2A2D35] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#7A7F8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search records..."
              className="matte-input w-full pl-8 py-1.5 text-xs"
            />
          </div>

          <select
            value={recordSource}
            onChange={(e) => onRecordSourceChange(e.target.value)}
            className="matte-select py-1.5 text-xs"
            aria-label="Filter by origin"
          >
            <option value="">All Origins</option>
            <option value="original">Original Only</option>
            <option value="synthetic">Synthetic Only</option>
            <option value="manual">Manual Only</option>
          </select>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#7A7F8A]" />
            <select
              value={filterField}
              onChange={(e) => onFilterChange(e.target.value, filterValue)}
              className="matte-select py-1.5 text-xs max-w-[160px]"
              aria-label="Filter column"
            >
              <option value="">Filter column...</option>
              {columns.map((c) => (
                <option key={c.fieldId} value={c.fieldId}>
                  {c.displayLabel}
                </option>
              ))}
            </select>
            {filterField && (
              <input
                value={filterValue}
                onChange={(e) => onFilterChange(filterField, e.target.value)}
                placeholder="Contains..."
                className="matte-input py-1.5 text-xs w-32"
              />
            )}
          </div>
        </div>

        {/* Column Visibility Toggle */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setColMenuOpen((o) => !o)}
            className="btn-secondary py-1.5 text-xs"
          >
            <Columns className="w-3.5 h-3.5" />
            Columns ({table.getVisibleLeafColumns().length - 2}/{columns.length})
          </button>

          {colMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 max-h-72 overflow-y-auto bg-[#191B20] border border-[#323640] rounded-lg shadow-matte z-30 p-3 space-y-1.5">
              <div className="flex items-center justify-between pb-2 border-b border-[#2A2D35] text-xs font-medium text-[#F2F3F5]">
                <span>Toggle Columns</span>
                <button
                  type="button"
                  onClick={() => setColumnVisibility({})}
                  className="text-[11px] text-[#D6A84B] hover:underline"
                >
                  Show All
                </button>
              </div>
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((col) => (
                  <label
                    key={col.id}
                    className="flex items-center gap-2 text-xs text-[#A6AAB3] hover:text-[#F2F3F5] cursor-pointer py-0.5"
                  >
                    <input
                      type="checkbox"
                      checked={col.getIsVisible()}
                      onChange={col.getToggleVisibilityHandler()}
                      className="accent-[#D6A84B]"
                    />
                    <span className="truncate">{columns.find((x) => x.fieldId === col.id)?.displayLabel || col.id}</span>
                  </label>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-[540px]">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#14161A] sticky top-0 z-10 border-b border-[#2A2D35]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    className="py-2.5 px-3.5 text-xs font-medium text-[#A6AAB3] border-r border-[#24272E] last:border-r-0 whitespace-nowrap"
                  >
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#24272E]">
            {loading ? (
              <tr>
                <td colSpan={table.getVisibleLeafColumns().length} className="py-12 text-center text-xs text-[#A6AAB3]">
                  Loading records...
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={table.getVisibleLeafColumns().length} className="py-12 text-center text-xs text-[#7A7F8A]">
                  No records match the current view.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-[#24272E]/45 transition-colors">
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="py-2 px-3.5 border-r border-[#24272E]/60 last:border-r-0 align-middle"
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-[#2A2D35] bg-[#14161A] flex items-center justify-between text-xs text-[#A6AAB3]">
        <div>
          Showing <span className="text-[#F2F3F5] font-medium">{records.length}</span> of{' '}
          <span className="text-[#F2F3F5] font-medium">{total.toLocaleString()}</span> records
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="btn-secondary py-1 px-2 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs text-[#F2F3F5]">
            Page {page} / {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="btn-secondary py-1 px-2 text-xs"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
