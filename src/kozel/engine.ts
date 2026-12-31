// Motor de regras do Clube do Dominó — puro TypeScript, sem dependências.
// Roda igual no app e no Firestore (estado 100% serializável: sem arrays
// aninhados, sem undefined).
//
// Regras:
//  • 28 pedras, 7 para cada. Com 2 ou 3 jogadores sobra o monte (compra).
//  • 1ª partida: sai quem tem o dobre de sena (6-6) — a pedra já vai para a mesa.
//    Se ninguém tiver (só acontece com 2/3 jogadores), sai o maior dobre (5-5, 4-4…).
//  • Partidas seguintes: a saída gira em sentido horário (próxima cadeira),
//    independentemente de quem ganhou — quem sai joga a pedra que quiser.
//  • Ganha a partida quem bater (zerar a mão). No 2x2, ganha a dupla.
//  • Quem receber 5 dobres (ou mais) pode escolher VOLTAR A MÃO: todas as pedras são
//    embaralhadas de novo e a mesa é avisada de quem pediu e por quê. Se escolher
//    jogar assim, ninguém fica sabendo.
//  • Só fecha naturalmente: se o jogador tem uma jogada que não fecha o jogo,
//    é proibido jogar a que fecha. Fechar só vale quando é a única saída.
//  • Fechou: soma os pontos na mão de cada lado (a dupla, no 2x2). Ganha a MENOR
//    soma (ex.: dupla 1 = 10, dupla 2 = 8 → ganha a dupla 2). Somas iguais = empate.
//  • Ganha o jogo quem completar o "raio" de 4 partidas vencidas (configurável).
//
// Pedra = número a*10+b com a <= b.  Ex.: 0-0 = 0, 1-1 = 11, 3-5 = 35, 6-6 = 66.

export type Tile = number;
export type Side = 'left' | 'right';

export interface Player {
  uid: string;
  name: string;
  avatar?: string; // id do avatar (ver avatars.tsx)
  photo?: string; // foto do perfil (miniatura data:image/jpeg;base64), opcional
}

export interface Settings {
  target: number; // partidas vencidas para ganhar o jogo (padrão 4)
  teams: boolean; // 2x2 (só com 4 jogadores): cadeiras 0+2 contra 1+3
  botLevel?: BotLevel; // força dos bots (padrão: fácil = o bot de sempre)
}

export type BotLevel = 'facil' | 'medio' | 'dificil';
export const BOT_LEVELS: { key: BotLevel; label: string }[] = [
  { key: 'facil', label: 'Fácil' },
  { key: 'medio', label: 'Médio' },
  { key: 'dificil', label: 'Difícil' },
];

export interface Placed {
  a: number; // ponta esquerda desta pedra na corrente
  b: number; // ponta direita
}

export type Phase = 'playing' | 'roundEnd' | 'gameOver';

export interface RoundResult {
  reason: 'domino' | 'fish'; // batida ou jogo trancado
  winnerSeat: number | null; // quem bateu / quem tinha menos pontos (null = empate)
  winnerSide: number | null; // índice em scores de quem ganhou a partida
  pips: number[]; // pontos na mão de cada jogador ao fim da partida
  hands: Record<string, Tile[]>; // mãos reveladas
}

export interface LastAction {
  seat: number;
  type: 'play' | 'draw' | 'pass';
  tile: Tile | null;
  side: Side | null;
}

export interface GameState {
  phase: Phase;
  players: Player[]; // índice = cadeira (ordem de jogada, sentido horário)
  settings: Settings;
  hands: Record<string, Tile[]>; // chave = cadeira ("0".."3")
  boneyard: Tile[];
  chain: Placed[];
  leftCount: number; // quantas pedras entraram pela esquerda (a de saída é chain[leftCount])
  turn: number;
  mustPlay: Tile | null;
  scores: number[]; // partidas vencidas — por jogador, ou [duplaA, duplaB] no 2x2
  round: number;
  roundStarter: number; // quem saiu nesta partida
  lastResult: RoundResult | null;
  lastAction: LastAction | null;
  winnerSide: number | null; // quem ganhou o jogo (completou o raio)
  moveNo: number;
  dealNo: number; // conta cada distribuição (inclusive quando alguém volta a mão)
  redealOffer: number[]; // cadeiras com 5+ dobres que ainda vão decidir se voltam a mão
  redealNotice: { seat: number; doubles: number; dealNo: number } | null; // aviso para a mesa
  // números que cada cadeira mostrou não ter (passou ou comprou com eles na ponta) — o que
  // qualquer um na mesa vê; o bot difícil usa isso para travar o adversário e ajudar o parceiro
  voids?: Record<string, number[]>;
}

