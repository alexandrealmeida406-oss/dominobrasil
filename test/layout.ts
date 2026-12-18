import { createGame, applyAction, autoAction } from '../src/kozel/engine.ts';
import { layoutChain } from '../src/kozel/chainLayout.ts';
let worst = 99, fails = 0, maxLen = 0, doubles = 0, badDoubles = 0, cornerDoubles = 0;
for (let g = 0; g < 3000; g++) {
  const n = [2, 4][g % 2];
  let s = createGame(Array.from({ length: n }, (_, i) => ({ uid: 'u' + i, name: 'P' + i })), { teams: n === 4 });
  while (s.phase === 'playing') {
    s = s.redealOffer.length ? applyAction(s, s.redealOffer[0], { type: 'keep' }) : applyAction(s, s.turn, autoAction(s));
    const L = layoutChain(s.chain, s.leftCount, 700, 280);
    if (L.rects.length !== s.chain.length) { fails++; break; }
    worst = Math.min(worst, L.size); maxLen = Math.max(maxLen, s.chain.length);
    // dobre sempre atravessado: a peça vizinha (no sentido de quem chegou) encosta no lado comprido
    const byIdx = new Map(L.rects.map((r) => [r.index, r]));
    for (const r of L.rects) {
      if (r.a !== r.b) continue;
      const prev = byIdx.get(r.index < s.leftCount ? r.index + 1 : r.index - 1);
      if (!prev || r.index === s.leftCount) continue;
      doubles++;
      const dx = Math.abs(r.x + r.w / 2 - (prev.x + prev.w / 2)), dy = Math.abs(r.y + r.h / 2 - (prev.y + prev.h / 2));
      const lineHorizontal = dx > dy;
      const crosswise = lineHorizontal ? r.h > r.w : r.w > r.h;
      if (!crosswise) badDoubles++;
      if (prev.horizontal !== lineHorizontal && prev.a !== prev.b) cornerDoubles++;
    }
  }
}
console.log({ fails, worstSize: worst.toFixed(1), start: (280 * 0.115).toFixed(1), maxLen, doubles, cornerDoubles, badDoubles });
if (fails || badDoubles) process.exit(1);
