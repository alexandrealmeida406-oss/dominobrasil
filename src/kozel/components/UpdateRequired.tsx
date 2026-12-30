// Tela de atualização obrigatória (app Android abaixo de config/textos → versaoMinima).
import React from 'react';
import { Image, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { abrirAtualizacao, VERSAO } from '../version';

export default function UpdateRequired({ minima }: { minima: number }) {
  return (
    <View style={s.bg}>
      <StatusBar hidden />
      <Image source={require('../../../assets/logo.png')} style={s.logo} resizeMode="contain" />
      <Text style={s.title}>Atualize para continuar jogando</Text>
      <Text style={s.txt}>
        Saiu uma versão nova do Clube do Dominó com correções importantes para as mesas online. Sua versão (v{VERSAO}) não funciona mais; a mínima agora é a v{minima}.
      </Text>
      <Pressable onPress={abrirAtualizacao} style={s.btn}>
        <Text style={s.btnTxt}>⬆️ Atualizar agora</Text>
      </Pressable>
      <Text style={s.hint}>Depois de atualizar, é só abrir o app de novo.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#04212c', alignItems: 'center', justifyContent: 'center', padding: 24 },
  logo: { width: 120, height: 120, marginBottom: 10 },
  title: { color: '#ffd84a', fontSize: 22, fontWeight: '900', textAlign: 'center', marginBottom: 10 },
  txt: { color: '#fff', fontSize: 15, textAlign: 'center', maxWidth: 460, lineHeight: 21, marginBottom: 18 },
  btn: { backgroundColor: '#ffd84a', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 28 },
  btnTxt: { color: '#1a1200', fontWeight: '900', fontSize: 18 },
  hint: { color: '#9fb6bf', fontSize: 13, marginTop: 12 },
});
