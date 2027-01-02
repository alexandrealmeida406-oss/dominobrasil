// Mesas online do Clube do Dominó no Firestore.
// Fluxo igual ao do app: escolhe partidas para vencer e jogadores (2 / 2X2 / 4),
// cria a mesa e, quando todas as cadeiras enchem, a partida começa sozinha.
// Cada jogada passa por uma transação validada pelo motor (engine.ts).
import { collection, doc, getCountFromServer, getDoc, getDocFromServer, getDocs, increment, limit, onSnapshot, orderBy, query, runTransaction, setDoc, Transaction, updateDoc, where, deleteDoc } from 'firebase/firestore';
import { db } from './firebase';
import { Action, applyAction, autoAction, BotLevel, createGame, GameState, isBot, pickBots, Player } from './engine';
import { randomAvatarId } from './components/avatars';

export const TURN_SECONDS = 25;

export interface Bubble {
  text: string;
  at: number;
}

export interface Room {
  code: string;
  hostUid: string;
  status: 'lobby' | 'playing';
  players: Player[];
  playerUids: string[]; // usado pelas regras de segurança
  capacity: number; // 2 ou 4
  teams: boolean; // 2X2
  target: number; // partidas vencidas para ganhar (raio de 4)
  game: GameState | null;
  turnStartedAt: number; // ms — base do cronômetro de 25 s
  bubbles: Record<string, Bubble>; // emoji / frase rápida por jogador
  createdAt: number;
  public?: boolean; // mesa aberta para a busca de partida
  matchKey?: string; // modo da mesa (jogadores-dupla-raio), para a busca achar mesas iguais
  heartbeatAt?: number; // "ainda tem gente esperando aqui" (atualizado a cada 15 s no lobby)
  pairsDrawn?: boolean; // as duplas foram sorteadas
  seen?: Record<string, number>; // presença na partida: último "estou aqui" de cada jogador (0 = fechou o app)
  quit?: Record<string, boolean>; // quem desistiu pelo botão Sair
  notice?: { text: string; at: number } | null; // aviso para a mesa inteira
  rematchVotes?: Record<string, 'yes' | 'no'>; // votação da revanche no fim do raio
  aloneSince?: number | null; // (antigo, não usado)
  emptySince?: number | null; // mesa esperando que ficou SEM NINGUÉM desde quando
  invited?: boolean; // alguém mandou o convite: mesa de amigos (sai da busca automática)
  movedTo?: string | null; // a busca levou o dono para outra mesa: quem chegar pelo código vai para lá
}

// Mesa esperando que ficou sem ninguém (ex.: quem criou saiu): continua aberta por 5 minutos,
// para quem chegar pelo link do convite ainda conseguir entrar. Com alguém dentro, espera sem prazo.
export const LOBBY_EMPTY_MS = 5 * 60_000;

export function humansIn(room: Room): number {
  return room.players.filter((p) => !isBot(p.uid)).length;
}

/** Quanto falta (ms) para a mesa vazia fechar; null = não vai fechar (tem gente ou já começou). */
export function lobbyClosesIn(room: Room, now = Date.now()): number | null {
  if (room.status !== 'lobby' || humansIn(room) > 0) return null;
  const since = room.emptySince ?? now;
  return Math.max(0, since + LOBBY_EMPTY_MS - now);
}

export function lobbyExpired(room: Room, now = Date.now()): boolean {
  return lobbyClosesIn(room, now) === 0;
}

/** Encerra a mesa que ficou 5 minutos sem ninguém (sem começar). */
export async function closeExpiredRoom(code: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) return;
    const room = snap.data() as Room;
    if (lobbyExpired(room)) tx.delete(roomRef(code));
  });
}

// ---------- presença na partida ----------
// Cada celular avisa "estou aqui" a cada 15 s. Sem aviso há 40 s (app fechado, sem
// internet) ou se desistiu, a cadeira joga no automático — sem esperar os 25 s.
// "Estou aqui": só grava se o meu último sinal na mesa tem mais de 28 s. Cada jogada e cada
// emoji já contam como sinal, então quem está jogando quase nunca precisa mandar presença à parte.
// (28 s e não 60 s porque as versões 10/11 ainda acham que saiu quem some por 40 s.)
export const PRESENCE_MS = 28_000;
export const PRESENCE_CHECK_MS = 4_000;
const AWAY_MS = 40_000;

export function isAway(room: Room, uid: string, now = Date.now()): boolean {
  if (isBot(uid)) return false;
  if (room.quit?.[uid]) return true;
  const t = room.seen?.[uid];
  return t !== undefined && now - t > AWAY_MS;
}

/** "Estou aqui" (a cada 15 s durante a partida). */
export async function presence(code: string, uid: string): Promise<void> {
  await updateDoc(roomRef(code), { [`seen.${uid}`]: Date.now() });
}

/** App indo para o fundo / fechando: avisa na hora que saiu (sem esperar 40 s). */
export async function markAway(code: string, uid: string): Promise<void> {
  await updateDoc(roomRef(code), { [`seen.${uid}`]: 0 });
}

/** Desistiu pelo botão Sair: a mesa é avisada e a cadeira joga no automático até o fim. */
export async function quitGame(code: string, uid: string, name: string): Promise<void> {
  await updateDoc(roomRef(code), {
    [`quit.${uid}`]: true,
    [`seen.${uid}`]: 0,
    botTouched: true, // cadeira passa a jogar no automático: não vale para o ranking de duplas reais
    notice: { text: `${name} desistiu da partida`, at: Date.now() },
  });
}

/** Quanto tempo esperar por gente de verdade antes de liberar os bots. */
export const BOT_WAIT_SECONDS = 0; // sem espera: o dono da mesa chama os bots quando quiser
const HEARTBEAT_MS = 15_000;
const STALE_MS = 45_000;

export const matchKeyOf = (opt: RoomOptions) => `${opt.capacity}-${opt.capacity === 4 && opt.teams ? 1 : 0}-${opt.target}`;

