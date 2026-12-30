// Curso Dominó (modo básico): uma partida 2X2 guiada na mesa de verdade.
// Aqui fica só a "cabeça do professor": as mãos combinadas, a cena do fecho
// e as explicações de cada jogada. A tela (CourseScreen) mostra e pausa.
import { Action, canPlay, ends, fitSides, GameState, handOf, handPips, hi, isDouble, lo, pipsOf, playableSides, Player, sideOf, Tile } from './engine';

export const NUM_NAME = ['branco', 'ás', 'duque', 'terno', 'quadra', 'quina', 'sena'];
/** "6-4" com o número maior primeiro, como se fala na mesa. */
export const tl = (t: Tile) => `${hi(t)}-${lo(t)}`;
const ponta = (n: number) => `${n} (${NUM_NAME[n]})`;
/** "as pontas são 5 (quina) e 6 (sena)" ou, se forem iguais, "as duas pontas são 6 (sena)" */
const pontas = (e: [number, number]) => (e[0] === e[1] ? `as duas pontas são ${ponta(e[0])}` : `as pontas são ${ponta(e[0])} e ${ponta(e[1])}`);
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
const nums = (e: [number, number], conj: string) => (e[0] === e[1] ? `${e[0]}` : `${e[0]} ${conj} ${e[1]}`);

export const COURSE_PLAYERS = (name: string, avatar: string, photo = ''): Player[] => [
  { uid: 'me', name, avatar, photo },
  { uid: 'bot_1', name: 'Boulos', avatar: 'a3' },
  { uid: 'bot_2', name: 'Lula', avatar: 'a1' }, // parceiro, sentado na sua frente
  { uid: 'bot_3', name: 'Renan Santos', avatar: 'a7' },
];

function base(players: Player[]): GameState {
  return {
    phase: 'playing',
    players,
    settings: { target: 4, teams: true },
    hands: {},
    boneyard: [],
    chain: [],
    leftCount: 0,
    turn: 0,
    mustPlay: null,
    scores: [0, 0],
    round: 1,
    roundStarter: 0,
    lastResult: null,
    lastAction: null,
    winnerSide: null,
    moveNo: 1,
    dealNo: 1,
    redealOffer: [],
    redealNotice: null,
  };
}

/** 1ª partida: mãos combinadas — você tem a 6-6 e sai. */
export function introGame(players: Player[]): GameState {
  return {
    ...base(players),
    hands: { '0': [4, 5, 14, 23, 24, 33, 66], '1': [1, 3, 11, 12, 13, 15, 55], '2': [2, 6, 16, 25, 26, 35, 45], '3': [0, 22, 34, 36, 44, 46, 56] },
    turn: 0,
    mustPlay: 66,
  };
}

/** Cena do fecho: vocês têm 3 partidas (falta 1 pro raio) e a mesa está quase trancada. */
export function fishGame(players: Player[]): GameState {
  const chain = [
    [5, 2], [2, 6], [6, 1], [1, 2], [2, 2], [2, 3], [3, 6], [6, 6], [6, 4], [4, 5], [5, 1], [1, 3], [3, 0], [0, 0], [0, 6],
  ].map(([a, b]) => ({ a, b }));
  return {
    ...base(players),
    hands: { '0': [4, 14, 56], '1': [2, 24, 44, 55], '2': [5, 11, 34], '3': [1, 33, 35] },
    chain,
    leftCount: 7,
    turn: 0,
    scores: [3, 0],
    round: 4,
    roundStarter: 3,
    moveNo: 40,
    dealNo: 4,
  };
}

export const who = (g: GameState, seat: number) =>
  seat === 0 ? 'Você' : `${g.players[seat].name} (${sideOf(g, seat) === 0 ? 'seu parceiro' : 'adversário'})`;

const TIPS = [
  'Dica: quando puder escolher, solte as pedras mais pesadas primeiro. Se o jogo fechar, quem tem menos pontos na mão ganha.',
  'Dica: repare no que o seu parceiro joga. Se ele largou um número, provavelmente quer que a ponta continue nele.',
  'Dica: quem passa mostra que não tem aqueles números. Guarde isso: dá para "trancar" o adversário.',
  'Dica: segure pedras de números diferentes. Ter variedade na mão evita que você passe.',
];

export interface Lesson {
  title: string;
  text: string;
}

