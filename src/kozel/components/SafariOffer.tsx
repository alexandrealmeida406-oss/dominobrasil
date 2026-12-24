// Atalho do iPhone: voltou do Google sem login (o Google às vezes barra o login dentro do atalho).
// Em vez de um link escondido, um aviso claro com o caminho que sempre funciona: o Safari.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function SafariOffer({ onSafari, onClose }: { onSafari: () => void; onClose: () => void }) {
  return (
    <View style={styles.back}>
      <View style={styles.card}>
        <Text style={styles.title}>Vamos entrar pelo Safari? 🔑</Text>
        <Text style={styles.txt}>
          O Google não deixou entrar por aqui. Pelo Safari funciona: ele abre, você escolhe sua conta e toca em{' '}
          <Text style={{ fontWeight: '900', color: '#ffe38a' }}>◀ Clube do Dominó</Text> (no alto, à esquerda) para voltar já logado.
        </Text>
        <Pressable onPress={onSafari} style={styles.btn}>
          <Text style={styles.btnTxt}>Entrar pelo Safari</Text>
        </Pressable>
        <Pressable onPress={onClose} hitSlop={8} style={{ marginTop: 10 }}>
          <Text style={styles.later}>Agora não</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  card: { width: '62%', maxWidth: 460, backgroundColor: '#062c3a', borderRadius: 14, borderWidth: 3, borderColor: '#e2b23f', padding: 18, alignItems: 'center' },
  title: { color: '#fff', fontSize: 20, fontWeight: '900', marginBottom: 6 },
  txt: { color: '#e5dff0', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  btn: { marginTop: 14, backgroundColor: '#fff', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 26, borderBottomWidth: 3, borderBottomColor: '#c9c9d2' },
  btnTxt: { color: '#3c4043', fontWeight: '900', fontSize: 16 },
  later: { color: '#b9b0cf', fontSize: 13, textDecorationLine: 'underline' },
});
