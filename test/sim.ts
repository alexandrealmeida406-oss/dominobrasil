// Simula milhares de jogos e confere as regras do Dominó de Ponta.
import { createGame, applyAction, autoAction, botAction, handOf, playableSides, type GameState } from '../src/kozel/engine.ts';

// resolve a decisão dos 5 dobres (jogar assim), para seguir o jogo
const settle = (s: GameState) => { while (s.redealOffer.length) s = applyAction(s, s.redealOffer[0], { type: 'keep' }); return s; };

function check(s: GameState) {
  const all: number[] = [...s.boneyard];
  for (const k of Object.keys(s.hands)) all.push(...s.hands[k]);
  for (const p of s.chain) all.push(Math.min(p.a, p.b) * 10 + Math.max(p.a, p.b));
  if (all.length !== 28 || new Set(all).size !== 28) throw new Error('pedras erradas');
  for (let i = 1; i < s.chain.length; i++) if (s.chain[i - 1].b !== s.chain[i].a) throw new Error('corrente quebrada');
}

let games = 0, rounds = 0, fish = 0, ties = 0, sena = 0, firstRounds = 0;
for (const n of [2, 3, 4, 4]) {
  for (let g = 0; g < 500; g++) {
    const players = Array.from({ length: n }, (_, i) => ({ uid: 'u' + i, name: 'P' + i }));
    let s = settle(createGame(players, { teams: n === 4 && g % 2 === 0 }));
    // 1ª partida: a pedra de saída já está na mesa e é o 6-6 (ou o maior dobre)
    firstRounds++;
    const t0 = s.chain[0];
    if (s.chain.length !== 1) throw new Error('saída não jogada');
    if (t0.a === 6 && t0.b === 6) sena++;
    else if (n === 4) throw new Error('com 4 jogadores a saída tem que ser 6-6');
    let starter = s.roundStarter, guard = 0;
    while (s.phase !== 'gameOver') {
      if (++guard > 100000) throw new Error('loop');
      if (s.phase === 'roundEnd') {
        rounds++;
        if (s.lastResult!.reason === 'fish') fish++;
        if (s.lastResult!.winnerSide === null) ties++;
        s = settle(applyAction(s, 0, { type: 'nextRound' }));
        if (s.roundStarter !== (starter + 1) % n) throw new Error('saída não girou no sentido horário');
        if (s.chain.length !== 0 || s.turn !== s.roundStarter) throw new Error('saída livre errada');
        starter = s.roundStarter;
        continue;
      }
      check(s);
      const opts = handOf(s, s.turn).flatMap((t) => playableSides(s, t));
      s = applyAction(s, s.turn, s.turn % 2 ? botAction(s) : autoAction(s));
      void opts;
    }
    rounds++;
    const max = Math.max(...s.scores);
    if (max !== s.settings.target || s.winnerSide === null || s.scores[s.winnerSide] !== 4) throw new Error('fim de jogo errado');
    JSON.parse(JSON.stringify(s));
    games++;
  }
}
console.log(`OK: ${games} jogos, ${rounds} partidas, ${fish} trancadas (${ties} empatadas), saída 6-6 em ${sena}/${firstRounds} 1ªs partidas`);
