// Mesmos cenários na versão ANTIGA (antes da correção), para provar que o bug aparece.
import * as O from './online.bundle.mjs';
import { db } from './shim-firebase.mjs';
import { doc, getDoc } from 'firebase/firestore';
const P = (uid, name = uid) => ({ uid, name, avatar: 'a1', photo: '' });
const room = async (c) => (await getDoc(doc(db, 'kozelRooms', c))).data();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
{
  const opt = { capacity: 4, teams: true, target: 11 };
  const [A, B, C, D] = [P('A1'), P('B1'), P('C1'), P('D1')];
  const r1 = await O.createRoom(A, opt, true); await sleep(5);
  const r2 = await O.createRoom(B, opt, true);
  const stale = await room(r2);
  await O.joinRoom(r2, C); await O.joinRoom(r2, D);
  const pending = O.mergeIntoOlder(stale, B);
  await O.joinRoom(r2, P('E1')); // a 4ª pessoa entra e a mesa começa
  await pending.catch(() => {});
  const R1 = await room(r1), R2 = await room(r2);
  console.log('ANTIGO corrida: B na mesa dele =', R2.playerUids.includes(B.uid), '| B na mais antiga =', R1.playerUids.includes(B.uid), '| status mesa dele =', R2.status);
}
{
  const opt = { capacity: 4, teams: true, target: 12 };
  const [X, Y] = [P('X1', 'Carlos'), P('Y1', 'Carlos')];
  const r = await O.createRoom(X, opt, false);
  await O.joinRoom(r, Y);
  const R = await room(r);
  console.log('ANTIGO homônimos: Carlos 1 ainda na mesa =', R.playerUids.includes(X.uid));
}
process.exit(0);