/** Explica a situação ANTES de uma jogada (o que pode e por quê). */
export function beforeMove(g: GameState, tipNo: number): Lesson {
  const e = ends(g);
  if (g.turn !== 0) return { title: `Vez de ${g.players[g.turn].name}`, text: `${who(g, g.turn)} vai jogar. Toque Próximo para ver a jogada.` };
  const hand = handOf(g, 0);
  if (!e) return { title: 'Sua vez', text: 'Arraste a pedra para a mesa.' };
  const fits = hand.filter((t) => fitSides(g, t).length);
  if (!fits.length) {
    return {
      title: 'Você passa',
      text: `${cap(pontas(e))} e você não tem nenhuma pedra com esses números. No 2X2 todas as 28 pedras são distribuídas, então não tem monte para comprar: você PASSA a vez. Toque Próximo.`,
    };
  }
  // pedra que fecharia o jogo antes da hora (proibida)
  const forb: string[] = [];
  hand.forEach((t) => fitSides(g, t).forEach((sd) => !playableSides(g, t).includes(sd) && forb.push(`${tl(t)} na ponta do ${sd === 'left' ? e[0] : e[1]}`)));
  const ok = hand.filter((t) => playableSides(g, t).length).map(tl);
  let text = `Na mesa, ${pontas(e)}. A pedra precisa ter um desses números. Você pode jogar: ${ok.join(', ')} (elas ficam claras na sua mão).`;
  if (forb.length) {
    text += `\n\n🚫 NÃO VALE FECHAR: se você jogasse a ${forb[0]}, ninguém mais teria jogada e o jogo fecharia de propósito. Aqui só vale fechar quando é natural (quando não tem outro jeito). Por isso essa jogada fica bloqueada.`;
  } else {
    text += `\n\n${TIPS[tipNo % TIPS.length]}`;
  }
  text += '\n\nArraste a pedra até a ponta onde ela encaixa.';
  return { title: 'Sua vez! 👇', text };
}

/** Explica o que acabou de acontecer. `firsts` guarda o que já foi ensinado. */
export function afterMove(prev: GameState, g: GameState, firsts: Set<string>): Lesson {
  const la = g.lastAction;
  const seat = la?.seat ?? prev.turn;
  const name = who(g, seat);
  if (!la) return { title: '', text: '' };
  if (la.type === 'pass') {
    const e = ends(prev)!;
    let text = `${name} passou: não tinha pedra com ${nums(e, 'nem com')}.`;
    if (!firsts.has('pass')) {
      firsts.add('pass');
      text += ' Passar só é permitido quando não tem nenhuma pedra que encaixe. Se tiver, é obrigado a jogar.';
    }
    if (sideOf(g, seat) === 1) text += ` Boa notícia: agora você sabe que ${g.players[seat].name} não tem ${nums(e, 'nem')}.`;
    return { title: 'Passou!', text };
  }
  const t = la.tile!;
  let text: string;
  if (prev.chain.length === 0) {
    text = `${name === 'Você' ? 'Você saiu' : `${name} saiu`} com a ${tl(t)}. Na 1ª partida, sempre sai quem tem a 6-6 (dobre de sena).`;
    if (!firsts.has('double')) {
      firsts.add('double');
      text += ' Repare: dobre fica sempre ATRAVESSADO (de lado) na mesa.';
    }
  } else {
    const e = ends(prev)!;
    const n = la.side === 'left' ? e[0] : e[1];
    text = `${name === 'Você' ? 'Você jogou' : `${name} jogou`} a ${tl(t)} encostando o ${n} no ${n} da ponta.`;
    const ne = ends(g)!;
    text += ` Agora ${pontas(ne)}.`;
    if (isDouble(t) && !firsts.has('double')) {
      firsts.add('double');
      text += ' É um dobre: dobre fica sempre ATRAVESSADO (de lado) na mesa, até na curva do canto.';
    }
  }
  const left = handOf(g, seat).length;
  if (g.phase === 'playing' && left === 1 && !firsts.has('last')) {
    firsts.add('last');
    text += ` Atenção: ${seat === 0 ? 'você só tem' : `${g.players[seat].name} só tem`} 1 pedra. Se encaixar a última, BATE!`;
  }
  return { title: seat === 0 ? 'Boa! ✅' : `${g.players[seat].name} jogou`, text };
}

