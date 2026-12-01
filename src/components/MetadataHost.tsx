import { useEffect, useRef } from "react";
import * as metaedit from "../metaedit";
import { scrubTracesBlob } from "../engine/cleaner";

interface MetadataHostProps {
  blob: Blob;
  filename: string;
  lastModified: number;
  onApplied: (newBlob: Blob, doneText: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export function MetadataHost({ blob, filename, lastModified, onApplied, onToast }: MetadataHostProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    metaedit.wireMetaPanel(el);
    void metaedit.openMetaFor(
      el,
      { name: filename, blob, type: blob.type || "image/jpeg", lastModified },
      {
        onReplace: onApplied,
        onScrub: scrubTracesBlob,
        onToast,
      },
    );
    return () => {
      metaedit.closeMetaPanel();
    };
  }, [blob, filename, lastModified, onApplied, onToast]);

  return (
    <div
      id="metaPanel"
      ref={hostRef}
      className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3"
    />
  );
}
