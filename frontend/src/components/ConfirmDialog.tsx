import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#191B20] border border-[#323640] rounded-lg shadow-matte overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2A2D35] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className={`w-4 h-4 ${danger ? 'text-[#F5A3A9]' : 'text-[#D6A84B]'}`} />
            <h3 className="text-sm font-semibold text-[#F2F3F5]">{title}</h3>
          </div>
          <button type="button" onClick={onCancel} className="text-[#A6AAB3] hover:text-[#F2F3F5]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">
          <p className="text-sm text-[#A6AAB3] leading-relaxed">{description}</p>
          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" onClick={onCancel} disabled={loading} className="btn-secondary">
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className={danger ? 'btn-danger' : 'btn-primary'}
            >
              {loading ? 'Processing...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
