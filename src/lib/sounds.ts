// Tiny synthesised UI sounds via Web Audio. No assets to ship.
let ctx: AudioContext | null = null;
function getCtx() {
  if (typeof window === "undefined") return null;
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  return ctx;
}

function tone({ freq, dur, type = "sine", gain = 0.05 }: { freq: number; dur: number; type?: OscillatorType; gain?: number }) {
  const c = getCtx(); if (!c) return;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g).connect(c.destination);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.stop(c.currentTime + dur);
}

export const sfx = {
  tap: () => tone({ freq: 880, dur: 0.08, gain: 0.03 }),
  ok: () => { tone({ freq: 660, dur: 0.08 }); setTimeout(() => tone({ freq: 990, dur: 0.12 }), 70); },
  ding: () => tone({ freq: 1320, dur: 0.18, type: "triangle", gain: 0.04 }),
  alarm: () => { tone({ freq: 880, dur: 0.18 }); setTimeout(() => tone({ freq: 1100, dur: 0.18 }), 200); },
};
