// Abertura: o logo do Clube do Dominó entra crescendo e some depois de ~2 s.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import ClubLogo from '../components/ClubLogo';

export default function SplashScreen({ onDone }: { onDone: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: 450, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.delay(450), // abertura curta (QA PERF-04): ~1,1 s no total
      Animated.timing(t, { toValue: 2, duration: 200, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(() => onDone());
  }, []);
  const size = Math.min(H * 0.72, W * 0.5, 360);
  return (
    <View style={styles.root}>
      <View style={[styles.glow, { width: W, height: H * 0.9, top: -H * 0.2, borderRadius: W }]} />
      <Animated.View
        style={{
          opacity: t.interpolate({ inputRange: [0, 0.4, 1, 2], outputRange: [0, 1, 1, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 1.06] }) }],
        }}
      >
        <ClubLogo size={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#021a24', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', left: 0, backgroundColor: '#0f5f74', opacity: 0.35 },
});
