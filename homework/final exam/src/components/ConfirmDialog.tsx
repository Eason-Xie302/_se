import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  details?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  details,
  confirmText = '確認',
  cancelText = '取消',
  variant = 'danger',
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!isOpen) return null;

  const confirmBtnClass =
    variant === 'danger'
      ? 'bg-[#E47B88] hover:bg-[#EB8E9A] text-[#0E1625] border-[#E47B88] font-semibold'
      : variant === 'warning'
        ? 'bg-[#E4B65F] hover:bg-[#ECC478] text-[#0E1625] border-[#E4B65F] font-semibold'
        : 'bg-[#8294F5] hover:bg-[#93A3F8] text-[#0E1625] border-[#8294F5] font-semibold';

  const iconWrapperClass =
    variant === 'danger'
      ? 'bg-[#E47B88]/15 text-[#E47B88] border-[#E47B88]/35'
      : variant === 'warning'
        ? 'bg-[#E4B65F]/15 text-[#E4B65F] border-[#E4B65F]/35'
        : 'bg-[#8294F5]/15 text-[#8294F5] border-[#8294F5]/35';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1625]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconWrapperClass}`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="text-base font-semibold text-[#EDF3FC]"
              >
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#9AABC2]">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded-lg p-1 text-[#9AABC2] hover:bg-[#131F32] hover:text-[#EDF3FC] transition-colors"
            aria-label="關閉視窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {details && (
          <div className="mt-4 rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-xs leading-relaxed text-[#9AABC2]">
            {details}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-2 text-sm font-medium text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`rounded-xl border px-4 py-2 text-sm transition-colors disabled:opacity-50 ${confirmBtnClass}`}
          >
            {isLoading ? '處理中...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}