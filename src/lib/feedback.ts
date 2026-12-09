// Browser-only feedback: a bubble burst, a short vibration and (only if the user turned it on) a synthesized sound.
// No audio files: two tiny Web Audio tones. Everything is a no-op on the server or when unsupported.

const SOUND_KEY = "fx-sound";

export function soundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "1";
  } catch {
    return false;
  }
}
export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    /* private mode: the setting just doesn't stick */
  }
}

/** Light tap for keypads and toggles (phones only; ignored elsewhere). */
export function tap() {
  if (typeof navigator !== "undefined") navigator.vibrate?.(8);
}

let ctx: AudioContext | null = null;
function tone(freqs: [number, number], at: number, dur: number, gain = 0.12) {
  ctx ??= new AudioContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t0 = ctx.currentTime + at;
  o.type = "sine";
  o.frequency.setValueAtTime(freqs[0], t0);
  o.frequency.exponentialRampToValueAtTime(freqs[1], t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur);
}

/** "saved": a soft bloop. "ready": a two-note ding with a bigger burst. */
export function celebrate(kind: "saved" | "ready") {
  if (typeof window === "undefined") return;
  navigator.vibrate?.(kind === "ready" ? [20, 60, 30] : 15);
  if (soundOn()) {
    try {
      if (kind === "saved") tone([300, 720], 0, 0.14);
      else {
        tone([880, 880], 0, 0.5, 0.1);
        tone([1320, 1320], 0.12, 0.6, 0.08);
      }
    } catch {
      /* audio blocked: stay silent */
    }
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const burst = document.createElement("div");
  burst.className = "bubble-burst";
  burst.setAttribute("aria-hidden", "true");
  const n = kind === "ready" ? 18 : 10;
  for (let i = 0; i < n; i++) {
    const b = document.createElement("span");
    const angle = (i / n) * Math.PI * 2;
    const dist = 90 + ((i * 37) % 80);
    b.style.setProperty("--tx", `${Math.cos(angle) * dist}px`);
    b.style.setProperty("--ty", `${Math.sin(angle) * dist - 40}px`);
    b.style.setProperty("--s", `${8 + ((i * 5) % 14)}px`);
    b.style.animationDelay = `${(i % 4) * 30}ms`;
    burst.appendChild(b);
  }
  document.body.appendChild(burst);
  setTimeout(() => burst.remove(), 1200);
}