/** Sorteia os lugares; no 2X2 isso sorteia as duplas (cadeiras 0+2 contra 1+3). */
function drawSeats<T>(players: T[]): T[] {
  const a = players.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface RoomOptions {
  capacity: 2 | 4;
  teams: boolean;
  target: number;
  botLevel?: BotLevel; // só no jogo contra bots
}

const COLL = 'kozelRooms';

/** Só o que vai para a mesa: id, apelido, avatar e a miniatura da foto (se tiver). */
const cleanPlayer = (p: Player): Player => ({ uid: p.uid, name: p.name, avatar: p.avatar ?? '', photo: p.photo ?? '' });
const roomRef = (code: string) => doc(db, COLL, code.toUpperCase());

function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export async function createRoom(me: Player, opt: RoomOptions, isPublic = true): Promise<string> {
  const uid = me.uid;
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const snap = await getDoc(roomRef(code));
    if (snap.exists()) continue;
    const room: Room = {
      code,
      hostUid: uid,
      status: 'lobby',
      players: [cleanPlayer(me)],
      playerUids: [uid],
      capacity: opt.capacity,
      teams: opt.capacity === 4 && opt.teams,
      target: opt.target,
      game: null,
      turnStartedAt: Date.now(),
      bubbles: {},
      createdAt: Date.now(),
      public: isPublic,
      matchKey: matchKeyOf(opt),
      heartbeatAt: Date.now(),
    };
    await setDoc(roomRef(code), room);
    return code;
  }
  throw new Error('Não consegui gerar um código de mesa. Tente de novo.');
}

/** Entra na mesa. Se ela encher, a partida começa na mesma transação. */
export async function joinRoom(code: string, me: Player, hops = 0): Promise<string> {
  const uid = me.uid;
  let expired = false;
  let follow: string | null = null;
  await runTransaction(db, async (tx) => {
    expired = false;
    follow = null;
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) throw new Error('Mesa não encontrada (pode ter sido encerrada).');
    const room = snap.data() as Room;
    if (room.players.some((p) => p.uid === uid)) return;
    // mesa vazia porque a busca levou o dono para outra: segue para lá (link/código antigo continua valendo)
    if (room.status === 'lobby' && room.players.length === 0 && room.movedTo && hops < 3) {
      follow = room.movedTo;
      return;
    }
    if (lobbyExpired(room)) {
      tx.delete(roomRef(code)); // mesa vazia há mais de 5 min: apaga e avisa
      expired = true;
      return;
    }
    const now = Date.now();
    // Voltando para a própria cadeira de outro aparelho/navegador (visitante ganha outro "crachá"):
    // mesmo apelido + cadeira que não está mais lá. Na espera, só se aquela pessoa sumiu (sem sinal
    // há 3 min) — assim dois "Carlos" diferentes não tiram um ao outro da mesa.
    const nm = (me.name || '').trim().toLowerCase();
    const seat = room.players.findIndex(
      (p) =>
        !isBot(p.uid) &&
        p.name.trim().toLowerCase() === nm &&
        nm.length >= 2 &&
        (room.status === 'lobby' ? lobbyStale(room, p.uid, now) : isAway(room, p.uid) || room.seen?.[p.uid] === undefined),
    );
    if (seat >= 0) {
      const old = room.players[seat].uid;
      const swap = (list: Player[]) => list.map((p) => (p.uid === old ? { ...cleanPlayer(me), uid } : p));
      const players = swap(room.players);
      const upd: Record<string, unknown> = {
        players,
        playerUids: players.map((p) => p.uid),
        [`seen.${uid}`]: Date.now(),
        notice: { text: `${me.name} voltou para a mesa`, at: Date.now() },
      };
      if (room.game) upd.game = { ...room.game, players: swap(room.game.players) };
      if (room.hostUid === old) upd.hostUid = uid;
      tx.update(roomRef(code), upd);
      return;
    }
    if (room.status !== 'lobby') throw new Error('Essa partida já começou. Para voltar à sua cadeira, use o mesmo apelido.');
    // quem fechou o app na espera e sumiu (sem sinal há 3 min) sai da cadeira: a partida não começa com "fantasma"
    const alive = room.players.filter((p) => isBot(p.uid) || !lobbyStale(room, p.uid, now));
    if (alive.length >= room.capacity) throw new Error('Mesa cheia.');
    let players = [...alive, cleanPlayer(me)];
    const wasEmpty = alive.length === 0;
    const hostGone = !alive.some((p) => p.uid === room.hostUid);
    const full = players.length === room.capacity;
    // mesa cheia: sorteia os lugares (no 2X2, as duplas) e começa
    if (full && room.teams) players = drawSeats(players);
    tx.update(roomRef(code), {
      players,
      playerUids: players.map((p) => p.uid),
      emptySince: null, // tem gente: a mesa espera sem prazo
      movedTo: null,
      [`seen.${uid}`]: now,
      ...(wasEmpty || hostGone ? { hostUid: wasEmpty ? uid : alive[0].uid } : {}), // dono saiu/sumiu: passa adiante
      ...(full
        ? {
            status: 'playing',
            pairsDrawn: room.teams,
            game: createGame(players, { teams: room.teams, target: room.target }),
            turnStartedAt: Date.now(),
          }
        : {}),
    });
  });
  if (expired) throw new Error('Essa mesa foi encerrada: ficou mais de 5 minutos vazia.');
  if (follow) return joinRoom(follow, me, hops + 1);
  return code.toUpperCase();
}

/** Na espera: a pessoa já deu sinal e o último foi há mais de 3 min (fechou o app, ficou sem internet). */
// 3 min: dá tempo de ir ao WhatsApp mandar o convite e voltar sem perder a cadeira
const LOBBY_GHOST_MS = 3 * 60_000;
function lobbyStale(room: Room, uid: string, now = Date.now()): boolean {
  const t = room.seen?.[uid];
  return t !== undefined && now - t > LOBBY_GHOST_MS;
}

/** Mandou o convite: vira mesa de amigos (a busca automática não mexe mais nela nem traz estranhos). */
export async function markInvited(code: string): Promise<void> {
  await updateDoc(roomRef(code), { invited: true, public: false });
}

