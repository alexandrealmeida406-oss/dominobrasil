// Testes das regras do Firestore (QA DOM-01) — rodam no emulador, no GitHub Actions.
// Não tocam no Firebase de verdade.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, writeBatch, increment, deleteDoc, getDoc, getDocs, collection, query, where, limit } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-clube',
  firestore: { rules: readFileSync(process.env.RULES || 'firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore(); // as duas rodadas usam o mesmo emulador
const P = ['ana', 'bia', 'caio', 'duda'];
const STRICT = process.env.RULES === 'firestore.strict.rules';
console.log('Regras:', process.env.RULES || 'firestore.rules', STRICT ? '(definitivas)' : '(transição)');
let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '-', e?.message ?? e); }
}
async function seedRoom(code, phase = 'playing', players = P) {
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'kozelRooms', code), {
      hostUid: players[0], playerUids: players, capacity: 4, status: 'playing', game: { phase },
    });
  });
}
const res = (code, won, extra = {}) => ({
  name: 'x', games: increment(1), wins: increment(won ? 1 : 0), losses: increment(won ? 0 : 1),
  lambretasDadas: increment(0), lambretasLevadas: increment(0), updatedAt: 1, lastRoom: code, ...extra,
});
const db = (uid) => env.authenticatedContext(uid).firestore();

// 1) fim de partida legítimo: mesa vira gameOver e os 4 (+ reais + duplas) somam juntos
await t('fim de partida válido grava os 4 jogadores, duplas reais e duplas', async () => {
  await seedRoom('R1');
  const f = db('ana'); const b = writeBatch(f);
  b.update(doc(f, 'kozelRooms', 'R1'), { 'game.phase': 'gameOver' });
  P.forEach((u, i) => {
    b.set(doc(f, 'kozelPlayers', u), res('R1', i % 2 === 0), { merge: true });
    b.set(doc(f, 'kozelRealPlayers', u), res('R1', i % 2 === 0), { merge: true });
  });
  b.set(doc(f, 'kozelPairs', 'ana__caio'), res('R1', true, { uids: ['ana', 'caio'] }), { merge: true });
  b.set(doc(f, 'kozelPairs', 'bia__duda'), res('R1', false, { uids: ['bia', 'duda'] }), { merge: true });
  b.set(doc(f, 'kozelRealPairs', 'ana__caio'), res('R1', true, { uids: ['ana', 'caio'] }), { merge: true });
  b.set(doc(f, 'kozelRealPairs', 'bia__duda'), res('R1', false, { uids: ['bia', 'duda'] }), { merge: true });
  await assertSucceeds(b.commit());
});
// 2) recarregar/repetir não duplica: a mesa já está em gameOver
await t('repetir o resultado com a mesa já encerrada é recusado' + (STRICT ? '' : ' (Duplas Reais; no ranking geral só nas definitivas)'), async () => {
  const f = db('ana');
  await assertFails(setDoc(doc(f, 'kozelRealPlayers', 'ana'), res('R1', true), { merge: true }));
  if (STRICT) await assertFails(setDoc(doc(f, 'kozelPlayers', 'ana'), res('R1', true), { merge: true }));
});
// 3) somar sem a mesa acabar nesta mesma gravação
await t('somar vitória sem encerrar a mesa é recusado', async () => {
  await seedRoom('R2');
  await assertFails(setDoc(doc(db('ana'), 'kozelPlayers', 'ana'), res('R2', true), { merge: true }));
});
// 4) inflar números
await t('+5 vitórias de uma vez é recusado', async () => {
  await seedRoom('R3');
  const f = db('ana'); const b = writeBatch(f);
  b.update(doc(f, 'kozelRooms', 'R3'), { 'game.phase': 'gameOver' });
  b.set(doc(f, 'kozelPlayers', 'ana'), { ...res('R3', true), wins: increment(5) }, { merge: true });
  await assertFails(b.commit());
});
await t('vitória e derrota na mesma partida é recusado', async () => {
  await seedRoom('R4');
  const f = db('ana'); const b = writeBatch(f);
  b.update(doc(f, 'kozelRooms', 'R4'), { 'game.phase': 'gameOver' });
  b.set(doc(f, 'kozelPlayers', 'ana'), { ...res('R4', true), losses: increment(1) }, { merge: true });
  await assertFails(b.commit());
});
// 5) quem não está na mesa
await t('quem não está na mesa não grava resultado', async () => {
  await seedRoom('R5');
  const f = db('intruso'); const b = writeBatch(f);
  b.update(doc(f, 'kozelRooms', 'R5'), { 'game.phase': 'gameOver' });
  b.set(doc(f, 'kozelPlayers', 'intruso'), res('R5', true), { merge: true });
  await assertFails(b.commit());
});
await t('membro não grava resultado para alguém de fora da mesa', async () => {
  await seedRoom('R6');
  const f = db('ana'); const b = writeBatch(f);
  b.update(doc(f, 'kozelRooms', 'R6'), { 'game.phase': 'gameOver' });
  b.set(doc(f, 'kozelPlayers', 'amigo'), res('R6', true), { merge: true });
  await assertFails(b.commit());
});
await t('mesa que não existe é recusada', async () => {
  await assertFails(setDoc(doc(db('ana'), 'kozelPlayers', 'ana'), res('NAO_EXISTE', true), { merge: true }));
});
// 6) leitura e exclusão (DOM-02)
await t('ranking é lido por quem está logado', async () => {
  await assertSucceeds(getDoc(doc(db('zé'), 'kozelPlayers', 'ana')));
});
await t('ranking não é lido sem login', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'kozelPlayers', 'ana')));
});
await t('cada um apaga o próprio ranking', async () => {
  await assertSucceeds(deleteDoc(doc(db('bia'), 'kozelPlayers', 'bia')));
  await assertSucceeds(deleteDoc(doc(db('bia'), 'kozelRealPlayers', 'bia')));
});
await t('ninguém apaga o ranking dos outros', async () => {
  await assertFails(deleteDoc(doc(db('bia'), 'kozelPlayers', 'ana')));
});
await t('duplas: só quem é da dupla apaga', async () => {
  await assertFails(deleteDoc(doc(db('bia'), 'kozelPairs', 'ana__caio')));
  await assertSucceeds(deleteDoc(doc(db('caio'), 'kozelPairs', 'ana__caio')));
});
// 7) segunda partida na mesma mesa (revanche) volta a valer
await t('revanche: nova partida na mesma mesa soma de novo', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'kozelRooms', 'R1'), { game: { phase: 'playing' } }, { merge: true });
  });
  const f = db('caio'); const b = writeBatch(f);
  b.update(doc(f, 'kozelRooms', 'R1'), { 'game.phase': 'gameOver' });
  b.set(doc(f, 'kozelPlayers', 'ana'), res('R1', false), { merge: true });
  await assertSucceeds(b.commit());
});

