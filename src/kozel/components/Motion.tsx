// Peças animadas da mesa: pedra que voa até a ponta, pedra da mão (arrastar,
// tocar, entrar na distribuição/compra) e pedras viradas voando até os avatares.
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, PanResponder, View } from 'react-native';
import { deltaToApp, pointToApp } from '../webScale';
import Tile from './Tile';

import * as Haptics from 'expo-haptics';

// vibração leve ao encaixar a pedra
export const haptic = (kind: 'light' | 'success' = 'light') => {
  try {
    if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {}
};

/** Pedra na corrente. Se `from` vier preenchido, ela voa de lá (deslocamento em px) até o lugar. */
export function ChainTile({
  a,
  b,
  size,
  horizontal,
  left,
  top,
  from: fromProp,
}: {
  a: number;
  b: number;
  size: number;
  horizontal: boolean;
  left: number;
  top: number;
  from: { dx: number; dy: number; vertical: boolean; delay?: number } | null;
}) {
  // o voo usa o ponto de partida do momento em que a pedra entrou (a mesa re-renderiza durante o voo)
  const from = useRef(fromProp).current;
  const t = useRef(new Animated.Value(from ? 0 : 1)).current;
  const shown = useRef(new Animated.Value(from?.delay ? 0 : 1)).current;
  useEffect(() => {
    if (!from) return;
    // pedra de saída: espera a distribuição terminar escondida, depois voa da mão de quem saiu
    const go = () => {
      shown.setValue(1);
      Animated.timing(t, { toValue: 1, duration: 680, easing: Easing.bezier(0.25, 0.1, 0.25, 1), useNativeDriver: true }).start(() => haptic());
    };
    if (!from.delay) return go();
    const id = setTimeout(go, from.delay);
    return () => clearTimeout(id);
  }, []);
  // quando a mesa se reorganiza (pedras encolhem / a fila vira), a pedra desliza e encolhe suave até o lugar novo
  const moveX = useRef(new Animated.Value(0)).current;
  const moveY = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(1)).current;
  const prev = useRef({ left, top, size, horizontal });
  useLayoutEffect(() => {
    const p = prev.current;
    prev.current = { left, top, size, horizontal };
    if (p.left === left && p.top === top && p.size === size) return;
    const w = (h: boolean, s: number) => (h ? 2 * s : s);
    const hgt = (h: boolean, s: number) => (h ? s : 2 * s);
    // centro antigo - centro novo
    const dx = p.left + w(p.horizontal, p.size) / 2 - (left + w(horizontal, size) / 2);
    const dy = p.top + hgt(p.horizontal, p.size) / 2 - (top + hgt(horizontal, size) / 2);
    moveX.setValue(dx);
    moveY.setValue(dy);
    grow.setValue(size ? p.size / size : 1);
    const cfg = { toValue: 0, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    Animated.parallel([
      Animated.timing(moveX, cfg),
      Animated.timing(moveY, cfg),
      Animated.timing(grow, { ...cfg, toValue: 1 }),
    ]).start();
  }, [left, top, size, horizontal]);
  const startRot = from && from.vertical && horizontal ? '-90deg' : '0deg';
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left,
        top,
        zIndex: from ? 30 : 1,
        opacity: shown,
        transform: [
          { translateX: Animated.add(moveX, t.interpolate({ inputRange: [0, 1], outputRange: [from?.dx ?? 0, 0] })) },
          { translateY: Animated.add(moveY, t.interpolate({ inputRange: [0, 1], outputRange: [from?.dy ?? 0, 0] })) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: [startRot, '0deg'] }) },
          { scale: Animated.multiply(grow, t.interpolate({ inputRange: [0, 0.5, 0.85, 1], outputRange: [1.12, 1.18, 1.03, 1] })) },
        ],
      }}
    >
      <Tile a={a} b={b} size={size} horizontal={horizontal} />
    </Animated.View>
  );
}

