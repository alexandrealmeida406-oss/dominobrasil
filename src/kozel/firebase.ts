// Inicialização do Firebase para o Dominó de Ponta online.
// As chaves do seu projeto ficam em ./firebaseConfig.ts (esse arquivo NÃO vem nas
// atualizações, então nunca é sobrescrito).
import { initializeApp, getApps, getApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore, doc, setDoc, updateDoc, deleteDoc, onSnapshot, getDoc, getDocFromServer } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { firebaseConfig } from './firebaseConfig';
import * as ExpoCrypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { nativeGoogleAvailable, nativeGoogleIdToken, nativeGoogleSignOut } from './googleNative';

const firstInit = getApps().length === 0;
// No site, o login com Google passa pelo nosso próprio domínio (o worker repassa /__/auth para o
// Firebase). Isso evita o bloqueio do iPhone ("missing initial state") e mostra clubedodomino.com.br.
const OWN_HOSTS = ['clubedodomino.com.br', 'www.clubedodomino.com.br', 'domino.bolaocopa.com'];
const ownHost = Platform.OS === 'web' && typeof window !== 'undefined' && OWN_HOSTS.includes(window.location.hostname) ? window.location.hostname : null;
const config = ownHost ? { ...firebaseConfig, authDomain: ownHost } : firebaseConfig;
export const app = firstInit ? initializeApp(config) : getApp();

// login salvo no celular: o jogador continua sendo o mesmo ao reabrir o app
// (necessário para o ranking guardar o histórico de cada um)
let _auth: FirebaseAuth.Auth;
try {
  const rnPersistence = (FirebaseAuth as any).getReactNativePersistence;
  _auth = rnPersistence
    ? FirebaseAuth.initializeAuth(app, { persistence: rnPersistence(AsyncStorage) })
    : FirebaseAuth.getAuth(app);
} catch {
  _auth = FirebaseAuth.getAuth(app);
}
export const auth = _auth;

let _db: Firestore;
try {
  // long polling deixa o Firestore estável no React Native/Expo
  _db = initializeFirestore(app, { experimentalForceLongPolling: true, ignoreUndefinedProperties: true });
} catch {
  _db = getFirestore(app);
}
export const db = _db;

/** Login anônimo ("jogar sem conta"). Espera o login salvo carregar antes. */
export async function ensureSignedIn(): Promise<FirebaseAuth.User> {
  await (auth as any).authStateReady?.();
  if (auth.currentUser) return auth.currentUser;
  const cred = await FirebaseAuth.signInAnonymously(auth);
  return cred.user;
}


/**
 * Visitante entrando numa conta Google que já existe: troca para a conta Google e soma nela o
 * histórico do visitante (de UID para UID). Se a soma falhar, o login continua normalmente.
 */
async function switchToExistingGoogle(cred: FirebaseAuth.AuthCredential): Promise<FirebaseAuth.User> {
  const guest = auth.currentUser?.isAnonymous ? auth.currentUser : null;
  const { prepareGuestMerge, runGuestMerge } = await import('./mergeGuest');
  const prep = guest ? await prepareGuestMerge(guest.uid).catch(() => null) : null;
  const user = (await FirebaseAuth.signInWithCredential(auth, cred)).user;
  if (prep) await runGuestMerge(prep, user.uid).catch(() => {});
  return user;
}

// ---------- Login com Google ----------
// No site (e no atalho da tela inicial do iPhone) abre a janelinha do Google.
// Quem já jogava sem conta tem a conta "promovida": continua com o mesmo id,
// então vitórias e ranking não se perdem.


// site: janelinha do Google; app Android: tela de contas do celular
export const googleLoginAvailable = Platform.OS === 'web' || (Platform.OS === 'android' && nativeGoogleAvailable);

export function isGoogleUser(u: FirebaseAuth.User | null): boolean {
  return !!u && u.providerData.some((p) => p.providerId === 'google.com');
}

/** Nome e foto da conta Google (ao ligar uma conta anônima, eles ficam só em providerData). */
export function googleInfo(u: FirebaseAuth.User): { name: string; email: string; photo: string } {
  const g = u.providerData.find((p) => p.providerId === 'google.com');
  return {
    name: u.displayName || g?.displayName || '',
    email: u.email || g?.email || '',
    photo: u.photoURL || g?.photoURL || '',
  };
}

export function watchUser(cb: (u: FirebaseAuth.User | null) => void): () => void {
  return FirebaseAuth.onAuthStateChanged(auth, cb);
}

