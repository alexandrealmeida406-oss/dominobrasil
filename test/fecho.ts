// Testa: (1) só fecha naturalmente; (2) no fechamento ganha a menor soma (dupla no 2x2).
import { createGame, applyAction, botAction, autoAction, handOf, fitSides, closesGame, playableSides, sideOf, type GameState } from '../src/kozel/engine.ts';

let fechos = 0, bloqueadas = 0, testadasProibidas = 0, empates = 0;
for (let g = 0; g < 3000; g++) {
  const n = [2, 4, 4][g % 3];
  let s: GameState = createGame(Array.from({ length: n }, (_, i) => ({ uid: 'u' + i, name: 'P' + i })), { teams: n === 4 && g % 3 === 1 });
  let guard = 0;
  while (s.phase !== 'gameOver' && ++guard < 5000) {
    if (s.phase === 'roundEnd') { s = applyAction(s, 0, { type: 'nextRound' }); continue; }
    if (s.redealOffer.length) { s = applyAction(s, s.redealOffer[0], { type: 'keep' }); continue; }
    const seat = s.turn;
    const all = handOf(s, seat).flatMap((t) => fitSides(s, t).map((side) => ({ t, side })));
    const closing = all.filter((o) => closesGame(s, seat, o.t, o.side));
    const open = all.filter((o) => !closesGame(s, seat, o.t, o.side));
    // (1) com jogada aberta disponível, a que fecha tem que ser recusada
    if (closing.length && open.length) {
      bloqueadas++;
      for (const o of closing) {
        if (playableSides(s, o.t).includes(o.side)) throw new Error('jogada que fecha aparece como permitida');
        let threw = false;
        try { applyAction(s, seat, { type: 'play', tile: o.t, side: o.side }); } catch { threw = true; }
        if (!threw) throw new Error('aceitou forçar o fechamento');
        testadasProibidas++;
      }
    }
    const before = s;
    s = applyAction(s, seat, seat % 2 ? botAction(s) : autoAction(s));
    if (s.lastResult && s.phase !== 'playing' && s.lastResult.reason === 'fish' && before.phase === 'playing') {
      fechos++;
      // quem fechou não tinha outra saída
      const la = s.lastAction!;
      if (la.type === 'play') {
        const opts = handOf(before, la.seat).flatMap((t) => fitSides(before, t).map((side) => ({ t, side })));
        if (opts.some((o) => !closesGame(before, la.seat, o.t, o.side))) throw new Error('fechou tendo jogada aberta');
      }
      // (2) ganha a menor soma do lado
      const totals = s.scores.map(() => 0);
      s.lastResult.pips.forEach((p, i) => (totals[sideOf(s, i)] += p));
      const min = Math.min(...totals);
      const winners = totals.map((t, i) => (t === min ? i : -1)).filter((i) => i >= 0);
      const expect = winners.length === 1 ? winners[0] : null;
      if (expect === null) empates++;
      if (s.lastResult.winnerSide !== expect) throw new Error(`vencedor errado: ${s.lastResult.winnerSide} esperado ${expect} somas ${totals}`);
    }
  }
}
// exemplo do Alexandre: dupla 1 = 10 pontos, dupla 2 = 8 → ganha a dupla 2
console.log(`OK: ${fechos} fechamentos (${empates} empates de soma), ${bloqueadas} vezes em que fechar foi proibido, ${testadasProibidas} tentativas de forçar recusadas`);