/** Sai das outras mesas em que ainda estou esperando (cada pessoa fica em uma mesa só). */
export async function leaveOtherLobbies(uid: string, keep: string): Promise<void> {
  const snap = await getDocs(query(collection(db, COLL), where('playerUids', 'array-contains', uid), limit(20)));
  for (const d of snap.docs) {
    const r = d.data() as Room;
    if (d.id !== keep.toUpperCase() && r.status === 'lobby') await leaveRoom(d.id, uid).catch(() => {});
  }
}

// ---------- busca de partida (prioridade para gente de verdade) ----------

// Mesa nova fica reservada por 5 minutos: só entra quem tem o link/código (os amigos).
// Depois disso, se ninguém mandou convite, ela aparece para quem toca em "Jogar online".
export const RESERVED_MS = 5 * 60_000;
export const isReserved = (room: Room, now = Date.now()) => now - room.createdAt < RESERVED_MS;

/** Mesas abertas do mesmo modo, com gente esperando agora, mais antigas primeiro (fora as reservadas). */
async function openRooms(opt: RoomOptions, exceptUid: string): Promise<Room[]> {
  const snap = await getDocs(
    query(collection(db, COLL), where('matchKey', '==', matchKeyOf(opt)), where('status', '==', 'lobby'), where('public', '==', true), limit(20)),
  );
  const now = Date.now();
  return snap.docs
    .map((d) => d.data() as Room)
    .filter(
      (r) =>
        !isReserved(r, now) &&
        !r.invited &&
        now - (r.heartbeatAt ?? r.createdAt) < STALE_MS &&
        r.players.length < r.capacity &&
        !r.playerUids.includes(exceptUid) &&
        !lobbyExpired(r, now),
    )
    .sort((a, b) => b.players.length - a.players.length || a.createdAt - b.createdAt);
}

/** JOGAR ONLINE: entra numa mesa com gente esperando; se não tiver, abre uma nova. */
export async function findOrCreateMatch(me: Player, opt: RoomOptions): Promise<string> {
  for (const r of await openRooms(opt, me.uid)) {
    try {
      return await joinRoom(r.code, me);
    } catch {
      // encheu ou começou nesse meio tempo: tenta a próxima
    }
  }
  return createRoom(me, opt, true);
}

/** "Ainda tem gente aqui" — chamado a cada 15 s enquanto a mesa espera. */
export async function heartbeat(code: string, uid?: string): Promise<void> {
  const now = Date.now();
  await updateDoc(roomRef(code), uid ? { heartbeatAt: now, [`seen.${uid}`]: now } : { heartbeatAt: now });
}
export const HEARTBEAT_INTERVAL = HEARTBEAT_MS;

/**
 * Se eu abri uma mesa e estou sozinho nela, mas existe outra mesa igual mais
 * antiga esperando gente, eu vou para lá (evita duas pessoas esperando em mesas separadas).
 * Devolve o código da mesa nova, ou null se fiquei onde estava.
 */
export async function mergeIntoOlder(room: Room, me: Player): Promise<string | null> {
  const uid = me.uid;
  // nos 5 minutos de reserva a pessoa espera os amigos na própria mesa: a busca não a tira de lá
  if (!room.public || room.invited || isReserved(room) || room.status !== 'lobby' || room.players.length !== 1 || room.hostUid !== uid) return null;
  const opt: RoomOptions = { capacity: room.capacity as 2 | 4, teams: room.teams, target: room.target };
  const older = (await openRooms(opt, uid)).filter((r) => r.code !== room.code && (r.createdAt < room.createdAt || (r.createdAt === room.createdAt && r.code < room.code)));
  if (!older.length) return null;
  // Sai da minha mesa SÓ se eu ainda estou sozinho nela, na mesma transação. Antes entrava na outra
  // e depois saía desta: se alguém entrava no meio, a mesa enchia e começava com a minha cadeira,
  // e eu ia parar sozinho na outra mesa (bug do Carlos/Calão no Natal).
  const left = await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(room.code));
    if (!snap.exists()) return false;
    const r = snap.data() as Room;
    if (r.status !== 'lobby' || r.invited || !r.public || r.players.length !== 1 || r.players[0].uid !== uid) return false;
    tx.update(roomRef(room.code), { players: [], playerUids: [], emptySince: Date.now() });
    return true;
  }).catch(() => false);
  if (!left) return null;
  for (const r of older) {
    try {
      const moved = await joinRoom(r.code, me);
      // quem chegar depois pelo código/link desta mesa é levado para a nova
      updateDoc(roomRef(room.code), { movedTo: moved }).catch(() => {});
      return moved;
    } catch {}
  }
  // não deu para juntar: volta para a minha mesa
  await joinRoom(room.code, me).catch(() => {});
  return null;
}

/** Lê a mesa uma vez (usado para oferecer "voltar para a partida" ao reabrir o app). */
export async function getRoom(code: string): Promise<Room | null> {
  const snap = await getDoc(roomRef(code));
  return snap.exists() ? (snap.data() as Room) : null;
}

export async function leaveRoom(code: string, uid: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) return;
    const room = snap.data() as Room;
    if (room.status !== 'lobby') return; // no meio da partida a cadeira fica (cronômetro joga por ele)
    const players = room.players.filter((p) => p.uid !== uid);
    if (players.length === 0) {
      // ficou vazia: continua aberta 5 minutos para quem chegar pelo convite
      tx.update(roomRef(code), { players: [], playerUids: [], emptySince: Date.now() });
      return;
    }
    const hostUid = room.hostUid === uid ? players[0].uid : room.hostUid;
    tx.update(roomRef(code), { players, playerUids: players.map((p) => p.uid), hostUid });
  });
}

// ---------- ranking ----------
// kozelPlayers/{uid}: vitórias, derrotas, jogos e lambretinhas de cada jogador
// kozelPairs/{uidA__uidB}: vitórias e derrotas de cada dupla (2X2)
// Só contam jogos ONLINE; bots não entram no ranking (dupla com bot não conta).