// ---------- iPhone: atalho da tela inicial ----------
// No atalho (PWA) o iPhone abre o Google numa janela sem a sua conta, e o Google recusa
// ("dispositivo não reconhecido"). Então o login acontece no Safari, onde o Google já te
// conhece, e volta para o atalho por um "bilhete" de uso único no Firestore (kozelLogin).
export function isIosHomeScreenApp(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !!standalone;
}

/** Código do bilhete quando o Safari foi aberto pelo atalho (…/?entrar=CODIGO). */
export function handoffCodeFromUrl(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const c = new URLSearchParams(window.location.search).get('entrar');
  return c && /^[A-Za-z0-9]{20,40}$/.test(c) ? c : null;
}

function randomCode(): string {
  const a = new Uint8Array(24); // 24 letras: a regra do Firestore exige 20+
  ExpoCrypto.getRandomValues(a); // funciona no site e no app instalado
  return Array.from(a, (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 56]).join('');
}

async function finishWithGoogleIdToken(idToken: string): Promise<FirebaseAuth.User> {
  const cred = FirebaseAuth.GoogleAuthProvider.credential(idToken);
  const current = auth.currentUser;
  if (current && current.isAnonymous) {
    try {
      const r = await FirebaseAuth.linkWithCredential(current, cred);
      const g = googleInfo(r.user);
      await FirebaseAuth.updateProfile(r.user, { displayName: g.name || null, photoURL: g.photo || null }).catch(() => {});
      return r.user;
    } catch (e: any) {
      if (e?.code !== 'auth/credential-already-in-use' && e?.code !== 'auth/email-already-in-use') throw e;
      return switchToExistingGoogle(cred);
    }
  }
  return (await FirebaseAuth.signInWithCredential(auth, cred)).user;
}

/** No atalho do iPhone: abre o Safari para entrar com Google e espera o bilhete voltar. */
async function signInViaSafari(onWaiting?: (msg: string) => void): Promise<FirebaseAuth.User> {
  const me = await ensureSignedIn();
  const code = randomCode();
  const ref = doc(db, 'kozelLogin', code);
  try {
    await setDoc(ref, { owner: me.uid, createdAt: Date.now() });
  } catch (e: any) {
    throw new Error(`Não consegui preparar o login (etapa 1: ${e?.code ?? e?.message}). Tente de novo.`);
  }
  // guarda o bilhete: o iPhone costuma recarregar o atalho quando você volta do Safari
  try {
    window.localStorage.setItem(HANDOFF_KEY, code);
  } catch {}
  const url = `${window.location.origin}/?entrar=${code}`;
  // abre o Safari de verdade (fora do atalho); se o iPhone não aceitar, abre na própria janela
  window.location.href = 'x-safari-' + url;
  onWaiting?.('📲 Entrando pelo Safari… escolha sua conta Google lá e toque em "◀ Clube do Dominó" (no alto, à esquerda) para voltar.');
  const idToken = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error('Não recebi o login do Safari. Tente de novo (ou abra clubedodomino.com.br no Safari).'));
    }, 4 * 60_000);
    const stop = onSnapshot(
      ref,
      (snap) => {
        const t = snap.data()?.idToken;
        if (t) {
          clearTimeout(timer);
          stop();
          resolve(t);
        }
      },
      (e: any) => {
        clearTimeout(timer);
        reject(new Error(`Não consegui receber o login do Safari (etapa 2: ${e?.code ?? e?.message}). Tente de novo.`));
      },
    );
  });
  return finishHandoff(code, idToken);
}

/** App instalado (plano B): abre o site numa aba do navegador, entra com Google lá e volta logado. */
async function signInViaBrowser(): Promise<FirebaseAuth.User> {
  const me = await ensureSignedIn();
  const code = randomCode();
  const ref = doc(db, 'kozelLogin', code);
  try {
    await setDoc(ref, { owner: me.uid, createdAt: Date.now() });
  } catch (e: any) {
    throw new Error(`Não consegui preparar o login (etapa 1: ${e?.code ?? e?.message}). Tente de novo.`);
  }
  let stop = () => {};
  const got = new Promise<string>((resolve, reject) => {
    stop = onSnapshot(
      ref,
      (snap) => {
        const t = snap.data()?.idToken;
        if (t) resolve(t);
      },
      (e: any) => reject(new Error(`Não consegui receber o login (etapa 2: ${e?.code ?? e?.message}). Tente de novo.`)),
    );
  });
  // quando o login chega, fecha a aba do navegador sozinho e volta para o jogo
  got.then(() => WebBrowser.dismissBrowser()).catch(() => {});
  const closed = WebBrowser.openBrowserAsync(`https://clubedodomino.com.br/?entrar=${code}&de=app`, {
    showTitle: false,
    enableBarCollapsing: true,
  }).then(async () => {
    // a pessoa fechou a aba: dá um instante para o bilhete chegar; senão, cancelou
    const snap = await getDoc(ref).catch(() => null);
    const t = snap?.data()?.idToken;
    if (t) return t as string;
    await new Promise((r) => setTimeout(r, 1500));
    const again = await getDoc(ref).catch(() => null);
    const t2 = again?.data()?.idToken;
    if (t2) return t2 as string;
    throw new Error('Login cancelado.');
  });
  try {
    const idToken = await Promise.race([got, closed]);
    return await finishHandoff(code, idToken);
  } finally {
    stop();
  }
}