// 8) versões antigas do app (sem lastRoom): aceitas só na transição
await t(STRICT ? 'formato antigo (sem lastRoom) é recusado nas regras definitivas' : 'formato antigo (sem lastRoom) ainda é aceito na transição', async () => {
  const { lastRoom, ...old } = res('R9', true);
  const w = setDoc(doc(db('ana'), 'kozelPlayers', 'ana'), old, { merge: true });
  await (STRICT ? assertFails(w) : assertSucceeds(w));
});
await t('Duplas Reais nunca aceita o formato antigo', async () => {
  const { lastRoom, ...old } = res('R9', true);
  await assertFails(setDoc(doc(db('ana'), 'kozelRealPlayers', 'ana'), old, { merge: true }));
});

// 9) importação das partidas antigas: só o administrador
await t('importação antiga: só o administrador grava em Duplas Reais', async () => {
  const adm = env.authenticatedContext('adm', { email: 'alexandre.almeida406@gmail.com', email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(adm, 'kozelRealPlayers', 'erick'), { name: 'Erick', games: 3, wins: 2, losses: 1 }, { merge: true }));
  await assertSucceeds(setDoc(doc(adm, 'config', 'realBackfill'), { at: 1 }));
  const fake = env.authenticatedContext('x', { email: 'alexandre.almeida406@gmail.com', email_verified: false }).firestore();
  await assertFails(setDoc(doc(fake, 'kozelRealPlayers', 'x'), { name: 'x', games: 99 }, { merge: true }));
  await assertFails(setDoc(doc(db('zé'), 'config', 'realBackfill2'.slice(0, 12)), { at: 1 }));
});

