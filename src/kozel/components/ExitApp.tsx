// Botão "Fechar app" — fica no rodapé das telas antes da partida (nunca na mesa).
// Android (app instalado): fecha de verdade. Navegador/atalho: tenta fechar a janela;
// se o sistema não deixar (iPhone não deixa site se fechar sozinho), mostra como fechar.
import React, { useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

export default function ExitApp() {
  const [tip, setTip] = useState(false);
  // a Apple não permite app nem site se fechar sozinho: no iPhone/iPad o botão não aparece
  const appleWeb =
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1));
  // no computador também não faz sentido (fecha-se a aba normalmente): no site, só aparece no celular Android
  const desktopWeb = Platform.OS === 'web' && typeof navigator !== 'undefined' && !/Android/i.test(navigator.userAgent);
  if (Platform.OS === 'ios' || appleWeb || desktopWeb) return null;
  const close = () => {
    if (Platform.OS === 'android') {
      BackHandler.exitApp();
      return;
    }
    try {
      window.close();
    } catch {}
    setTimeout(() => setTip(true), 350); // se ainda estiver aberto, explica
    setTimeout(() => setTip(false), 5000);
  };
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      {tip && (
        <View style={styles.tip}>
          <Text style={styles.tipTxt}>Para fechar, deslize o app para cima (ou volte para a tela inicial do celular).</Text>
        </View>
      )}
      <Pressable onPress={close} style={styles.btn}>
        <Text style={styles.txt}>⏻ Fechar app</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: 8, bottom: 6, alignItems: 'flex-end', zIndex: 40 },
  btn: { backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  txt: { color: '#f1e9ff', fontSize: 11, fontWeight: '800' },
  tip: { backgroundColor: '#2a2342', borderRadius: 10, padding: 8, marginBottom: 6, maxWidth: 260, borderWidth: 1, borderColor: '#4a3f72' },
  tipTxt: { color: '#fff', fontSize: 12 },
});