const PLAYERS = 'kozelPlayers';
const PAIRS = 'kozelPairs';
const REAL_PAIRS = 'kozelRealPairs'; // duplas só de partidas 2X2 com 4 pessoas, sem bot

/** Chamado dentro da mesma transação da jogada que encerrou o jogo — grava uma vez só. */
const REAL = 'kozelRealPlayers';

/**
 * Grava o fim do raio nos rankings, DENTRO da mesma transação que muda a mesa para
 * "gameOver" (QA DOM-01): as regras do Firestore só aceitam +1 jogo por jogador e
 * conferem na mesa (lastRoom) que a partida acabou nesta mesma gravação e que quem
 * grava está na mesa — então recarregar/reconectar não duplica e ninguém soma à toa.
 */
function recordGameOver(tx: Transaction, before: GameState, after: GameState, code: string, botTouched: boolean) {
  if (before.phase === 'gameOver' || after.phase !== 'gameOver' || after.winnerSide === null) return;
  const win = after.winnerSide;
  const lambreta = after.scores.every((v, i) => i === win || v === 0);
  const side = (seat: number) => (after.settings.teams ? seat % 2 : seat);
  const now = Date.now();

  after.players.forEach((p, seat) => {
    if (isBot(p.uid)) return;
    const won = side(seat) === win;
    tx.set(
      doc(db, PLAYERS, p.uid),
      {
        name: p.name,
        avatar: p.avatar ?? '',
        photo: p.photo ?? '',
        games: increment(1),
        wins: increment(won ? 1 : 0),
        losses: increment(won ? 0 : 1),
        lambretasDadas: increment(won && lambreta ? 1 : 0),
        lambretasLevadas: increment(!won && lambreta ? 1 : 0),
        updatedAt: now,
        lastRoom: code,
      },
      { merge: true },
    );
  });

  // FEATURE-01: Ranking — Duplas Reais (2X2 com 4 pessoas). Vale mesmo se o automático jogou por
  // alguém que saiu da mesa (decisão do Alexandre, 30/12/2026): a vitória da dupla conta sempre.
  const allHuman = after.players.length === 4 && after.players.every((p) => !isBot(p.uid));
  const distinct = new Set(after.players.map((p) => p.uid)).size === 4;
  if (after.settings.teams && allHuman && distinct) {
    [0, 1].forEach((t) => {
      const sorted = [after.players[t], after.players[t + 2]].sort((a, b) => (a.uid < b.uid ? -1 : 1));
      const won = t === win;
      tx.set(
        doc(db, REAL_PAIRS, sorted.map((p) => p.uid).join('__')),
        {
          uids: sorted.map((p) => p.uid),
          names: sorted.map((p) => p.name),
          avatars: sorted.map((p) => p.avatar ?? ''),
          photos: sorted.map((p) => p.photo ?? ''),
          games: increment(1),
          wins: increment(won ? 1 : 0),
          losses: increment(won ? 0 : 1),
          lambretasDadas: increment(won && lambreta ? 1 : 0),
          lambretasLevadas: increment(!won && lambreta ? 1 : 0),
          updatedAt: now,
          lastRoom: code,
        },
        { merge: true },
      );
    });
    after.players.forEach((p, seat) => {
      const won = side(seat) === win;
      tx.set(
        doc(db, REAL, p.uid),
        {
          name: p.name,
          avatar: p.avatar ?? '',
          photo: p.photo ?? '',
          games: increment(1),
          wins: increment(won ? 1 : 0),
          losses: increment(won ? 0 : 1),
          lambretasDadas: increment(won && lambreta ? 1 : 0),
          lambretasLevadas: increment(!won && lambreta ? 1 : 0),
          updatedAt: now,
          lastRoom: code,
        },
        { merge: true },
      );
    });
  }

  if (after.settings.teams) {
    [0, 1].forEach((t) => {
      const pair = [after.players[t], after.players[t + 2]];
      if (pair.some((p) => isBot(p.uid))) return;
      const sorted = pair.slice().sort((a, b) => (a.uid < b.uid ? -1 : 1));
      const won = t === win;
      tx.set(
        doc(db, PAIRS, sorted.map((p) => p.uid).join('__')),
        {
          uids: sorted.map((p) => p.uid),
          names: sorted.map((p) => p.name),
          avatars: sorted.map((p) => p.avatar ?? ''),
          photos: sorted.map((p) => p.photo ?? ''),
          games: increment(1),
          wins: increment(won ? 1 : 0),
          losses: increment(won ? 0 : 1),
          lambretasDadas: increment(won && lambreta ? 1 : 0),
          lambretasLevadas: increment(!won && lambreta ? 1 : 0),
          updatedAt: now,
          lastRoom: code,
        },
        { merge: true },
      );
    });
  }
}

export interface RankRow {
  id: string;
  names: string[];
  avatars: string[];
  photos: string[];
  games: number;
  wins: number;
  losses: number;
  lambretasDadas: number;
  lambretasLevadas: number;
}

export type RankKind = 'pairs' | 'winners' | 'losers' | 'games';
export type RankMode = 'online' | 'bots' | 'curso' | 'reais';
/** Dia em que o Ranking — Duplas Reais começou a contar (FEATURE-01). */
export const REAL_RANK_SINCE = '18/12/2026';

// kozelCourse/{uid}: quem concluiu o Curso Dominó (data da 1ª vez e quantas vezes fez)
const COURSE = 'kozelCourse';
export async function recordCourseDone(uid: string, p: { name: string; avatar: string; photo?: string }): Promise<void> {
  const ref = doc(db, COURSE, uid);
  const prev = await getDoc(ref).catch(() => null);
  await setDoc(
    ref,
    {
      name: p.name,
      avatar: p.avatar ?? '',
      photo: p.photo ?? '',
      times: increment(1),
      lastAt: Date.now(),
      ...(prev?.exists() ? {} : { doneAt: Date.now() }),
    },
    { merge: true },
  );
}
export interface CourseRow {
  id: string;
  name: string;
  avatar: string;
  photo: string;
  doneAt: number;
  times: number;
}
export async function fetchCourseDone(max = 100): Promise<CourseRow[]> {
  const snap = await getDocs(query(collection(db, COURSE), orderBy('doneAt', 'asc'), limit(max)));
  return snap.docs.map((d) => {
    const x = d.data() as any;
    return { id: d.id, name: x.name ?? '?', avatar: x.avatar ?? '', photo: x.photo ?? '', doneAt: x.doneAt ?? 0, times: x.times ?? 1 };
  });
}