// 10) bilhete de login do iPhone (atalho → Safari)
await t('bilhete de login: só o dono lê; Safari preenche uma vez; ninguém lê o dos outros', async () => {
  const code = 'abcdefghijklmnopqrstuvwxyz';
  await assertSucceeds(setDoc(doc(db('pwa'), 'kozelLogin', code), { owner: 'pwa', createdAt: Date.now() }));
  await assertFails(setDoc(doc(db('pwa'), 'kozelLogin', 'curto'), { owner: 'pwa', createdAt: Date.now() }));
  await assertFails(getDoc(doc(db('safari'), 'kozelLogin', code)));
  await assertSucceeds(updateDoc(doc(db('safari'), 'kozelLogin', code), { idToken: 'tok', at: 1 }));
  await assertFails(updateDoc(doc(db('ladrao'), 'kozelLogin', code), { idToken: 'outro', at: 2 }));
  await assertSucceeds(getDoc(doc(db('pwa'), 'kozelLogin', code)));
  await assertSucceeds(deleteDoc(doc(db('pwa'), 'kozelLogin', code)));
});

// 11) duplas reais: formato antigo nunca; marcador real* só admin
await t('duplas reais: sem partida válida é recusado; marcador realPairsBackfill só admin', async () => {
  const { lastRoom, ...old } = res('R9', true, { uids: ['ana', 'caio'] });
  await assertFails(setDoc(doc(db('ana'), 'kozelRealPairs', 'ana__caio'), old, { merge: true }));
  await assertFails(setDoc(doc(db('ana'), 'config', 'realPairsBackfill'), { at: 1 }));
  const adm = env.authenticatedContext('adm', { email: 'alexandre.almeida406@gmail.com', email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(adm, 'kozelRealPairs', 'x__y'), { uids: ['x', 'y'], games: 1 }, { merge: true }));
  await assertSucceeds(setDoc(doc(adm, 'config', 'realPairsBackfill'), { at: 1 }));
});

// 12) visitante → conta Google: soma de UID para UID, uma vez, com bilhete
async function seedMerge() {
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore();
    await setDoc(doc(f, 'kozelPlayers', 'vis'), { name: 'Vis', games: 3, wins: 2, losses: 1, lambretasDadas: 1, lambretasLevadas: 0 });
    await setDoc(doc(f, 'kozelPlayers', 'goo'), { name: 'Goo', games: 5, wins: 1, losses: 4, lambretasDadas: 0, lambretasLevadas: 1, lastRoom: 'R1' });
    await setDoc(doc(f, 'kozelMerge', 'vis'), { code: 'CODIGOcodigoCODIGOcodigo', createdAt: Date.now() });
  });
}
function mergeBatch(f, extra = {}, opts = {}) {
  const b = writeBatch(f);
  b.set(doc(f, 'kozelPlayers', 'goo'), { games: increment(3), wins: increment(2), losses: increment(1), lambretasDadas: increment(1), lambretasLevadas: increment(0), mergeFrom: 'vis', mergeCode: 'CODIGOcodigoCODIGOcodigo', ...extra }, { merge: true });
  if (!opts.keepSource) b.delete(doc(f, 'kozelPlayers', 'vis'));
  b.update(doc(f, 'kozelMerge', 'vis'), { used: true, to: 'goo', proof: extra.mergeCode ?? 'CODIGOcodigoCODIGOcodigo' });
  return b;
}
await t('merge: código errado é recusado', async () => {
  await seedMerge();
  await assertFails(mergeBatch(db('goo'), { mergeCode: 'errado' }).commit());
});
await t('merge: inflar números é recusado', async () => {
  await seedMerge();
  // na transição o app antigo ainda grava livre (brecha conhecida); nas definitivas é recusado
  const w = mergeBatch(db('goo'), { wins: increment(9) }).commit();
  await (STRICT ? assertFails(w) : w.catch(() => {}));
});
await t('merge: sem apagar o visitante é recusado (evita duplicar)', async () => {
  await seedMerge();
  const w = mergeBatch(db('goo'), {}, { keepSource: true }).commit();
  await (STRICT ? assertFails(w) : w.catch(() => {}));
});
await t('merge: outra pessoa não apaga o registro do visitante', async () => {
  await assertFails(deleteDoc(doc(db('ladrao'), 'kozelPlayers', 'vis')));
});
await t('merge válido soma exatamente e apaga o visitante', async () => {
  await seedMerge();
  await assertSucceeds(mergeBatch(db('goo')).commit());
  const s2 = await getDoc(doc(db('goo'), 'kozelPlayers', 'goo'));
  const x = s2.data();
  if (!(x.games === 8 && x.wins === 3 && x.losses === 5)) throw new Error('soma errada ' + JSON.stringify(x));
  const v = await getDoc(doc(db('goo'), 'kozelPlayers', 'vis'));
  if (v.exists()) throw new Error('visitante não foi apagado');
});
await t('merge: repetir o mesmo bilhete é recusado', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'kozelPlayers', 'vis'), { name: 'Vis', games: 3, wins: 2, losses: 1 });
  });
  await assertFails(mergeBatch(db('goo')).commit());
});

