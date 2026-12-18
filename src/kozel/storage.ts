// Perfil do jogador salvo no celular (nome + avatar), para não digitar toda vez.
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Profile {
  name: string;
  avatar: string;
  photo?: string; // miniatura da foto do perfil (data:image/jpeg;base64)
}

const KEY = 'dominoPonta.profile.v1';

export async function loadProfile(): Promise<Profile | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

export async function saveProfile(p: Profile): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // sem armazenamento: segue sem salvar
  }
}

// Como o jogador escolheu entrar: com Google ou como visitante (sem conta).
// Enquanto não escolher, a tela de entrada aparece antes do jogo.
const LOGIN_KEY = 'dominoPonta.login.v1';
export type LoginChoice = 'google' | 'guest';

export async function loadLoginChoice(): Promise<LoginChoice | null> {
  try {
    return ((await AsyncStorage.getItem(LOGIN_KEY)) as LoginChoice | null) ?? null;
  } catch {
    return null;
  }
}

export async function saveLoginChoice(c: LoginChoice | null): Promise<void> {
  try {
    if (c) await AsyncStorage.setItem(LOGIN_KEY, c);
    else await AsyncStorage.removeItem(LOGIN_KEY);
  } catch {
    // sem armazenamento: segue sem salvar
  }
}

// Mesa online em andamento: se o app fechar no meio da partida, ao reabrir
// o jogador pode voltar para a mesma mesa (a cadeira dele continua lá).
const ACTIVE_KEY = 'dominoPonta.activeRoom.v1';

export async function loadActiveRoom(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export async function saveActiveRoom(code: string | null): Promise<void> {
  try {
    if (code) await AsyncStorage.setItem(ACTIVE_KEY, code);
    else await AsyncStorage.removeItem(ACTIVE_KEY);
  } catch {
    // sem armazenamento: segue sem salvar
  }
}
