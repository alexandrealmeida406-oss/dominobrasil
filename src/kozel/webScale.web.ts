// Ajustes do jogo quando ele roda no navegador (site e atalho na tela inicial):
// 1) Computador: a tela é bem maior que a de um celular deitado, então o jogo é
//    "ampliado" inteiro (o app continua achando que está numa tela de ~420px de altura).
// 2) iPhone/Android em pé: o navegador não deixa travar o celular deitado, então o
//    jogo é girado 90° e aparece de lado mesmo com o celular em pé.
// Como o toque/mouse chega em coordenadas da tela, pointToApp/deltaToApp convertem
// para as coordenadas do jogo (usado ao arrastar as pedras).
import { Dimensions } from 'react-native';

const BASE_H = 420; // altura de um celular deitado
const BASE_W = 980;

let k = 1; // ampliação
let rotated = false; // jogo girado 90° (celular em pé)
let inset = 0; // faixa da hora/bateria do iPhone (em pé ela não some): o jogo começa abaixo dela

function safeTop(): number {
  // mede env(safe-area-inset-top) — a altura da barra de status/notch no iPhone
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;padding-top:env(safe-area-inset-top)';
  document.body.appendChild(d);
  const v = parseFloat(getComputedStyle(d).paddingTop) || 0;
  d.remove();
  return v;
}

function isTouch() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

function apply() {
  const sw = window.innerWidth;
  const sh = window.innerHeight;
  rotated = isTouch() && sh > sw;
  inset = rotated && document.body ? safeTop() : 0;
  const lw = rotated ? sh - inset : sw; // largura/altura "deitada"
  const lh = rotated ? sw : sh;
  k = Math.max(1, Math.min(2.4, Math.min(lh / BASE_H, lw / BASE_W)));
  const html = document.documentElement.style as any;
  html.zoom = k === 1 ? '' : String(k);
  const body = document.body?.style as any;
  if (!body) return;
  if (rotated) {
    // o body (com o jogo e as janelinhas) vira 90° no sentido horário
    Object.assign(body, {
      position: 'fixed',
      top: '0px',
      left: '0px',
      width: `${(sh - inset) / k}px`,
      height: `${sw / k}px`,
      transformOrigin: '0 0',
      transform: `translate(${sw / k}px, ${inset / k}px) rotate(90deg)`,
    });
  } else {
    Object.assign(body, { position: 'fixed', top: '0px', left: '0px', width: '', height: '', transformOrigin: '', transform: '' });
  }
}

/** Ponto da tela (toque/mouse) → ponto no jogo. */
export function pointToApp(x: number, y: number): { x: number; y: number } {
  if (rotated) return { x: (y - inset) / k, y: (window.innerWidth - x) / k };
  return { x: x / k, y: y / k };
}

/** Deslocamento na tela → deslocamento no jogo. */
export function deltaToApp(dx: number, dy: number): { x: number; y: number } {
  if (rotated) return { x: dy / k, y: -dx / k };
  return { x: dx / k, y: dy / k };
}

export function setupWebScale() {
  if (typeof window === 'undefined') return;
  if (document.body) apply();
  else document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('resize', apply);
  const D: any = Dimensions;
  const get = D.get.bind(D);
  D.get = (dim: 'window' | 'screen') => {
    apply();
    const v = get(dim);
    const w = rotated ? v.height - inset : v.width;
    const h = rotated ? v.width : v.height;
    return { ...v, width: Math.round(w / k), height: Math.round(h / k) };
  };
  const add = D.addEventListener.bind(D);
  const remove = D.removeEventListener.bind(D);
  const wrapped = new Map<Function, Function>();
  D.addEventListener = (type: string, handler: (e: any) => void) => {
    const w = () => handler({ window: D.get('window'), screen: D.get('screen') });
    wrapped.set(handler, w);
    add(type, w);
    return { remove: () => D.removeEventListener(type, handler) };
  };
  D.removeEventListener = (type: string, handler: Function) => {
    remove(type, wrapped.get(handler) ?? handler);
    wrapped.delete(handler);
  };
}
