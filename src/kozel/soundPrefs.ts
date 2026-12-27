// Preferências de som (salvas no celular): efeitos das pedras e música de piseiro.
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SoundPrefs {
  efeitos: boolean;
  musica: boolean;
}
const KEY = 'dominoPonta.som.v1';
let prefs: SoundPrefs = { efeitos: true, musica: false }; // padrão: pedras com som, música desligada
const subs = new Set<(p: SoundPrefs) => void>();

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
