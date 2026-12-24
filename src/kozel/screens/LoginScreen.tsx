// Tela de entrada — aparece antes do jogo: entrar com Google ou jogar como visitante.
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

interface Props {
  busy: boolean;
  error: string | null;
  onGoogle: () => void;
  onGuest: () => void;
  onGoogleSafari?: () => void; // atalho do iPhone: plano B, entrar pelo Safari
}

import ClubLogo from '../components/ClubLogo';

export default function LoginScreen({ busy, error, onGoogle, onGuest, onGoogleSafari }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const logo = Math.min(H * 0.62, W * 0.36, 300);
  return (
    <View style={styles.root}>
      <View style={[styles.glow, { width: W, height: H * 0.9, top: -H * 0.2, borderRadius: W }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ marginRight: W * 0.05 }}>
          <ClubLogo size={logo} />
        </View>
        <View style={{ width: Math.min(W * 0.42, 340) }}>
          <Text style={styles.title}>Bem-vindo ao Clube!</Text>
          <Text style={styles.sub}>Como você quer entrar?</Text>

          <Pressable disabled={busy} onPress={onGoogle} style={[styles.google, busy && { opacity: 0.6 }]}>
            {busy ? (
              <ActivityIndicator color="#4285F4" />
            ) : (
              <>
                <Text style={styles.googleG}>G</Text>
                <Text style={styles.googleTxt}>Entrar com Google</Text>
              </>
            )}
          </Pressable>
          <Text style={styles.note}>Guarda seu nome, foto e ranking em qualquer aparelho</Text>
          {onGoogleSafari && (
            <Pressable disabled={busy} onPress={onGoogleSafari} hitSlop={6}>
              <Text style={[styles.note, { textDecorationLine: 'underline', color: '#e5c9ef' }]}>O Google bloqueou? Entrar pelo Safari</Text>
            </Pressable>
          )}

          <Pressable disabled={busy} onPress={onGuest} style={[styles.guest, busy && { opacity: 0.6 }]}>
            <Text style={styles.guestTxt}>Jogar como visitante</Text>
          </Pressable>
          <Text style={styles.note}>Sem conta — o histórico fica só neste aparelho</Text>
          {error && <Text style={[styles.error, error.startsWith('📲') && { color: '#ffe38a' }]}>{error}</Text>}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#021a24', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', left: 0, backgroundColor: '#0f5f74', opacity: 0.35 },
  title: { color: '#fff', fontSize: 30, fontWeight: '900' },
  sub: { color: '#e5c9ef', fontSize: 13, marginTop: 2, marginBottom: 16 },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 10, paddingVertical: 11, borderBottomWidth: 3, borderBottomColor: '#c9c9d2' },
  googleG: { color: '#4285F4', fontWeight: '900', fontSize: 20, marginRight: 8 },
  googleTxt: { color: '#3c4043', fontWeight: '800', fontSize: 16 },
  guest: { alignItems: 'center', backgroundColor: '#2f8fe6', borderRadius: 10, paddingVertical: 11, borderBottomWidth: 3, borderBottomColor: '#1a5fa6', marginTop: 12 },
  guestTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  note: { color: '#b9b0cf', fontSize: 11, marginTop: 4, textAlign: 'center' },
  error: { color: '#ff8a80', fontSize: 12, marginTop: 10, textAlign: 'center' },
});
