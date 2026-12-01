import type { ScanResult } from "./engine/brands";
import type { CleanProfile } from "./engine/cleaner";
import type { ExportFormat, MediaKind, NamingMode, TargetSizeKB } from "./engine/media";
import type { Inspection } from "./inspection";

export type ToolId = "clean" | "redact" | "meta" | "watermark";
export type HomeMode = "all" | "redact" | "docs" | "text";
export type VersionLabel = "Asli" | "Bersih" | "Sensor" | "Metadata" | "Watermark";

export interface VersionEntry {
  label: VersionLabel;
  blob: Blob;
  url: string;
  mime: string;
  scan: ScanResult;
  lossless: boolean;
  note?: string;
}

export interface DocPreviewMeta {
  pageCount?: number;
  removedFields?: string[];
  annotationCount?: number;
  hasEmbeddedFiles?: boolean;
}

export type AiVerdict = "ai-detected" | "camera-c2pa" | "metadata-only" | "clean";

export interface MediaItem {
  id: number;
  file: File;
  kind: MediaKind;
  origUrl: string;
  status: "idle" | "cleaning" | "done" | "error";
  statusNote?: string;
  error?: string;
  alreadyClean?: boolean;
  aiVerdict: AiVerdict;
  origScan: ScanResult | null;
  origInspection: Inspection | null;
  currentInspection: Inspection | null;
  versions: VersionEntry[];
  currentVersion: VersionLabel;
  appliedSignature: string;
  watermarkNote?: string;
  docMeta?: DocPreviewMeta;
}

export interface ExportOptions {
  profile: CleanProfile;
  format: ExportFormat;
  quality: number;
  naming: NamingMode;
  targetSizeKB: TargetSizeKB;
}

export function optionSignature(opts: ExportOptions): string {
  return `${opts.profile}|${opts.format}|${opts.quality}|${opts.targetSizeKB}`;
}
