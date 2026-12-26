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
  let moves = 0, rounds = 0, guard = 0, polls = 0;
  const seq = []; // quem agiu, em ordem: número da cadeira ou 'R' (fim de rodada)
  while (guard++ < 3000) {
    const r = await O.getRoom(code); polls++;
    const g = r.game;
    if (!g) throw new Error('sem jogo');
    if (g.phase === 'gameOver') break;
    try {
      if (g.phase === 'roundEnd') { await O.sendAction(code, ps[0].uid, { type: 'nextRound' }); rounds++; seq.push('R'); continue; }
      if (g.redealOffer?.length) { const s = g.redealOffer[0]; await O.sendAction(code, g.players[s].uid, { type: 'keep' }); continue; }
      const seat = g.turn;
      await O.sendAction(code, g.players[seat].uid, E.botAction(g));
      moves++; seq.push(seat);
    } catch (e) { C.errors++; (globalThis.ERR ??= {})[e.message?.slice(0, 90)] = ((globalThis.ERR ?? {})[e.message?.slice(0, 90)] ?? 0) + 1; }
  }
  return { moves, rounds: rounds + 1, polls, seq };
}

const t0 = Date.now();
const res = await Promise.all(Array.from({ length: N }, (_, t) => playTable(t).catch((e) => ({ err: e.message }))));
const secs = (Date.now() - t0) / 1000;
console.log(JSON.stringify({ tipos_de_erro: globalThis.ERR ?? {} }));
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
// Leituras feitas só pelo robô do teste (ele consulta a mesa antes de cada lance; o app usa o ouvinte) saem da conta.
const pollsPer = tot('polls') / games;
const codeReads = ownReads - pollsPer;
// Presença simulada no relógio: lance a cada S s, 6 s olhando o placar entre rodadas.
//  antes: cada jogador grava a cada 15 s;  agora: checa a cada 4 s e só grava se o último sinal dele (lance/presença) passou de 28 s.
function presencaPorPartida(seq, S, modo) {
  let t = 0; const last = [0, 0, 0, 0]; let w = 0, nextCheck = 0;
  const avanca = (ate) => {
    if (modo === 'antes') return;
    for (; nextCheck <= ate; nextCheck += 4) for (let p = 0; p < 4; p++) if (nextCheck - last[p] >= 28) { last[p] = nextCheck; w++; }
  };
  for (const a of seq) { t += a === 'R' ? 6 : S; avanca(t); if (a !== 'R') last[a] = t; }
  return modo === 'antes' ? Math.floor(4 * t / 15) : w;
}
for (const S of [5, 8]) {
  const linhas = {};
  for (const modo of ['antes', 'agora']) {
    const pres = ok.reduce((n, r) => n + presencaPorPartida(r.seq, S, modo), 0) / games;
    const dur = movesPer * S + roundsPer * 6;
    const track = 4 * Math.max(1, dur / 180) + 4; // trackUser a cada 3 min + countGame
    const writes = allW + pres + track;
    const reads = codeReads + (roomW + pres) * 4; // cada gravação na mesa chega aos 4 celulares
    linhas[modo] = { presenca: Math.round(pres), gravacoes: Math.round(writes), leituras: Math.round(reads), partidas_por_dia_no_gratis: Math.floor(Math.min(20000 / writes, 50000 / reads)) };
  }
  console.log(JSON.stringify({ seg_por_jogada: S, minutos_por_partida: +((movesPer * S + roundsPer * 6) / 60).toFixed(1), ...linhas, corte_leituras: Math.round(100 * (1 - linhas.agora.leituras / linhas.antes.leituras)) + '%' }));
}
process.exit(res.length - games ? 1 : 0);
