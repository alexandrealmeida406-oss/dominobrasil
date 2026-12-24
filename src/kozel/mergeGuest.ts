// Visitante que entra numa conta Google que já jogou antes: soma o histórico do visitante na
// conta Google — sempre de UID para UID (nunca pelo nome), uma vez só. As regras do Firestore
// conferem o "bilhete" (kozelMerge/{uidVisitante}) e que os números somados são exatamente os
// do visitante; o registro do visitante é apagado na mesma gravação (não fica duplicado).
import { doc, getDoc, increment, setDoc, writeBatch, DocumentData } from 'firebase/firestore';
import { db } from './firebase';

const STATS = ['kozelPlayers', 'kozelRealPlayers', 'kozelBotPlayers'] as const;
const COURSE = 'kozelCourse';

export interface MergePrep {
  from: string;
  code: string;
  stats: Partial<Record<(typeof STATS)[number], DocumentData>>;
  course: DocumentData | null;
}

function randomCode(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 56]).join('');
}

/** Ainda como visitante: lê o que ele tem e cria o bilhete. Devolve null se não há nada a somar. */
export async function prepareGuestMerge(guestUid: string): Promise<MergePrep | null> {
  const prep: MergePrep = { from: guestUid, code: randomCode(), stats: {}, course: null };
  for (const c of STATS) {
    const s = await getDoc(doc(db, c, guestUid)).catch(() => null);
    if (s?.exists() && (s.data().games ?? 0) > 0) prep.stats[c] = s.data();
  }
  const cs = await getDoc(doc(db, COURSE, guestUid)).catch(() => null);
  if (cs?.exists()) prep.course = cs.data();
  if (!Object.keys(prep.stats).length && !prep.course) return null;
  await setDoc(doc(db, 'kozelMerge', guestUid), { code: prep.code, createdAt: Date.now() });
  return prep;
}

/** Já na conta Google: soma tudo numa gravação só e apaga os registros do visitante. */
export async function runGuestMerge(prep: MergePrep, googleUid: string): Promise<void> {
  if (prep.from === googleUid) return;
  const b = writeBatch(db);
  for (const c of STATS) {
    const src = prep.stats[c];
    if (!src) continue;
    const mine = await getDoc(doc(db, c, googleUid)).catch(() => null);
    const base = mine?.exists() ? {} : { name: src.name ?? '', avatar: src.avatar ?? '', photo: src.photo ?? '' };
    b.set(
      doc(db, c, googleUid),
      {
        ...base,
        games: increment(src.games ?? 0),
        wins: increment(src.wins ?? 0),
        losses: increment(src.losses ?? 0),
        lambretasDadas: increment(src.lambretasDadas ?? 0),
        lambretasLevadas: increment(src.lambretasLevadas ?? 0),
        mergeFrom: prep.from,
        mergeCode: prep.code,
      },
      { merge: true },
    );
    b.delete(doc(db, c, prep.from));
  }
  if (prep.course) {
    const mine = await getDoc(doc(db, COURSE, googleUid)).catch(() => null);
    if (!mine?.exists()) b.set(doc(db, COURSE, googleUid), prep.course);
    b.delete(doc(db, COURSE, prep.from));
  }
  b.update(doc(db, 'kozelMerge', prep.from), { used: true, to: googleUid, proof: prep.code });
  await b.commit();
}