// kozelBotPlayers/{uid}: ranking separado só de partidas CONTRA BOTS (cada aparelho grava o seu)
const BOT_PLAYERS = 'kozelBotPlayers';

/** Fim de uma partida contra bots (raio completo): soma no ranking de bots. */
export async function recordBotGame(uid: string, p: { name: string; avatar: string; photo?: string }, won: boolean, lambreta: boolean): Promise<void> {
  await setDoc(
    doc(db, BOT_PLAYERS, uid),
    {
      name: p.name && p.name !== 'Você' ? p.name : `Visitante ${uid.slice(-4).toUpperCase()}`, // QA-13
      avatar: p.avatar ?? '',
      photo: p.photo ?? '',
      games: increment(1),
      wins: increment(won ? 1 : 0),
      losses: increment(won ? 0 : 1),
      lambretasDadas: increment(won && lambreta ? 1 : 0),
      lambretasLevadas: increment(!won && lambreta ? 1 : 0),
      updatedAt: Date.now(),
    },
    { merge: true },
  );
}

/**
 * Individual das Duplas (maiores vencedores/perdedores/jogos): somado direto do ranking de Duplas
 * (kozelPairs). Assim cada vitória que aparece numa dupla aparece também para os dois jogadores
 * (decisão do Alexandre, 30/12/2026).
 */
async function individualFromPairs(kind: RankKind, max: number): Promise<RankRow[]> {
  const snap = await getDocs(collection(db, PAIRS));
  const agg = new Map<string, RankRow & { at: number }>();
  snap.forEach((d) => {
    const x = d.data() as any;
    const uids: string[] = x.uids ?? d.id.split('__');
    uids.forEach((uid, i) => {
      const a = agg.get(uid) ?? { id: uid, names: ['?'], avatars: [''], photos: [''], games: 0, wins: 0, losses: 0, lambretasDadas: 0, lambretasLevadas: 0, at: -1 };
      a.games += x.games ?? 0;
      a.wins += x.wins ?? 0;
      a.losses += x.losses ?? 0;
      a.lambretasDadas += x.lambretasDadas ?? 0;
      a.lambretasLevadas += x.lambretasLevadas ?? 0;
      const at = x.updatedAt ?? 0;
      if (at > a.at) Object.assign(a, { at, names: [x.names?.[i] ?? '?'], avatars: [x.avatars?.[i] ?? ''], photos: [x.photos?.[i] ?? ''] });
      agg.set(uid, a);
    });
  });
  const field = kind === 'losers' ? 'losses' : kind === 'games' ? 'games' : 'wins';
  return [...agg.values()]
    .filter((r) => r[field] > 0)
    .sort((a, b) => b[field] - a[field] || b.games - a.games)
    .slice(0, max)
    .map(({ at, ...r }) => r);
}

export async function fetchRanking(kind: RankKind, max = 30, mode: RankMode = 'online'): Promise<RankRow[]> {
  if (mode === 'reais' && kind !== 'pairs') return individualFromPairs(kind, max);
  // a aba Duplas (dentro de Duplas reais) mostra o histórico de duplas de sempre (kozelPairs)
  const coll = mode === 'bots' ? BOT_PLAYERS : kind === 'pairs' ? PAIRS : mode === 'reais' ? REAL : PLAYERS;
  const field = kind === 'losers' ? 'losses' : kind === 'games' ? 'games' : 'wins';
  const snap = await getDocs(query(collection(db, coll), orderBy(field, 'desc'), limit(max)));
  return snap.docs
    .map((d) => {
      const x = d.data() as any;
      return {
        id: d.id,
        names: x.names ?? [x.name ?? '?'],
        avatars: x.avatars ?? [x.avatar ?? ''],
        photos: x.photos ?? [x.photo ?? ''],
        games: x.games ?? 0,
        wins: x.wins ?? 0,
        losses: x.losses ?? 0,
        lambretasDadas: x.lambretasDadas ?? 0,
        lambretasLevadas: x.lambretasLevadas ?? 0,
      };
    })
    .filter((r) => (kind === 'losers' ? r.losses > 0 : kind === 'games' ? r.games > 0 : r.wins > 0));
}

// jogadas automáticas (bot, tempo esgotado, ausente) já a caminho: não manda outra igual por cima —
// várias transações na mesma mesa ao mesmo tempo brigam entre si e tudo demora (a mesa parece travada)
const inflight = new Map<string, number>();
async function once(key: string, fn: () => Promise<void>): Promise<void> {
  const t = inflight.get(key);
  if (t && Date.now() - t < 8000) return;
  inflight.set(key, Date.now());
  try {
    await fn();
  } finally {
    inflight.delete(key);
  }
}

export async function sendAction(code: string, uid: string, action: Action, expectMoveNo?: number): Promise<void> {
  if (expectMoveNo !== undefined) return once(`${code}:${expectMoveNo}`, () => doSendAction(code, uid, action, expectMoveNo));
  return doSendAction(code, uid, action);
}

async function doSendAction(code: string, uid: string, action: Action, expectMoveNo?: number): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    const room = snap.data() as Room;
    if (!room.game) throw new Error('A partida não começou.');
    // jogada de bot calculada numa jogada que já passou (outro jogador jogou por ele antes): ignora
    if (expectMoveNo !== undefined && room.game.moveNo !== expectMoveNo) return;
    const seat = room.game.players.findIndex((p) => p.uid === uid);
    if (seat < 0) throw new Error('Você não está nesta partida.');
    if (action.type === 'nextRound') {
      if (room.game.phase !== 'roundEnd') return; // outro jogador já avançou
    }
    const game = applyAction(room.game, seat, action);
    recordGameOver(tx, room.game, game, code, !!(room as any).botTouched);
    tx.update(roomRef(code), { game, turnStartedAt: Date.now(), [`seen.${uid}`]: Date.now() }); // jogada = "estou aqui"
  });
}

