// No computador a tela é bem maior que a de um celular deitado, então tudo (letras,
// ícones, pedras) parecia pequeno. Aqui o site "amplia" o jogo inteiro: o app continua
// achando que está numa tela de celular (~420px de altura) e o navegador aumenta tudo.
import { Dimensions } from 'react-native';

const BASE_H = 420; // altura de um celular deitado
const BASE_W = 980;

let k = 1;
function factor() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return Math.max(1, Math.min(2.4, Math.min(h / BASE_H, w / BASE_W)));
}
function apply() {
  k = factor();
  (document.documentElement.style as any).zoom = k === 1 ? '' : String(k);
}

export function setupWebScale() {
  if (typeof window === 'undefined') return;
  apply();
  const D: any = Dimensions;
  const get = D.get.bind(D);
  D.get = (dim: 'window' | 'screen') => {
    const v = get(dim);
    return { ...v, width: Math.round(v.width / k), height: Math.round(v.height / k) };
  };
  const add = D.addEventListener.bind(D);
  const remove = D.removeEventListener.bind(D);
  const wrapped = new Map<Function, Function>();
  D.addEventListener = (type: string, handler: (e: any) => void) => {
    const w = () => {
      apply();
      handler({ window: D.get('window'), screen: D.get('screen') });
    };
    wrapped.set(handler, w);
    add(type, w);
    return { remove: () => D.removeEventListener(type, handler) };
  };
  D.removeEventListener = (type: string, handler: Function) => {
    remove(type, wrapped.get(handler) ?? handler);
    wrapped.delete(handler);
  };
}
