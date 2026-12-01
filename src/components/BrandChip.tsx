import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { LABEL_LOGOS, type BrandLogo, type OriginSummary } from "../engine/brands";
import { useI18n } from "../i18n";

interface BrandLogoMarkProps {
  logo: BrandLogo;
  size?: "sm" | "lg";
}

function BrandInlineSvg({ svgId, className }: { svgId: NonNullable<BrandLogo["svgId"]>; className: string }) {
  switch (svgId) {
    case "seedream":
      /* ByteDance / Seedream iconic 4-bar ascending teal-blue geometric mark */
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3" y="8" width="3.2" height="10" rx="1.2" fill="#325AB4" />
          <rect x="8" y="10.5" width="3.2" height="8.5" rx="1.2" fill="#3C8CE7" />
          <rect x="13" y="6.5" width="3.2" height="11" rx="1.2" fill="#00C4CC" />
          <rect x="18" y="4" width="3.2" height="14.5" rx="1.2" fill="#00E0C6" />
        </svg>
      );
    case "grok":
      /* xAI / Grok minimalist slash-ring mark */
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="none" stroke="#111111" strokeWidth="2.2" />
          <path d="M7.5 16.5L16.5 7.5" stroke="#111111" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case "recraft":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="4" y="4" width="7" height="7" rx="1.5" fill="#111111" />
          <rect x="13" y="4" width="7" height="7" rx="3.5" fill="#FF4D2E" />
          <rect x="4" y="13" width="7" height="7" rx="3.5" fill="#111111" />
          <rect x="13" y="13" width="7" height="7" rx="1.5" fill="#111111" />
        </svg>
      );
    case "bing":
      /* Microsoft 4-pane mark */
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3.5" y="3.5" width="7.8" height="7.8" rx="1" fill="#F25022" />
          <rect x="12.7" y="3.5" width="7.8" height="7.8" rx="1" fill="#7FBA00" />
          <rect x="3.5" y="12.7" width="7.8" height="7.8" rx="1" fill="#00A4EF" />
          <rect x="12.7" y="12.7" width="7.8" height="7.8" rx="1" fill="#FFB900" />
        </svg>
      );
    case "pika":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M6 4.5h6.5a5 5 0 0 1 0 10H9.5v5H6v-15Zm3.5 3.2v3.6h3a1.8 1.8 0 0 0 0-3.6h-3Z" fill="#7C3AED" />
        </svg>
      );
    case "hailuo":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#FF5C35" />
          <path d="M8 13.5c1.5-3.2 6.5-3.2 8 0" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "wan":
      /* Alibaba Wan / Qwen geometric mark */
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" fill="#635BFF" />
          <path d="M6.8 8.5L9.4 16l2.6-5.5 2.6 5.5 2.6-7.5" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "fal":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" fill="#111113" />
          <circle cx="12" cy="12" r="4.5" fill="#FFFFFF" />
        </svg>
      );
    case "pixverse":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" fill="#1D5BFF" />
          <polygon points="10,8 17,12 10,16" fill="#FFFFFF" />
        </svg>
      );
    case "c2pa":
      /* Content Credentials "cr" pin badge */
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M12 3a9 9 0 0 0-9 9v6.5A2.5 2.5 0 0 0 5.5 21H12a9 9 0 0 0 0-18Z" fill="#18181B" />
          <text x="12" y="15.2" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF" fontFamily="system-ui, sans-serif">
            cr
          </text>
        </svg>
      );
    case "camera":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3" y="6.5" width="18" height="13" rx="3" fill="#158059" />
          <circle cx="12" cy="13" r="3.6" fill="#FFFFFF" />
          <circle cx="12" cy="13" r="1.8" fill="#158059" />
          <rect x="8" y="4.5" width="8" height="2.4" rx="1" fill="#158059" />
        </svg>
      );
  }
}

export function BrandLogoMark({ logo, size = "sm" }: BrandLogoMarkProps) {
  const isLg = size === "lg";
  if (logo.file) {
    return (
      <img
        src={`/assets/logos/${logo.file}`}
        alt=""
        aria-hidden="true"
        className={
          isLg
            ? logo.mode === "pad"
              ? "h-9 w-9 shrink-0 rounded-[10px] border border-[var(--line)] bg-white object-contain p-1.5 shadow-2xs"
              : "h-9 w-9 shrink-0 rounded-[10px] border border-[var(--line)] object-cover shadow-2xs"
            : logo.mode === "pad"
              ? "h-4 w-4 shrink-0 rounded-[4px] border border-[var(--line)] bg-white object-contain p-[2px]"
              : "h-4 w-4 shrink-0 rounded-[4px] object-cover"
        }
      />
    );
  }
  if (logo.svgId) {
    return (
      <span
        className={
          isLg
            ? "grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-[var(--line)] bg-white p-1.5 shadow-2xs"
            : "grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border border-[var(--line)] bg-white p-[1.5px]"
        }
      >
        <BrandInlineSvg svgId={logo.svgId} className="h-full w-full" />
      </span>
    );
  }
  return null;
}

interface BrandChipProps {
  label: string;
  removed?: boolean;
}

export function BrandChip({ label, removed = false }: BrandChipProps) {
  const logo = LABEL_LOGOS[label];
  return (
    <span
      className={
        removed
          ? "inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--subtle)] py-0.5 pl-1.5 pr-2.5 text-[11px] font-semibold text-[var(--muted)]"
          : "inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] py-1 pl-1.5 pr-2.5 text-[11px] font-bold text-[var(--ink)]"
      }
    >
      {logo && <BrandLogoMark logo={logo} size="sm" />}
      <span>{label}</span>
    </span>
  );
}

interface OriginCardProps {
  origin: OriginSummary;
  removed: boolean;
}

export function OriginCard({ origin, removed }: OriginCardProps) {
  const { isEn, t } = useI18n();
  const headline = isEn
    ? origin.kind === "camera"
      ? `Shot with ${origin.displayName}`
      : `Made with ${origin.displayName}`
    : origin.headline;

  return (
    <div
      id="originCard"
      className="flex flex-col gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--bg)] p-2.5"
    >
      <div className="flex items-center gap-2.5">
        <BrandLogoMark logo={origin.logo} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <strong className="truncate text-[12.5px] font-extrabold tracking-tight text-[var(--ink)]">
              {headline}
            </strong>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                removed
                  ? "bg-[var(--clean-soft)] text-[var(--clean)]"
                  : origin.kind === "camera"
                    ? "bg-[var(--clean-soft)] text-[var(--clean)]"
                    : "bg-[var(--brand-soft)] text-[var(--brand)]"
              }`}
            >
              {removed ? (
                <>
                  <CheckCircle weight="duotone" className="h-3 w-3" />
                  {t("Dihapus", "Removed")}
                </>
              ) : (
                <>
                  <WarningCircle weight="duotone" className="h-3 w-3" />
                  {t("Terdeteksi", "Detected")}
                </>
              )}
            </span>
          </div>
          {origin.subtitle && (
            <p className="telemetry-mono truncate text-[10.5px] font-medium text-[var(--muted)]">
              {origin.subtitle}
            </p>
          )}
        </div>
      </div>

      {origin.techTraces.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-[var(--line)] pt-2">
          <span className="mr-0.5 text-[10px] font-semibold text-[var(--muted)]">
            {removed ? t("Jejak dihapus", "Traces removed") : t("Penanda", "Markers")}
          </span>
          {origin.techTraces.slice(0, 4).map(lbl => (
            <BrandChip key={lbl} label={lbl} removed={removed} />
          ))}
        </div>
      )}
    </div>
  );
}