/**
 * Tempo esgotado: qualquer jogador da mesa pode disparar; só vale se a jogada
 * ainda for a mesma (moveNo) e o cronômetro tiver passado. Joga pelo ausente.
 */
export async function sendTimeout(code: string, moveNo: number): Promise<void> {
  return once(`${code}:${moveNo}`, () => doSendTimeout(code, moveNo));
}

async function doSendTimeout(code: string, moveNo: number): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    const room = snap.data() as Room;
    const g = room.game;
    if (!g || g.phase !== 'playing' || g.moveNo !== moveNo) return;
    const waited = Date.now() - room.turnStartedAt;
    const offerSeat = g.redealOffer?.length ? g.redealOffer[0] : -1;
    const whoseUid = g.players[offerSeat >= 0 ? offerSeat : g.turn].uid;
    // quem saiu da mesa joga no automático rapidinho; os outros têm os 25 s
    const away = isAway(room, whoseUid);
    // (ausente: sem espera — o relógio de cada celular pode estar um pouco diferente do que gravou a jogada)
    if (!away && waited < TURN_SECONDS * 1000 - 3000) return;
    // decisão dos 5 dobres sem resposta → joga assim; senão, jogada automática
    const game = offerSeat >= 0 ? applyAction(g, offerSeat, { type: 'keep' }) : applyAction(g, g.turn, autoAction(g));
    // jogada feita pelo automático por alguém que saiu da mesa = robô na cadeira
    const touched = !!(room as any).botTouched || away;
    recordGameOver(tx, g, game, code, touched);
    tx.update(roomRef(code), away ? { game, turnStartedAt: Date.now(), botTouched: true } : { game, turnStartedAt: Date.now() });
  });
}

/** Dono da mesa completa as cadeiras vazias com bots e a partida começa. */
export async function fillWithBots(code: string, uid: string, botLevel: BotLevel = 'facil'): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    const room = snap.data() as Room;
    if (!room.playerUids.includes(uid)) throw new Error('Você não está nesta mesa.');
    if (room.status !== 'lobby') return;
    let players = [...room.players];
    const bots = pickBots(room.capacity - players.length, players.map((p) => p.avatar ?? ''));
    bots.forEach((b, k) => players.push({ uid: `bot_${k}_${Date.now()}`, name: b.name, avatar: b.avatar }));
    if (room.teams) players = drawSeats(players);
    tx.update(roomRef(code), {
      players,
      playerUids: players.map((p) => p.uid),
      status: 'playing',
      pairsDrawn: room.teams,
      game: createGame(players, { teams: room.teams, target: room.target, botLevel }),
      turnStartedAt: Date.now(),
    });
  });
}

/** Revanche com o mesmo grupo. */
/**
 * Votação da revanche: cada jogador de verdade vota (bots aceitam sozinhos).
 * Quando todos votam "sim", começa um novo raio na mesma mesa, mesmas cadeiras.
 */
export async function voteRematch(code: string, uid: string, yes: boolean): Promise<void> {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) return;
    const room = snap.data() as Room;
    if (room.game?.phase !== 'gameOver') return;
    if (!room.playerUids.includes(uid)) throw new Error('Você não está nesta mesa.');
    const votes = { ...(room.rematchVotes ?? {}), [uid]: yes ? 'yes' : 'no' } as Record<string, 'yes' | 'no'>;
    const humans = room.players.filter((p) => !isBot(p.uid));
    const me = room.players.find((p) => p.uid === uid);
    if (humans.every((p) => votes[p.uid] === 'yes')) {
      const game = createGame(room.players, { teams: room.teams, target: room.target, botLevel: room.game?.settings.botLevel }); // revanche: mesmo nível dos bots
      tx.update(roomRef(code), { game, turnStartedAt: Date.now(), bubbles: {}, rematchVotes: {}, quit: {}, botTouched: false, notice: { text: 'Revanche! Bora pro próximo raio 🔥', at: Date.now() } });
      return;
    }
    tx.update(roomRef(code), {
      rematchVotes: votes,
      ...(yes ? {} : { notice: { text: `${me?.name ?? 'Alguém'} não quer revanche`, at: Date.now() } }),
    });
  });
}

/** Compatibilidade: revanche = votar "sim". */
export async function rematch(code: string, uid: string): Promise<void> {
  return voteRematch(code, uid, true);
}

/** Emoji ou frase rápida (balão em cima do avatar por alguns segundos). */
export async function sendBubble(code: string, uid: string, text: string): Promise<void> {
  await updateDoc(roomRef(code), { [`bubbles.${uid}`]: { text, at: Date.now() }, [`seen.${uid}`]: Date.now() });
}

/** Lê a mesa direto do servidor (quando a escuta em tempo real parece ter parado). */
export async function fetchRoom(code: string): Promise<Room | null> {
  const snap = await getDocFromServer(roomRef(code));
  return snap.exists() ? (snap.data() as Room) : null;
}

export function watchRoom(code: string, cb: (room: Room | null) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    roomRef(code),
    (snap) => cb(snap.exists() ? (snap.data() as Room) : null),
    (e) => onError?.(e),
  );
}

// ---------- painel do administrador ----------
// Cada aparelho guarda em kozelUsers/{uid} quem é, por onde entra e quanto joga.
// Só a conta Google do administrador consegue ler (regra no Firestore).
export const ADMIN_EMAIL = 'alexandre.almeida406@gmail.com';
const USERS = 'kozelUsers';

export interface UserInfo {
  name: string;
  avatar: string;
  photo: string;
  google: boolean;
  email: string;
  platform: string; // android | ios | web | site-iphone | site-android | computador
  versao?: number; // versão do app (a partir da 13)
}

