import { createGame, applyAction, autoAction } from '../src/kozel/engine.ts';
import { layoutChain } from '../src/kozel/chainLayout.ts';
let worst = 99, fails = 0, maxLen = 0;
for (let g = 0; g < 3000; g++) {
  const n = [2, 4][g % 2];
  let s = createGame(Array.from({ length: n }, (_, i) => ({ uid: 'u' + i, name: 'P' + i })), { teams: n === 4 });
  while (s.phase === 'playing') {
    s = s.redealOffer.length ? applyAction(s, s.redealOffer[0], { type: 'keep' }) : applyAction(s, s.turn, autoAction(s));
    const L = layoutChain(s.chain, s.leftCount, 700, 280);
    if (L.rects.length !== s.chain.length) { fails++; break; }
    worst = Math.min(worst, L.size); maxLen = Math.max(maxLen, s.chain.length);
  }
}
console.log({ fails, worstSize: worst.toFixed(1), start: (280 * 0.115).toFixed(1), maxLen });
