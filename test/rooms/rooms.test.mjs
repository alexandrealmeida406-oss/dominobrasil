// Cenários das mesas online (rodar com o emulador do Firestore, regras abertas).
import * as O from './online.bundle.mjs';
import { db } from './shim-firebase.mjs';
import { doc, getDoc, updateDoc, setDoc } from 'firebase/firestore';

let opt = { capacity: 4, teams: true, target: 4 };
let tn = 10;
const fresh = () => (opt = { capacity: 4, teams: true, target: ++tn }); // cada cenário num modo próprio (a busca não mistura)
const P = (uid, name = uid) => ({ uid, name, avatar: 'a1', photo: '' });
const room = async (c) => (await getDoc(doc(db, 'kozelRooms', c))).data();
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('PASS', msg); } else { fail++; console.log('FAIL', msg); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const u = () => Math.random().toString(36).slice(2, 8);
// envelhece a mesa (createdAt/heartbeat) para passar da reserva de 5 min
const age = (c, min) => updateDoc(doc(db, 'kozelRooms', c), { createdAt: Date.now() - min * 60_000 });

fresh();
// 1) corrida da busca: alguém entra na minha mesa antes de eu ser levado para a mais antiga
{
  const [A, B, C] = [P('A' + u()), P('B' + u()), P('C' + u())];
  const r1 = await O.createRoom(A, opt, true); await sleep(5);
  const r2 = await O.createRoom(B, opt, true);
  await age(r1, 7); await age(r2, 6);
  const stale = await room(r2); // o celular do B ainda acha que está sozinho
  await O.joinRoom(r2, C);
  const moved = await O.mergeIntoOlder(stale, B);
  const R1 = await room(r1), R2 = await room(r2);
  ok(moved === null, '1 corrida: B não é levado quando alguém entrou');
  ok(R2.playerUids.includes(B.uid) && !R1.playerUids.includes(B.uid), '1 corrida: B fica numa mesa só (a dele)');
}
fresh();
// 2) busca normal + código antigo segue para a mesa nova
{
  const [A, B, D] = [P('A' + u()), P('B' + u()), P('D' + u())];
  const r1 = await O.createRoom(A, opt, true); await sleep(5);
  const r2 = await O.createRoom(B, opt, true);
  await age(r1, 7); await age(r2, 6);
  const moved = await O.mergeIntoOlder(await room(r2), B);
  ok(moved === r1, '2 busca: B vai para a mesa mais antiga');
  const R2 = await room(r2);
  ok(R2.players.length === 0 && R2.movedTo === r1, '2 busca: mesa velha fica vazia apontando para a nova');
  const got = await O.joinRoom(r2, D);
  ok(got === r1 && (await room(r1)).playerUids.includes(D.uid), '2 código antigo: quem chega pelo código vai para a mesa nova');
}
fresh();
// 3) mesa com convite não é mexida pela busca
{
  const [A, B] = [P('A' + u()), P('B' + u())];
  const r1 = await O.createRoom(A, opt, true); await sleep(5);
  const r2 = await O.createRoom(B, opt, true);
  await age(r1, 7); await age(r2, 6);
  await O.markInvited(r2);
  const moved = await O.mergeIntoOlder(await room(r2), B);
  ok(moved === null && (await room(r2)).playerUids.includes(B.uid), '3 convite: mesa de amigos fica onde está');
}
fresh();
// 4) uma mesa por vez
{
  const B = P('B' + u());
  const r1 = await O.createRoom(B, opt, false);
  const r2 = await O.createRoom(B, opt, false);
  await O.leaveOtherLobbies(B.uid, r2);
  ok(!(await room(r1)).playerUids.includes(B.uid) && (await room(r2)).playerUids.includes(B.uid), '4 uma mesa: sai das outras mesas de espera');
}
fresh();
// 5) fantasma na espera não começa a partida
{
  const [A, B, C, D] = [P('A' + u()), P('B' + u()), P('C' + u()), P('D' + u())];
  const r = await O.createRoom(A, opt, false);
  await updateDoc(doc(db, 'kozelRooms', r), { [`seen.${A.uid}`]: Date.now() - 4 * 60_000 });
  await O.joinRoom(r, B); await O.joinRoom(r, C); await O.joinRoom(r, D);
  const R = await room(r);
  ok(!R.playerUids.includes(A.uid) && R.status === 'lobby' && R.players.length === 3, '5 fantasma: quem sumiu sai, a mesa espera o 4º');
  ok(R.hostUid !== A.uid, '5 fantasma: o dono passa para quem está lá');
}
fresh();
// 6) homônimos na espera não se tiram; mesmo nome com cadeira sumida volta
{
  const [X, Y] = [P('X' + u(), 'Carlos'), P('Y' + u(), 'Carlos')];
  const r = await O.createRoom(X, opt, false);
  await O.heartbeat(r, X.uid);
  await O.joinRoom(r, Y);
  const R = await room(r);
  ok(R.playerUids.includes(X.uid) && R.playerUids.includes(Y.uid), '6 homônimos: dois Carlos ficam os dois');
  const Z = P('Z' + u(), 'Duda');
  const r2 = await O.createRoom(Z, opt, false);
  await updateDoc(doc(db, 'kozelRooms', r2), { [`seen.${Z.uid}`]: Date.now() - 4 * 60_000 });
  const Z2 = P('Z2' + u(), 'Duda');
  await O.joinRoom(r2, Z2);
  const R2 = await room(r2);
  ok(R2.playerUids.length === 1 && R2.playerUids[0] === Z2.uid, '6 volta: mesmo apelido pega a cadeira que sumiu (outro aparelho)');
}
fresh();
// 7) partida: mesa enche e começa; quem saiu volta com o mesmo apelido
{
  const ps = [P('a' + u(), 'Ana'), P('b' + u(), 'Beto'), P('c' + u(), 'Caio'), P('d' + u(), 'Dani')];
  const r = await O.createRoom(ps[0], opt, false);
  for (const p of ps.slice(1)) await O.joinRoom(r, p);
  let R = await room(r);
  ok(R.status === 'playing' && R.game && R.players.length === 4, '7 cheia: a partida começa com os 4');
  await updateDoc(doc(db, 'kozelRooms', r), { [`seen.${ps[1].uid}`]: 0 });
  const novo = P('b2' + u(), 'Beto');
  await O.joinRoom(r, novo);
  R = await room(r);
  ok(R.playerUids.includes(novo.uid) && !R.playerUids.includes(ps[1].uid), '7 volta: Beto volta para a cadeira dele');
  let err = '';
  try { await O.joinRoom(r, P('e' + u(), 'Estranho')); } catch (e) { err = e.message; }
  ok(/já começou/.test(err), '7 estranho não entra em partida começada');
}
fresh();
// 8) qualquer um da mesa completa com bots
{
  const [A, B] = [P('A' + u()), P('B' + u())];
  const r = await O.createRoom(A, opt, false);
  await O.joinRoom(r, B);
  await O.fillWithBots(r, B.uid);
  const R = await room(r);
  ok(R.status === 'playing' && R.players.length === 4, '8 bots: quem não é dono também completa com bots');
}
fresh();
// 9) convite enquanto espera noutra mesa: a lógica do app sai da antiga (aqui: leaveOtherLobbies)
{
  const [A, B] = [P('A' + u()), P('B' + u())];
  const amigo = await O.createRoom(A, opt, false);
  const minha = await O.createRoom(B, opt, true);
  const got = await O.joinRoom(amigo, B);
  await O.leaveOtherLobbies(B.uid, got);
  ok((await room(amigo)).playerUids.includes(B.uid) && (await room(minha)).players.length === 0, '9 convite: B fica só na mesa do amigo');
}
fresh();
// 10) mesa nova reservada por 5 min: "Jogar online" não acha; depois acha
{
  const [A, B, C] = [P('A' + u()), P('B' + u()), P('C' + u())];
  const r = await O.createRoom(A, opt, true);
  const got = await O.findOrCreateMatch(B, opt);
  ok(got !== r && !(await room(r)).playerUids.includes(B.uid), '10 reserva: desconhecido não entra nos 5 primeiros minutos');
  const viaLink = await O.joinRoom(r, C);
  ok(viaLink === r && (await room(r)).playerUids.includes(C.uid), '10 reserva: quem tem o link entra na hora');
  const moved = await O.mergeIntoOlder(await room(got), B);
  ok(moved === null, '10 reserva: a busca não tira ninguém da mesa nos 5 primeiros minutos');
  await age(r, 6);
  const D = P('D' + u());
  const got2 = await O.findOrCreateMatch(D, opt);
  ok(got2 === r, '10 reserva: depois de 5 min, "Jogar online" acha a mesa');
}
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