/** Marca "estou com o app aberto" (ao abrir e a cada minuto). */
export async function trackUser(uid: string, info: UserInfo, opened: boolean): Promise<void> {
  const now = Date.now();
  await setDoc(
    doc(db, USERS, uid),
    {
      ...info,
      lastSeen: now,
      ...(opened ? { opens: increment(1) } : {}),
    },
    { merge: true },
  );
}

/** Soma uma partida iniciada (contra bots ou online). */
export async function countGame(uid: string, kind: 'botGames' | 'onlineGames'): Promise<void> {
  await setDoc(doc(db, USERS, uid), { [kind]: increment(1), lastGameAt: Date.now() }, { merge: true });
}

export interface AdminUser extends Partial<UserInfo> {
  uid: string;
  lastSeen?: number;
  opens?: number;
  botGames?: number;
  onlineGames?: number;
  lastGameAt?: number;
}

/** Ao vivo: todos os jogadores (mais recentes primeiro). */
export function watchUsers(cb: (u: AdminUser[]) => void, onErr: (e: Error) => void): () => void {
  return onSnapshot(
    query(collection(db, USERS), orderBy('lastSeen', 'desc'), limit(300)),
    (snap) => cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as any) }))),
    onErr,
  );
}

/** Ao vivo: mesas abertas ou em jogo. */
export function watchLiveRooms(cb: (r: Room[]) => void, onErr: (e: Error) => void): () => void {
  return onSnapshot(
    query(collection(db, 'kozelRooms'), orderBy('createdAt', 'desc'), limit(40)),
    (snap) => cb(snap.docs.map((d) => d.data() as Room)),
    onErr,
  );
}

/**
 * Excluir conta: apaga tudo o que é só desta pessoa (perfil, rankings individuais, curso).
 * QA DOM-02: tenta de novo uma vez e, se algo continuar falhando, avisa (não finge sucesso).
 * Pode ser chamada de novo com segurança (apagar o que já não existe não dá erro).
 */
export async function deleteMyData(uid: string): Promise<void> {
  const colls = ['kozelUsers', 'kozelBotPlayers', 'kozelCourse', 'kozelPlayers', 'kozelRealPlayers'];
  const fail: string[] = [];
  for (const c of colls) {
    try {
      await deleteDoc(doc(db, c, uid));
    } catch {
      try {
        await deleteDoc(doc(db, c, uid));
      } catch (e: any) {
        // coleção nova (Duplas Reais) pode não estar liberada em regras antigas: não há o que apagar
        if (!(c === REAL && e?.code === 'permission-denied')) fail.push(c);
      }
    }
  }
  if (fail.length) throw new Error('Não consegui apagar todos os seus dados agora (sem conexão?). Nada foi perdido; tente excluir de novo.');
}

/**
 * FEATURE-01: importa para o Ranking — Duplas Reais os jogos que já tinham terminado antes
 * dele existir (cada mesa guarda só a última partida): 2X2, 4 pessoas diferentes, sem bot e
 * sem ninguém que desistiu. Roda uma vez só (marca em config/realBackfill) e só pela conta
 * do administrador (as regras só deixam ele gravar fora de uma partida).
 */
export async function backfillRealRanking(): Promise<string> {
  const msgs: string[] = [];
  const a = await backfillRealPlayers();
  if (a) msgs.push(a);
  const b = await backfillRealPairs();
  if (b) msgs.push(b);
  return msgs.length ? msgs.join(' · ') : 'já importado';
}

/** O site com o Ranking — Duplas Reais entrou no ar em 24/12/2026 por volta das 15h25 (Brasília). */
const REAL_TRACKING_START = Date.UTC(2026, 11, 24, 18, 25);

/** Partidas antigas que valem para as Duplas Reais (cada mesa guarda só a última). */
async function realPastGames(): Promise<{ code: string; g: GameState; at: number }[]> {
  const snap = await getDocs(collection(db, COLL));
  const out: { code: string; g: GameState; at: number }[] = [];
  snap.forEach((d) => {
    const r = d.data() as any;
    const g = r.game as GameState | undefined;
    if (!g || g.phase !== 'gameOver' || !g.settings?.teams || g.winnerSide === null || g.players.length !== 4) return;
    if (g.players.some((p) => isBot(p.uid)) || new Set(g.players.map((p) => p.uid)).size !== 4) return;
    if (r.botTouched || Object.values(r.quit ?? {}).some(Boolean)) return;
    // só partidas de antes do ranking começar a contar sozinho (senão contaria 2 vezes)
    if (!r.turnStartedAt || r.turnStartedAt >= REAL_TRACKING_START) return;
    out.push({ code: d.id, g, at: r.turnStartedAt });
  });
  return out;
}

async function backfillRealPairs(): Promise<string> {
  const mark = doc(db, 'config', 'realPairsBackfill');
  if ((await getDoc(mark)).exists()) return '';
  const games = await realPastGames();
  type Agg = { uids: string[]; names: string[]; avatars: string[]; photos: string[]; games: number; wins: number; losses: number; ld: number; ll: number; at: number };
  const agg = new Map<string, Agg>();
  for (const { g, at } of games) {
    const lambreta = g.scores.every((v, i) => i === g.winnerSide || v === 0);
    [0, 1].forEach((t) => {
      const sorted = [g.players[t], g.players[t + 2]].sort((a, b) => (a.uid < b.uid ? -1 : 1));
      const id = sorted.map((p) => p.uid).join('__');
      const won = t === g.winnerSide;
      const a = agg.get(id) ?? { uids: sorted.map((p) => p.uid), names: [], avatars: [], photos: [], games: 0, wins: 0, losses: 0, ld: 0, ll: 0, at: 0 };
      a.games++;
      if (won) a.wins++;
      else a.losses++;
      if (lambreta && won) a.ld++;
      if (lambreta && !won) a.ll++;
      if (at >= a.at) Object.assign(a, { at, names: sorted.map((p) => p.name), avatars: sorted.map((p) => p.avatar ?? ''), photos: sorted.map((p) => p.photo ?? '') });
      agg.set(id, a);
    });
  }
  for (const [id, a] of agg) {
    await setDoc(
      doc(db, REAL_PAIRS, id),
      {
        uids: a.uids,
        names: a.names,
        avatars: a.avatars,
        photos: a.photos,
        games: increment(a.games),
        wins: increment(a.wins),
        losses: increment(a.losses),
        lambretasDadas: increment(a.ld),
        lambretasLevadas: increment(a.ll),
        updatedAt: a.at,
      },
      { merge: true },
    );
  }
  await setDoc(mark, { at: Date.now(), rooms: games.map((x) => x.code) });
  return `${agg.size} duplas importadas`;
}

