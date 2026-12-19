import { useState, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { BuildingColor, ProjectStatus } from '../lib/types';
import { getStatusLabel } from '../lib/engine';

export const WORLD_IMAGES = {
  hero: '/src/assets/images/pixel_world_hero_1797705909416.jpg',
  mascot: '/src/assets/images/pixel_guide_mascot_1797705909902.jpg',
  workshop: '/src/assets/images/pixel_workshop_banner_1797705910930.jpg',
  launch: '/src/assets/images/pixel_launch_banner_1797705911396.jpg',
  observatory: '/src/assets/images/pixel_observatory_banner_1797705911515.jpg',
  village: '/src/assets/images/pixel_app_village_1797705913508.jpg',
} as const;

export const BUILDING_PALETTES: Record<
  BuildingColor,
  { roof: string; wall: string; accent: string; label: string }
> = {
  meadow: { roof: '#257A4B', wall: '#E9F4EE', accent: '#1A5936', label: 'Meadow Green' },
  launch: { roof: '#1D5BD6', wall: '#E9F0FC', accent: '#1441A0', label: 'Launch Cobalt' },
  workshop: { roof: '#C96A08', wall: '#FDF2E4', accent: '#964E04', label: 'Workshop Amber' },
  observatory: { roof: '#0D8078', wall: '#E6F5F3', accent: '#095C56', label: 'Observatory Teal' },
  berry: { roof: '#A63A50', wall: '#FAEBEE', accent: '#7B2839', label: 'Berry Brick' },
  slate: { roof: '#475569', wall: '#EFF2F6', accent: '#334155', label: 'Slate Stone' },
};

export function WorldImage({
  src,
  alt,
  className = '',
  fallbackClassName = 'bg-gradient-to-br from-[#257A4B]/20 via-[#1D5BD6]/15 to-[#C96A08]/20',
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center text-sm text-[#5C6474] ${fallbackClassName} ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-pixel text-xs opacity-70">NAO ONE</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`pixel-art object-cover ${className}`}
    />
  );
}

export function StatusText({ status }: { status: ProjectStatus }) {
  const meta = getStatusLabel(status);
  const colorMap: Record<typeof meta.tone, string> = {
    emerald: 'text-[#1E633D]',
    blue: 'text-[#1D5BD6]',
    red: 'text-[#C52828]',
    amber: 'text-[#A85605]',
    slate: 'text-[#5C6474]',
  };
  const symbolMap: Record<typeof meta.tone, string> = {
    emerald: '●',
    blue: '◐',
    red: '▲',
    amber: '■',
    slate: '○',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${colorMap[meta.tone]}`}>
      <span aria-hidden="true" className="text-[10px] leading-none">
        {symbolMap[meta.tone]}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

export function HealthText({
  label,
}: {
  label: 'Healthy' | 'Attention Needed' | 'Offline' | 'Unknown';
}) {
  const styles: Record<typeof label, string> = {
    Healthy: 'text-[#1E633D]',
    'Attention Needed': 'text-[#A85605]',
    Offline: 'text-[#C52828]',
    Unknown: 'text-[#5C6474]',
  };
  return <span className={`font-semibold ${styles[label]}`}>{label}</span>;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2430]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="world-panel w-full max-w-md rounded-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {danger && (
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#C52828]/10 text-[#C52828]">
                <AlertTriangle className="h-5 w-5" />
              </div>
            )}
            <div>
              <h2 id="confirm-dialog-title" className="text-lg font-bold text-[#1E2430]">
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5C6474]">{message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="world-btn-secondary rounded-lg px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
              danger
                ? 'bg-[#C52828] hover:bg-[#A32020] border border-[#8E1B1B]'
                : 'world-btn-primary'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
