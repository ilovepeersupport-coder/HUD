'use client';

export function PanelSkeleton({ rows = 4, className = '' }: { rows?: number; className?: string }) {
  return (
    <div className={`space-y-2 p-3 ${className}`} aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="hud-skeleton h-3 rounded-sm"
          style={{ width: `${72 - i * 8}%`, animationDelay: `${i * 80}ms` }}
        />
      ))}
    </div>
  );
}

export function PanelEmpty({
  title = 'No data',
  detail,
}: {
  title?: string;
  detail?: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center font-hud-mono">
      <p className="text-[11px] tracking-[0.16em] text-cyan-400/80 uppercase">{title}</p>
      {detail && <p className="max-w-[28ch] text-[10px] text-slate-500">{detail}</p>}
    </div>
  );
}

export function PanelError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center font-hud-mono"
    >
      <p className="text-[11px] tracking-[0.16em] text-red-300/90 uppercase">Uplink fault</p>
      <p className="max-w-[36ch] text-[10px] text-slate-400">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 cursor-pointer rounded-sm border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-[10px] tracking-wider text-cyan-100 uppercase hover:bg-cyan-500/20"
        >
          Retry
        </button>
      )}
    </div>
  );
}
