// Número da versão mostrado no app (igual ao da Play Store). Aumente a cada versão publicada.
export const VERSAO = 18; // = versionCode da Play (run do playstore-aab)
// De onde veio o app Android: "play" (Play Store) ou "apk" (APK do site) — definido na hora de gerar.
export const CANAL = process.env.EXPO_PUBLIC_CANAL ?? '';

/** Abre a página do Clube do Dominó na Play (ou o APK do site para quem instalou por lá). */
export function abrirAtualizacao() {
  // import tardio para não puxar o Linking em quem só lê a versão
  const { Linking } = require('react-native');
  const play = 'market://details?id=br.com.clubedomino.app';
  const playWeb = 'https://play.google.com/store/apps/details?id=br.com.clubedomino.app';
  if (CANAL === 'apk') return Linking.openURL('https://clubedodomino.com.br/android').catch(() => {});
  Linking.openURL(play).catch(() => Linking.openURL(playWeb).catch(() => {}));
}