async function backfillRealPlayers(): Promise<string> {
  const mark = doc(db, 'config', 'realBackfill');
  if ((await getDoc(mark)).exists()) return 'já importado';
  const snap = await getDocs(collection(db, COLL));
  type Agg = { name: string; avatar: string; photo: string; games: number; wins: number; losses: number; ld: number; ll: number; at: number };
  const agg = new Map<string, Agg>();
  const codes: string[] = [];
  snap.forEach((d) => {
    const r = d.data() as any;
    const g = r.game as GameState | undefined;
    if (!g || g.phase !== 'gameOver' || !g.settings?.teams || g.winnerSide === null || g.players.length !== 4) return;
    if (g.players.some((p) => isBot(p.uid)) || new Set(g.players.map((p) => p.uid)).size !== 4) return;
    if (r.botTouched || Object.values(r.quit ?? {}).some(Boolean)) return;
    codes.push(d.id);
    const lambreta = g.scores.every((v, i) => i === g.winnerSide || v === 0);
    g.players.forEach((p, seat) => {
      const won = seat % 2 === g.winnerSide;
      const a = agg.get(p.uid) ?? { name: p.name, avatar: p.avatar ?? '', photo: p.photo ?? '', games: 0, wins: 0, losses: 0, ld: 0, ll: 0, at: 0 };
      a.games++;
      if (won) a.wins++;
      else a.losses++;
      if (lambreta && won) a.ld++;
      if (lambreta && !won) a.ll++;
      const t = r.turnStartedAt ?? 0;
      if (t >= a.at) Object.assign(a, { at: t, name: p.name, avatar: p.avatar ?? '', photo: p.photo ?? '' });
      agg.set(p.uid, a);
    });
  });
  for (const [uid, a] of agg) {
    await setDoc(
      doc(db, REAL, uid),
      {
        name: a.name,
        avatar: a.avatar,
        photo: a.photo,
        games: increment(a.games),
        wins: increment(a.wins),
        losses: increment(a.losses),
        lambretasDadas: increment(a.ld),
        lambretasLevadas: increment(a.ll),
        updatedAt: a.at,
      },
      { merge: true },
    );
  }
  await setDoc(mark, { at: Date.now(), rooms: codes });
  return `${codes.length} partidas importadas`;
}


// ---------- Quem está online (tela inicial) ----------
// Cada celular com o app aberto grava "estou aqui" a cada minuto em kozelOnline/{uid}.
// Barato para o plano grátis: ninguém fica ouvindo em tempo real — o número é contado de tempos
// em tempos e a lista só é lida quando alguém abre.
export type OnlineStatus = 'home' | 'lobby' | 'playing' | 'bots';
export interface OnlinePerson {
  uid: string;
  name: string;
  avatar: string;
  status: OnlineStatus;
  room: string; // mesa esperando gente (só em 'lobby' com mesa aberta), senão ''
  at: number;
}
const ONLINE = 'kozelOnline';
export const ONLINE_MS = 2 * 60_000; // visto nos últimos 2 min = online

export async function pingOnline(uid: string, p: { name: string; avatar: string }, status: OnlineStatus, room = ''): Promise<void> {
  const person: OnlinePerson = { uid, name: (p.name || 'Jogador').slice(0, 14), avatar: p.avatar || '', status, room, at: Date.now() };
  await setDoc(doc(db, ONLINE, uid), person);
}

/** App fechou / foi para o fundo: sai da lista na hora. */
export async function leaveOnline(uid: string): Promise<void> {
  await updateDoc(doc(db, ONLINE, uid), { at: 0 });
}

export async function countOnline(): Promise<number> {
  const q = query(collection(db, ONLINE), where('at', '>', Date.now() - ONLINE_MS));
  return (await getCountFromServer(q)).data().count;
}

export async function listOnline(): Promise<OnlinePerson[]> {
  const q = query(collection(db, ONLINE), where('at', '>', Date.now() - ONLINE_MS), orderBy('at', 'desc'), limit(60));
  return (await getDocs(q)).docs.map((d) => d.data() as OnlinePerson);
}


// ---------- Convite direto pela lista de online ----------
// kozelInvites/{quemFoiChamado}: um convite por pessoa (o mais novo vale). Cada celular ouve só o seu.
export interface Invite {
  from: string;
  fromName: string;
  fromAvatar: string;
  room: string;
  mode: string; // "2", "2X2" ou "4" (só para mostrar no convite)
  at: number;
}
const INVITES = 'kozelInvites';
export const INVITE_MS = 3 * 60_000; // convite vale 3 min

export async function sendInvite(to: string, inv: Invite): Promise<void> {
  await setDoc(doc(db, INVITES, to), inv);
}

export async function clearInvite(uid: string): Promise<void> {
  await deleteDoc(doc(db, INVITES, uid));
}

export function watchInvite(uid: string, cb: (inv: Invite | null) => void): () => void {
  return onSnapshot(
    doc(db, INVITES, uid),
    (snap) => cb(snap.exists() ? (snap.data() as Invite) : null),
    () => cb(null),
  );
}

/** Mesa só de convidados (não aparece na busca do "Jogar online"). */
export async function createInviteRoom(me: Player, opt: RoomOptions): Promise<string> {
  const code = await createRoom(me, opt, false);
  await markInvited(code).catch(() => {});
  return code;
}
