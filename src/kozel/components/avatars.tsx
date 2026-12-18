// Avatares ilustrados (desenho próprio, em SVG): vários tons de pele, cabelos e idades.
import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

type Hair = 'fade' | 'short' | 'afro' | 'puff' | 'long' | 'wavy' | 'fringe' | 'bob' | 'bun' | 'bald' | 'cap' | 'braids';

export interface AvatarPreset {
  id: string;
  label: string;
  skin: string;
  hair: Hair;
  hairColor: string;
  bg: string;
  shirt: string;
  beard?: boolean;
  mustache?: boolean;
  glasses?: boolean;
  freckles?: boolean;
  lips?: boolean;
}

export const AVATARS: AvatarPreset[] = [
  { id: 'a1', label: 'Negro, barba', skin: '#6b4226', hair: 'fade', hairColor: '#1b1310', bg: '#3f7cac', shirt: '#e0a43a', beard: true },
  { id: 'a2', label: 'Negra, black power', skin: '#5a3620', hair: 'afro', hairColor: '#1b1310', bg: '#c0703a', shirt: '#2f9e6b', lips: true },
  { id: 'a3', label: 'Branco', skin: '#f2d0b8', hair: 'short', hairColor: '#6b4a2b', bg: '#4b5bbf', shirt: '#c94a4a' },
  { id: 'a4', label: 'Branca, loira', skin: '#f6dcc8', hair: 'long', hairColor: '#e2b35a', bg: '#b5476b', shirt: '#3a7ec9', lips: true },
  { id: 'a5', label: 'Oriental', skin: '#efcfa6', hair: 'fringe', hairColor: '#141414', bg: '#3a9a7a', shirt: '#2d2d3a' },
  { id: 'a6', label: 'Oriental', skin: '#f1d3ae', hair: 'bob', hairColor: '#141414', bg: '#8e5bb5', shirt: '#f0c04a', lips: true },
  { id: 'a7', label: 'Pardo, bigode', skin: '#b07a4f', hair: 'wavy', hairColor: '#2a1a10', bg: '#6b7f3a', shirt: '#f2f2f2', mustache: true },
  { id: 'a8', label: 'Parda, tranças', skin: '#9a6440', hair: 'braids', hairColor: '#1f140d', bg: '#c9a227', shirt: '#7a3fb0', lips: true },
  { id: 'a9', label: 'Senhor', skin: '#ecc4a4', hair: 'bald', hairColor: '#c9c9c9', bg: '#5a6a7a', shirt: '#2f6d9a', glasses: true, mustache: true },
  { id: 'a10', label: 'Senhora', skin: '#7a4a2c', hair: 'bun', hairColor: '#d6d6d6', bg: '#a24a7a', shirt: '#e88a3a', glasses: true, lips: true },
  { id: 'a11', label: 'Boné', skin: '#c68a5c', hair: 'cap', hairColor: '#1f1f1f', bg: '#2f8fe6', shirt: '#d94141' },
  { id: 'a12', label: 'Ruiva', skin: '#f7dccb', hair: 'wavy', hairColor: '#b8461e', bg: '#3a9a9a', shirt: '#2a2a2a', freckles: true, lips: true },
];

export const avatarById = (id?: string) => AVATARS.find((a) => a.id === id);
export const randomAvatarId = (seed: number) => AVATARS[Math.abs(Math.floor(seed)) % AVATARS.length].id;

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Cabelo que fica ATRÁS da cabeça. */
function HairBack({ p }: { p: AvatarPreset }) {
  const c = p.hairColor;
  switch (p.hair) {
    case 'afro':
      return <Circle cx={50} cy={40} r={31} fill={c} />;
    case 'puff':
      return <Circle cx={50} cy={18} r={13} fill={c} />;
    case 'long':
      return <Path d="M25 44 C23 24 36 15 50 15 C64 15 77 24 75 44 L78 86 C70 90 62 84 60 72 L40 72 C38 84 30 90 22 86 Z" fill={c} />;
    case 'wavy':
      return <Path d="M26 44 C22 24 36 15 50 15 C64 15 78 24 74 44 C80 54 74 62 78 72 C70 78 64 72 62 66 L38 66 C36 72 30 78 22 72 C26 62 20 54 26 44 Z" fill={c} />;
    case 'bob':
      return <Path d="M25 50 C23 27 36 16 50 16 C64 16 77 27 75 50 L76 64 L62 64 L62 40 L38 40 L38 64 L24 64 Z" fill={c} />;
    case 'braids':
      return (
        <G fill={c}>
          <Path d="M27 44 C25 25 37 16 50 16 C63 16 75 25 73 44 Z" />
          {[0, 1, 2].map((i) => (
            <Rect key={'l' + i} x={22 + i * 4} y={44} width={4.5} height={36 - i * 4} rx={2.2} />
          ))}
          {[0, 1, 2].map((i) => (
            <Rect key={'r' + i} x={73.5 - i * 4} y={44} width={4.5} height={36 - i * 4} rx={2.2} />
          ))}
        </G>
      );
    case 'bun':
      return <Circle cx={50} cy={17} r={10} fill={c} />;
    default:
      return null;
  }
}

