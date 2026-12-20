// Logo do Clube do Dominó: brasão redondo (feltro verde, aro dourado), duas pedras
// cruzadas (a sena 6-6 e a 6-3) e a faixa vermelha com o nome.
import React from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

const FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif' : undefined;

const PIPS: Record<number, [number, number][]> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]],
};

/** pedra em pé, centrada em (0,0), largura w, altura 2w */
function Tile({ a, b, w }: { a: number; b: number; w: number }) {
  const h = w * 2;
  const half = (n: number, top: number) =>
    PIPS[n].map(([px, py], i) => <Circle key={`${top}-${i}`} cx={-w / 2 + px * w} cy={top + py * w} r={w * 0.085} fill="#1b1b22" />);
  return (
    <G>
      <Rect x={-w / 2 + 3} y={-h / 2 + 5} width={w} height={h} rx={w * 0.16} fill="rgba(0,0,0,0.35)" />
      <Rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w * 0.16} fill="url(#ivory)" stroke="#c9bb98" strokeWidth={1.5} />
      <Rect x={-w * 0.36} y={-1.2} width={w * 0.72} height={2.4} rx={1.2} fill="#8f8468" />
      <Circle cx={0} cy={0} r={w * 0.06} fill="#d4a53a" />
      {half(a, -h / 2)}
      {half(b, 0)}
    </G>
  );
}

export default function ClubLogo({ size = 220 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 1.08} viewBox="0 0 200 216">
      <Defs>
        <RadialGradient id="felt" cx="50%" cy="42%" r="60%">
          <Stop offset="0" stopColor="#2bb352" />
          <Stop offset="0.7" stopColor="#14783a" />
          <Stop offset="1" stopColor="#0c5526" />
        </RadialGradient>
        <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#fff0b0" />
          <Stop offset="0.45" stopColor="#e2b23f" />
          <Stop offset="1" stopColor="#9a6a12" />
        </LinearGradient>
        <LinearGradient id="ivory" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#fffdf5" />
          <Stop offset="1" stopColor="#ece3c8" />
        </LinearGradient>
        <LinearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#e0383f" />
          <Stop offset="1" stopColor="#a5161f" />
        </LinearGradient>
      </Defs>

      {/* brasão */}
      <Circle cx={100} cy={96} r={94} fill="url(#gold)" />
      <Circle cx={100} cy={96} r={86} fill="#5a3a0e" />
      <Circle cx={100} cy={96} r={83} fill="url(#felt)" />
      <Circle cx={100} cy={96} r={74} fill="none" stroke="rgba(255,240,176,0.45)" strokeWidth={1.4} strokeDasharray="3 4" />

      {/* estrelas */}
      {[-1, 0, 1].map((k) => (
        <SvgText key={k} x={100 + k * 22} y={k === 0 ? 34 : 38} fontSize={k === 0 ? 15 : 11} fill="#ffe38a" textAnchor="middle" fontWeight="900">
          ★
        </SvgText>
      ))}

      {/* pedras cruzadas */}
      <G transform="translate(84 92) rotate(-18)">
        <Tile a={6} b={3} w={36} />
      </G>
      <G transform="translate(118 90) rotate(16)">
        <Tile a={6} b={6} w={36} />
      </G>

      {/* faixa com o nome */}
      <Path d="M8 150 L28 140 L28 186 L8 176 L18 163 Z" fill="#7d0f16" />
      <Path d="M192 150 L172 140 L172 186 L192 176 L182 163 Z" fill="#7d0f16" />
      <Path d="M22 138 Q100 124 178 138 L178 184 Q100 170 22 184 Z" fill="url(#ribbon)" stroke="#ffd36b" strokeWidth={2} />
      <SvgText x={100} y={152} fontSize={12} fill="#ffe7a3" textAnchor="middle" fontWeight="900" letterSpacing={3} fontFamily={FONT}>
        CLUBE DO
      </SvgText>
      <SvgText x={100} y={175} fontSize={23} fill="#fff" textAnchor="middle" fontWeight="900" letterSpacing={1} fontFamily={FONT} stroke="#6d0c12" strokeWidth={0.6}>
        DOMINÓ
      </SvgText>
      <SvgText x={100} y={206} fontSize={9} fill="#e8d9a8" textAnchor="middle" fontWeight="700" letterSpacing={2} fontFamily={FONT}>
        RAIO DE 4 · NÃO VALE FECHAR
      </SvgText>
    </Svg>
  );
}
