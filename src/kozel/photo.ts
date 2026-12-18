// Foto do perfil: escolhe da galeria, recorta quadrada e reduz para uma miniatura
// bem leve (120x120, ~5 KB). A miniatura vai junto com o jogador na mesa e no ranking,
// então não precisa de servidor de arquivos (continua tudo grátis).
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

export async function pickProfilePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Permita o acesso às fotos para escolher uma.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (r.canceled || !r.assets?.length) return null;
  const small = await manipulateAsync(r.assets[0].uri, [{ resize: { width: 120, height: 120 } }], {
    compress: 0.6,
    format: SaveFormat.JPEG,
    base64: true,
  });
  return small.base64 ? `data:image/jpeg;base64,${small.base64}` : null;
}