const HANDOFF_KEY = 'clube.loginSafari';
let finishing: Promise<FirebaseAuth.User> | null = null;

/** Termina o login com o bilhete (uma vez só, mesmo que a espera e a volta ao app cheguem juntas). */
const finishedCodes = new Map<string, Promise<FirebaseAuth.User>>();
function finishHandoff(code: string, idToken: string): Promise<FirebaseAuth.User> {
  // o mesmo bilhete pode chegar pela espera e pela volta ao app: entra uma vez só
  const prev = finishedCodes.get(code);
  if (prev) return prev;
  if (finishing) return finishing;
  finishing = (async () => {
    try {
      return await finishWithGoogleIdToken(idToken);
    } catch (e: any) {
      throw new Error(`Recebi o login do Safari mas não consegui entrar (etapa 3: ${e?.code ?? e?.message}).`);
    } finally {
      deleteDoc(doc(db, 'kozelLogin', code)).catch(() => {});
      try {
        window.localStorage.removeItem(HANDOFF_KEY);
      } catch {}
      finishing = null;
    }
  })();
  finishedCodes.set(code, finishing);
  finishing.catch(() => finishedCodes.delete(code));
  return finishing;
}

/**
 * Ao abrir/voltar para o atalho do iPhone: se ficou um login do Safari pendente (o iPhone
 * recarregou o atalho no meio), confere o bilhete e entra. Devolve o usuário, ou null.
 */
export async function resumeSafariHandoff(): Promise<FirebaseAuth.User | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  let code: string | null = null;
  try {
    code = window.localStorage.getItem(HANDOFF_KEY);
  } catch {}
  if (!code) return null;
  await ensureSignedIn();
  try {
    // ao voltar do Safari a conexão do iPhone demora uns segundos para acordar:
    // confere no servidor algumas vezes antes de desistir (nada de ficar "pensando")
    let t: string | undefined;
    for (let i = 0; i < 12; i++) {
      const snap = await getDocFromServer(doc(db, 'kozelLogin', code)).catch(() => null);
      if (snap && !snap.exists()) {
        window.localStorage.removeItem(HANDOFF_KEY);
        return null;
      }
      t = snap?.data()?.idToken;
      if (t) break;
      if (snap && Date.now() - (snap.data()?.createdAt ?? 0) > 15 * 60_000) {
        window.localStorage.removeItem(HANDOFF_KEY);
        return null;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (!t) return null; // ainda esperando o Safari
    return await finishHandoff(code, t);
  } catch (e: any) {
    if (e?.code === 'permission-denied') {
      window.localStorage.removeItem(HANDOFF_KEY);
      return null;
    }
    throw e;
  }
}

/** No Safari aberto pelo atalho: entra com Google e entrega o bilhete para o atalho. */
async function deliverHandoff(code: string, idToken: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'kozelLogin', code), { idToken, at: Date.now() });
  } catch (e: any) {
    throw new Error(`Esse pedido de login expirou ou já foi usado (etapa S: ${e?.code ?? e?.message}). Volte ao app e toque em "Entrar com Google" de novo.`);
  }
}

/**
 * Safari aberto pelo atalho: vai direto ao Google (sem precisar tocar em nada) e volta.
 * Devolve 'done' se o login voltou e foi entregue ao atalho, 'going' se saiu para o Google,
 * ou 'idle' se já tentou uma vez e não deu (aí a tela mostra o botão).
 */