/** Explica o fim da partida (batida ou fecho) e o placar. */
export function roundOver(g: GameState): Lesson[] {
  const r = g.lastResult!;
  const out: Lesson[] = [];
  const ours = r.winnerSide === 0;
  if (r.reason === 'domino') {
    out.push({
      title: `${r.winnerSeat === 0 ? 'Você BATEU' : `${g.players[r.winnerSeat!].name} BATEU`}! 🎉`,
      text: `${who(g, r.winnerSeat!)} jogou a última pedra e ficou sem nada na mão: isso é BATER. A dupla de quem bate ganha a partida (${ours ? 'a sua dupla' : 'a dupla adversária'}). No 2X2 a vitória é da dupla: tanto faz qual dos dois bateu.`,
    });
  } else {
    const tot = [0, 1].map((s) => r.pips.reduce((n, p, i) => (sideOf(g, i) === s ? n + p : n), 0));
    const det = (s: number) =>
      g.players
        .map((p, i) => ({ p, i }))
        .filter(({ i }) => sideOf(g, i) === s)
        .map(({ p, i }) => `${i === 0 ? 'você' : p.name} ${r.pips[i]}`)
        .join(' + ');
    out.push({
      title: 'FECHOU! 🔒',
      text: `Ninguém mais tinha pedra para as pontas: o jogo FECHOU, e fechou naturalmente (ninguém forçou). Aí se contam os pontos (as bolinhas) que sobraram na mão de cada dupla:\n\n• Sua dupla: ${det(0)} = ${tot[0]}\n• Adversários: ${det(1)} = ${tot[1]}\n\nGanha quem tem MENOS pontos: ${tot[0] === tot[1] ? 'deu empate, ninguém marca' : tot[0] < tot[1] ? 'a sua dupla venceu!' : 'a dupla adversária venceu.'}`,
    });
  }
  if (g.phase === 'gameOver') {
    const lamb = g.scores.every((v, i) => i === g.winnerSide || v === 0);
    out.push({
      title: ours ? 'RAIO! 🏆' : 'Raio dos adversários',
      text: `Placar: ${g.scores[0]} x ${g.scores[1]}. Quem ganha 4 partidas primeiro fecha o RAIO e vence o jogo.${lamb ? `\n\n🛵 E foi de ${g.scores[0]} x ${g.scores[1]}: quando uma dupla fecha o raio sem a outra ganhar nenhuma partida, é LAMBRETINHA! A maior vergonha da mesa 😂` : ''}`,
    });
  } else {
    out.push({
      title: 'O placar: o raio',
      text: `Cada partida ganha vale 1 ponto no placar (os "pauzinhos" na tela de resultado). Placar agora: sua dupla ${g.scores[0]} x ${g.scores[1]} adversários.\n\nO jogo é um RAIO DE 4: a primeira dupla que ganhar 4 partidas vence. Se a outra não ganhou nenhuma (4 x 0), é LAMBRETINHA!`,
    });
    const next = (g.roundStarter + 1) % g.players.length;
    out.push({
      title: 'Quem sai na próxima?',
      text: `A 6-6 só decide a saída da PRIMEIRA partida. Depois a saída vai girando no sentido anti-horário: quem sai na próxima é ${who(g, next)}, com a pedra que quiser.`,
    });
  }
  return out;
}

export const INTRO: Lesson[] = [
  {
    title: '🎓 Curso Dominó: modo básico',
    text: 'Bem-vindo! Vamos jogar uma partida de verdade, passo a passo, com as regras do nosso clube. Eu explico cada jogada e o porquê. Toque Próximo para avançar.',
  },
  {
    title: 'As pedras',
    text: 'O dominó tem 28 pedras. Cada lado tem de 0 a 6 bolinhas: branco (0), ás (1), duque (2), terno (3), quadra (4), quina (5) e sena (6).\n\nPedra com os dois lados iguais (6-6, 3-3, 0-0…) se chama DOBRE.',
  },
  {
    title: 'As duplas (2X2)',
    text: 'São 4 jogadores em 2 duplas. Seu parceiro é o Lula, sentado na sua FRENTE. Boulos e Renan Santos, dos lados, são a dupla adversária. A vez gira no sentido anti-horário.',
  },
  {
    title: 'A distribuição',
    text: 'Cada um recebe 7 pedras (4 × 7 = 28: não sobra monte). As suas estão embaixo; as dos outros ficam escondidas.\n\n🔄 Se alguém receber 5 dobres ou mais, pode pedir para VOLTAR A MÃO: embaralha tudo e distribui de novo.',
  },
  {
    title: 'A saída',
    text: 'Na primeira partida, sai quem tem a 6-6 (dobre de sena). E quem tem é você!\n\n👇 Arraste a 6-6 da sua mão até o meio da mesa.',
  },
];

export const FISH_INTRO: Lesson = {
  title: 'Agora: o FECHO',
  text: 'Vamos pular para outra situação: a sua dupla já tem 3 partidas, falta UMA pro raio. A mesa está quase trancada.\n\nRegra do clube: NÃO VALE FECHAR! Se você tem outra jogada, não pode jogar uma pedra que tranca o jogo de propósito. O fecho só vale quando é natural.',
};

export const OUTRO: Lesson[] = [
  {
    title: 'Resumo das regras',
    text: '• Na 1ª partida sai a 6-6; depois a saída gira no sentido anti-horário\n• Encaixe número com número nas pontas\n• Dobre fica atravessado\n• Sem pedra que encaixe: passa\n• Bateu (acabou as pedras): a dupla ganha a partida\n• Fechou naturalmente: ganha a menor soma\n• Não vale fechar de propósito\n• Raio de 4; 4 x 0 é lambretinha\n• 5 dobres: pode voltar a mão',
  },
  { title: 'Pronto! 🎉', text: 'Você já sabe jogar o Clube do Dominó. Agora treine CONTRA BOTS ou chame a galera no JOGAR ONLINE!' },
];

/** Jogada do bot no curso: sempre a mesma (previsível), larga a mais pesada que pode. */
export function coachBotAction(g: GameState): Action {
  const opts = handOf(g, g.turn)
    .flatMap((t) => playableSides(g, t).map((side) => ({ t, side })))
    .sort((x, y) => pipsOf(y.t) - pipsOf(x.t));
  if (opts.length) return { type: 'play', tile: opts[0].t, side: opts[0].side };
  return { type: 'pass' };
}

export const mustPassNow = (g: GameState) => g.phase === 'playing' && !canPlay(g, g.turn);
export const pipsLeft = (g: GameState, seat: number) => handPips(handOf(g, seat));
