import { AlertCircle, RefreshCw } from "lucide-react";

export function GoldSpinner({
  size = "md",
  label,
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}) {
  const dims =
    size === "sm"
      ? "h-4 w-4 border-2"
      : size === "lg"
        ? "h-10 w-10 border-[3px]"
        : "h-6 w-6 border-2";
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center justify-center gap-2.5 ${className}`}
    >
      <span className={`gold-spinner inline-block shrink-0 ${dims}`} aria-hidden="true" />
      {label ? <span className="text-xs font-semibold text-navy/80">{label}</span> : null}
    </span>
  );
}

export function PageSkeleton() {
  return (
    <div className="container-page py-12 space-y-8" role="status" aria-busy="true">
      <div className="flex items-center gap-3">
        <GoldSpinner size="md" />
        <div className="skeleton-shimmer h-8 w-52 rounded-xl" />
      </div>
      <div className="skeleton-shimmer h-4 w-80 max-w-full rounded-lg" />
      <CardGridSkeleton count={3} />
    </div>
  );
}

export function CardGridSkeleton({ count = 3, columns = 3 }: { count?: number; columns?: 2 | 3 }) {
  const gridCols = columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";
  return (
    <div className={`grid gap-5 ${gridCols}`} role="status" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border bg-card p-6 shadow-soft space-y-3">
          <div className="skeleton-shimmer h-5 w-2/3 rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-full rounded-lg" />
          <div className="skeleton-shimmer h-3.5 w-5/6 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="rounded-3xl border bg-card p-5 shadow-soft space-y-3"
      role="status"
      aria-busy="true"
    >
      <div className="flex items-center gap-2 pb-2">
        <GoldSpinner size="sm" />
        <div className="skeleton-shimmer h-4 w-36 rounded-lg" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-4 gap-3 border-t pt-3">
          <div className="skeleton-shimmer h-4 rounded-lg" />
          <div className="skeleton-shimmer h-4 rounded-lg" />
          <div className="skeleton-shimmer h-4 rounded-lg" />
          <div className="skeleton-shimmer h-4 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function LoadErrorState({
  ar = true,
  message,
  onRetry,
}: {
  ar?: boolean;
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-lg rounded-3xl border-2 border-destructive/30 bg-card p-8 text-center shadow-soft"
    >
      <AlertCircle className="mx-auto mb-3 h-8 w-8 text-destructive" aria-hidden />
      <p className="font-serif text-lg font-bold text-navy">
        {message ||
          (ar
            ? "تعذر تحميل البيانات. يرجى المحاولة مرة أخرى."
            : "Could not load data. Please try again.")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-xs font-bold text-gold"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        {ar ? "حاول مرة أخرى" : "Try again"}
      </button>
    </div>
  );
}