export async function autoSafariHandoff(code: string): Promise<'done' | 'going' | 'idle'> {
  const key = 'clube.safariAuto.' + code;
  let tried = false;
  try {
    tried = !!window.sessionStorage.getItem(key);
  } catch {}
  if (tried) {
    const r = await FirebaseAuth.getRedirectResult(auth).catch(() => null);
    const idToken = r ? FirebaseAuth.GoogleAuthProvider.credentialFromResult(r)?.idToken : null;
    if (!idToken) return 'idle';
    await deliverHandoff(code, idToken);
    return 'done';
  }
  try {
    window.sessionStorage.setItem(key, '1');
  } catch {}
  const provider = new FirebaseAuth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await FirebaseAuth.signInWithRedirect(auth, provider);
  return 'going';
}

export async function completeSafariHandoff(code: string): Promise<void> {
  const provider = new FirebaseAuth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  let r: FirebaseAuth.UserCredential;
  try {
    r = await (FirebaseAuth as any).signInWithPopup(auth, provider);
  } catch (e: any) {
    if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') throw new Error('Login cancelado.');
    if (e?.code === 'auth/popup-blocked') throw new Error('O Safari bloqueou a janela do Google. Toque no botão de novo.');
    throw new Error('Não consegui entrar com o Google (' + (e?.code ?? e?.message) + ')');
  }
  const idToken = FirebaseAuth.GoogleAuthProvider.credentialFromResult(r)?.idToken;
  if (!idToken) throw new Error('O Google não devolveu o login. Tente de novo.');
  await deliverHandoff(code, idToken);
}

/**
 * Atalho do iPhone: login na própria tela do atalho (vai ao Google e volta), sem abrir o Safari.
 * A página sai do ar e volta; o resultado é lido por completeRedirectLogin() ao abrir o app.
 */
async function signInViaRedirect(): Promise<FirebaseAuth.User> {
  const provider = new FirebaseAuth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const current = auth.currentUser ?? (await ensureSignedIn());
  try {
    window.localStorage.setItem(REDIRECT_KEY, String(Date.now()));
  } catch {}
  if (current.isAnonymous) await FirebaseAuth.linkWithRedirect(current, provider);
  else await FirebaseAuth.signInWithRedirect(auth, provider);
  return new Promise<FirebaseAuth.User>(() => {}); // a página vai para o Google
}

const REDIRECT_KEY = 'clube.loginRedirect';
/** Voltou do Google sem login: o app oferece entrar pelo Safari. */
export const REDIRECT_NONE = 'REDIRECT_NONE';

/** Ao abrir o app: termina o login que foi ao Google e voltou (atalho do iPhone). */
export async function completeRedirectLogin(): Promise<FirebaseAuth.User | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  let pending = false;
  try {
    pending = !!window.localStorage.getItem(REDIRECT_KEY);
    window.localStorage.removeItem(REDIRECT_KEY);
  } catch {}
  if (!pending) return null;
  try {
    const r = await FirebaseAuth.getRedirectResult(auth);
    if (!r) throw new Error(REDIRECT_NONE); // foi ao Google e voltou sem login (ex.: Google barrou)
    const g = googleInfo(r.user);
    await FirebaseAuth.updateProfile(r.user, { displayName: g.name || null, photoURL: g.photo || null }).catch(() => {});
    return r.user;
  } catch (e: any) {
    if (e?.message === REDIRECT_NONE) throw e;
    const code = e?.code ?? '';
    if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
      const cred = FirebaseAuth.GoogleAuthProvider.credentialFromError(e);
      if (cred) return switchToExistingGoogle(cred);
    }
    throw new Error(REDIRECT_NONE);
  }
}

export async function signInWithGoogle(onWaiting?: (msg: string) => void, opts?: { viaSafari?: boolean }): Promise<FirebaseAuth.User> {
  if (!googleLoginAvailable) throw new Error('Login com Google ainda não está disponível no app. Use "Jogar sem conta".');
  if (Platform.OS !== 'web') return signInWithGoogleNative();
  // como no Bolão: login na própria tela; se o Google barrar, o app oferece o Safari ao voltar
  // atalho do iPhone: o Google barra o login dentro do atalho ("navegador não seguro"),
  // então vai direto pelo Safari (abre sozinho, entra e volta com ◀ Clube do Dominó)
  if (isIosHomeScreenApp()) return signInViaSafari(onWaiting);
  const A = FirebaseAuth as any;
  const provider = new FirebaseAuth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const current = auth.currentUser;
  try {
    if (current && current.isAnonymous) {
      // liga a conta Google ao jogador anônimo atual (mantém o histórico)
      const r = await A.linkWithPopup(current, provider);
      // copia nome e foto do Google para o perfil principal da conta
      const g = googleInfo(r.user);
      await FirebaseAuth.updateProfile(r.user, { displayName: g.name || null, photoURL: g.photo || null }).catch(() => {});
      return r.user;
    }
    const r = await A.signInWithPopup(auth, provider);
    return r.user;
  } catch (e: any) {
    const code = e?.code ?? '';
    if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
      // essa conta Google já jogou antes: entra nela (o histórico dela é o que vale)
      const cred = FirebaseAuth.GoogleAuthProvider.credentialFromError(e);
      if (cred) return switchToExistingGoogle(cred);
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') throw new Error('Login cancelado.');
    // navegador bloqueou a janelinha do Google: entra pelo caminho da página inteira (vai ao Google e volta)
    if (code === 'auth/popup-blocked') return signInViaRedirect();
    throw new Error('Não consegui entrar com o Google (' + (e?.message ?? code) + ')');
  }
}

