// Textos que o Alexandre edita pelo console do Firebase, sem precisar de APK novo:
// Firestore → coleção "config" → documento "textos".
//   frases       (lista) — frases rápidas da mesa
//   frasesBots   (lista) — o que os bots mandam de vez em quando
//   lambretinha  (texto) — faixa quando alguém perde de 4 a 0
//   aviso        (texto) — recado na tela inicial (vazio = não mostra)
//   versaoAtual  (número) — última versão liberada na Play; quem estiver abaixo vê "Nova versão — Atualizar"
//   versaoMinima (número) — app Android abaixo dela fica bloqueado na tela "Atualize para continuar" (0 = desligado)
// O app lê ao abrir; se o Firebase falhar, usa os textos abaixo.
import { useSyncExternalStore } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { BOT_PHRASES, PHRASES } from './phrases';

export interface Texts {
  frases: string[];
  frasesBots: string[];
  lambretinha: string;
  aviso: string;
  versaoAtual: number;
  versaoMinima: number;
}

export const DEFAULT_TEXTS: Texts = {
  frases: PHRASES,
  frasesBots: BOT_PHRASES,
  lambretinha: '🛵 LAMBRETINHA!!!!',
  aviso: '',
  versaoAtual: 0,
  versaoMinima: 0,
};

let current: Texts = DEFAULT_TEXTS;
const listeners = new Set<() => void>();

function cleanList(v: unknown, fallback: string[]): string[] {
  if (!Array.isArray(v)) return fallback;
  const list = v.filter((x) => typeof x === 'string' && x.trim()).map((x) => (x as string).trim().slice(0, 60));
  return list.length ? list : fallback;
}

let loaded = false;
/** Lê os textos do Firebase (uma vez por abertura do app). Na 1ª vez cria o documento com os textos de hoje. */
export async function loadTexts(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const ref = doc(db, 'config', 'textos');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, DEFAULT_TEXTS).catch(() => {});
      return;
    }
    const d = snap.data() as Partial<Texts>;
    current = {
      frases: cleanList(d.frases, DEFAULT_TEXTS.frases),
      frasesBots: cleanList(d.frasesBots, DEFAULT_TEXTS.frasesBots),
      lambretinha: typeof d.lambretinha === 'string' && d.lambretinha.trim() ? d.lambretinha.trim() : DEFAULT_TEXTS.lambretinha,
      aviso: typeof d.aviso === 'string' ? d.aviso.trim() : '',
      versaoAtual: typeof (d as any).versaoAtual === 'number' ? (d as any).versaoAtual : 0,
      versaoMinima: typeof (d as any).versaoMinima === 'number' ? (d as any).versaoMinima : 0,
    };
    listeners.forEach((l) => l());
  } catch {
    loaded = false; // tenta de novo na próxima vez
  }
}

export function getTexts(): Texts {
  return current;
}

export function useTexts(): Texts {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}
