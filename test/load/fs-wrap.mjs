// Contador de operações do Firestore: embrulha as funções usadas pelo online.ts.
import * as F from 'firebase/firestore';
export * from 'firebase/firestore';
export const C = { reads: {}, writes: {}, deletes: {}, tx: 0, txRetries: 0, roomDocWrites: 0, errors: 0 };
const coll = (ref) => (ref?.path ?? ref?._path?.toString?.() ?? '?').split('/')[0];
const add = (o, k, n = 1) => (o[k] = (o[k] ?? 0) + n);
const markWrite = (ref) => { add(C.writes, coll(ref)); if (coll(ref) === 'kozelRooms') C.roomDocWrites++; };
export async function getDoc(ref) { add(C.reads, coll(ref)); return F.getDoc(ref); }
export async function getDocFromServer(ref) { add(C.reads, coll(ref)); return F.getDocFromServer(ref); }
export async function getDocs(q) { const s = await F.getDocs(q); add(C.reads, 'query', Math.max(1, s.size)); return s; }
export async function setDoc(ref, ...a) { markWrite(ref); return F.setDoc(ref, ...a); }
export async function updateDoc(ref, ...a) { markWrite(ref); return F.updateDoc(ref, ...a); }
export async function deleteDoc(ref) { add(C.deletes, coll(ref)); return F.deleteDoc(ref); }
export async function runTransaction(db, fn, opts) {
  C.tx++;
  let attempt = 0;
  return F.runTransaction(db, async (tx) => {
    if (attempt++ > 0) C.txRetries++;
    const w = {
      get: async (ref) => { add(C.reads, coll(ref)); return tx.get(ref); },
      set: (ref, ...a) => { markWrite(ref); tx.set(ref, ...a); return w; },
      update: (ref, ...a) => { markWrite(ref); tx.update(ref, ...a); return w; },
      delete: (ref) => { add(C.deletes, coll(ref)); tx.delete(ref); return w; },
    };
    return fn(w);
  }, opts);
}
export function writeBatch(db) {
  const b = F.writeBatch(db);
  const w = {
    set: (ref, ...a) => { markWrite(ref); b.set(ref, ...a); return w; },
    update: (ref, ...a) => { markWrite(ref); b.update(ref, ...a); return w; },
    delete: (ref) => { add(C.deletes, coll(ref)); b.delete(ref); return w; },
    commit: () => b.commit(),
  };
  return w;
}
