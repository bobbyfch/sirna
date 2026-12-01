/* Tasteful, reduced-motion-safe celebratory micro-burst (lazy-loaded canvas-confetti, 0 KB initial bundle). */

let lastBurstAt = 0;

export async function celebratePrivacyWin(): Promise<void> {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const now = Date.now();
  /* Rate-limit so batch cleans never spam confetti */
  if (now - lastBurstAt < 3500) return;
  lastBurstAt = now;
  try {
    const mod = await import("canvas-confetti");
    const confetti = mod.default;
    confetti({
      particleCount: 26,
      spread: 58,
      startVelocity: 26,
      scalar: 0.78,
      ticks: 95,
      origin: { x: 0.82, y: 0.28 },
      colors: ["#1D5BFF", "#5B8CFF", "#158059", "#0B0B0D"],
      disableForReducedMotion: true,
    });
  } catch {
    /* ignore if canvas unavailable */
  }
}
