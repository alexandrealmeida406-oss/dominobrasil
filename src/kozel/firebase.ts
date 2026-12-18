// Inicialização do Firebase para o Dominó de Ponta online.
// As chaves do seu projeto ficam em ./firebaseConfig.ts (esse arquivo NÃO vem nas
// atualizações, então nunca é sobrescrito).
import { initializeApp, getApps, getApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig } from './firebaseConfig';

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

/** Login anônimo — não depende do login Google. Espera o login salvo carregar antes. */
export async function ensureSignedIn(): Promise<FirebaseAuth.User> {
  await (auth as any).authStateReady?.();
  if (auth.currentUser) return auth.currentUser;
  const cred = await FirebaseAuth.signInAnonymously(auth);
  return cred.user;
}
