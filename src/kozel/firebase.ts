// Inicialização do Firebase para o Dominó de Ponta online.
// As chaves do seu projeto ficam em ./firebaseConfig.ts (esse arquivo NÃO vem nas
// atualizações, então nunca é sobrescrito).
import { initializeApp, getApps, getApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { firebaseConfig } from './firebaseConfig';
import { nativeGoogleAvailable, nativeGoogleIdToken, nativeGoogleSignOut } from './googleNative';

const firstInit = getApps().length === 0;
export const app = firstInit ? initializeApp(firebaseConfig) : getApp();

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

// Ativado somente no host exato de prévia, com o helper OAuth na mesma origem.
const previewAuthHost = process.env.EXPO_PUBLIC_IOS_WEB_REDIRECT_PREVIEW_HOST;
function isRedirectPreviewHost(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' &&
    !!previewAuthHost && window.location.protocol === 'https:' &&
    window.location.host === previewAuthHost && firebaseConfig.authDomain === previewAuthHost;
}

export function useIosGoogleRedirectPreview(): boolean {
  if (!isRedirectPreviewHost()) return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const ios = /iPhone|iPad|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  return ios && (nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches);
}

export async function startIosGoogleRedirectPreview(): Promise<void> {
  if (!useIosGoogleRedirectPreview()) throw new Error('Fluxo disponível somente no app da tela inicial da prévia.');
  const provider = new FirebaseAuth.GoogleAuthProvider();
  const current = auth.currentUser;
  if (current?.isAnonymous) {
    // Vincular mantém o UID do visitante; não troca silenciosamente para outro UID.
    await FirebaseAuth.linkWithRedirect(current, provider);
  } else {
    await FirebaseAuth.signInWithRedirect(auth, provider);
  }
}

let redirectCompletion: Promise<void> | undefined;
export function finishGoogleRedirectPreview(): Promise<void> {
  if (!isRedirectPreviewHost()) return Promise.resolve();
  return redirectCompletion ??= (async () => {
    try {
      await FirebaseAuth.getRedirectResult(auth);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        throw new Error('Esta conta Google já está vinculada a outro jogador. O perfil de visitante não foi substituído.');
      }
      throw error;
    }
  })();
}

/** Login anônimo ("jogar sem conta"). Espera o login salvo carregar antes. */
export async function ensureSignedIn(): Promise<FirebaseAuth.User> {
  await (auth as any).authStateReady?.();
  if (auth.currentUser) return auth.currentUser;
  const cred = await FirebaseAuth.signInAnonymously(auth);
  return cred.user;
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

export async function signInWithGoogle(): Promise<FirebaseAuth.User> {
  if (!googleLoginAvailable) throw new Error('Login com Google ainda não está disponível no app. Use "Jogar sem conta".');
  if (Platform.OS !== 'web') return signInWithGoogleNative();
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
      if (cred) return (await FirebaseAuth.signInWithCredential(auth, cred)).user;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') throw new Error('Login cancelado.');
    if (code === 'auth/popup-blocked') throw new Error('O navegador bloqueou a janela do Google. Libere pop-ups e tente de novo.');
    throw new Error('Não consegui entrar com o Google (' + (e?.message ?? code) + ')');
  }
}

async function signInWithGoogleNative(): Promise<FirebaseAuth.User> {
  let idToken: string | null;
  try {
    idToken = await nativeGoogleIdToken();
  } catch (e: any) {
    throw new Error('Não consegui abrir o login do Google (' + (e?.message ?? e?.code ?? 'erro') + ')');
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
      // essa conta Google já jogou antes: entra nela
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

/** Exclui a conta de login (se o Google pedir login recente, ao menos sai da conta) e volta como visitante. */
export async function deleteAccount(): Promise<void> {
  const u = auth.currentUser;
  try {
    if (u) await FirebaseAuth.deleteUser(u);
  } catch {
    // ex.: auth/requires-recent-login — os dados já foram apagados; só sai da conta
  }
  try {
    await nativeGoogleSignOut();
  } catch {}
  await FirebaseAuth.signOut(auth).catch(() => {});
  await FirebaseAuth.signInAnonymously(auth);
}