// ---------- QA-01/QA-02 (02/01/2027): ranking sem brecha, mesa protegida ----------
await t('ninguém escreve no ranking de outro jogador sem partida (sem lastRoom)', async () => {
  await assertFails(setDoc(doc(db('ladrao'), 'kozelPlayers', 'ana'), { name: 'x', games: 99, wins: 99, losses: 0 }, { merge: true }));
  await assertFails(setDoc(doc(db('ladrao'), 'kozelPlayers', 'ladrao'), { name: 'x', games: 99, wins: 99, losses: 0 }));
});
async function seedLive(code, extra = {}) {
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'kozelRooms', code), {
      hostUid: 'ana', playerUids: ['ana', 'bia'], players: [{ uid: 'ana', name: 'Ana' }, { uid: 'bia', name: 'Bia' }],
      capacity: 2, status: 'playing', game: { phase: 'playing', hands: { 0: [11], 1: [22] } }, seen: { ana: Date.now(), bia: Date.now() }, ...extra,
    });
  });
}
await t('mesa: abrir pelo código continua valendo', async () => {
  await seedLive('M1');
  await assertSucceeds(getDoc(doc(db('ze'), 'kozelRooms', 'M1')));
});
await t('mesa: ninguém lista as partidas dos outros', async () => {
  await seedLive('M2');
  await assertFails(getDocs(query(collection(db('ze'), 'kozelRooms'), limit(20))));
  await assertFails(getDocs(query(collection(db('ze'), 'kozelRooms'), where('status', '==', 'playing'), limit(20))));
});
await t('mesa: listar as que esperam gente e as minhas funciona', async () => {
  await assertSucceeds(getDocs(query(collection(db('ze'), 'kozelRooms'), where('status', '==', 'lobby'), limit(20))));
  await assertSucceeds(getDocs(query(collection(db('ana'), 'kozelRooms'), where('playerUids', 'array-contains', 'ana'), limit(20))));
});
await t('mesa: quem está fora não mexe na partida', async () => {
  await seedLive('M3');
  await assertFails(updateDoc(doc(db('ze'), 'kozelRooms', 'M3'), { 'game.phase': 'gameOver' }));
});
await t('mesa: de fora não toma a cadeira de quem está jogando', async () => {
  await seedLive('M4');
  await assertFails(updateDoc(doc(db('ze'), 'kozelRooms', 'M4'), { playerUids: ['ze', 'bia'] }));
});
await t('mesa: volta para a cadeira de quem sumiu (sem sinal há mais de 40 s)', async () => {
  await seedLive('M5', { seen: { ana: Date.now() - 120000, bia: Date.now() } });
  await assertSucceeds(updateDoc(doc(db('ana2'), 'kozelRooms', 'M5'), { playerUids: ['ana2', 'bia'] }));
});
await t('mesa: não troca duas cadeiras de uma vez', async () => {
  await seedLive('M6', { seen: { ana: 0, bia: 0 } });
  await assertFails(updateDoc(doc(db('ze'), 'kozelRooms', 'M6'), { playerUids: ['ze', 'xx'] }));
});
await t('mesa esperando gente: entra se colocando; não mexe sem entrar', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'kozelRooms', 'L1'), { hostUid: 'ana', playerUids: ['ana'], capacity: 2, status: 'lobby', seen: { ana: Date.now() } });
  });
  await assertFails(updateDoc(doc(db('ze'), 'kozelRooms', 'L1'), { status: 'playing' }));
  await assertSucceeds(updateDoc(doc(db('ze'), 'kozelRooms', 'L1'), { playerUids: ['ana', 'ze'] }));
});

await env.cleanup();
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