/** Pedra da mão: toca para jogar, arrasta até a ponta, entra animada (distribuição / compra). */
export function HandTile({
  a,
  b,
  size,
  bright,
  selected,
  enter,
  onTap,
  onDragStart,
  onDragEnd,
  onDrop,
  slotX = 0,
  locked = false,
}: {
  a: number;
  b: number;
  size: number;
  locked?: boolean; // curso: durante as explicações a mão fica parada
  slotX?: number; // posição da pedra na mão (muda ao reorganizar): a pedra desliza até o lugar novo
  bright: boolean;
  selected: boolean;
  enter: { dx: number; dy: number; delay: number } | null;
  onTap: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: (x: number, y: number) => boolean | 'reorder'; // true = jogou; 'reorder' = mudou de lugar na mão
}) {
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const lift = useRef(new Animated.Value(0)).current;
  const enterT = useRef(new Animated.Value(enter ? 0 : 1)).current;
  const props = useRef({ bright, onTap, onDragStart, onDragEnd, onDrop, locked });
  props.current = { bright, onTap, onDragStart, onDragEnd, onDrop, locked };
  const dragging = useRef(false);

  // reorganizar a mão: quando o lugar da pedra muda, ela desliza do lugar antigo até o novo
  // (a pedra que foi arrastada sai de onde foi solta, sem pulo)
  const shift = useRef(new Animated.Value(0)).current;
  const prevX = useRef(slotX);
  const justDropped = useRef(false);
  useLayoutEffect(() => {
    const d = prevX.current - slotX;
    prevX.current = slotX;
    if (!d && !justDropped.current) return;
    let fromDrag = 0;
    if (justDropped.current) {
      fromDrag = (pan.x as any).__getValue?.() ?? 0;
      pan.x.setValue(0);
      justDropped.current = false;
      Animated.spring(pan.y, { toValue: 0, useNativeDriver: true, friction: 10, tension: 60 }).start();
    }
    shift.stopAnimation();
    shift.setValue(((shift as any).__getValue?.() ?? 0) + d + fromDrag);
    Animated.spring(shift, { toValue: 0, useNativeDriver: true, friction: 10, tension: 60 }).start();
  }, [slotX]);

  useEffect(() => {
    if (!enter) return;
    Animated.timing(enterT, { toValue: 1, duration: 650, delay: enter.delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    Animated.spring(lift, { toValue: selected ? 1 : 0, useNativeDriver: true, friction: 9, tension: 50 }).start();
  }, [selected]);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !props.current.locked,
      onMoveShouldSetPanResponder: (_, g) => !props.current.locked && Math.abs(g.dx) + Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        dragging.current = false;
      },
      onPanResponderMove: (_, g) => {
        // qualquer pedra pode ser arrastada (para reorganizar a mão); jogar na mesa só as que encaixam
        if (!dragging.current && Math.abs(g.dx) + Math.abs(g.dy) > 8) {
          dragging.current = true;
          props.current.onDragStart();
        }
        if (dragging.current) pan.setValue(deltaToApp(g.dx, g.dy));
      },
      onPanResponderRelease: (_, g) => {
        if (!dragging.current) {
          props.current.onTap();
          return;
        }
        dragging.current = false;
        const p = pointToApp(g.moveX, g.moveY);
        const played = props.current.onDrop(p.x, p.y);
        props.current.onDragEnd();
        if (played === 'reorder') {
          justDropped.current = true; // a pedra desliza de onde foi solta até o lugar novo (ver useLayoutEffect)
          return;
        }
        if (!played) Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, friction: 9, tension: 45 }).start();
      },
      onPanResponderTerminate: () => {
        dragging.current = false;
        props.current.onDragEnd();
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, friction: 9, tension: 45 }).start();
      },
    }),
  ).current;

  return (
    <Animated.View
      {...responder.panHandlers}
      style={{
        zIndex: 40,
        opacity: enterT.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
        transform: [
          { translateX: Animated.add(Animated.add(pan.x, shift), enterT.interpolate({ inputRange: [0, 1], outputRange: [enter?.dx ?? 0, 0] })) },
          {
            translateY: Animated.add(
              Animated.add(pan.y, enterT.interpolate({ inputRange: [0, 1], outputRange: [enter?.dy ?? 0, 0] })),
              lift.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.35] }),
            ),
          },
          { rotate: enterT.interpolate({ inputRange: [0, 1], outputRange: [enter ? '-25deg' : '0deg', '0deg'] }) },
        ],
      }}
    >
      <Tile a={a} b={b} size={size} tone={bright ? 'bright' : 'dim'} glow={selected} />
    </Animated.View>
  );
}

/** Pedra virada voando de um ponto a outro (distribuição para os adversários, compra do monte). */
export function FlyingBack({ from, to, size, delay, horizontal }: { from: { x: number; y: number }; to: { x: number; y: number }; size: number; delay: number; horizontal?: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 650, delay, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  const w = horizontal ? size * 2 : size;
  const h = horizontal ? size : size * 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: from.x - w / 2,
        top: from.y - h / 2,
        zIndex: 35,
        opacity: t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.x - from.x] }) },
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, to.y - from.y] }) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '120deg'] }) },
          { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) },
        ],
      }}
    >
      <View>
        <Tile a={0} b={0} size={size} faceDown horizontal={horizontal} />
      </View>
    </Animated.View>
  );
}

/** Algo que entra com "pulo" (faixas, banners). */
export function PopIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: 1, delay, useNativeDriver: true, friction: 7, tension: 40 }).start();
  }, []);
  return <Animated.View style={{ opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>{children}</Animated.View>;
}
