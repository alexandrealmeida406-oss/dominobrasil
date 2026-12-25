// Safari aberto pelo atalho da tela inicial do iPhone (…/?entrar=CODIGO): a pessoa entra com
// Google aqui (onde o Google já conhece o aparelho) e o login volta sozinho para o atalho.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ClubLogo from '../components/ClubLogo';
import { autoSafariHandoff, completeSafariHandoff } from '../firebase';

export default function SafariLoginScreen({ code, onSkip }: { code: string; onSkip: () => void }) {
  // aberto pelo app Android (plano B do login): a aba fecha sozinha quando o login chega
  const fromApp = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('de') === 'app';
  const { width: W, height: H } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logo = Math.min(H * 0.55, W * 0.32, 260);
  // seta pulando para o "◀ Clube do Dominó" do iPhone (fica no cantinho de cima, à esquerda)
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!done || fromApp) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [done]);

  // vai sozinho para o Google (o Safari já conhece sua conta) e volta pronto
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    autoSafariHandoff(code)
      .then((r) => {
        if (r === 'done') setDone(true);
        if (r !== 'going') setAuto(false);
      })
      .catch((e) => {
        setError(e?.message ?? String(e));
        setAuto(false);
      });
  }, []);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      await completeSafariHandoff(code);
      setDone(true);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      {done && !fromApp && (
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: 10, top: 4, alignItems: 'flex-start', transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}
        >
          <Text style={{ fontSize: 34 }}>👆</Text>
          <View style={{ backgroundColor: '#ffe38a', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text style={{ color: '#021a24', fontWeight: '900', fontSize: 13 }}>◀ Clube do Dominó fica aqui em cima</Text>
          </View>
        </Animated.View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ marginRight: W * 0.05 }}>
          <ClubLogo size={logo} />
        </View>
        <View style={{ width: Math.min(W * 0.45, 360) }}>
          {auto && !done ? (
            <>
              <Text style={styles.title}>Entrando…</Text>
              <Text style={styles.sub}>Abrindo o Google para você escolher sua conta.</Text>
              <ActivityIndicator color="#ffe38a" />
            </>
          ) : done ? (
            <>
              <Text style={styles.title}>Pronto! ✅</Text>
              {fromApp ? (
                <Text style={styles.sub}>Voltando para o jogo… se esta tela não fechar sozinha, toque no X lá em cima — você já vai estar logado.</Text>
              ) : (
                <Text style={styles.sub}>
                  Agora volte para o jogo — você já vai estar logado:{'\n'}
                  <Text style={{ fontWeight: '900', color: '#ffe38a' }}>1.</Text> toque em <Text style={{ fontWeight: '900', color: '#ffe38a' }}>◀ Clube do Dominó</Text>, bem pequenininho no cantinho de cima, à esquerda (ao lado da hora){'\n'}
                  <Text style={{ fontWeight: '900', color: '#ffe38a' }}>ou 2.</Text> saia do Safari e abra o ícone do <Text style={{ fontWeight: '900', color: '#ffe38a' }}>Clube do Dominó</Text> na sua tela de início.
                </Text>
              )}
            </>
          ) : (
            <>
              <Text style={styles.title}>Entrar no app</Text>
              <Text style={styles.sub}>Toque abaixo para entrar com Google. Depois é só voltar para o Clube do Dominó da tela inicial.</Text>
              <Pressable disabled={busy} onPress={go} style={[styles.google, busy && { opacity: 0.6 }]}>
                {busy ? (
                  <ActivityIndicator color="#4285F4" />
                ) : (
                  <>
                    <Text style={styles.googleG}>G</Text>
                    <Text style={styles.googleTxt}>Entrar com Google</Text>
                  </>
                )}
              </Pressable>
              {error && <Text style={styles.error}>{error}</Text>}
              <Pressable onPress={onSkip} hitSlop={8} style={{ marginTop: 14 }}>
                <Text style={styles.skip}>Jogar aqui no Safari</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#021a24', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 28, fontWeight: '900' },
  sub: { color: '#e5c9ef', fontSize: 14, marginTop: 4, marginBottom: 16, lineHeight: 20 },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 10, paddingVertical: 12, borderBottomWidth: 3, borderBottomColor: '#c9c9d2' },
  googleG: { color: '#4285F4', fontWeight: '900', fontSize: 20, marginRight: 8 },
  googleTxt: { color: '#3c4043', fontWeight: '800', fontSize: 16 },
  error: { color: '#ff8a80', fontSize: 12, marginTop: 10, textAlign: 'center' },
  skip: { color: '#b9b0cf', fontSize: 13, textAlign: 'center', textDecorationLine: 'underline' },
});
