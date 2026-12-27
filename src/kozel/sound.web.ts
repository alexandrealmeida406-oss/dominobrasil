// Som no site / iPhone (Web Audio). O navegador só libera som depois do primeiro toque na tela.
import { Asset } from 'expo-asset';
import { getSoundPrefs, onSoundPrefs } from './soundPrefs';
import { MUSICA, SFX, Sfx, VOL_EFEITOS, VOL_MUSICA } from './soundFiles';

type Ctx = AudioContext;
let ctx: Ctx | null = null;
const buffers: Partial<Record<Sfx | 'musica', Promise<AudioBuffer | null>>> = {};
let musicSrc: AudioBufferSourceNode | null = null;
let musicGain: GainNode | null = null;
let musicWanted = false;
let started = false;

function getCtx(): Ctx | null {
  if (ctx) return ctx;
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC() as Ctx;
    const unlock = () => {
      ctx?.resume().catch(() => {});
      syncMusic();
    };
    ['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx?.suspend() : ctx?.resume()));
    onSoundPrefs(syncMusic);
  } catch {
    ctx = null;
  }
  return ctx;
}

function load(name: Sfx | 'musica'): Promise<AudioBuffer | null> {
  if (!buffers[name]) {
    const mod = name === 'musica' ? MUSICA : SFX[name];
    const url = Asset.fromModule(mod).uri;
    buffers[name] = fetch(url)
      .then((r) => r.arrayBuffer())
      .then(
        (a) =>
          new Promise<AudioBuffer | null>((res) => {
            try {
              // Safari antigo só aceita a forma com callbacks
              const p = getCtx()!.decodeAudioData(a, (b) => res(b), () => res(null));
              if (p && (p as any).catch) (p as any).catch(() => res(null));
            } catch {
              res(null);
            }
          }),
      )
      .catch(() => null);
  }
  return buffers[name]!;
}

export function playSfx(name: Sfx) {
  if (!getSoundPrefs().efeitos) return;
  const c = getCtx();
  if (!c) return;
  const pedido = performance.now();
  if (c.state !== 'running') c.resume().catch(() => {}); // o toque que abriu a partida ainda está liberando o som
  load(name).then((b) => {
    // som atrasado (navegador ainda bloqueado ou internet lenta) fica de fora — não toca fora de hora
    if (!ctx || ctx.state !== 'running' || performance.now() - pedido > 1500) return;
    if (!b) return;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = VOL_EFEITOS;
    src.buffer = b;
    src.connect(g).connect(ctx.destination);
    src.start();
  });
}

function stopMusic() {
  try {
    musicSrc?.stop();
  } catch {}
  musicSrc = null;
  started = false;
}

function syncMusic() {
  const c = getCtx();
  if (!c) return;
  const on = musicWanted && getSoundPrefs().musica;
  if (!on) return stopMusic();
  if (started) return;
  started = true;
  load('musica').then((b) => {
    if (!b || !ctx || !musicWanted || !getSoundPrefs().musica || musicSrc) {
      if (!musicSrc) started = false;
      return;
    }
    musicGain = ctx.createGain();
    musicGain.gain.value = VOL_MUSICA;
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = b;
    musicSrc.loop = true;
    musicSrc.connect(musicGain).connect(ctx.destination);
    musicSrc.start();
  });
}

export function setMusicActive(on: boolean) {
  musicWanted = on;
  if (on && getCtx()) (Object.keys(SFX) as Sfx[]).forEach((k) => load(k)); // partida abriu: deixa os sons prontos
  if (getCtx()) syncMusic();
}

// cria o áudio já na abertura: o primeiro toque em qualquer tela (ex.: "Contra bots") libera o som
if (typeof window !== 'undefined') getCtx();