/** Cabelo que fica NA FRENTE (franja, topo). */
function HairFront({ p }: { p: AvatarPreset }) {
  const c = p.hairColor;
  switch (p.hair) {
    case 'fade':
      return <Path d="M29.5 42 C29 26 39 21 50 21 C61 21 71 26 70.5 42 C66 33 58 30 50 30 C42 30 34 33 29.5 42 Z" fill={c} />;
    case 'short':
      return <Path d="M29 44 C26 26 38 18 51 19 C63 19 73 26 71 42 C68 36 62 31 54 30 C50 34 40 35 33 34 C31 37 30 40 29 44 Z" fill={c} />;
    case 'afro':
      return <Path d="M29 44 C28 28 38 24 50 24 C62 24 72 28 71 44 C66 36 58 33 50 33 C42 33 34 36 29 44 Z" fill={c} />;
    case 'puff':
    case 'bun':
      return <Path d="M29.5 42 C29 26 39 22 50 22 C61 22 71 26 70.5 42 C66 33 58 30 50 30 C42 30 34 33 29.5 42 Z" fill={c} />;
    case 'long':
    case 'wavy':
      return <Path d="M28 46 C26 26 38 19 50 19 C62 19 74 26 72 46 C68 36 60 30 46 31 C40 34 33 38 28 46 Z" fill={c} />;
    case 'fringe':
      return <Path d="M28 46 C27 26 38 19 50 19 C62 19 73 26 72 46 L69 46 C68 39 66 36 63 35 L61 39 L58 35 L52 39 L49 35 L44 39 L41 35 C35 36 31 40 31 46 Z" fill={c} />;
    case 'bob':
      return <Path d="M28 46 C27 26 38 19 50 19 C62 19 73 26 72 46 C70 38 64 33 50 33 C38 33 31 38 28 46 Z" fill={c} />;
    case 'braids':
      return <Path d="M29 42 C29 27 39 22 50 22 C61 22 71 27 71 42 C66 34 58 31 50 31 C42 31 34 34 29 42 Z" fill={c} />;
    case 'bald':
      return (
        <G fill={c}>
          <Path d="M28.5 52 C28 44 29 40 31 37 L33 46 Z" />
          <Path d="M71.5 52 C72 44 71 40 69 37 L67 46 Z" />
        </G>
      );
    case 'cap':
      return (
        <G>
          <Path d="M28 40 C28 24 38 18 50 18 C62 18 72 24 72 40 Z" fill="#d94141" />
          <Path d="M50 40 L84 40 C84 45 76 46 66 45 L50 44 Z" fill="#b02f2f" />
          <Circle cx={50} cy={19} r={2.5} fill="#b02f2f" />
        </G>
      );
  }
}

export default function FaceAvatar({ id, size, photo }: { id?: string; size: number; photo?: string }) {
  if (photo) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#555' }}>
        <Image source={{ uri: photo }} style={{ width: size, height: size }} />
      </View>
    );
  }
  const p = avatarById(id) ?? AVATARS[2];
  const sk = p.skin;
  const dark = shade(sk, 0.82);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={50} fill={p.bg} />
      <HairBack p={p} />
      {/* ombros e pescoço */}
      <Path d="M12 104 C14 80 32 72 50 72 C68 72 86 80 88 104 Z" fill={p.shirt} />
      <Rect x={42} y={58} width={16} height={16} rx={4} fill={dark} />
      <Path d="M42 72 L50 80 L58 72 Z" fill={shade(p.shirt, 0.8)} />
      {/* orelhas e cabeça */}
      <Circle cx={29} cy={50} r={5} fill={dark} />
      <Circle cx={71} cy={50} r={5} fill={dark} />
      <Ellipse cx={50} cy={47} rx={21} ry={24} fill={sk} />
      {p.beard && <Path d="M29.5 50 C30 66 40 72.5 50 72.5 C60 72.5 70 66 70.5 50 C67 59 61 62 50 62 C39 62 33 59 29.5 50 Z" fill={p.hairColor} />}
      {/* sobrancelhas */}
      <Path d="M38 41 Q42 38.5 46 40.5" stroke={shade(p.hairColor === '#d6d6d6' || p.hairColor === '#c9c9c9' ? '#777777' : p.hairColor, 0.9)} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M54 40.5 Q58 38.5 62 41" stroke={shade(p.hairColor === '#d6d6d6' || p.hairColor === '#c9c9c9' ? '#777777' : p.hairColor, 0.9)} strokeWidth={2} fill="none" strokeLinecap="round" />
      {/* olhos */}
      <Ellipse cx={42} cy={47} rx={2.6} ry={3} fill="#24170f" />
      <Ellipse cx={58} cy={47} rx={2.6} ry={3} fill="#24170f" />
      <Circle cx={42.8} cy={46} r={0.9} fill="#fff" />
      <Circle cx={58.8} cy={46} r={0.9} fill="#fff" />
      {p.freckles && (
        <G fill={shade(sk, 0.75)}>
          {[[38, 53], [41, 55], [36, 56], [62, 53], [59, 55], [64, 56]].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={0.9} />
          ))}
        </G>
      )}
      {/* nariz e boca */}
      <Path d="M50 49 Q48 55 50.5 56" stroke={shade(sk, 0.7)} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      {p.mustache && <Path d="M42 60 Q50 55.5 58 60 Q50 58.5 42 60 Z" fill={p.hairColor} stroke={p.hairColor} strokeWidth={1.5} />}
      <Path d="M44 61 Q50 66 56 61" stroke={p.lips ? '#b0414f' : shade(sk, 0.55)} strokeWidth={p.lips ? 2.4 : 1.8} fill="none" strokeLinecap="round" />
      <HairFront p={p} />
      {p.glasses && (
        <G stroke="#2a2a2a" strokeWidth={1.6} fill="rgba(255,255,255,0.15)">
          <Circle cx={42} cy={47} r={6} />
          <Circle cx={58} cy={47} r={6} />
          <Path d="M48 47 L52 47" />
        </G>
      )}
    </Svg>
    </View>
  );
}
