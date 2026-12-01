import { LABEL_LOGOS } from "../engine/brands";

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
          ? "inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--subtle)] py-0.5 pl-1.5 pr-2.5 text-[11.5px] font-semibold text-[var(--ink)]"
          : "inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] py-1 pl-1.5 pr-2.5 text-[11.5px] font-bold text-[var(--ink)]"
      }
    >
      {logo && (
        <img
          src={`/assets/logos/${logo.file}`}
          alt=""
          aria-hidden="true"
          className={
            logo.mode === "pad"
              ? "h-4 w-4 shrink-0 rounded-[4px] border border-[var(--line)] bg-white object-contain p-[2px]"
              : "h-4 w-4 shrink-0 rounded-[4px] object-cover"
          }
        />
      )}
      <span className={removed ? "line-through opacity-70" : ""}>{label}</span>
    </span>
  );
}
