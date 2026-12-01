import type { ScanResult } from "./engine/brands";
import type { CleanProfile } from "./engine/cleaner";
import type { ExportFormat, NamingMode } from "./engine/media";
import type { Inspection } from "./inspection";

export type ToolId = "clean" | "meta" | "watermark";
export type VersionLabel = "Asli" | "Bersih" | "Metadata" | "Watermark";

export interface VersionEntry {
  label: VersionLabel;
  blob: Blob;
  url: string;
  mime: string;
  scan: ScanResult;
  lossless: boolean;
  note?: string;
}

export interface MediaItem {
  id: number;
  file: File;
  kind: "image" | "video";
  origUrl: string;
  status: "idle" | "cleaning" | "done" | "error";
  error?: string;
  origScan: ScanResult | null;
  origInspection: Inspection | null;
  currentInspection: Inspection | null;
  versions: VersionEntry[];
  currentVersion: VersionLabel;
  appliedSignature: string;
  watermarkNote?: string;
}

export interface ExportOptions {
  profile: CleanProfile;
  format: ExportFormat;
  quality: number;
  naming: NamingMode;
}

export function optionSignature(opts: ExportOptions): string {
  return `${opts.profile}|${opts.format}|${opts.quality}`;
}
