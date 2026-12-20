// Anúncios (Google AdMob) — tela cheia no FIM DO JOGO, quando o jogador toca em
// REVANCHE ou SAIR. Depois que o anúncio fecha, a ação continua normalmente.
//
// • No Expo Go não existe o código nativo do AdMob → aqui tudo vira "não faz nada".
// • Em desenvolvimento (__DEV__) usa os anúncios de TESTE do Google (nunca clique
//   em anúncio real seu: o AdMob bloqueia a conta).
// • Para produção, cole abaixo o ID do bloco de anúncio intersticial criado no AdMob.
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

// >>> COLE AQUI os IDs dos blocos de anúncio "Intersticial" do AdMob <<<
const IOS_INTERSTITIAL_ID = ''; // ex.: 'ca-app-pub-1234567890123456/1234567890'
const ANDROID_INTERSTITIAL_ID = '';

// no máximo 1 anúncio a cada 3 minutos (não cansar o jogador)
const MIN_INTERVAL_MS = 3 * 60 * 1000;

declare const require: (m: string) => any;

let lib: any = null;
let interstitial: any = null;
let loaded = false;
let lastShownAt = 0;
let started = false;

const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

function unitId(): string {
  if (!lib) return '';
  if (__DEV__) return lib.TestIds.INTERSTITIAL;
  return Platform.select({ ios: IOS_INTERSTITIAL_ID, android: ANDROID_INTERSTITIAL_ID, default: '' }) ?? '';
}

function loadNext() {
  const id = unitId();
  if (!lib || !id) return;
  try {
    loaded = false;
    interstitial = lib.InterstitialAd.createForAdRequest(id);
    interstitial.addAdEventListener(lib.AdEventType.LOADED, () => (loaded = true));
    interstitial.addAdEventListener(lib.AdEventType.ERROR, () => {
      loaded = false;
      setTimeout(loadNext, 60_000); // tenta de novo em 1 min
    });
    interstitial.load();
  } catch {
    loaded = false;
  }
}

/** Chamar uma vez ao abrir o app: pede o consentimento (LGPD / rastreamento do iPhone) e inicia o AdMob. */
export async function initAds(): Promise<void> {
  if (started || inExpoGo) return;
  // sem bloco de anúncio de produção cadastrado: não liga o AdMob (nada é coletado)
  if (!__DEV__ && !(Platform.OS === 'ios' ? IOS_INTERSTITIAL_ID : ANDROID_INTERSTITIAL_ID)) return;
  started = true;
  try {
    lib = require('react-native-google-mobile-ads');
  } catch {
    lib = null; // biblioteca não instalada nesta build
    return;
  }
  try {
    // formulário de privacidade do Google (só aparece quando a lei exige)
    await lib.AdsConsent.requestInfoUpdate();
    await lib.AdsConsent.loadAndShowConsentFormIfRequired();
    const info = await lib.AdsConsent.getConsentInfo();
    if (info && info.canRequestAds === false) return;
  } catch {
    // sem formulário configurado: segue com anúncios não personalizados do SDK
  }
  try {
    await lib.default().initialize();
    loadNext();
  } catch {
    lib = null;
  }
}

/**
 * Mostra o anúncio de fim de jogo (se houver um pronto) e só depois executa `then`.
 * Se não tiver anúncio, executa na hora — o jogador nunca fica travado.
 */
export function showEndGameAd(then: () => void) {
  const now = Date.now();
  if (!lib || !interstitial || !loaded || now - lastShownAt < MIN_INTERVAL_MS) {
    then();
    return;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    unsubscribe?.();
    loadNext();
    then();
  };
  let unsubscribe: (() => void) | undefined;
  try {
    unsubscribe = interstitial.addAdEventListener(lib.AdEventType.CLOSED, finish);
    lastShownAt = now;
    loaded = false;
    interstitial.show().catch(finish);
    setTimeout(finish, 60_000); // segurança: nunca prender o jogador
  } catch {
    finish();
  }
}
