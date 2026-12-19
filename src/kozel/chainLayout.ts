// Posição de cada peça na mesa, como no app: a abertura fica no centro,
// a corrente cresce para os dois lados e, ao chegar na borda, faz a curva —
// o lado direito sobe e volta pela parte de cima; o esquerdo desce e volta por baixo.
// Carroções (duplas) ficam atravessados. Coordenadas relativas ao centro do feltro.
import type { Placed } from './engine';

type Dir = 'right' | 'left' | 'up' | 'down';

export interface TileRect {
  x: number; // canto superior esquerdo
  y: number;
  w: number;
  h: number;
  a: number; // valor da metade de cima / esquerda
  b: number;
  horizontal: boolean;
  index: number; // índice na corrente (engine.chain)
}

export interface ChainLayout {
  size: number;
  rects: TileRect[];
}

const NEXT: Record<'R' | 'L', Dir[]> = {
  R: ['right', 'up', 'left', 'down', 'right'],
  L: ['left', 'down', 'right', 'up', 'left'],
};

const isH = (d: Dir) => d === 'right' || d === 'left';

function orient(near: number, far: number, dir: Dir) {
  // devolve [a, b] no sentido de desenho (cima→baixo ou esquerda→direita)
  if (dir === 'right' || dir === 'down') return [near, far];
  return [far, near];
}

function overlaps(p: TileRect, q: TileRect) {
  return p.x < q.x + q.w - 0.5 && q.x < p.x + p.w - 0.5 && p.y < q.y + q.h - 0.5 && q.y < p.y + p.h - 0.5;
}

function tryLayout(chain: Placed[], leftCount: number, W: number, H: number, S: number): TileRect[] | null {
  if (chain.length === 0) return [];
  const g = Math.max(1, S * 0.04);
  const maxX = W / 2 - S * 0.35;
  const maxY = H / 2 - S * 0.25;
  const rects: TileRect[] = [];

  const o = chain[leftCount];
  const od = o.a === o.b;
  const origin: TileRect = od
    ? { x: -S / 2, y: -S, w: S, h: 2 * S, a: o.a, b: o.b, horizontal: false, index: leftCount }
    : { x: -S, y: -S / 2, w: 2 * S, h: S, a: o.a, b: o.b, horizontal: true, index: leftCount };
  rects.push(origin);

  const arms: { key: 'R' | 'L'; items: { near: number; far: number; index: number }[] }[] = [
    { key: 'R', items: chain.slice(leftCount + 1).map((p, i) => ({ near: p.a, far: p.b, index: leftCount + 1 + i })) },
    {
      key: 'L',
      items: chain
        .slice(0, leftCount)
        .reverse()
        .map((p, i) => ({ near: p.b, far: p.a, index: leftCount - 1 - i })),
    },
  ];

  for (const arm of arms) {
    const dirs = NEXT[arm.key];
    let di = 0;
    let dir = dirs[0];
    let last = origin;
    let axis = 0; // y do eixo (horizontal) ou x do eixo (vertical)
    let cursor = arm.key === 'R' ? origin.x + origin.w : origin.x;

    for (const it of arm.items) {
      const dbl = it.near === it.far;
      const len = dbl ? S : 2 * S;
      const out =
        dir === 'right' ? cursor + g + len > maxX : dir === 'left' ? cursor - g - len < -maxX : dir === 'up' ? cursor - g - len < -maxY : cursor + g + len > maxY;

      let r: TileRect;
      if (out) {
        // curva: a peça da quina vai no novo sentido, encostada na anterior
        if (di >= dirs.length - 1) return null;
        const nd = dirs[++di];
        const [a, b] = dbl ? [it.near, it.far] : orient(it.near, it.far, nd);
        if (isH(nd)) {
          // dobre na quina também fica atravessado (de pé, já que a fila agora é deitada)
          const w = dbl ? S : 2 * S, h = dbl ? 2 * S : S;
          const yc = dir === 'up' ? last.y + S / 2 : last.y + last.h - S / 2;
          const x = nd === 'left' ? last.x - g - w : last.x + last.w + g;
          r = { x, y: yc - h / 2, w, h, a, b, horizontal: !dbl, index: it.index };
          axis = yc;
          cursor = nd === 'left' ? x : x + w;
        } else {
          // dobre na quina fica deitado, atravessado na fila que sobe/desce
          const w = dbl ? 2 * S : S, h = dbl ? S : 2 * S;
          const xc = dir === 'right' ? last.x + last.w - S / 2 : last.x + S / 2;
          const y = nd === 'up' ? last.y - g - h : last.y + last.h + g;
          r = { x: xc - w / 2, y, w, h, a, b, horizontal: dbl, index: it.index };
          axis = xc;
          cursor = nd === 'up' ? y : y + h;
        }
        dir = nd;
      } else if (isH(dir)) {
        const w = dbl ? S : 2 * S, h = dbl ? 2 * S : S;
        const x = dir === 'right' ? cursor + g : cursor - g - w;
        const [a, b] = dbl ? [it.near, it.far] : orient(it.near, it.far, dir);
        r = { x, y: axis - h / 2, w, h, a, b, horizontal: !dbl, index: it.index };
        cursor = dir === 'right' ? x + w : x;
      } else {
        const w = dbl ? 2 * S : S, h = dbl ? S : 2 * S;
        const y = dir === 'down' ? cursor + g : cursor - g - h;
        const [a, b] = dbl ? [it.near, it.far] : orient(it.near, it.far, dir);
        r = { x: axis - w / 2, y, w, h, a, b, horizontal: dbl, index: it.index };
        cursor = dir === 'down' ? y + h : y;
      }
      if (r.x < -W / 2 || r.x + r.w > W / 2 || r.y < -H / 2 || r.y + r.h > H / 2) return null;
      for (const q of rects) if (overlaps(q, r)) return null;
      rects.push(r);
      last = r;
    }
  }
  return rects;
}

/** Calcula o layout; diminui as peças só se a corrente não couber. */
export function layoutChain(chain: Placed[], leftCount: number, W: number, H: number, forceSize?: number): ChainLayout {
  let S = forceSize ?? Math.min(H * 0.152, W * 0.06); // começa ~20% maior; diminui sozinho se a fila não couber
  for (let k = 0; k < 30; k++) {
    const rects = tryLayout(chain, leftCount, W, H, S);
    if (rects) return { size: S, rects };
    if (forceSize) break;
    S *= 0.93;
  }
  return { size: S, rects: tryLayout(chain, leftCount, W, H, S) ?? [] };
}
