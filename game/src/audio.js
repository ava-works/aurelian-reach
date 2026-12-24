// Tiny WebAudio synth: footsteps, chimes, combat thuds and a slow
// pentatonic wander melody. No audio files, no network.
let ctx = null;
let musicTimer = 0;
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3];
export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}
function tone(freq, dur, type, gain, slideTo) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}
export function sfx(name) {
  if (!ensureAudio()) return;
  if (name === "step") tone(90 + Math.random() * 30, 0.07, "triangle", 0.015);
  if (name === "swing") tone(520, 0.12, "sawtooth", 0.02, 180);
  if (name === "hit") tone(140, 0.14, "square", 0.05, 70);
  if (name === "hurt") tone(220, 0.2, "square", 0.05, 110);
  if (name === "coin") { tone(988, 0.09, "sine", 0.05); setTimeout(() => tone(1319, 0.14, "sine", 0.05), 70); }
  if (name === "quest") [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.22, "sine", 0.05), i * 110));
  if (name === "discover") [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.05), i * 130));
  if (name === "splash") tone(300, 0.25, "sine", 0.03, 90);
  if (name === "talk") tone(660, 0.08, "sine", 0.03, 880);
}
export function updateMusic(dt, night) {
  if (!ctx) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  musicTimer = night ? 2.6 : 1.9;
  const base = night ? 0.5 : 1;
  const note = SCALE[Math.floor(Math.random() * SCALE.length)] * base;
  tone(note, 1.6, "sine", 0.022);
  if (Math.random() > 0.6) tone(note * 1.5, 1.2, "triangle", 0.012);
}
