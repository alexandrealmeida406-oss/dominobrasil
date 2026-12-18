// Login com Google dentro do app instalado (Android): abre a tela de contas do
// próprio celular e devolve o "idToken" que o Firebase usa para entrar.
// O cadastro do app no Google (pacote + assinatura SHA-1) fica no Google Cloud
// do projeto domino-app; o webClientId abaixo é público (não é senha).
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';

const WEB_CLIENT_ID = '535983953306-5k6t7jv8f3m3m97j1kj1avse8bsienf3.apps.googleusercontent.com';

let configured = false;

export const nativeGoogleAvailable = true;

/** Abre a escolha de conta Google; devolve o idToken (ou null se a pessoa cancelar). */
export async function nativeGoogleIdToken(): Promise<string | null> {
  if (!configured) {
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
    configured = true;
  }
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const r = await GoogleSignin.signIn();
  if (!isSuccessResponse(r)) return null;
  return r.data.idToken;
}

/** Ao sair da conta: esquece a conta escolhida, para a próxima entrada perguntar de novo. */
export async function nativeGoogleSignOut(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    // nada a fazer
  }
}
