// Janela "Nível dos bots": aparece antes de jogar contra bots e ao completar a mesa online com bots.
// Sempre abre no Fácil (o bot de sempre); a pessoa troca se quiser e toca JOGAR.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BotLevel } from '../engine';

const LEVELS: { key: BotLevel; label: string; icon: string; sub: string; color: string; dark: string }[] = [
  { key: 'facil', label: 'Fácil', icon: '🙂', sub: 'o bot de sempre', color: '#2e9e5b', dark: '#1d6b3c' },
  { key: 'medio', label: 'Médio', icon: '🤔', sub: 'conta pedra e trava', color: '#d98b1c', dark: '#9a600f' },
  { key: 'dificil', label: 'Difícil', icon: '😈', sub: 'pensa a partida inteira', color: '#c33b3b', dark: '#862525' },
];

export default function BotLevelPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (l: BotLevel) => void }) {
  const { width: W } = useWindowDimensions();
  const [level, setLevel] = useState<BotLevel>('facil');
  useEffect(() => {
    if (visible) setLevel('facil');
  }, [visible]);
  return (
    <Modal transparent visible={visible} animationType="fade" supportedOrientations={['landscape']} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.bg} onPress={onClose}>
        <Pressable onPress={() => {}} style={[styles.box, { width: Math.min(W * 0.62, 520) }]}>
          <Text style={styles.title}>Nível dos bots</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            {LEVELS.map((l) => {
              const on = l.key === level;
              return (
                <Pressable key={l.key} onPress={() => setLevel(l.key)} style={[styles.btn, on ? { backgroundColor: l.color, borderBottomColor: l.dark, borderColor: '#fff' } : styles.off]}>
                  <Text style={styles.icon}>{l.icon}</Text>
                  <Text style={styles.txt}>
                    {on ? '✓ ' : ''}
                    {l.label}
                  </Text>
                  <Text style={styles.sub}>{l.sub}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={() => onPick(level)} style={styles.go}>
            <Text style={styles.goTxt}>JOGAR</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  box: { backgroundColor: '#062c3a', borderRadius: 16, padding: 14, borderWidth: 2, borderColor: '#e2b23f' },
  title: { color: '#fff', fontWeight: '900', fontSize: 18, textAlign: 'center', marginBottom: 10 },
  btn: { alignItems: 'center', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: 6, flex: 1, borderBottomWidth: 4, borderWidth: 2 },
  off: { backgroundColor: '#14414f', borderColor: 'transparent', borderBottomColor: '#0a2a34', opacity: 0.75 },
  icon: { fontSize: 26 },
  txt: { color: '#fff', fontWeight: '900', fontSize: 17, marginTop: 2 },
  sub: { color: '#fff', fontSize: 11, opacity: 0.9, marginTop: 2, textAlign: 'center' },
  go: { marginTop: 12, alignSelf: 'center', paddingHorizontal: 40, backgroundColor: '#2f8fe6', borderRadius: 8, paddingVertical: 7, borderBottomWidth: 4, borderBottomColor: '#1a5fa6' },
  goTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
});
