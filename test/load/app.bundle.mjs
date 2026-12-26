var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// ../../home/claude/dominobrasil/src/kozel/online.ts
import { collection, doc, getDoc, getDocs, increment, limit, onSnapshot, orderBy, query, runTransaction, setDoc, updateDoc, where, deleteDoc } from "./fs-wrap.mjs";
import { db } from "./shim-firebase.mjs";

// ../../home/claude/dominobrasil/src/kozel/engine.ts
var engine_exports = {};
__export(engine_exports, {
  BOT_AVATARS: () => BOT_AVATARS,
  BOT_NAMES: () => BOT_NAMES,
  GAME_NAME: () => GAME_NAME,
  HAND_SIZE: () => HAND_SIZE,
  REDEAL_DOUBLES: () => REDEAL_DOUBLES,
  applyAction: () => applyAction,
  autoAction: () => autoAction,
  botAction: () => botAction,
  botRedealChoice: () => botRedealChoice,
  canPlay: () => canPlay,
  closesGame: () => closesGame,
  createGame: () => createGame,
  doublesIn: () => doublesIn,
  ends: () => ends,
  fitSides: () => fitSides,
  fullSet: () => fullSet,
  handOf: () => handOf,
  handPips: () => handPips,
  hi: () => hi,
  isBot: () => isBot,
  isDouble: () => isDouble,
  lo: () => lo,
  makeTile: () => makeTile,
  pickBots: () => pickBots,
  pipsOf: () => pipsOf,
  playableSides: () => playableSides,
  sideLabel: () => sideLabel,
  sideOf: () => sideOf,
  tileName: () => tileName
});
var HAND_SIZE = 7;
var REDEAL_DOUBLES = 5;
var doublesIn = (hand) => hand.filter(isDouble).length;
var GAME_NAME = "Clube do Domin\xF3";
var hi = (t) => t % 10;
var lo = (t) => Math.floor(t / 10);
var isDouble = (t) => lo(t) === hi(t);
var pipsOf = (t) => lo(t) + hi(t);
var tileName = (t) => `${lo(t)}-${hi(t)}`;
var makeTile = (a, b) => Math.min(a, b) * 10 + Math.max(a, b);
function fullSet() {
  const set = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push(a * 10 + b);
  return set;
}
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
var sideOf = (s, seat) => s.settings.teams ? seat % 2 : seat;
var handOf = (s, seat) => s.hands[String(seat)] ?? [];
var handPips = (hand) => hand.reduce((n, t) => n + pipsOf(t), 0);
function ends(s) {
  if (s.chain.length === 0) return null;
  return [s.chain[0].a, s.chain[s.chain.length - 1].b];
}
function fitSides(s, tile) {
  const e = ends(s);
  if (!e) {
    if (s.mustPlay !== null) return tile === s.mustPlay ? ["left"] : [];
    return ["left"];
  }
  const [L, R] = e;
  const out = [];
  if (lo(tile) === L || hi(tile) === L) out.push("left");
  if (lo(tile) === R || hi(tile) === R) out.push("right");
  return out;
}
var canPlay = (s, seat) => handOf(s, seat).some((t) => fitSides(s, t).length > 0);
function place(s, seat, tile, side) {
  const chain = s.chain.slice();
  let leftCount = s.leftCount;
  const e = ends(s);
  if (!e) {
    chain.push({ a: lo(tile), b: hi(tile) });
  } else if (side === "left") {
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
    hands: { ...s.hands, [String(seat)]: handOf(s, seat).filter((t) => t !== tile) }
  };
}
function closesGame(s, seat, tile, side) {
  if (s.boneyard.length > 0) return false;
  const next = place(s, seat, tile, side);
  if (handOf(next, seat).length === 0) return false;
  return next.players.every((_, i) => !canPlay(next, i));
}
function playableSides(s, tile) {
  const sides = fitSides(s, tile);
  if (!sides.length || s.phase !== "playing" || s.boneyard.length > 0 || s.chain.length === 0) return sides;
  const seat = s.turn;
  const hand = handOf(s, seat);
  if (!hand.includes(tile)) return sides;
  const hasOpenMove = hand.some((t) => fitSides(s, t).some((sd) => !closesGame(s, seat, t, sd)));
  if (!hasOpenMove) return sides;
  return sides.filter((sd) => !closesGame(s, seat, tile, sd));
}
function createGame(players, settings = {}, rng = Math.random) {
  if (players.length < 2 || players.length > 4) throw new Error("O jogo \xE9 de 2 a 4 jogadores.");
  const teams = !!settings.teams && players.length === 4;
  const base = {
    phase: "playing",
    players: players.map((p) => ({ uid: p.uid, name: p.name, avatar: p.avatar ?? "", photo: p.photo ?? "" })),
    settings: { target: settings.target ?? 4, teams },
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
    redealNotice: null
  };
  return deal(base, null, rng);
}
function deal(s, starter, rng, sameRound = false) {
  const n = s.players.length;
  const deck = shuffle(fullSet(), rng);
  const hands = {};
  for (let i = 0; i < n; i++) hands[String(i)] = deck.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE).sort((x, y) => x - y);
  const boneyard = deck.slice(n * HAND_SIZE);
  let turn = starter ?? 0;
  let mustPlay = null;
  if (starter === null) {
    const doubles = [66, 55, 44, 33, 22, 11, 0];
    const rest = fullSet().filter((t) => !isDouble(t)).sort((x, y) => pipsOf(y) - pipsOf(x));
    for (const t of [...doubles, ...rest]) {
      const holder = Object.keys(hands).find((k) => hands[k].includes(t));
      if (holder !== void 0) {
        turn = Number(holder);
        mustPlay = t;
        break;
      }
    }
  }
  const dealt = {
    ...s,
    phase: "playing",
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
    redealNotice: sameRound ? s.redealNotice : null
  };
  const offer = s.players.map((_, i) => i).filter((i) => doublesIn(hands[String(i)]) >= REDEAL_DOUBLES);
  if (offer.length) return { ...dealt, redealOffer: offer };
  return startRound(dealt, rng);
}
function startRound(s, rng) {
  if (s.mustPlay !== null) return applyAction(s, s.turn, { type: "play", tile: s.mustPlay, side: "left" }, rng);
  return s;
}
function applyAction(s, seat, action, rng = Math.random) {
  if (action.type === "nextRound") {
    if (s.phase !== "roundEnd") throw new Error("A partida ainda n\xE3o terminou.");
    return deal(s, (s.roundStarter + 1) % s.players.length, rng);
  }
  if (action.type === "redeal" || action.type === "keep") {
    if (s.phase !== "playing" || !s.redealOffer.includes(seat)) throw new Error("Voc\xEA n\xE3o tem a op\xE7\xE3o de voltar a m\xE3o.");
    if (action.type === "keep") {
      const rest = s.redealOffer.filter((i) => i !== seat);
      const next2 = { ...s, redealOffer: rest, moveNo: s.moveNo + 1 };
      return rest.length ? next2 : startRound(next2, rng);
    }
    const notice = { seat, doubles: doublesIn(handOf(s, seat)), dealNo: s.dealNo + 1 };
    const firstRound = s.round === 1 && s.scores.every((v) => v === 0) && s.mustPlay !== null;
    return deal({ ...s, redealNotice: notice }, firstRound ? null : s.roundStarter, rng, true);
  }
  if (s.phase !== "playing") throw new Error("N\xE3o h\xE1 partida em andamento.");
  if (s.redealOffer.length) throw new Error("Aguardando decis\xE3o de voltar a m\xE3o.");
  if (seat !== s.turn) throw new Error("N\xE3o \xE9 a sua vez.");
  const n = s.players.length;
  const hand = handOf(s, seat);
  if (action.type === "draw") {
    if (canPlay(s, seat)) throw new Error("Voc\xEA tem pedra para jogar.");
    if (s.boneyard.length === 0) throw new Error("O monte acabou \u2014 passe a vez.");
    const [top, ...rest] = s.boneyard;
    return checkBlocked({
      ...s,
      boneyard: rest,
      hands: { ...s.hands, [String(seat)]: [...hand, top].sort((x, y) => x - y) },
      lastAction: { seat, type: "draw", tile: top, side: null },
      moveNo: s.moveNo + 1
    });
  }
  if (action.type === "pass") {
    if (canPlay(s, seat)) throw new Error("Voc\xEA tem pedra para jogar.");
    if (s.boneyard.length > 0) throw new Error("Compre do monte antes de passar.");
    return {
      ...s,
      turn: (seat + 1) % n,
      lastAction: { seat, type: "pass", tile: null, side: null },
      moveNo: s.moveNo + 1
    };
  }
  const { tile, side } = action;
  if (!hand.includes(tile)) throw new Error("Essa pedra n\xE3o est\xE1 na sua m\xE3o.");
  if (!fitSides(s, tile).includes(side)) throw new Error("Essa pedra n\xE3o encaixa a\xED.");
  if (!playableSides(s, tile).includes(side)) throw new Error("N\xE3o vale fechar! Tem que abrir o jogo.");
  const next = {
    ...place(s, seat, tile, side),
    turn: (seat + 1) % n,
    lastAction: { seat, type: "play", tile, side },
    moveNo: s.moveNo + 1,
    redealNotice: s.chain.length >= 1 ? null : s.redealNotice
  };
  if (handOf(next, seat).length === 0) return endRound(next, "domino", seat);
  return checkBlocked(next);
}
function checkBlocked(s) {
  const blocked = s.boneyard.length === 0 && s.players.every((_, i) => !canPlay(s, i));
  return blocked ? endRound(s, "fish", null) : s;
}
function endRound(s, reason, dominoSeat) {
  const pips = s.players.map((_, i) => handPips(handOf(s, i)));
  let winnerSeat = dominoSeat;
  let fishSide = null;
  if (reason === "fish") {
    const totals = s.scores.map(() => 0);
    pips.forEach((p, i) => totals[sideOf(s, i)] += p);
    const min = Math.min(...totals);
    const winners = totals.map((t, i) => t === min ? i : -1).filter((i) => i >= 0);
    fishSide = winners.length === 1 ? winners[0] : null;
    winnerSeat = null;
    if (fishSide !== null) {
      const seats = s.players.map((_, i) => i).filter((i) => sideOf(s, i) === fishSide);
      winnerSeat = seats.sort((x, y) => pips[x] - pips[y])[0];
    }
  }
  const winnerSide = reason === "fish" ? fishSide : winnerSeat === null ? null : sideOf(s, winnerSeat);
  const scores = s.scores.map((v, i) => i === winnerSide ? v + 1 : v);
  const over = winnerSide !== null && scores[winnerSide] >= s.settings.target;
  return {
    ...s,
    phase: over ? "gameOver" : "roundEnd",
    scores,
    winnerSide: over ? winnerSide : null,
    lastResult: { reason, winnerSeat, winnerSide, pips, hands: { ...s.hands } }
  };
}
function sideLabel(s, side) {
  if (!s.settings.teams) return s.players[side]?.name ?? "?";
  return `${s.players[side].name} & ${s.players[side + 2].name}`;
}
function autoAction(s) {
  if (s.redealOffer.length) return { type: "keep" };
  const opts = handOf(s, s.turn).map((t) => ({ t, sides: playableSides(s, t) })).filter((o) => o.sides.length > 0).sort((x, y) => pipsOf(y.t) - pipsOf(x.t));
  if (opts.length) return { type: "play", tile: opts[0].t, side: opts[0].sides[0] };
  if (s.boneyard.length) return { type: "draw" };
  return { type: "pass" };
}
var BOT_NAMES = [
  "Lula",
  "Fl\xE1vio Bolsonaro",
  "Jair Bolsonaro",
  "Tarc\xEDsio",
  "Boulos",
  "Renan Santos",
  "Alckmin",
  "Fernando Haddad",
  "Dilma Rousseff"
];
var BOT_AVATARS = ["a1", "a3", "a5", "a7", "a9", "a11"];
var BOT_AVATARS_F = ["a6", "a12"];
var FEMALE_BOTS = ["Dilma Rousseff"];
function pickBots(n, avoidAvatars = [], rng = Math.random) {
  const shuffle2 = (a) => a.map((v) => [rng(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const names = shuffle2(BOT_NAMES);
  const avs = shuffle2(BOT_AVATARS.filter((a) => !avoidAvatars.includes(a)));
  const pool = avs.length >= n ? avs : shuffle2(BOT_AVATARS);
  const fem = shuffle2(BOT_AVATARS_F.filter((a) => !avoidAvatars.includes(a)));
  let m = 0;
  return Array.from({ length: n }, (_, i) => {
    const name = names[i % names.length];
    const avatar = FEMALE_BOTS.includes(name) ? fem[0] ?? BOT_AVATARS_F[0] : pool[m++ % pool.length];
    return { name, avatar };
  });
}
var isBot = (uid) => uid.startsWith("bot_");
function botRedealChoice(s, seat, rng = Math.random) {
  const d = doublesIn(handOf(s, seat));
  return rng() < (d >= 6 ? 0.95 : 0.8) ? { type: "redeal" } : { type: "keep" };
}
function botAction(s, rng = Math.random) {
  const seat = s.turn;
  const hand = handOf(s, seat);
  const e = ends(s);
  const opts = [];
  for (const t of hand) {
    for (const side of playableSides(s, t)) {
      let openEnd = -1;
      if (e) {
        const end = side === "left" ? e[0] : e[1];
        openEnd = lo(t) === end ? hi(t) : lo(t);
      }
      const rest = hand.filter((x) => x !== t);
      const control = openEnd >= 0 ? rest.filter((x) => lo(x) === openEnd || hi(x) === openEnd).length : 0;
      const score = (isDouble(t) ? 6 : 0) + control * 2.5 + pipsOf(t) * 0.4 + rng() * 1.2;
      opts.push({ t, side, score });
    }
  }
  if (opts.length) {
    opts.sort((a, b) => b.score - a.score);
    return { type: "play", tile: opts[0].t, side: opts[0].side };
  }
  if (s.boneyard.length) return { type: "draw" };
  return { type: "pass" };
}

// ../../home/claude/dominobrasil/src/kozel/online.ts
var TURN_SECONDS = 25;
var LOBBY_EMPTY_MS = 5 * 6e4;
function humansIn(room) {
  return room.players.filter((p) => !isBot(p.uid)).length;
}
function lobbyClosesIn(room, now = Date.now()) {
  if (room.status !== "lobby" || humansIn(room) > 0) return null;
  const since = room.emptySince ?? now;
  return Math.max(0, since + LOBBY_EMPTY_MS - now);
}
function lobbyExpired(room, now = Date.now()) {
  return lobbyClosesIn(room, now) === 0;
}
async function closeExpiredRoom(code) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) return;
    const room = snap.data();
    if (lobbyExpired(room)) tx.delete(roomRef(code));
  });
}
var PRESENCE_MS = 28e3;
var PRESENCE_CHECK_MS = 4e3;
var AWAY_MS = 4e4;
function isAway(room, uid, now = Date.now()) {
  if (isBot(uid)) return false;
  if (room.quit?.[uid]) return true;
  const t = room.seen?.[uid];
  return t !== void 0 && now - t > AWAY_MS;
}
async function presence(code, uid) {
  await updateDoc(roomRef(code), { [`seen.${uid}`]: Date.now() });
}
async function markAway(code, uid) {
  await updateDoc(roomRef(code), { [`seen.${uid}`]: 0 });
}
async function quitGame(code, uid, name) {
  await updateDoc(roomRef(code), {
    [`quit.${uid}`]: true,
    [`seen.${uid}`]: 0,
    botTouched: true,
    // cadeira passa a jogar no automático: não vale para o ranking de duplas reais
    notice: { text: `${name} desistiu da partida`, at: Date.now() }
  });
}
var BOT_WAIT_SECONDS = 0;
var HEARTBEAT_MS = 15e3;
var STALE_MS = 45e3;
var matchKeyOf = (opt) => `${opt.capacity}-${opt.capacity === 4 && opt.teams ? 1 : 0}-${opt.target}`;
function drawSeats(players) {
  const a = players.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
var COLL = "kozelRooms";
var cleanPlayer = (p) => ({ uid: p.uid, name: p.name, avatar: p.avatar ?? "", photo: p.photo ?? "" });
var roomRef = (code) => doc(db, COLL, code.toUpperCase());
function newCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}
async function createRoom(me, opt, isPublic = true) {
  const uid = me.uid;
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const snap = await getDoc(roomRef(code));
    if (snap.exists()) continue;
    const room = {
      code,
      hostUid: uid,
      status: "lobby",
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
      heartbeatAt: Date.now()
    };
    await setDoc(roomRef(code), room);
    return code;
  }
  throw new Error("N\xE3o consegui gerar um c\xF3digo de mesa. Tente de novo.");
}
async function joinRoom(code, me, hops = 0) {
  const uid = me.uid;
  let expired = false;
  let follow = null;
  await runTransaction(db, async (tx) => {
    expired = false;
    follow = null;
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) throw new Error("Mesa n\xE3o encontrada (pode ter sido encerrada).");
    const room = snap.data();
    if (room.players.some((p) => p.uid === uid)) return;
    if (room.status === "lobby" && room.players.length === 0 && room.movedTo && hops < 3) {
      follow = room.movedTo;
      return;
    }
    if (lobbyExpired(room)) {
      tx.delete(roomRef(code));
      expired = true;
      return;
    }
    const now = Date.now();
    const nm = (me.name || "").trim().toLowerCase();
    const seat = room.players.findIndex(
      (p) => !isBot(p.uid) && p.name.trim().toLowerCase() === nm && nm.length >= 2 && (room.status === "lobby" ? lobbyStale(room, p.uid, now) : isAway(room, p.uid) || room.seen?.[p.uid] === void 0)
    );
    if (seat >= 0) {
      const old = room.players[seat].uid;
      const swap = (list) => list.map((p) => p.uid === old ? { ...cleanPlayer(me), uid } : p);
      const players2 = swap(room.players);
      const upd = {
        players: players2,
        playerUids: players2.map((p) => p.uid),
        [`seen.${uid}`]: Date.now(),
        notice: { text: `${me.name} voltou para a mesa`, at: Date.now() }
      };
      if (room.game) upd.game = { ...room.game, players: swap(room.game.players) };
      if (room.hostUid === old) upd.hostUid = uid;
      tx.update(roomRef(code), upd);
      return;
    }
    if (room.status !== "lobby") throw new Error("Essa partida j\xE1 come\xE7ou. Para voltar \xE0 sua cadeira, use o mesmo apelido.");
    const alive = room.players.filter((p) => isBot(p.uid) || !lobbyStale(room, p.uid, now));
    if (alive.length >= room.capacity) throw new Error("Mesa cheia.");
    let players = [...alive, cleanPlayer(me)];
    const wasEmpty = alive.length === 0;
    const hostGone = !alive.some((p) => p.uid === room.hostUid);
    const full = players.length === room.capacity;
    if (full && room.teams) players = drawSeats(players);
    tx.update(roomRef(code), {
      players,
      playerUids: players.map((p) => p.uid),
      emptySince: null,
      // tem gente: a mesa espera sem prazo
      movedTo: null,
      [`seen.${uid}`]: now,
      ...wasEmpty || hostGone ? { hostUid: wasEmpty ? uid : alive[0].uid } : {},
      // dono saiu/sumiu: passa adiante
      ...full ? {
        status: "playing",
        pairsDrawn: room.teams,
        game: createGame(players, { teams: room.teams, target: room.target }),
        turnStartedAt: Date.now()
      } : {}
    });
  });
  if (expired) throw new Error("Essa mesa foi encerrada: ficou mais de 5 minutos vazia.");
  if (follow) return joinRoom(follow, me, hops + 1);
  return code.toUpperCase();
}
var LOBBY_GHOST_MS = 3 * 6e4;
function lobbyStale(room, uid, now = Date.now()) {
  const t = room.seen?.[uid];
  return t !== void 0 && now - t > LOBBY_GHOST_MS;
}
async function markInvited(code) {
  await updateDoc(roomRef(code), { invited: true, public: false });
}
async function leaveOtherLobbies(uid, keep) {
  const snap = await getDocs(query(collection(db, COLL), where("playerUids", "array-contains", uid), limit(20)));
  for (const d of snap.docs) {
    const r = d.data();
    if (d.id !== keep.toUpperCase() && r.status === "lobby") await leaveRoom(d.id, uid).catch(() => {
    });
  }
}
var RESERVED_MS = 5 * 6e4;
var isReserved = (room, now = Date.now()) => now - room.createdAt < RESERVED_MS;
async function openRooms(opt, exceptUid) {
  const snap = await getDocs(
    query(collection(db, COLL), where("matchKey", "==", matchKeyOf(opt)), where("status", "==", "lobby"), where("public", "==", true), limit(20))
  );
  const now = Date.now();
  return snap.docs.map((d) => d.data()).filter(
    (r) => !isReserved(r, now) && !r.invited && now - (r.heartbeatAt ?? r.createdAt) < STALE_MS && r.players.length < r.capacity && !r.playerUids.includes(exceptUid) && !lobbyExpired(r, now)
  ).sort((a, b) => b.players.length - a.players.length || a.createdAt - b.createdAt);
}
async function findOrCreateMatch(me, opt) {
  for (const r of await openRooms(opt, me.uid)) {
    try {
      return await joinRoom(r.code, me);
    } catch {
    }
  }
  return createRoom(me, opt, true);
}
async function heartbeat(code, uid) {
  const now = Date.now();
  await updateDoc(roomRef(code), uid ? { heartbeatAt: now, [`seen.${uid}`]: now } : { heartbeatAt: now });
}
var HEARTBEAT_INTERVAL = HEARTBEAT_MS;
async function mergeIntoOlder(room, me) {
  const uid = me.uid;
  if (!room.public || room.invited || isReserved(room) || room.status !== "lobby" || room.players.length !== 1 || room.hostUid !== uid) return null;
  const opt = { capacity: room.capacity, teams: room.teams, target: room.target };
  const older = (await openRooms(opt, uid)).filter((r) => r.code !== room.code && (r.createdAt < room.createdAt || r.createdAt === room.createdAt && r.code < room.code));
  if (!older.length) return null;
  const left = await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(room.code));
    if (!snap.exists()) return false;
    const r = snap.data();
    if (r.status !== "lobby" || r.invited || !r.public || r.players.length !== 1 || r.players[0].uid !== uid) return false;
    tx.update(roomRef(room.code), { players: [], playerUids: [], emptySince: Date.now() });
    return true;
  }).catch(() => false);
  if (!left) return null;
  for (const r of older) {
    try {
      const moved = await joinRoom(r.code, me);
      updateDoc(roomRef(room.code), { movedTo: moved }).catch(() => {
      });
      return moved;
    } catch {
    }
  }
  await joinRoom(room.code, me).catch(() => {
  });
  return null;
}
async function getRoom(code) {
  const snap = await getDoc(roomRef(code));
  return snap.exists() ? snap.data() : null;
}
async function leaveRoom(code, uid) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) return;
    const room = snap.data();
    if (room.status !== "lobby") return;
    const players = room.players.filter((p) => p.uid !== uid);
    if (players.length === 0) {
      tx.update(roomRef(code), { players: [], playerUids: [], emptySince: Date.now() });
      return;
    }
    const hostUid = room.hostUid === uid ? players[0].uid : room.hostUid;
    tx.update(roomRef(code), { players, playerUids: players.map((p) => p.uid), hostUid });
  });
}
var PLAYERS = "kozelPlayers";
var PAIRS = "kozelPairs";
var REAL_PAIRS = "kozelRealPairs";
var REAL = "kozelRealPlayers";
function recordGameOver(tx, before, after, code, botTouched) {
  if (before.phase === "gameOver" || after.phase !== "gameOver" || after.winnerSide === null) return;
  const win = after.winnerSide;
  const lambreta = after.scores.every((v, i) => i === win || v === 0);
  const side = (seat) => after.settings.teams ? seat % 2 : seat;
  const now = Date.now();
  after.players.forEach((p, seat) => {
    if (isBot(p.uid)) return;
    const won = side(seat) === win;
    tx.set(
      doc(db, PLAYERS, p.uid),
      {
        name: p.name,
        avatar: p.avatar ?? "",
        photo: p.photo ?? "",
        games: increment(1),
        wins: increment(won ? 1 : 0),
        losses: increment(won ? 0 : 1),
        lambretasDadas: increment(won && lambreta ? 1 : 0),
        lambretasLevadas: increment(!won && lambreta ? 1 : 0),
        updatedAt: now,
        lastRoom: code
      },
      { merge: true }
    );
  });
  const allHuman = after.players.length === 4 && after.players.every((p) => !isBot(p.uid));
  const distinct = new Set(after.players.map((p) => p.uid)).size === 4;
  if (after.settings.teams && allHuman && distinct && !botTouched) {
    [0, 1].forEach((t) => {
      const sorted = [after.players[t], after.players[t + 2]].sort((a, b) => a.uid < b.uid ? -1 : 1);
      const won = t === win;
      tx.set(
        doc(db, REAL_PAIRS, sorted.map((p) => p.uid).join("__")),
        {
          uids: sorted.map((p) => p.uid),
          names: sorted.map((p) => p.name),
          avatars: sorted.map((p) => p.avatar ?? ""),
          photos: sorted.map((p) => p.photo ?? ""),
          games: increment(1),
          wins: increment(won ? 1 : 0),
          losses: increment(won ? 0 : 1),
          lambretasDadas: increment(won && lambreta ? 1 : 0),
          lambretasLevadas: increment(!won && lambreta ? 1 : 0),
          updatedAt: now,
          lastRoom: code
        },
        { merge: true }
      );
    });
    after.players.forEach((p, seat) => {
      const won = side(seat) === win;
      tx.set(
        doc(db, REAL, p.uid),
        {
          name: p.name,
          avatar: p.avatar ?? "",
          photo: p.photo ?? "",
          games: increment(1),
          wins: increment(won ? 1 : 0),
          losses: increment(won ? 0 : 1),
          lambretasDadas: increment(won && lambreta ? 1 : 0),
          lambretasLevadas: increment(!won && lambreta ? 1 : 0),
          updatedAt: now,
          lastRoom: code
        },
        { merge: true }
      );
    });
  }
  if (after.settings.teams) {
    [0, 1].forEach((t) => {
      const pair = [after.players[t], after.players[t + 2]];
      if (pair.some((p) => isBot(p.uid))) return;
      const sorted = pair.slice().sort((a, b) => a.uid < b.uid ? -1 : 1);
      const won = t === win;
      tx.set(
        doc(db, PAIRS, sorted.map((p) => p.uid).join("__")),
        {
          uids: sorted.map((p) => p.uid),
          names: sorted.map((p) => p.name),
          avatars: sorted.map((p) => p.avatar ?? ""),
          photos: sorted.map((p) => p.photo ?? ""),
          games: increment(1),
          wins: increment(won ? 1 : 0),
          losses: increment(won ? 0 : 1),
          lambretasDadas: increment(won && lambreta ? 1 : 0),
          lambretasLevadas: increment(!won && lambreta ? 1 : 0),
          updatedAt: now,
          lastRoom: code
        },
        { merge: true }
      );
    });
  }
}
var REAL_RANK_SINCE = "18/12/2026";
var COURSE = "kozelCourse";
async function recordCourseDone(uid, p) {
  const ref = doc(db, COURSE, uid);
  const prev = await getDoc(ref).catch(() => null);
  await setDoc(
    ref,
    {
      name: p.name,
      avatar: p.avatar ?? "",
      photo: p.photo ?? "",
      times: increment(1),
      lastAt: Date.now(),
      ...prev?.exists() ? {} : { doneAt: Date.now() }
    },
    { merge: true }
  );
}
async function fetchCourseDone(max = 100) {
  const snap = await getDocs(query(collection(db, COURSE), orderBy("doneAt", "asc"), limit(max)));
  return snap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, name: x.name ?? "?", avatar: x.avatar ?? "", photo: x.photo ?? "", doneAt: x.doneAt ?? 0, times: x.times ?? 1 };
  });
}
var BOT_PLAYERS = "kozelBotPlayers";
async function recordBotGame(uid, p, won, lambreta) {
  await setDoc(
    doc(db, BOT_PLAYERS, uid),
    {
      name: p.name,
      avatar: p.avatar ?? "",
      photo: p.photo ?? "",
      games: increment(1),
      wins: increment(won ? 1 : 0),
      losses: increment(won ? 0 : 1),
      lambretasDadas: increment(won && lambreta ? 1 : 0),
      lambretasLevadas: increment(!won && lambreta ? 1 : 0),
      updatedAt: Date.now()
    },
    { merge: true }
  );
}
async function fetchRanking(kind, max = 30, mode = "online") {
  const coll = mode === "bots" ? BOT_PLAYERS : kind === "pairs" ? PAIRS : mode === "reais" ? REAL : PLAYERS;
  const field = kind === "losers" ? "losses" : kind === "games" ? "games" : "wins";
  const snap = await getDocs(query(collection(db, coll), orderBy(field, "desc"), limit(max)));
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      names: x.names ?? [x.name ?? "?"],
      avatars: x.avatars ?? [x.avatar ?? ""],
      photos: x.photos ?? [x.photo ?? ""],
      games: x.games ?? 0,
      wins: x.wins ?? 0,
      losses: x.losses ?? 0,
      lambretasDadas: x.lambretasDadas ?? 0,
      lambretasLevadas: x.lambretasLevadas ?? 0
    };
  }).filter((r) => kind === "losers" ? r.losses > 0 : kind === "games" ? r.games > 0 : r.wins > 0);
}
async function sendAction(code, uid, action) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    const room = snap.data();
    if (!room.game) throw new Error("A partida n\xE3o come\xE7ou.");
    const seat = room.game.players.findIndex((p) => p.uid === uid);
    if (seat < 0) throw new Error("Voc\xEA n\xE3o est\xE1 nesta partida.");
    if (action.type === "nextRound") {
      if (room.game.phase !== "roundEnd") return;
    }
    const game = applyAction(room.game, seat, action);
    recordGameOver(tx, room.game, game, code, !!room.botTouched);
    tx.update(roomRef(code), { game, turnStartedAt: Date.now(), [`seen.${uid}`]: Date.now() });
  });
}
async function sendTimeout(code, moveNo) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    const room = snap.data();
    const g = room.game;
    if (!g || g.phase !== "playing" || g.moveNo !== moveNo) return;
    const waited = Date.now() - room.turnStartedAt;
    const offerSeat = g.redealOffer?.length ? g.redealOffer[0] : -1;
    const whoseUid = g.players[offerSeat >= 0 ? offerSeat : g.turn].uid;
    const away = isAway(room, whoseUid);
    if (waited < (away ? 1500 : TURN_SECONDS * 1e3)) return;
    const game = offerSeat >= 0 ? applyAction(g, offerSeat, { type: "keep" }) : applyAction(g, g.turn, autoAction(g));
    const touched = !!room.botTouched || away;
    recordGameOver(tx, g, game, code, touched);
    tx.update(roomRef(code), away ? { game, turnStartedAt: Date.now(), botTouched: true } : { game, turnStartedAt: Date.now() });
  });
}
async function fillWithBots(code, uid) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    const room = snap.data();
    if (!room.playerUids.includes(uid)) throw new Error("Voc\xEA n\xE3o est\xE1 nesta mesa.");
    if (room.status !== "lobby") return;
    let players = [...room.players];
    const bots = pickBots(room.capacity - players.length, players.map((p) => p.avatar ?? ""));
    bots.forEach((b, k) => players.push({ uid: `bot_${k}_${Date.now()}`, name: b.name, avatar: b.avatar }));
    if (room.teams) players = drawSeats(players);
    tx.update(roomRef(code), {
      players,
      playerUids: players.map((p) => p.uid),
      status: "playing",
      pairsDrawn: room.teams,
      game: createGame(players, { teams: room.teams, target: room.target }),
      turnStartedAt: Date.now()
    });
  });
}
async function voteRematch(code, uid, yes) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists()) return;
    const room = snap.data();
    if (room.game?.phase !== "gameOver") return;
    if (!room.playerUids.includes(uid)) throw new Error("Voc\xEA n\xE3o est\xE1 nesta mesa.");
    const votes = { ...room.rematchVotes ?? {}, [uid]: yes ? "yes" : "no" };
    const humans = room.players.filter((p) => !isBot(p.uid));
    const me = room.players.find((p) => p.uid === uid);
    if (humans.every((p) => votes[p.uid] === "yes")) {
      const game = createGame(room.players, { teams: room.teams, target: room.target });
      tx.update(roomRef(code), { game, turnStartedAt: Date.now(), bubbles: {}, rematchVotes: {}, quit: {}, botTouched: false, notice: { text: "Revanche! Bora pro pr\xF3ximo raio \u{1F525}", at: Date.now() } });
      return;
    }
    tx.update(roomRef(code), {
      rematchVotes: votes,
      ...yes ? {} : { notice: { text: `${me?.name ?? "Algu\xE9m"} n\xE3o quer revanche`, at: Date.now() } }
    });
  });
}
async function rematch(code, uid) {
  return voteRematch(code, uid, true);
}
async function sendBubble(code, uid, text) {
  await updateDoc(roomRef(code), { [`bubbles.${uid}`]: { text, at: Date.now() }, [`seen.${uid}`]: Date.now() });
}
function watchRoom(code, cb, onError) {
  return onSnapshot(
    roomRef(code),
    (snap) => cb(snap.exists() ? snap.data() : null),
    (e) => onError?.(e)
  );
}
var ADMIN_EMAIL = "alexandre.almeida406@gmail.com";
var USERS = "kozelUsers";
async function trackUser(uid, info, opened) {
  const now = Date.now();
  await setDoc(
    doc(db, USERS, uid),
    {
      ...info,
      lastSeen: now,
      ...opened ? { opens: increment(1) } : {}
    },
    { merge: true }
  );
}
async function countGame(uid, kind) {
  await setDoc(doc(db, USERS, uid), { [kind]: increment(1), lastGameAt: Date.now() }, { merge: true });
}
function watchUsers(cb, onErr) {
  return onSnapshot(
    query(collection(db, USERS), orderBy("lastSeen", "desc"), limit(300)),
    (snap) => cb(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))),
    onErr
  );
}
function watchLiveRooms(cb, onErr) {
  return onSnapshot(
    query(collection(db, "kozelRooms"), orderBy("createdAt", "desc"), limit(40)),
    (snap) => cb(snap.docs.map((d) => d.data())),
    onErr
  );
}
async function deleteMyData(uid) {
  const colls = ["kozelUsers", "kozelBotPlayers", "kozelCourse", "kozelPlayers", "kozelRealPlayers"];
  const fail = [];
  for (const c of colls) {
    try {
      await deleteDoc(doc(db, c, uid));
    } catch {
      try {
        await deleteDoc(doc(db, c, uid));
      } catch (e) {
        if (!(c === REAL && e?.code === "permission-denied")) fail.push(c);
      }
    }
  }
  if (fail.length) throw new Error("N\xE3o consegui apagar todos os seus dados agora (sem conex\xE3o?). Nada foi perdido; tente excluir de novo.");
}
async function backfillRealRanking() {
  const msgs = [];
  const a = await backfillRealPlayers();
  if (a) msgs.push(a);
  const b = await backfillRealPairs();
  if (b) msgs.push(b);
  return msgs.length ? msgs.join(" \xB7 ") : "j\xE1 importado";
}
var REAL_TRACKING_START = Date.UTC(2026, 11, 24, 18, 25);
async function realPastGames() {
  const snap = await getDocs(collection(db, COLL));
  const out = [];
  snap.forEach((d) => {
    const r = d.data();
    const g = r.game;
    if (!g || g.phase !== "gameOver" || !g.settings?.teams || g.winnerSide === null || g.players.length !== 4) return;
    if (g.players.some((p) => isBot(p.uid)) || new Set(g.players.map((p) => p.uid)).size !== 4) return;
    if (r.botTouched || Object.values(r.quit ?? {}).some(Boolean)) return;
    if (!r.turnStartedAt || r.turnStartedAt >= REAL_TRACKING_START) return;
    out.push({ code: d.id, g, at: r.turnStartedAt });
  });
  return out;
}
async function backfillRealPairs() {
  const mark = doc(db, "config", "realPairsBackfill");
  if ((await getDoc(mark)).exists()) return "";
  const games = await realPastGames();
  const agg = /* @__PURE__ */ new Map();
  for (const { g, at } of games) {
    const lambreta = g.scores.every((v, i) => i === g.winnerSide || v === 0);
    [0, 1].forEach((t) => {
      const sorted = [g.players[t], g.players[t + 2]].sort((a2, b) => a2.uid < b.uid ? -1 : 1);
      const id = sorted.map((p) => p.uid).join("__");
      const won = t === g.winnerSide;
      const a = agg.get(id) ?? { uids: sorted.map((p) => p.uid), names: [], avatars: [], photos: [], games: 0, wins: 0, losses: 0, ld: 0, ll: 0, at: 0 };
      a.games++;
      if (won) a.wins++;
      else a.losses++;
      if (lambreta && won) a.ld++;
      if (lambreta && !won) a.ll++;
      if (at >= a.at) Object.assign(a, { at, names: sorted.map((p) => p.name), avatars: sorted.map((p) => p.avatar ?? ""), photos: sorted.map((p) => p.photo ?? "") });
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
        updatedAt: a.at
      },
      { merge: true }
    );
  }
  await setDoc(mark, { at: Date.now(), rooms: games.map((x) => x.code) });
  return `${agg.size} duplas importadas`;
}
async function backfillRealPlayers() {
  const mark = doc(db, "config", "realBackfill");
  if ((await getDoc(mark)).exists()) return "j\xE1 importado";
  const snap = await getDocs(collection(db, COLL));
  const agg = /* @__PURE__ */ new Map();
  const codes = [];
  snap.forEach((d) => {
    const r = d.data();
    const g = r.game;
    if (!g || g.phase !== "gameOver" || !g.settings?.teams || g.winnerSide === null || g.players.length !== 4) return;
    if (g.players.some((p) => isBot(p.uid)) || new Set(g.players.map((p) => p.uid)).size !== 4) return;
    if (r.botTouched || Object.values(r.quit ?? {}).some(Boolean)) return;
    codes.push(d.id);
    const lambreta = g.scores.every((v, i) => i === g.winnerSide || v === 0);
    g.players.forEach((p, seat) => {
      const won = seat % 2 === g.winnerSide;
      const a = agg.get(p.uid) ?? { name: p.name, avatar: p.avatar ?? "", photo: p.photo ?? "", games: 0, wins: 0, losses: 0, ld: 0, ll: 0, at: 0 };
      a.games++;
      if (won) a.wins++;
      else a.losses++;
      if (lambreta && won) a.ld++;
      if (lambreta && !won) a.ll++;
      const t = r.turnStartedAt ?? 0;
      if (t >= a.at) Object.assign(a, { at: t, name: p.name, avatar: p.avatar ?? "", photo: p.photo ?? "" });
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
        updatedAt: a.at
      },
      { merge: true }
    );
  }
  await setDoc(mark, { at: Date.now(), rooms: codes });
  return `${codes.length} partidas importadas`;
}
export {
  ADMIN_EMAIL,
  BOT_WAIT_SECONDS,
  engine_exports as E,
  HEARTBEAT_INTERVAL,
  LOBBY_EMPTY_MS,
  PRESENCE_CHECK_MS,
  PRESENCE_MS,
  REAL_RANK_SINCE,
  RESERVED_MS,
  TURN_SECONDS,
  backfillRealRanking,
  closeExpiredRoom,
  countGame,
  createRoom,
  deleteMyData,
  fetchCourseDone,
  fetchRanking,
  fillWithBots,
  findOrCreateMatch,
  getRoom,
  heartbeat,
  humansIn,
  isAway,
  isReserved,
  joinRoom,
  leaveOtherLobbies,
  leaveRoom,
  lobbyClosesIn,
  lobbyExpired,
  markAway,
  markInvited,
  matchKeyOf,
  mergeIntoOlder,
  presence,
  quitGame,
  recordBotGame,
  recordCourseDone,
  rematch,
  sendAction,
  sendBubble,
  sendTimeout,
  trackUser,
  voteRematch,
  watchLiveRooms,
  watchRoom,
  watchUsers
};
