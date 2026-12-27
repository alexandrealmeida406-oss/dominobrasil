// Sons do jogo (música: 3 faixas escolhidas pelo Alexandre, emendadas) — feitos do zero para o Clube do Dominó (sem direitos de terceiros).
export const SFX = {
  pedra1: require('../../assets/sounds/pedra1.mp3'),
  pedra2: require('../../assets/sounds/pedra2.mp3'),
  pedra3: require('../../assets/sounds/pedra3.mp3'),
  batida: require('../../assets/sounds/batida.mp3'),
  comprar: require('../../assets/sounds/comprar.mp3'),
  embaralhar: require('../../assets/sounds/embaralhar.mp3'),
  vitoria: require('../../assets/sounds/vitoria.mp3'),
  derrota: require('../../assets/sounds/derrota.mp3'),
  passou: require('../../assets/sounds/passou.mp3'), // "Olê" na voz do Alexandre, quando alguém passa a vez
};
export type Sfx = keyof typeof SFX;
export const MUSICA = require('../../assets/sounds/musica-clube.mp3');
export const VOL_EFEITOS = 0.8;
export const VOL_MUSICA = 0.15; // bem baixinha, de fundo (pedido do Alexandre)

// onde cada música começa dentro do arquivo emendado (s): Roda de Boteco, Choro na Mesa, Xote da Resenha
export const MUSICA_INICIOS = [1.5, 36.96, 68.04];
