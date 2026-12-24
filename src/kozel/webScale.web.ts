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
let inset = 0; // reservado (o iOS já tira a faixa de hora/bateria da área do site)
// computador com janela estreita/alta: o jogo é pensado deitado, então fica numa faixa
// "deitada" centralizada (tarjas em cima/embaixo) em vez de esticar para cima e cortar
const MAX_ASPECT = 0.75; // altura/largura máxima do jogo
let boxTop = 0; // em px da tela
let boxH = 0; // altura do jogo, em px do jogo


function isTouch() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

// enquanto o teclado do celular está aberto (digitando apelido/código), a tela "encolhe":
// o jogo ignora essa mudança para não trocar o layout nem girar a tela sem motivo
let lastW = 0;
let lastH = 0;
function typing(): boolean {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && isTouch();
}

function apply() {
  let sw = window.innerWidth;
  let sh = window.innerHeight;
  if (typing() && lastW && lastH) {
    sw = lastW;
    sh = lastH;
  } else {
    lastW = sw;
    lastH = sh;
  }
  rotated = isTouch() && sh > sw;
  // o iOS novo já tira a faixa de hora/bateria da área do site; descontar de novo empurrava a tela
  inset = 0;
  const lw = rotated ? sh - inset : sw; // largura/altura "deitada"
  const lh = rotated ? sw : sh;
  // celular: nunca reduz (k ≥ 1). Computador: reduz se a janela for menor que o jogo (janela estreita)
  const fit = Math.min(lh / BASE_H, lw / BASE_W);
  k = rotated || isTouch() ? Math.max(1, Math.min(2.4, fit)) : Math.max(0.45, Math.min(2.4, fit));
  boxTop = 0;
  boxH = lh / k;
  if (!rotated && !isTouch() && boxH > (lw / k) * MAX_ASPECT) {
    boxH = (lw / k) * MAX_ASPECT;
    boxTop = Math.round((lh - boxH * k) / 2);
  }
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
    Object.assign(body, {
      position: 'fixed',
      top: boxTop ? `${boxTop / k}px` : '0px',
      left: '0px',
      width: '',
      height: boxTop ? `${boxH}px` : '',
      transformOrigin: '',
      transform: '',
    });
  }
}

/** Ponto da tela (toque/mouse) → ponto no jogo. */
export function pointToApp(x: number, y: number): { x: number; y: number } {
  if (rotated) return { x: (y - inset) / k, y: (window.innerWidth - x) / k };
  return { x: x / k, y: (y - boxTop) / k };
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
  // saiu do campo de texto (teclado fechou): volta a medir a tela de verdade
  document.addEventListener('focusout', () => setTimeout(() => window.dispatchEvent(new Event('resize')), 300));
  const D: any = Dimensions;
  const get = D.get.bind(D);
  D.get = (dim: 'window' | 'screen') => {
    apply();
    const v = get(dim);
    const w = rotated ? v.height - inset : v.width;
    const h = rotated ? v.width : v.height;
    return { ...v, width: Math.round(w / k), height: Math.round(boxTop ? boxH : h / k) };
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

/** o jogo está girado 90° porque o celular (sistema) está em pé — no iPhone isso deixa a barra de hora/bateria aparecendo */
export function isRotated() {
  return rotated;
}
