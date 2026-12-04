import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock, Ellipsis, Flame, History, Languages, Moon, Plus, ShieldCheck, Sun, Code } from "lucide-react";
import { useI18n } from "../i18n";

interface AppHeaderProps {
  dark: boolean;
  onToggleTheme: () => void;
  onAddFiles: () => void;
  onBack?: () => void;
  onHistory: () => void;
  onHelp?: () => void;
  fileName?: string;
  fileDetail?: string;
  saveHistory: boolean;
  onToggleSaveHistory: (next: boolean) => void;
  hasSession: boolean;
  onBurnSession: () => void;
  autoBurnMinutes: 0 | 5 | 15;
  autoBurnLeftSec: number | null;
  onCycleAutoBurn: () => void;
}

export function AppHeader({
  dark, onToggleTheme, onAddFiles, onBack, onHistory, onHelp, fileName, fileDetail, saveHistory, onToggleSaveHistory, hasSession,
  onBurnSession, autoBurnMinutes, autoBurnLeftSec, onCycleAutoBurn,
}: AppHeaderProps) {
  const { t, lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const editor = !!onBack;
  const timer = autoBurnLeftSec !== null
    ? `${Math.floor(autoBurnLeftSec / 60)}:${String(autoBurnLeftSec % 60).padStart(2, "0")}`
    : autoBurnMinutes ? `${autoBurnMinutes}m` : t("Mati", "Off");

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  const burn = () => { setOpen(false); onBurnSession(); };
  const burnAction = (compact: boolean) => (
    <button type="button" id="burnSessionBtn" onClick={burn}
      className={compact ? "sirna-icon-action sirna-danger-action" : "sirna-setting-row sirna-danger-action"}
      aria-label={t("Hapus sesi dan riwayat", "Clear session and history")}
      title={t("Hapus sesi dan riwayat (2×Esc)", "Clear session and history (2×Esc)")}>
      <Flame size={19} aria-hidden="true" />
      {!compact && <span>{t("Hapus sesi & riwayat", "Clear session & history")}</span>}
    </button>
  );

  return (
    <header ref={root} id={editor ? "editorTopBar" : "homeTopBar"} className="sirna-header">
      <div className="sirna-header-frame">
        <div className="sirna-header-glass">
          <div className="sirna-header-brand">
            {onBack ? (
              <button type="button" id="editorBackBtn" onClick={onBack} className="sirna-back-action"
                aria-label={t("Kembali ke beranda", "Back to home")}>
                <ArrowLeft size={20} aria-hidden="true" /><span className="sirna-header-file"><span className="sirna-header-filename" title={fileName}>{fileName || "Sirna"}</span>{fileDetail && <small>{fileDetail}</small>}</span>
              </button>
            ) : (
              <><img src="/assets/logo.svg" alt="" width={28} height={28} /><span>Sirna</span></>
            )}
          </div>
          <div className="sirna-header-actions">
            {hasSession && burnAction(true)}
            <button type="button" ref={trigger} id="headerSettingsBtn" className="sirna-icon-action"
              aria-label={autoBurnMinutes > 0 ? t(`Pengaturan · hapus sesi otomatis ${timer}`, `Settings · auto-clear ${timer}`) : t("Pengaturan dan lainnya", "Settings and more")}
              aria-expanded={open} aria-controls={open ? "headerSettingsPanel" : undefined}
              onClick={() => setOpen(v => !v)}>
              <Ellipsis size={23} aria-hidden="true" />
              {autoBurnMinutes > 0 && <span className="sirna-timer-dot" aria-hidden="true" title={timer} />}
            </button>
            {editor && <button type="button" id={editor ? "editorAddBtn" : "topAddBtn"} onClick={onAddFiles}
              className="sirna-add-action" aria-label={t("Tambah file", "Add files")}>
              <Plus size={19} aria-hidden="true" /><span>File</span>
            </button>}
          </div>
        </div>
        {open && (
          <div id="headerSettingsPanel" className="sirna-settings" role="group" aria-label={t("Pengaturan", "Settings")}>
            <div className="sirna-settings-heading">{t("Pengaturan", "Settings")}</div>
            <div className="sirna-setting-row">
              <Languages size={19} aria-hidden="true" /><span>{t("Bahasa", "Language")}</span>
              <div className="sirna-language-choice" role="group" aria-label={t("Bahasa", "Language")}>
                {(["id", "en"] as const).map(code => <button key={code} type="button" data-lang={code}
                  aria-label={code === "id" ? "Bahasa Indonesia" : "English"}
                  aria-pressed={lang === code} onClick={() => setLang(code)}>{code.toUpperCase()}</button>)}
              </div>
            </div>
            <button type="button" id={editor ? "editorThemeBtn" : "themeBtn"} className="sirna-setting-row"
              onClick={onToggleTheme} aria-pressed={dark}>
              {dark ? <Moon size={19} aria-hidden="true" /> : <Sun size={19} aria-hidden="true" />}
              <span>{t("Tampilan", "Appearance")}</span><small>{dark ? t("Gelap", "Dark") : t("Terang", "Light")}</small>
            </button>
            <button type="button" id={editor ? "editorHistoryBtn" : "homeHistoryBtn"} className="sirna-setting-row"
              onClick={() => { setOpen(false); onHistory(); }}>
              <History size={19} aria-hidden="true" /><span>{t("Riwayat", "Recent files")}</span>
            </button>
            <button type="button" id="ephemeralToggle" className="sirna-setting-row" role="switch" aria-checked={saveHistory} onClick={() => onToggleSaveHistory(!saveHistory)}><History size={19} aria-hidden="true" /><span>{t("Simpan riwayat lokal", "Save local history")}</span><small>{saveHistory ? t("Aktif", "On") : t("Mati", "Off")}</small></button>
            <button type="button" id="autoBurnBtn" className="sirna-setting-row" onClick={onCycleAutoBurn}
              aria-label={t(`Hapus sesi otomatis: ${timer}. Ketuk untuk mengganti durasi.`, `Auto-clear session: ${timer}. Tap to cycle duration.`)}>
              <Clock size={19} aria-hidden="true" /><span>{t("Hapus sesi otomatis", "Auto-clear session")}</span><small className="telemetry-mono">{timer}</small>
            </button>
            {onHelp && <button type="button" className="sirna-setting-row" onClick={() => { setOpen(false); onHelp(); }}><ShieldCheck size={19} aria-hidden="true" /><span>{t("Bantuan & privasi", "Help & privacy")}</span></button>}
            {!hasSession && burnAction(false)}
            <a className="sirna-setting-row" href="https://github.com/bobbyfch/sirna" target="_blank" rel="noopener noreferrer">
              <Code size={19} aria-hidden="true" /><span>{t("Kode sumber", "Source code")}</span>
            </a>
            <p className="sirna-settings-note"><ShieldCheck size={17} aria-hidden="true" />{t("Pemrosesan file berlangsung di perangkat.", "Files are processed on your device.")}</p>
          </div>
        )}
      </div>
    </header>
  );
}
