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
