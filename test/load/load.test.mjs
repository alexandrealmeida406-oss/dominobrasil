// Teste de carga no emulador: N mesas de 4 pessoas jogando um raio inteiro ao mesmo tempo,
// com o código real das mesas (online.ts + engine). Conta gravações/leituras do Firestore.
import * as O from './app.bundle.mjs';
import { C } from './fs-wrap.mjs';
const E = O.E;
const N = Number(process.env.MESAS || 50);
const opt = { capacity: 4, teams: true, target: 4 };
const P = (uid, name) => ({ uid, name, avatar: 'a1', photo: '' });

async function playTable(t) {
  const ps = [0, 1, 2, 3].map((k) => P(`m${t}p${k}`, `J${t}_${k}`));
  const code = await O.createRoom(ps[0], opt, false);
  for (const p of ps.slice(1)) await O.joinRoom(code, p);
  let moves = 0, rounds = 0, guard = 0;
  while (guard++ < 3000) {
    const r = await O.getRoom(code);
    const g = r.game;
    if (!g) throw new Error('sem jogo');
    if (g.phase === 'gameOver') break;
    try {
      if (g.phase === 'roundEnd') { await O.sendAction(code, ps[0].uid, { type: 'nextRound' }); rounds++; continue; }
      if (g.redealOffer?.length) { const s = g.redealOffer[0]; await O.sendAction(code, g.players[s].uid, { type: 'keep' }); continue; }
      const seat = g.turn;
      await O.sendAction(code, g.players[seat].uid, E.botAction(g));
      moves++;
    } catch (e) { C.errors++; }
  }
  return { moves, rounds: rounds + 1 };
}

const t0 = Date.now();
const res = await Promise.all(Array.from({ length: N }, (_, t) => playTable(t).catch((e) => ({ err: e.message }))));
const secs = (Date.now() - t0) / 1000;
const ok = res.filter((r) => !r.err);
const tot = (k) => ok.reduce((s, r) => s + r[k], 0);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const games = ok.length;
const movesPer = tot('moves') / games, roundsPer = tot('rounds') / games;
const roomW = C.roomDocWrites / games;
const allW = sum(C.writes) / games;
const ownReads = sum(C.reads) / games; // leituras feitas pelo código (transações/consultas)
console.log(JSON.stringify({ mesas: N, terminadas: games, falhas: res.length - games, erros_de_jogada: C.errors, segundos: secs, transacoes: C.tx, repeticoes_por_conflito: C.txRetries }));
console.log(JSON.stringify({ por_partida: { jogadas: +movesPer.toFixed(1), rodadas: +roundsPer.toFixed(1), gravacoes_total: +allW.toFixed(1), gravacoes_mesa: +roomW.toFixed(1), gravacoes_por_colecao: Object.fromEntries(Object.entries(C.writes).map(([k, v]) => [k, +(v / games).toFixed(1)])), leituras_do_codigo: +ownReads.toFixed(1) } }));
// No app de verdade: cada gravação na mesa vira 1 leitura em cada um dos 4 celulares (ouvintes),
// e a cada 15 s cada jogador grava "estou aqui" (presence). Projeção com 5 s e 8 s por jogada:
for (const sPorJogada of [5, 8]) {
  const dur = movesPer * sPorJogada + roundsPer * 6; // + tempo vendo o placar entre rodadas
  const presence = 4 * (dur / 15);
  const track = 4 * Math.max(1, dur / 180) + 4; // trackUser a cada 3 min + countGame
  const writes = allW + presence + track;
  const reads = ownReads + (roomW + presence) * 4;
  console.log(JSON.stringify({ seg_por_jogada: sPorJogada, minutos_por_partida: +(dur / 60).toFixed(1), gravacoes: Math.round(writes), leituras: Math.round(reads), partidas_por_dia_no_gratis: Math.floor(Math.min(20000 / writes, 50000 / reads)), limite: 20000 / writes < 50000 / reads ? 'gravacoes' : 'leituras' }));
}
process.exit(res.length - games ? 1 : 0);
