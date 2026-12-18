// Placar em "raio": uma cruz por dupla/jogador. Cada partida vencida acende um
// quadradinho numa ponta da cruz — 1 em cima, 2 à direita, 3 embaixo, 4 à esquerda.
// Com as 4 pontas marcadas, o raio está fechado.
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

const ORDER = ['top', 'right', 'bottom', 'left'] as const;

export function RaioCross({ wins, size, color = '#fff', animateLast = false }: { wins: number; size: number; color?: string; animateLast?: boolean }) {
  const bar = Math.max(2, size * 0.09);
  const sq = size * 0.24;
  const pop = useRef(new Animated.Value(animateLast ? 0 : 1)).current;
  useEffect(() => {
    if (animateLast) Animated.spring(pop, { toValue: 1, delay: 500, friction: 4, tension: 60, useNativeDriver: true }).start();
  }, []);

  const pos = (k: (typeof ORDER)[number]) => {
    const c = size / 2 - sq / 2;
    if (k === 'top') return { left: c, top: 0 };
    if (k === 'right') return { left: size - sq, top: c };
    if (k === 'bottom') return { left: c, top: size - sq };
    return { left: 0, top: c };
  };

  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: size / 2 - bar / 2, top: sq * 0.4, width: bar, height: size - sq * 0.8, backgroundColor: color }} />
      <View style={{ position: 'absolute', top: size / 2 - bar / 2, left: sq * 0.4, height: bar, width: size - sq * 0.8, backgroundColor: color }} />
      {ORDER.slice(0, Math.min(4, wins)).map((k, i) => {
        const last = animateLast && i === Math.min(4, wins) - 1;
        const box = <View style={{ width: sq, height: sq, backgroundColor: color, borderRadius: sq * 0.12 }} />;
        return (
          <View key={k} style={[{ position: 'absolute' }, pos(k)]}>
            {last ? (
              <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }] }}>{box}</Animated.View>
            ) : (
              box
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Placar grande: "Alexandre e Lia  X  Zeca e Tião", número em cima e a cruz embaixo. */
export function RaioBoard({
  sides,
  size,
  lastWinner,
}: {
  sides: { label: string; wins: number; mine: boolean }[];
  size: number;
  lastWinner: number | null;
}) {
  return (
    <View style={styles.board}>
      {sides.map((s, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Text style={[styles.x, { fontSize: size * 0.35 }]}>X</Text>}
          <View style={[styles.side, { minWidth: size * 1.9 }]}>
            <Text style={[styles.label, s.mine && { color: '#ffd84a' }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
              {s.label}
            </Text>
            <Text style={styles.num}>{s.wins}</Text>
            <RaioCross wins={s.wins} size={size} animateLast={lastWinner === i} />
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30,30,34,0.92)', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 18 },
  side: { alignItems: 'center', marginHorizontal: 10 },
  label: { color: '#fff', fontWeight: '800', fontSize: 17, textAlign: 'center', marginBottom: 4, maxWidth: 220 },
  num: { color: '#fff', fontWeight: '900', fontSize: 22, marginBottom: 4 },
  x: { color: '#ffd84a', fontWeight: '900', marginHorizontal: 8 },
});
