// Preferências de som (salvas no celular): efeitos das pedras e música do clube.
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SoundPrefs {
  efeitos: boolean;
  musica: boolean;
}
const KEY = 'dominoPonta.som.v1';
let prefs: SoundPrefs = { efeitos: true, musica: false }; // padrão: pedras com som, música desligada
const subs = new Set<(p: SoundPrefs) => void>();

// cada partida começa por uma música diferente (vai alternando e lembra no celular)
const PROX_KEY = 'dominoPonta.musicaProx.v1';
let prox = 0;
AsyncStorage.getItem(PROX_KEY)
  .then((v) => (prox = Number(v) || 0))
  .catch(() => {});
export function proximaMusica(total: number): number {
  const i = prox % total;
  prox = (i + 1) % total;
  AsyncStorage.setItem(PROX_KEY, String(prox)).catch(() => {});
  return i;
}

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (raw) {
      prefs = { ...prefs, ...JSON.parse(raw) };
      subs.forEach((f) => f(prefs));
    }
  })
  .catch(() => {});

export const getSoundPrefs = () => prefs;
export function setSoundPrefs(p: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...p };
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
  subs.forEach((f) => f(prefs));
}
export function onSoundPrefs(f: (p: SoundPrefs) => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