async function signInWithGoogleNative(): Promise<FirebaseAuth.User> {
  let idToken: string | null;
  try {
    idToken = await nativeGoogleIdToken();
  } catch (e: any) {
    // plano B: se a tela de contas do celular falhar (ex.: DEVELOPER_ERROR da assinatura),
    // entra pelo navegador e volta logado — não depende do cadastro da chave no Google
    const msg = String(e?.message ?? e?.code ?? '');
    if (/cancel/i.test(msg) || e?.code === 'SIGN_IN_CANCELLED' || e?.code === '12501') throw new Error('Login cancelado.');
    return signInViaBrowser();
  }
  if (!idToken) throw new Error('Login cancelado.');
  const cred = FirebaseAuth.GoogleAuthProvider.credential(idToken);
  const current = auth.currentUser;
  if (current && current.isAnonymous) {
    try {
      // liga a conta Google ao jogador anônimo atual (mantém o histórico)
      const r = await FirebaseAuth.linkWithCredential(current, cred);
      const g = googleInfo(r.user);
      await FirebaseAuth.updateProfile(r.user, { displayName: g.name || null, photoURL: g.photo || null }).catch(() => {});
      return r.user;
    } catch (e: any) {
      const code = e?.code ?? '';
      if (code !== 'auth/credential-already-in-use' && code !== 'auth/email-already-in-use') throw e;
      // essa conta Google já jogou antes: entra nela e soma o histórico deste visitante
      return switchToExistingGoogle(cred);
    }
  }
  return (await FirebaseAuth.signInWithCredential(auth, cred)).user;
}

/** Sai da conta Google e volta a jogar sem conta. */
export async function signOutGoogle(): Promise<void> {
  await nativeGoogleSignOut();
  await FirebaseAuth.signOut(auth);
  await FirebaseAuth.signInAnonymously(auth);
}

/** Reautentica com o Google (o Firebase exige login recente para excluir a conta). */
async function reauthGoogle(u: FirebaseAuth.User): Promise<void> {
  if (Platform.OS === 'web') {
    const provider = new FirebaseAuth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account', login_hint: u.email ?? '' });
    await (FirebaseAuth as any).reauthenticateWithPopup(u, provider);
    return;
  }
  const idToken = await nativeGoogleIdToken();
  if (!idToken) throw new Error('Exclusão cancelada: é preciso confirmar a conta Google.');
  await FirebaseAuth.reauthenticateWithCredential(u, FirebaseAuth.GoogleAuthProvider.credential(idToken));
}

/**
 * Exclui a conta de login (QA DOM-02). Se o Google pedir login recente, pede a confirmação
 * da conta e tenta de novo. Só volta como visitante quando a exclusão deu certo; se falhar,
 * lança um erro claro (nada de fingir sucesso).
 */
export async function deleteAccount(): Promise<void> {
  const u = auth.currentUser;
  if (u) {
    try {
      await FirebaseAuth.deleteUser(u);
    } catch (e: any) {
      if (e?.code !== 'auth/requires-recent-login') throw new Error('Não consegui excluir a conta (' + (e?.code ?? e?.message ?? 'erro') + '). Tente de novo.');
      try {
        await reauthGoogle(u);
        await FirebaseAuth.deleteUser(u);
      } catch (e2: any) {
        throw new Error(e2?.message?.startsWith('Exclusão') ? e2.message : 'Não consegui confirmar a conta Google para excluir. Tente de novo.');
      }
    }
  }
  await nativeGoogleSignOut().catch(() => {});
  await FirebaseAuth.signOut(auth).catch(() => {});
  await FirebaseAuth.signInAnonymously(auth);
}
