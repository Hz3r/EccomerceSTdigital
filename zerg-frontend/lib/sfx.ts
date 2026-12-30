"use client";

import { useSyncExternalStore } from "react";

// Sonidos de los juegos, generados con Web Audio (sin archivos que descargar).
// El navegador solo deja sonar tras un gesto del usuario: el contexto se crea en el primer clic.
// La preferencia (con o sin sonido) se recuerda en este navegador.

const KEY = "zerg:sonido";
let ctx: AudioContext | null = null;
let enabled = true;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    enabled = localStorage.getItem(KEY) !== "off";
  } catch {
    // sin almacenamiento: sonido activado
  }
}

export function setSoundEnabled(value: boolean) {
  enabled = value;
  try {
    localStorage.setItem(KEY, value ? "on" : "off");
  } catch {
    // sin almacenamiento
  }
  listeners.forEach((l) => l());
}

/** Si el sonido está activado, y cómo cambiarlo. */
export function useSound() {
  const on = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => {
      load();
      return enabled;
    },
    () => true
  );
  return [on, setSoundEnabled] as const;
}

/** Prepara el audio. Hay que llamarlo dentro de un clic (antes de que empiece la animación). */
export function unlockSound() {
  load();
  if (!enabled || typeof window === "undefined") return;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, start: number, duration: number, options: { type?: OscillatorType; gain?: number; to?: number } = {}) {
  if (!ctx || !enabled) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime + start;
  osc.type = options.type ?? "triangle";
  osc.frequency.setValueAtTime(freq, t);
  if (options.to) osc.frequency.exponentialRampToValueAtTime(options.to, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(options.gain ?? 0.12, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

/** El "tic" de la flecha al pasar una clavija. `speed` (0 a 1) lo hace más agudo cuando gira rápido. */
export function playTick(speed = 0.5) {
  tone(700 + speed * 500, 0, 0.035, { type: "square", gain: 0.05 });
}

/** Arranque del giro: un barrido ascendente corto. */
export function playSpinStart() {
  tone(180, 0, 0.35, { type: "sawtooth", gain: 0.05, to: 620 });
}

/** Premio normal: arpegio ascendente. */
export function playWin() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 0.22, { gain: 0.11 }));
}

/** Premio mayor: fanfarria más larga con un brillo final. */
export function playBigWin() {
  [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => tone(f, i * 0.1, 0.3, { gain: 0.12 }));
  [2093, 2637, 3136].forEach((f, i) => tone(f, 0.7 + i * 0.07, 0.5, { type: "sine", gain: 0.06 }));
}

/** Sin premio: dos notas que bajan. */
export function playMiss() {
  tone(392, 0, 0.2, { gain: 0.08 });
  tone(294, 0.16, 0.32, { gain: 0.08 });
}

/** Ruido corto filtrado: la base del raspado y del golpeteo de la caja. */
function noise(start: number, duration: number, freq: number, gain: number) {
  if (!ctx || !enabled) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const out = ctx.createGain();
  out.gain.value = gain;
  source.connect(filter).connect(out).connect(ctx.destination);
  source.start(ctx.currentTime + start);
}

/** Raspado: un roce breve. Se llama mientras se raspa, ya espaciado por quien lo usa. */
export function playScratch() {
  noise(0, 0.07, 2600 + Math.random() * 1400, 0.09);
}

/** La caja se agita: tres golpecitos sordos. */
export function playRattle() {
  [0, 0.16, 0.32, 0.48].forEach((t, i) => noise(t, 0.06, 500 + i * 90, 0.16));
}

/** La tapa salta: un "pop" que sube. */
export function playPop() {
  tone(220, 0, 0.16, { type: "sine", gain: 0.16, to: 880 });
  noise(0, 0.09, 1800, 0.08);
}