export type Action =
  | { type: 'play'; tile: Tile; side: Side }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'nextRound' }
  | { type: 'redeal' } // tirou 5 dobres e quer voltar a mão
  | { type: 'keep' }; // tirou 5 dobres e decidiu jogar assim

export const HAND_SIZE = 7;
export const REDEAL_DOUBLES = 5; // quantos dobres na mão dão direito a voltar a mão
export const doublesIn = (hand: Tile[]) => hand.filter(isDouble).length;
export const GAME_NAME = 'Clube do Dominó';

export const hi = (t: Tile) => t % 10;
export const lo = (t: Tile) => Math.floor(t / 10);
export const isDouble = (t: Tile) => lo(t) === hi(t);
export const pipsOf = (t: Tile) => lo(t) + hi(t);
export const tileName = (t: Tile) => `${lo(t)}-${hi(t)}`;
export const makeTile = (a: number, b: number): Tile => Math.min(a, b) * 10 + Math.max(a, b);

export function fullSet(): Tile[] {
  const set: Tile[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push(a * 10 + b);
  return set;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const sideOf = (s: GameState, seat: number) => (s.settings.teams ? seat % 2 : seat);
export const handOf = (s: GameState, seat: number): Tile[] => s.hands[String(seat)] ?? [];
export const handPips = (hand: Tile[]) => hand.reduce((n, t) => n + pipsOf(t), 0);

export function ends(s: GameState): [number, number] | null {
  if (s.chain.length === 0) return null;
  return [s.chain[0].a, s.chain[s.chain.length - 1].b];
}

/** Em quais lados a pedra ENCAIXA (só geometria, sem a regra do fechamento). */
export function fitSides(s: GameState, tile: Tile): Side[] {
  const e = ends(s);
  if (!e) {
    if (s.mustPlay !== null) return tile === s.mustPlay ? ['left'] : [];
    return ['left'];
  }
  const [L, R] = e;
  const out: Side[] = [];
  if (lo(tile) === L || hi(tile) === L) out.push('left');
  if (lo(tile) === R || hi(tile) === R) out.push('right');
  return out;
}

/** O jogador ainda tem pedra que encaixa? (sem a regra do fechamento) */
export const canPlay = (s: GameState, seat: number) => handOf(s, seat).some((t) => fitSides(s, t).length > 0);

/** Coloca a pedra na corrente (sem conferir fim de partida). */
function place(s: GameState, seat: number, tile: Tile, side: Side): GameState {
  const chain = s.chain.slice();
  let leftCount = s.leftCount;
  const e = ends(s);
  if (!e) {
    chain.push({ a: lo(tile), b: hi(tile) });
  } else if (side === 'left') {
    const L = e[0];
    const other = lo(tile) === L ? hi(tile) : lo(tile);
    chain.unshift({ a: other, b: L });
    leftCount++;
  } else {
    const R = e[1];
    const other = lo(tile) === R ? hi(tile) : lo(tile);
    chain.push({ a: R, b: other });
  }
  return {
    ...s,
    chain,
    leftCount,
    mustPlay: null,
    hands: { ...s.hands, [String(seat)]: handOf(s, seat).filter((t) => t !== tile) },
  };
}

/** Essa jogada FECHA o jogo? (monte vazio e ninguém mais consegue jogar; batida não conta) */
export function closesGame(s: GameState, seat: number, tile: Tile, side: Side): boolean {
  if (s.boneyard.length > 0) return false;
  const next = place(s, seat, tile, side);
  if (handOf(next, seat).length === 0) return false;
  return next.players.every((_, i) => !canPlay(next, i));
}

/**
 * Em quais lados a pedra pode entrar AGORA, já com a regra
 * "só fecha naturalmente — nunca forçar o fechamento": se o jogador da vez tem
 * alguma jogada que não fecha, as que fechariam ficam proibidas. Se todas fecham,
 * o fechamento é natural e vale.
 */
export function playableSides(s: GameState, tile: Tile): Side[] {
  const sides = fitSides(s, tile);
  if (!sides.length || s.phase !== 'playing' || s.boneyard.length > 0 || s.chain.length === 0) return sides;
  const seat = s.turn;
  const hand = handOf(s, seat);
  if (!hand.includes(tile)) return sides;
  const hasOpenMove = hand.some((t) => fitSides(s, t).some((sd) => !closesGame(s, seat, t, sd)));
  if (!hasOpenMove) return sides;
  return sides.filter((sd) => !closesGame(s, seat, tile, sd));
}

// ---------- criação / distribuição ----------

export function createGame(players: Player[], settings: Partial<Settings> = {}, rng: () => number = Math.random): GameState {
  if (players.length < 2 || players.length > 4) throw new Error('O jogo é de 2 a 4 jogadores.');
  const teams = !!settings.teams && players.length === 4;
  const base: GameState = {
    phase: 'playing',
    players: players.map((p) => ({ uid: p.uid, name: p.name, avatar: p.avatar ?? '', photo: p.photo ?? '' })),
    settings: { target: settings.target ?? 4, teams, ...(settings.botLevel ? { botLevel: settings.botLevel } : {}) },
    hands: {},
    boneyard: [],
    chain: [],
    leftCount: 0,
    turn: 0,
    mustPlay: null,
    scores: teams ? [0, 0] : players.map(() => 0),
    round: 0,
    roundStarter: 0,
    lastResult: null,
    lastAction: null,
    winnerSide: null,
    moveNo: 0,
    dealNo: 0,
    redealOffer: [],
    redealNotice: null,
  };
  return deal(base, null, rng);
}

/** starter = null → 1ª partida: sai o dobre de sena. Senão, sai a cadeira indicada. */
function deal(s: GameState, starter: number | null, rng: () => number, sameRound = false): GameState {
  const n = s.players.length;
  const deck = shuffle(fullSet(), rng);
  const hands: Record<string, Tile[]> = {};
  for (let i = 0; i < n; i++) hands[String(i)] = deck.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE).sort((x, y) => x - y);
  const boneyard = deck.slice(n * HAND_SIZE);

  let turn = starter ?? 0;
  let mustPlay: Tile | null = null;
  if (starter === null) {
    const doubles = [66, 55, 44, 33, 22, 11, 0];
    const rest = fullSet()
      .filter((t) => !isDouble(t))
      .sort((x, y) => pipsOf(y) - pipsOf(x));
    for (const t of [...doubles, ...rest]) {
      const holder = Object.keys(hands).find((k) => hands[k].includes(t));
      if (holder !== undefined) {
        turn = Number(holder);
        mustPlay = t;
        break;
      }
    }
  }

  const dealt: GameState = {
    ...s,
    phase: 'playing',
    hands,
    boneyard,
    chain: [],
    leftCount: 0,
    turn,
    mustPlay,
    round: sameRound ? s.round : s.round + 1,
    roundStarter: turn,
    lastAction: null,
    moveNo: s.moveNo + 1,
    dealNo: s.dealNo + 1,
    redealOffer: [],
    redealNotice: sameRound ? s.redealNotice : null,
    voids: {},
  };
  // quem tirou 5+ dobres pode pedir para voltar a mão: a partida espera a decisão
  const offer = s.players.map((_, i) => i).filter((i) => doublesIn(hands[String(i)]) >= REDEAL_DOUBLES);
  if (offer.length) return { ...dealt, redealOffer: offer };
  return startRound(dealt, rng);
}

/** Começa a partida: a pedra de saída obrigatória (6-6) já vai para a mesa, como no app. */
function startRound(s: GameState, rng: () => number): GameState {
  if (s.mustPlay !== null) return applyAction(s, s.turn, { type: 'play', tile: s.mustPlay, side: 'left' }, rng);
  return s;
}

// ---------- jogadas ----------

export function applyAction(s: GameState, seat: number, action: Action, rng: () => number = Math.random): GameState {
  if (action.type === 'nextRound') {
    if (s.phase !== 'roundEnd') throw new Error('A partida ainda não terminou.');
    // saída em sentido horário, independente de quem ganhou
    return deal(s, (s.roundStarter + 1) % s.players.length, rng);
  }

  if (action.type === 'redeal' || action.type === 'keep') {
    if (s.phase !== 'playing' || !s.redealOffer.includes(seat)) throw new Error('Você não tem a opção de voltar a mão.');
    if (action.type === 'keep') {
      const rest = s.redealOffer.filter((i) => i !== seat);
      const next = { ...s, redealOffer: rest, moveNo: s.moveNo + 1 };
      return rest.length ? next : startRound(next, rng);
    }
    // voltar a mão: embaralha tudo de novo, mesma partida, e avisa a mesa o motivo
    const notice = { seat, doubles: doublesIn(handOf(s, seat)), dealNo: s.dealNo + 1 };
    const firstRound = s.round === 1 && s.scores.every((v) => v === 0) && s.mustPlay !== null;
    return deal({ ...s, redealNotice: notice }, firstRound ? null : s.roundStarter, rng, true);
  }

  if (s.phase !== 'playing') throw new Error('Não há partida em andamento.');
  if (s.redealOffer.length) throw new Error('Aguardando decisão de voltar a mão.');
  if (seat !== s.turn) throw new Error('Não é a sua vez.');
  const n = s.players.length;
  const hand = handOf(s, seat);

  if (action.type === 'draw') {
    if (canPlay(s, seat)) throw new Error('Você tem pedra para jogar.');
    if (s.boneyard.length === 0) throw new Error('O monte acabou — passe a vez.');
    const [top, ...rest] = s.boneyard;
    return checkBlocked({
      ...s,
      voids: addVoids(s, seat),
      boneyard: rest,
      hands: { ...s.hands, [String(seat)]: [...hand, top].sort((x, y) => x - y) },
      lastAction: { seat, type: 'draw', tile: top, side: null },
      moveNo: s.moveNo + 1,
    });
  }

  if (action.type === 'pass') {
    if (canPlay(s, seat)) throw new Error('Você tem pedra para jogar.');
    if (s.boneyard.length > 0) throw new Error('Compre do monte antes de passar.');
    return {
      ...s,
      voids: addVoids(s, seat),
      turn: (seat + 1) % n,
      lastAction: { seat, type: 'pass', tile: null, side: null },
      moveNo: s.moveNo + 1,
    };
  }

  const { tile, side } = action;
  if (!hand.includes(tile)) throw new Error('Essa pedra não está na sua mão.');
  if (!fitSides(s, tile).includes(side)) throw new Error('Essa pedra não encaixa aí.');
  if (!playableSides(s, tile).includes(side)) throw new Error('Não vale fechar! Tem que abrir o jogo.');

  // jogou um número que "não tinha": tinha comprado depois — tira da lista
  const mine = (s.voids ?? {})[String(seat)];
  const voids = mine?.some((x) => x === lo(tile) || x === hi(tile))
    ? { ...s.voids, [String(seat)]: mine.filter((x) => x !== lo(tile) && x !== hi(tile)) }
    : s.voids ?? {};
  const next: GameState = {
    ...place(s, seat, tile, side),
    voids,
    turn: (seat + 1) % n,
    lastAction: { seat, type: 'play', tile, side },
    moveNo: s.moveNo + 1,
    redealNotice: s.chain.length >= 1 ? null : s.redealNotice,
  };

  if (handOf(next, seat).length === 0) return endRound(next, 'domino', seat);
  return checkBlocked(next);
}

/** Quem passou ou comprou mostrou que não tem nenhum dos dois números das pontas. */
function addVoids(s: GameState, seat: number): Record<string, number[]> {
  const e = ends(s);
  const v = { ...(s.voids ?? {}) };
  if (!e) return v;
  const cur = new Set(v[String(seat)] ?? []);
  cur.add(e[0]);
  cur.add(e[1]);
  v[String(seat)] = [...cur].sort((x, y) => x - y);
  return v;
}

/** Trancado: monte vazio e ninguém tem pedra que encaixe. */
function checkBlocked(s: GameState): GameState {
  const blocked = s.boneyard.length === 0 && s.players.every((_, i) => !canPlay(s, i));
  return blocked ? endRound(s, 'fish', null) : s;
}

function endRound(s: GameState, reason: 'domino' | 'fish', dominoSeat: number | null): GameState {
  const pips = s.players.map((_, i) => handPips(handOf(s, i)));
  let winnerSeat: number | null = dominoSeat;

  let fishSide: number | null = null;
  if (reason === 'fish') {
    // fechou: soma os pontos de cada lado (a dupla, no 2x2); ganha a MENOR soma
    const totals = s.scores.map(() => 0);
    pips.forEach((p, i) => (totals[sideOf(s, i)] += p));
    const min = Math.min(...totals);
    const winners = totals.map((t, i) => (t === min ? i : -1)).filter((i) => i >= 0);
    fishSide = winners.length === 1 ? winners[0] : null; // somas iguais = partida empatada
    winnerSeat = null;
    if (fishSide !== null) {
      const seats = s.players.map((_, i) => i).filter((i) => sideOf(s, i) === fishSide);
      winnerSeat = seats.sort((x, y) => pips[x] - pips[y])[0];
    }
  }

  const winnerSide = reason === 'fish' ? fishSide : winnerSeat === null ? null : sideOf(s, winnerSeat);
  const scores = s.scores.map((v, i) => (i === winnerSide ? v + 1 : v));
  const over = winnerSide !== null && scores[winnerSide] >= s.settings.target;

  return {
    ...s,
    phase: over ? 'gameOver' : 'roundEnd',
    scores,
    winnerSide: over ? winnerSide : null,
    lastResult: { reason, winnerSeat, winnerSide, pips, hands: { ...s.hands } },
  };
}

/** Nome de quem está em cada placar (jogador, ou "A & C" no 2x2). */
export function sideLabel(s: GameState, side: number): string {
  if (!s.settings.teams) return s.players[side]?.name ?? '?';
  return `${s.players[side].name} & ${s.players[side + 2].name}`;
}

/** Jogada automática (tempo esgotado): larga a pedra mais pesada que encaixa; senão compra; senão passa. */
export function autoAction(s: GameState): Action {
  if (s.redealOffer.length) return { type: 'keep' };
  const opts = handOf(s, s.turn)
    .map((t) => ({ t, sides: playableSides(s, t) }))
    .filter((o) => o.sides.length > 0)
    .sort((x, y) => pipsOf(y.t) - pipsOf(x.t));
  if (opts.length) return { type: 'play', tile: opts[0].t, side: opts[0].sides[0] };
  if (s.boneyard.length) return { type: 'draw' };
  return { type: 'pass' };
}

// ---------- bots ----------
export const BOT_NAMES = [
  'Lula', 'Flávio Bolsonaro', 'Jair Bolsonaro', 'Tarcísio', 'Boulos', 'Renan Santos', 'Alckmin', 'Fernando Haddad', 'Dilma Rousseff',
];
// avatares genéricos (sem foto): homens com avatar masculino, a Dilma com feminino
export const BOT_AVATARS = ['a1', 'a3', 'a5', 'a7', 'a9', 'a11'];
const BOT_AVATARS_F = ['a6', 'a12'];
const FEMALE_BOTS = ['Dilma Rousseff'];

/** Sorteia n bots com nomes e avatares diferentes (evita repetir o avatar do jogador). */
export function pickBots(n: number, avoidAvatars: string[] = [], rng: () => number = Math.random): { name: string; avatar: string }[] {
  const shuffle = <T,>(a: T[]) => a.map((v) => [rng(), v] as [number, T]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const names = shuffle(BOT_NAMES);
  const avs = shuffle(BOT_AVATARS.filter((a) => !avoidAvatars.includes(a)));
  const pool = avs.length >= n ? avs : shuffle(BOT_AVATARS);
  const fem = shuffle(BOT_AVATARS_F.filter((a) => !avoidAvatars.includes(a)));
  let m = 0;
  return Array.from({ length: n }, (_, i) => {
    const name = names[i % names.length];
    const avatar = FEMALE_BOTS.includes(name) ? fem[0] ?? BOT_AVATARS_F[0] : pool[m++ % pool.length];
    return { name, avatar };
  });
}
export const isBot = (uid: string) => uid.startsWith('bot_');

/** Bot com 5+ dobres: quase sempre volta a mão (dobre é difícil de encaixar). */
export function botRedealChoice(s: GameState, seat: number, rng: () => number = Math.random): Action {
  const d = doublesIn(handOf(s, seat));
  const p = d >= 6 ? 0.95 : 0.8;
  return rng() < p ? { type: 'redeal' } : { type: 'keep' };
}

/** Ponta que fica aberta depois de jogar a pedra (as duas pontas da mesa). */
function endsAfter(s: GameState, t: Tile, side: Side): [number, number] {
  const e = ends(s);
  if (!e) return [lo(t), hi(t)];
  if (side === 'left') return [lo(t) === e[0] ? hi(t) : lo(t), e[1]];
  return [e[0], lo(t) === e[1] ? hi(t) : lo(t)];
}

/**
 * Jogada do bot, conforme o nível da mesa (settings.botLevel):
 *  • Fácil (padrão, o bot de sempre): larga carroças e pedras pesadas cedo e deixa na ponta
 *    um número que ainda tem.
 *  • Médio: tudo do fácil e mais — conta as pedras que já saíram, insiste no número em que
 *    o adversário passou (trava), não fecha o número que o parceiro não tem, e prefere ser
 *    "dono" de um número (ter todas as que faltam dele). Só usa o que a mesa inteira vê.
 *  • Difícil: imagina as mãos dos outros e joga a partida até o fim várias vezes (hardAction).
 */
export function botAction(s: GameState, rng: () => number = Math.random): Action {
  if (s.settings.botLevel === 'dificil') return hardAction(s, rng);
  return heuristicAction(s, rng);
}

/** Embaralha as pedras que este bot não vê entre os outros (respeitando quem já mostrou não ter um número). */
function guessHands(s: GameState, seat: number, rng: () => number): GameState {
  const seen = new Set<Tile>(handOf(s, seat));
  for (const p of s.chain) seen.add(makeTile(p.a, p.b));
  const pool = fullSet().filter((t) => !seen.has(t));
  const voids = s.voids ?? {};
  for (let attempt = 0; attempt < 20; attempt++) {
    const bag = pool.slice();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    const hands: Record<string, Tile[]> = { [String(seat)]: handOf(s, seat).slice() };
    let ok = true;
    // quem tem mais restrição escolhe primeiro
    const others = s.players.map((_, i) => i).filter((i) => i !== seat).sort((x, y) => (voids[String(y)]?.length ?? 0) - (voids[String(x)]?.length ?? 0));
    for (const o of others) {
      const need = handOf(s, o).length;
      const no = voids[String(o)] ?? [];
      const mine: Tile[] = [];
      for (let k = 0; k < bag.length && mine.length < need; ) {
        const t = bag[k];
        if (attempt < 19 && no.some((x) => x === lo(t) || x === hi(t))) k++;
        else {
          mine.push(t);
          bag.splice(k, 1);
        }
      }
      if (mine.length < need) {
        ok = false;
        break;
      }
      hands[String(o)] = mine.sort((x, y) => x - y);
    }
    if (ok) return { ...s, hands, boneyard: bag };
  }
  return s;
}

/**
 * Bot difícil: imagina várias vezes como podem estar as mãos dos outros (só com o que a mesa viu),
 * joga a partida até o fim em cada caso e escolhe a pedra que mais vezes leva a dupla à vitória.
 */
function hardAction(s: GameState, rng: () => number): Action {
  const seat = s.turn;
  const opts: { t: Tile; side: Side }[] = [];
  for (const t of handOf(s, seat)) for (const side of playableSides(s, t)) opts.push({ t, side });
  if (opts.length <= 1) return heuristicAction(s, rng);
  const mySide = sideOf(s, seat);
  const SAMPLES = 24;
  const wins = opts.map(() => 0);
  for (let k = 0; k < SAMPLES; k++) {
    const world = guessHands(s, seat, rng);
    opts.forEach((o, i) => {
      let g = applyAction(world, seat, { type: 'play', tile: o.t, side: o.side }, rng);
      let guard = 0;
      while (g.phase === 'playing' && !g.redealOffer.length && guard++ < 80) g = applyAction(g, g.turn, heuristicAction(g, rng), rng);
      const w = g.lastResult?.winnerSide;
      const pips = g.lastResult?.pips ?? [];
      wins[i] += w === mySide ? 1 : w == null ? 0.5 : 0;
      wins[i] -= (pips[seat] ?? 0) * 0.001; // empate na contagem: sobra menos ponto na mão
    });
  }
  let best = 0;
  wins.forEach((w, i) => {
    if (w > wins[best]) best = i;
  });
  return { type: 'play', tile: opts[best].t, side: opts[best].side };
}

function heuristicAction(s: GameState, rng: () => number = Math.random): Action {
  const level: BotLevel = s.settings.botLevel === 'facil' || !s.settings.botLevel ? 'facil' : 'medio';
  const seat = s.turn;
  const n = s.players.length;
  const hand = handOf(s, seat);
  const voids = s.voids ?? {};
  const lacks = (who: number, num: number) => (voids[String(who)] ?? []).includes(num);
  const next = (seat + 1) % n;
  const partner = s.settings.teams ? (seat + 2) % n : -1;
  const opponents = s.players.map((_, i) => i).filter((i) => i !== seat && i !== partner);

  // pedras que ainda não apareceram para este bot (nem na mesa nem na mão dele)
  const seen = new Set<Tile>(hand);
  for (const p of s.chain) seen.add(makeTile(p.a, p.b));
  const unseenOf = (num: number) => fullSet().filter((t) => !seen.has(t) && (lo(t) === num || hi(t) === num)).length;

  const opts: { t: Tile; side: Side; score: number }[] = [];
  for (const t of hand) {
    for (const side of playableSides(s, t)) {
      const rest = hand.filter((x) => x !== t);
      let score: number;
      {
        const [L, R] = endsAfter(s, t, side);
        const has = (num: number) => rest.filter((x) => lo(x) === num || hi(x) === num).length;
        const control = s.chain.length ? has(side === 'left' ? L : R) : level === 'facil' ? 0 : Math.max(has(L), has(R));
        score = (isDouble(t) ? 6 : 0) + control * 2.5 + pipsOf(t) * 0.4 + rng() * (level === 'facil' ? 1.2 : 0.3);
        if (level === 'medio') {
          for (const num of L === R ? [L] : [L, R]) {
            // o próximo (adversário) não tem esse número: ele passa
            if (opponents.includes(next) && lacks(next, num)) score += 4;
            else if (opponents.some((o) => lacks(o, num))) score += 1.5;
            // parceiro não tem esse número: não deixa ele travado
            if (partner >= 0 && lacks(partner, num)) score -= 3.5;
            // dono do número: todas as que faltam estão comigo → ninguém mais joga nele
            const mineLeft = has(num);
            const out = unseenOf(num);
            if (mineLeft > 0 && out === 0) score += 3;
            // número quase esgotado e eu sem ele: perigo de ficar sem jogada
            if (mineLeft === 0 && out <= 1) score -= 1.5;
          }
          // última pedra: bate sem pensar
          if (rest.length === 0) score += 100;
        }
      }
      opts.push({ t, side, score });
    }
  }
  if (opts.length) {
    opts.sort((a, b) => b.score - a.score);
    return { type: 'play', tile: opts[0].t, side: opts[0].side };
  }
  if (s.boneyard.length) return { type: 'draw' };
  return { type: 'pass' };
}
