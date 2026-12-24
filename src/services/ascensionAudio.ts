/**
 * Escalating synthesized Web Audio chimes/stings for each Sequence Ascension (9 -> 0).
 * Lightweight, zero external audio files, never throws when autoplay is locked.
 * Strictly respects the user's soundEffectsEnabled setting.
 */
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

// Escalating chord voicings (Hz) — higher rank (lower Sequence number) adds richer harmonics & shimmer
const SEQUENCE_CHORDS: Record<number, number[]> = {
  9: [293.66, 440.0],                              // D4 A4 — subtle titanium ping
  8: [329.63, 493.88, 659.25],                     // E4 B4 E5 — crystalline jade chime
  7: [349.23, 523.25, 698.46, 1046.5],             // F4 C5 F5 C6 — electric cyan arc
  6: [196.0, 293.66, 392.0, 587.33],               // G3 D4 G4 D5 — heavy cobalt anvil resonance
  5: [220.0, 329.63, 440.0, 523.25, 659.25],       // A3 E4 A4 C5 E5 — crimson velvet swell
  4: [246.94, 369.99, 493.88, 739.99, 987.77],     // B3 F#4 B4 F#5 B5 — amethyst rift chord
  3: [261.63, 392.0, 523.25, 783.99, 1046.5, 1318.5], // C4–E6 — silver-pearl starlight nova
  2: [293.66, 440.0, 587.33, 880.0, 1108.73, 1318.5], // D major 9 iridescent shimmer
  1: [146.83, 220.0, 293.66, 440.0, 587.33, 739.99],  // D3 solar-amber brass swell
  0: [110.0, 164.81, 220.0, 329.63, 440.0, 554.37, 659.25, 880.0], // Imperial crimson-gold eclipse chord
};

export function playAscensionChime(
  sequenceNumber: number,
  options?: {enabled?: boolean}
): boolean {
  if (options?.enabled === false) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    const seq = Math.max(0, Math.min(9, Math.floor(sequenceNumber)));
    const freqs = SEQUENCE_CHORDS[seq] ?? SEQUENCE_CHORDS[8];
    const now = ctx.currentTime;
    const isApex = seq === 0;
    const isHigh = seq <= 3;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(isApex ? 0.14 : isHigh ? 0.11 : 0.085, now + 0.04);
    master.gain.exponentialRampToValueAtTime(0.0001, now + (isApex ? 1.85 : isHigh ? 1.35 : 0.95));
    master.connect(ctx.destination);

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      osc.type = idx === 0 && seq <= 6 ? 'triangle' : 'sine';
      const stagger = idx * (isApex ? 0.055 : 0.04);
      osc.frequency.setValueAtTime(freq * (seq === 7 ? 0.99 : 1), now + stagger);
      if (seq === 7) {
        osc.frequency.exponentialRampToValueAtTime(freq, now + stagger + 0.08);
      }
      const peak = 0.28 / Math.sqrt(idx + 1);
      voiceGain.gain.setValueAtTime(0.0001, now + stagger);
      voiceGain.gain.linearRampToValueAtTime(peak, now + stagger + 0.025);
      voiceGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + stagger + (isApex ? 1.65 : isHigh ? 1.2 : 0.8)
      );
      osc.connect(voiceGain);
      voiceGain.connect(master);
      osc.start(now + stagger);
      osc.stop(now + stagger + (isApex ? 1.8 : 1.35));
    });
    return true;
  } catch {
    return false;
  }
}

export function playAltarSelectTick(options?: {enabled?: boolean}): void {
  if (options?.enabled === false) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // ignore
  }
}
