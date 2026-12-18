// Peça de dominó desenhada só com Views (sem imagens).
// tone: 'bright' = marfim (jogável / na mesa); 'dim' = acinzentada (não jogável / fora da vez).
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';

// posições das pintas numa grade 3x3 (0..8, linha a linha), metade em pé
const PIPS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 3, 6, 2, 5, 8],
};

function Half({ value, size, rotate, pip }: { value: number; size: number; rotate: boolean; pip: string }) {
  const inset = size * 0.12;
  const cell = (size - inset * 2) / 3;
  const d = size * 0.19;
  return (
    <View style={{ width: size, height: size }}>
      {PIPS[value].map((p) => {
        let row = Math.floor(p / 3);
        let col = p % 3;
        if (rotate) [row, col] = [col, 2 - row];
        return (
          <View
            key={p}
            style={{
              position: 'absolute',
              width: d,
              height: d,
              borderRadius: d / 2,
              backgroundColor: pip,
              left: inset + col * cell + (cell - d) / 2,
              top: inset + row * cell + (cell - d) / 2,
            }}
          />
        );
      })}
    </View>
  );
}

export interface TileProps {
  a: number; // em pé: metade de cima · deitada: metade da esquerda
  b: number;
  size: number; // lado de cada metade, em px
  horizontal?: boolean;
  tone?: 'bright' | 'dim';
  faceDown?: boolean;
  glow?: boolean; // contorno amarelo (peça escolhida / ponta disponível)
  ghost?: boolean; // marcador translúcido de onde a peça vai entrar
  ghostColor?: 'yellow' | 'red'; // vermelho = ponta proibida (fecharia o jogo)
  animateIn?: boolean;
  onPress?: () => void;
}

const BRIGHT = { face: '#f4eed9', edge: '#c9bc97', line: '#6d6656', pip: '#121212' };
const DIM = { face: '#b7ae96', edge: '#8f866e', line: '#5b5547', pip: '#2b2820' };

export default function Tile({ a, b, size, horizontal, tone = 'bright', faceDown, glow, ghost, ghostColor = 'yellow', animateIn, onPress }: TileProps) {
  const c = tone === 'dim' ? DIM : BRIGHT;
  const w = horizontal ? size * 2 : size;
  const h = horizontal ? size : size * 2;
  const r = size * 0.14;
  const anim = useRef(new Animated.Value(animateIn ? 0 : 1)).current;

  useEffect(() => {
    if (animateIn) Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 6, tension: 90 }).start();
  }, []);

  let body: React.ReactNode;
  if (ghost) {
    body =
      ghostColor === 'red' ? (
        <View style={{ width: w, height: h, borderRadius: r, backgroundColor: 'rgba(230,40,40,0.35)', borderWidth: 2, borderColor: '#ff4a4a', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: size * 0.55 }}>✕</Text>
        </View>
      ) : (
        <View style={{ width: w, height: h, borderRadius: r, backgroundColor: 'rgba(255,230,120,0.28)', borderWidth: 2, borderColor: '#ffd84a' }} />
      );
  } else if (faceDown) {
    body = (
      <View style={{ width: w, height: h, borderRadius: r, backgroundColor: '#e9dfc2', borderWidth: 1, borderColor: '#b9aa82', padding: size * 0.12 }}>
        <View style={{ flex: 1, borderRadius: r * 0.6, borderWidth: 1, borderColor: '#c9b98f' }} />
      </View>
    );
  } else {
    body = (
      <View
        style={{
          width: w,
          height: h,
          borderRadius: r,
          backgroundColor: c.face,
          borderWidth: glow ? 2 : 1,
          borderColor: glow ? '#ffd84a' : c.edge,
          borderBottomWidth: glow ? 2 : Math.max(2, size * 0.07),
          flexDirection: horizontal ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.35,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }}
      >
        <Half value={a} size={size - 2} rotate={!!horizontal} pip={c.pip} />
        <View style={horizontal ? { width: 1.5, height: size * 0.72, backgroundColor: c.line } : { height: 1.5, width: size * 0.72, backgroundColor: c.line }} />
        <Half value={b} size={size - 2} rotate={!!horizontal} pip={c.pip} />
      </View>
    );
  }

  const animated = (
    <Animated.View
      style={{
        opacity: anim,
        transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }) }],
      }}
    >
      {body}
    </Animated.View>
  );
  if (!onPress) return animated;
  return (
    <Pressable onPress={onPress} hitSlop={6}>
      {animated}
    </Pressable>
  );
}
