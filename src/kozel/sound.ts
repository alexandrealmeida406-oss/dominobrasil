// Som no app Android/iOS nativo (expo-audio).
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { AppState } from 'react-native';
import { getSoundPrefs, onSoundPrefs } from './soundPrefs';
import { MUSICA, SFX, Sfx, VOL_EFEITOS, VOL_MUSICA } from './soundFiles';

let ready = false;
const players: Partial<Record<Sfx, AudioPlayer>> = {};
let music: AudioPlayer | null = null;
let musicWanted = false; // a tela da partida está aberta

function init() {
  if (ready) return;
  ready = true;
  // não corta a música/podcast que a pessoa já estiver ouvindo, e respeita o modo silencioso
  setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  AppState.addEventListener('change', (s) => (s === 'active' ? syncMusic() : music?.pause()));
  onSoundPrefs(syncMusic);
}

export function playSfx(name: Sfx) {
  if (!getSoundPrefs().efeitos) return;
  try {
    init();
    let p = players[name];
    if (!p) {
      p = createAudioPlayer(SFX[name]);
      p.volume = VOL_EFEITOS;
      players[name] = p;
    }
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {}
}

function syncMusic() {
  try {
    const on = musicWanted && getSoundPrefs().musica && AppState.currentState === 'active';
    if (on) {
      if (!music) {
        music = createAudioPlayer(MUSICA);
        music.loop = true;
        music.volume = VOL_MUSICA;
      }
      music.play();
    } else music?.pause();
  } catch {}
}

/** Liga a música ambiente enquanto a partida está na tela (se o jogador quiser). */
export function setMusicActive(on: boolean) {
  init();
  musicWanted = on;
  syncMusic();
}
