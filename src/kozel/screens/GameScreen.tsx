// Mesa do Dominó de Ponta — layout e movimentos no estilo do app:
// adversários em cima, você embaixo à esquerda, mão centralizada (tocar ou arrastar),
// pedras voando até a ponta, distribuição animada, monte à esquerda, chat à direita.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, LayoutAnimation, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, UIManager, useWindowDimensions, View } from 'react-native';
import Tile from '../components/Tile';
import { Avatar, Bubble, PleadFace, Plate, TileCount } from '../components/Seat';
import { ChainTile, FlyingBack, HandTile, haptic, PopIn } from '../components/Motion';
import { playSfx, setMusicActive } from '../sound';
import { getSoundPrefs, onSoundPrefs, setSoundPrefs, SoundPrefs } from '../soundPrefs';
import { RaioBoard } from '../components/Raio';
import { useTexts } from '../texts';
import { showEndGameAd } from '../ads';
import { layoutChain, TileRect } from '../chainLayout';
import { Action, canPlay, doublesIn, fitSides, GameState, handOf, hi, isBot, lo, Placed, playableSides, Side, sideOf, Tile as TileT } from '../engine';
import { Room, TURN_SECONDS } from '../online';
import { PLEAD, STICKERS, stickersFor } from '../stickers';
import { Image } from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

interface Props {
  room: Room;
  uid: string;
  onAction: (a: Action) => Promise<void>;
  onTimeout: (moveNo: number) => void;
  onBubble: (text: string) => void;
  onRematch: () => void;
  onExit: () => void;
  nowOverride?: number; // só para prévias/testes
  handLocked?: boolean; // Curso: mão travada enquanto o professor explica
  course?: boolean; // Curso Dominó: sem relógio, nada acontece sozinho (o professor conduz)
}

// cada figurinha numa casinha do mesmo tamanho, com espaço entre elas (no computador ficavam grudadas)
const emojiCell = (H: number) => ({ width: H * 0.11, height: H * 0.11, margin: H * 0.008, alignItems: 'center' as const, justifyContent: 'center' as const });
const EMOJIS = ['👍', '😂', '😎', '😡', '😭', '🤔', '😱', '👏', '🙏', '🔥', '🎉', '❤️', '🛵', '🤭', '🤦', '🥺🙏']; // 🛵 lambretinha · 🤭 foi mal · 🤦 vacilei · 🥺🙏 desculpa aí

type Pt = { x: number; y: number };

export default function GameScreen({ room, uid, onAction, onTimeout, onBubble, onRematch, onExit, nowOverride, course = false, handLocked = false }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const texts = useTexts(); // frases e faixa da lambretinha (editáveis no Firebase)
  const g = room.game as GameState;
  const n = g.players.length;
  const me = Math.max(0, g.players.findIndex((p) => p.uid === uid));
  const deciding = g.phase === 'playing' && (g.redealOffer?.length ?? 0) > 0; // alguém com 5 dobres decidindo
  const myTurn = g.phase === 'playing' && !deciding && g.turn === me;
  const serverHand = handOf(g, me);
  // a pessoa pode arrastar as pedras dentro da mão para reorganizar (só ela vê essa ordem)
  const [handOrder, setHandOrder] = useState<TileT[]>([]);
  const myHand = useMemo(() => {
    const kept = handOrder.filter((t) => serverHand.includes(t));
    const fresh = serverHand.filter((t) => !kept.includes(t)); // pedras novas (compradas/nova mão) vão pro fim
    return [...kept, ...fresh];
  }, [serverHand.join(','), handOrder]);
  const [selected, setSelected] = useState<TileT | null>(null);
  const [dragging, setDragging] = useState<TileT | null>(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<'emoji' | 'phrase' | 'menu' | null>(null);
  const [hint, setHint] = useState<{ text: string; at: number } | null>(null);
  const [tick, setTick] = useState(Date.now());
  const now = nowOverride ?? tick;

  useEffect(() => {
    if (nowOverride) return;
    const id = setInterval(() => setTick(Date.now()), 250);
    return () => clearInterval(id);
  }, [nowOverride]);

  const phaseSeenAt = useSeenAt(`${g.phase}-${g.round}`, now);
  const moveSeenAt = useSeenAt(String(g.moveNo), now);
  const roundSeenAt = useSeenAt(String(g.dealNo ?? g.round), now);
  const freshMove = now - moveSeenAt < 1000;
  const freshRound = now - roundSeenAt < 2400;

  // ---------- geometria (frações medidas nas gravações do app) ----------
  const T = { x: W * 0.085, y: H * 0.145, w: W * 0.83, h: H * 0.67 };
  const felt = { x: T.x + W * 0.032, y: T.y + H * 0.055, w: T.w - W * 0.064, h: T.h - H * 0.11 };
  const avatarSize = H * 0.15;
  // pedras da mão ~20% maiores (a galera achava pequeno): sobem um pouco e ocupam mais largura
  const handHalf = Math.min(H * 0.121, (W * 0.62) / Math.max(7, myHand.length) / 1.12);
  const slotW = handHalf + 2 + W * 0.01;
  const handTop = H * 0.75;
  // vez gira no sentido ANTI-horário na tela: depois de você joga quem está à direita (só muda a
  // posição de cada um na tela; a ordem das jogadas no servidor é a mesma para todas as versões)
  const topSeats: number[] = n === 2 ? [(me + 1) % n] : Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n).reverse();
  const topX = (i: number) => (n === 2 ? 0.405 : [0.125, 0.405, 0.685][i]) * W;
  const seatCenter = (seat: number): Pt => {
    if (seat === me) return { x: W * 0.145, y: H * 0.67 + avatarSize / 2 };
    const i = topSeats.indexOf(seat);
    return { x: topX(i), y: H * 0.035 + avatarSize / 2 };
  };
  const boneyardPt: Pt = { x: W * 0.1075, y: H * 0.4675 };
  const tableCenter: Pt = { x: felt.x + felt.w / 2, y: felt.y + felt.h / 2 };
  const handSlot = (i: number, count: number): Pt => ({ x: W / 2 - (count * slotW) / 2 + i * slotW + slotW / 2, y: handTop + handHalf });

  // tamanho das pedras da mesa: só diminui quando a fila não cabe; na mesma mão nunca volta a crescer (evita "dança" das pedras)
  const sizeMem = useRef<{ key: string; size: number } | null>(null);
  const L = useMemo(() => {
    const key = `${g.dealNo ?? g.round}-${felt.w | 0}x${felt.h | 0}`;
    const fit = layoutChain(g.chain, g.leftCount, felt.w, felt.h); // maior tamanho que cabe agora
    const prev = sizeMem.current?.key === key ? sizeMem.current.size : null;
    const size = prev !== null ? Math.min(prev, fit.size) : fit.size; // nunca volta a crescer na mesma mão
    sizeMem.current = { key, size };
    const L2 = layoutChain(g.chain, g.leftCount, felt.w, felt.h, size);
    return L2.rects.length === g.chain.length ? L2 : fit;
  }, [g.chain, g.leftCount, felt.w, felt.h]);
  const ends = g.chain.length ? [g.chain[0].a, g.chain[g.chain.length - 1].b] : null;
  const rectScreen = (r: TileRect): Pt => ({ x: tableCenter.x + r.x + r.w / 2, y: tableCenter.y + r.y + r.h / 2 });

  // de onde saiu a última pedra jogada (para o voo até a ponta)
  const lastHandPos = useRef<Record<number, Pt>>({});
  const dropPos = useRef<Pt | null>(null);
  myHand.forEach((t, i) => (lastHandPos.current[t] = handSlot(i, myHand.length)));

  // a mão se reorganiza suavemente quando uma pedra sai/entra
  const prevCount = useRef(myHand.length);
  if (prevCount.current !== myHand.length) {
    LayoutAnimation.configureNext(LayoutAnimation.create(400, 'easeInEaseOut', 'opacity'));
    prevCount.current = myHand.length;
  }

  // vibração quando a partida acaba a seu favor
  useEffect(() => {
    if (g.phase !== 'playing' && g.lastResult?.winnerSide === sideOf(g, me)) haptic('success');
  }, [g.phase]);

  // ---------- sons ----------
  const [som, setSom] = useState<SoundPrefs>(getSoundPrefs());
  useEffect(() => onSoundPrefs(setSom), []);
  // música do clube enquanto a partida está na tela (se o jogador ligou)
  useEffect(() => {
    if (course) return;
    setMusicActive(true);
    return () => setMusicActive(false);
  }, [course]);
  // pedra batendo na mesa, comprar, embaralhar e fim da partida
  const somVisto = useRef({ moveNo: g.moveNo, dealNo: g.dealNo ?? g.round });
  const somIniciado = useRef(false);
  const ultimoPassou = useRef(0);
  const [somAberto, setSomAberto] = useState(false);
  useEffect(() => {
    if (!somAberto) return;
    const id = setTimeout(() => setSomAberto(false), 5000); // fecha sozinho
    return () => clearTimeout(id);
  }, [somAberto, som]);
  const somTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const prev = somVisto.current;
    somVisto.current = { moveNo: g.moveNo, dealNo: g.dealNo ?? g.round };
    const abriuAgora = prev.moveNo === g.moveNo && !somIniciado.current;
    somIniciado.current = true;
    const later = (ms: number, f: () => void) => somTimers.current.push(setTimeout(f, ms));
    if (abriuAgora) {
      // abriu a tela agora (começo da partida): embaralha e, se já saiu a pedra de saída, toca quando ela chega
      if (g.phase === 'playing' && g.chain.length <= 1 && !course) {
        playSfx('embaralhar');
        if (g.chain.length === 1) later(SAIDA_DELAY + 560, () => playSfx('pedra1'));
      }
      return;
    }
    if (prev.moveNo === g.moveNo) return;
    const novaMao = (g.dealNo ?? g.round) !== prev.dealNo && g.phase === 'playing';
    if (novaMao) playSfx('embaralhar');
    const a = g.lastAction;
    if (a?.type === 'play') {
      const fim = g.phase !== 'playing';
      // toca quando a pedra encosta na mesa (o voo leva ~0,6 s; a de saída espera a distribuição)
      const espera = g.chain.length === 1 && (novaMao || now - roundSeenAt < 2400) ? SAIDA_DELAY : 0;
      later(espera + 560, () => playSfx(fim ? 'batida' : (['pedra1', 'pedra2', 'pedra3'] as const)[g.moveNo % 3]));
      if (fim && g.lastResult) {
        const ganhei = g.lastResult.winnerSide === sideOf(g, me);
        if (g.lastResult.winnerSide !== null) later(1300, () => playSfx(ganhei ? 'vitoria' : 'derrota'));
      }
    } else if (a?.type === 'draw') playSfx('comprar');
    else if (OLE_LIGADO && a?.type === 'pass' && Date.now() - ultimoPassou.current > 1500) {
      // alguém passou a vez: "Olê!" (não repete em cima se vários passam seguidos)
      ultimoPassou.current = Date.now();
      playSfx('passou');
    }
  }, [g.moveNo]);
  useEffect(() => () => somTimers.current.forEach(clearTimeout), []); // saiu da partida: nada de som atrasado

  // ---------- jogadas ----------
  // jogada presa (internet lenta / app voltando do fundo): solta a mão em 7 s para tentar de novo,
  // em vez de ficar recusando todas as pedras
  async function act(a: Action) {
    if (busy) return false;
    setBusy(true);
    let slow = false;
    const timer = setTimeout(() => {
      slow = true;
      setBusy(false);
      setHint({ text: 'Internet lenta… tente jogar de novo', at: Date.now() });
    }, 7000);
    try {
      await onAction(a);
      setSelected(null);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      if (!slow) setBusy(false);
    }
  }

  function tapTile(t: TileT) {
    if (!myTurn) return;
    const sides = playableSides(g, t);
    if (!sides.length) {
      if (fitSides(g, t).length) setHint({ text: 'Não vale fechar! Tem que abrir o jogo', at: Date.now() });
      return;
    }
    if (sides.length === 1 && fitSides(g, t).length > 1 && !(ends && ends[0] === ends[1])) {
      // a outra ponta fecharia o jogo: deixa escolher só a que abre, com o aviso
      setHint({ text: 'Não vale fechar! Tem que abrir o jogo', at: Date.now() });
      setSelected(selected === t ? null : t);
      return;
    }
    if (sides.length === 1 || (ends && ends[0] === ends[1])) {
      dropPos.current = null;
      act({ type: 'play', tile: t, side: sides[sides.length - 1] });
    } else setSelected(selected === t ? null : t);
  }

  // pontas onde a pedra escolhida/arrastada pode entrar
  const focusTile = dragging ?? selected;
  const ghosts = useMemo(() => {
    if (focusTile === null || !ends) return [];
    const allowed = playableSides(g, focusTile);
    return fitSides(g, focusTile)
      .map((side) => {
        const end = side === 'left' ? ends[0] : ends[1];
        const other = lo(focusTile) === end ? hi(focusTile) : lo(focusTile);
        const chain: Placed[] = side === 'left' ? [{ a: other, b: end }, ...g.chain] : [...g.chain, { a: end, b: other }];
        const lc = side === 'left' ? g.leftCount + 1 : g.leftCount;
        const idx = side === 'left' ? 0 : chain.length - 1;
        const r = layoutChain(chain, lc, felt.w, felt.h, L.size).rects.find((q) => q.index === idx);
        return r ? { side, r, forbidden: !allowed.includes(side) } : null;
      })
      .filter(Boolean) as { side: Side; r: TileRect; forbidden: boolean }[];
  }, [focusTile, g.moveNo, felt.w, felt.h]);

  function dropTile(t: TileT, x: number, y: number): boolean | 'reorder' {
    if (y > handTop - H * 0.02) {
      // soltou na própria mão: muda a pedra de lugar
      const from = myHand.indexOf(t);
      const left = W / 2 - (myHand.length * slotW) / 2;
      const to = Math.max(0, Math.min(myHand.length - 1, Math.floor((x - left) / slotW)));
      if (from < 0 || to === from) return false;
      const next = myHand.filter((q) => q !== t);
      next.splice(to, 0, t);
      setHandOrder(next);
      return 'reorder';
    }
    if (!myTurn || !canPlay(g, me)) return false;
    const fits = fitSides(g, t);
    const sides = playableSides(g, t);
    if (!fits.length) return false;
    let side: Side = sides[0] ?? fits[0];
    if (g.chain.length && ghosts.length > 1) {
      // a ponta mais perto de onde soltou
      const d = ghosts.map((gh) => {
        const c = rectScreen(gh.r);
        return { side: gh.side, d: Math.hypot(c.x - x, c.y - y) };
      });
      side = d.sort((p, q) => p.d - q.d)[0].side;
    }
    if (!sides.includes(side)) {
      setHint({ text: 'Não vale fechar! Tem que abrir o jogo', at: Date.now() });
      return false; // a pedra volta para a mão
    }
    dropPos.current = { x, y };
    act({ type: 'play', tile: t, side });
    return true;
  }

  // sem pedra e sem monte → passa sozinho ("PASSOU")
  const mustPass = myTurn && !canPlay(g, me) && g.boneyard.length === 0;
  const mustDraw = myTurn && !canPlay(g, me) && g.boneyard.length > 0;
  useEffect(() => {
    if (!mustPass || nowOverride || course) return;
    const id = setTimeout(() => act({ type: 'pass' }), 1400);
    return () => clearTimeout(id);
  }, [mustPass, g.moveNo]);

  // tempo esgotado → joga pelo ausente
  // (tenta de novo a cada 4 s se a jogada não andou — ex.: falha de rede ou relógio do celular diferente)
  const fired = useRef({ moveNo: -1, at: 0 });
  const elapsed = (now - room.turnStartedAt) / 1000;
  const remaining = course ? TURN_SECONDS : Math.max(0, TURN_SECONDS - elapsed);
  useEffect(() => {
    if (g.phase !== 'playing' || elapsed <= TURN_SECONDS + 1.5 || nowOverride || course) return;
    if (fired.current.moveNo === g.moveNo && Date.now() - fired.current.at < 4000) return;
    fired.current = { moveNo: g.moveNo, at: Date.now() };
    onTimeout(g.moveNo);
  }, [now]);

  // fim de partida: revela (3,5 s) → cartões → próxima partida sozinha
  const sincePhase = (now - phaseSeenAt) / 1000;
  const reveal = g.phase !== 'playing' && (course || sincePhase < 4.5); // no curso as pedras ficam à mostra pra explicar a contagem
  const cards = g.phase !== 'playing' && !course && sincePhase >= 4.5;
  const nextFired = useRef(-1);
  useEffect(() => {
    if (g.phase === 'roundEnd' && sincePhase > 9 && nextFired.current !== g.round && !nowOverride && !course) {
      nextFired.current = g.round;
      act({ type: 'nextRound' });
    }
  }, [now]);
  const showRoundBanner = g.phase === 'playing' && g.round > 1 && sincePhase < 2.6;

  // ---------- balões ----------
  function bubbleFor(seat: number): React.ReactNode {
    const la = g.lastAction;
    if (la && la.type === 'pass' && la.seat === seat && now - moveSeenAt < 2200) return <Bubble kind="pass" text="" />;
    const b = room.bubbles?.[g.players[seat].uid];
    if (b && now - b.at < 3500) return <Bubble kind={EMOJIS.includes(b.text) || !!STICKERS[b.text] ? 'emoji' : 'phrase'} text={b.text} />;
    return null;
  }

  const teamOf = (seat: number): 'A' | 'B' | null => (g.settings.teams ? (seat % 2 === me % 2 ? 'A' : 'B') : null);
  const scoreOf = (seat: number) => g.scores[sideOf(g, seat)];
  const la = g.lastAction;
  const res = g.lastResult;

  // voo da última pedra jogada
  function flyFrom(code: number, r: TileRect) {
    if (!freshMove || !la || la.type !== 'play' || la.tile !== code) return null; // inclui a pedra de saída (1ª da rodada)
    const target = rectScreen(r);
    const src = la.seat === me ? dropPos.current ?? lastHandPos.current[code] ?? handSlot(0, 1) : seatCenter(la.seat);
    // pedra de saída jogada junto com a distribuição: voa depois que as pedras chegam nas mãos
    const delay = g.chain.length === 1 && freshRound ? Math.max(0, SAIDA_DELAY - (now - roundSeenAt)) : 0;
    return { dx: src.x - target.x, dy: src.y - target.y, vertical: true, delay };
  }

  // texto do resultado da partida
  const resultText = (() => {
    if (!res) return '';
    if (res.winnerSide === null) return res.reason === 'fish' ? 'Fechou com somas iguais — partida empatada' : 'Partida empatada';
    const who = g.settings.teams ? (res.winnerSide === sideOf(g, me) ? 'Sua dupla' : 'Dupla adversária') : res.winnerSeat === me ? 'Você' : g.players[res.winnerSeat!].name;
    if (res.reason === 'domino') return `${res.winnerSeat === me ? 'Você bateu' : g.players[res.winnerSeat!].name + ' bateu'}! ${g.settings.teams ? who + ' ganhou a partida' : ''}`.trim();
    // fechou: mostra a soma de cada lado
    const totals = g.scores.map(() => 0);
    res.pips.forEach((p, i) => (totals[sideOf(g, i)] += p));
    const mine = sideOf(g, me);
    const placar = g.settings.teams ? `${totals[mine]} × ${totals[1 - mine]}` : totals.join(' × ');
    return `Fechou! Pontos ${placar} — ${who} ganhou (menor soma)`;
  })();

  // placar em raio: sua dupla (ou você) primeiro, com os apelidos
  const sideOrder: number[] = g.settings.teams
    ? [sideOf(g, me), 1 - sideOf(g, me)]
    : Array.from({ length: n }, (_, i) => (me + i) % n);
  const raioSides = sideOrder.map((side) => ({
    label: g.settings.teams ? `${g.players[side].name} e ${g.players[side + 2].name}` : g.players[side].name,
    wins: g.scores[side],
    mine: side === sideOf(g, me),
  }));
  const raioLastWinner = res && res.winnerSide !== null ? sideOrder.indexOf(res.winnerSide) : null;

  // LAMBRETINHA: o jogo acabou e o(s) perdedor(es) não fizeram nenhum ponto (4 a 0)
  const lambreta = g.phase === 'gameOver' && g.winnerSide !== null && g.scores.every((v, i) => i === g.winnerSide || v === 0);
  // LAMBRETINHA: "Olê!" na voz do Alexandre, depois da batida e da vitória/derrota
  const oleTocou = useRef<string | null>(null);
  useEffect(() => {
    const chave = `${g.dealNo ?? g.round}-${g.moveNo}`;
    if (!lambreta || oleTocou.current === chave) return;
    oleTocou.current = chave;
    const id = setTimeout(() => playSfx('passou'), 2600);
    return () => clearTimeout(id);
  }, [lambreta]);
  const lambretaVitimas = !lambreta
    ? ''
    : g.settings.teams
      ? (() => {
          const lose = 1 - g.winnerSide!;
          const names = [lose, lose + 2].map((i) => (i === me ? 'Você' : g.players[i].name));
          return `${names.join(' e ')} ${names.includes('Você') ? 'levaram' : 'levaram'}`;
        })()
      : g.players
          .map((p, i) => (i === g.winnerSide ? null : i === me ? 'Você' : p.name))
          .filter(Boolean)
          .join(', ') + (n > 2 ? ' levaram' : g.winnerSide === me ? ' levou' : ' levou');


  return (
    <View style={styles.root}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#04212c' }]} />
      <View style={[styles.vignette, { width: W * 1.2, height: H * 1.4, left: -W * 0.1, top: -H * 0.2, borderRadius: W }]} />

      {/* mesa */}
      <View style={[styles.wood, { left: T.x, top: T.y, width: T.w, height: T.h, borderRadius: T.h / 2 }]}>
        <View style={[styles.woodInner, { borderRadius: T.h / 2 }]} />
      </View>
      <View style={[styles.felt, { left: felt.x, top: felt.y, width: felt.w, height: felt.h, borderRadius: felt.h / 2 }]}>
        <View style={[styles.feltLight, { borderRadius: felt.h / 2 }]} />
      </View>

      {/* corrente (coordenadas de tela, para as pedras poderem voar por cima de tudo) */}
      {g.phase === 'playing' &&
        L.rects.map((r) => {
          const p = g.chain[r.index];
          const code = Math.min(p.a, p.b) * 10 + Math.max(p.a, p.b);
          return (
            <ChainTile
              key={`${g.dealNo ?? g.round}-${code}`}
              a={r.a}
              b={r.b}
              size={L.size}
              horizontal={r.horizontal}
              left={tableCenter.x + r.x}
              top={tableCenter.y + r.y}
              from={flyFrom(code, r)}
            />
          );
        })}
      {g.phase === 'playing' &&
        ghosts.map(({ side, r, forbidden }) => (
          <View key={side} style={{ position: 'absolute', left: tableCenter.x + r.x, top: tableCenter.y + r.y, zIndex: 20 }}>
            <Tile
              a={0}
              b={0}
              size={L.size}
              horizontal={r.horizontal}
              ghost
              ghostColor={forbidden ? 'red' : 'yellow'}
              onPress={() => (forbidden ? setHint({ text: 'Não vale fechar! Tem que abrir o jogo', at: Date.now() }) : act({ type: 'play', tile: focusTile!, side }))}
            />
          </View>
        ))}

      {/* monte */}
      <Pressable
        disabled={!mustDraw}
        onPress={() => act({ type: 'draw' })}
        style={[styles.boneyard, { left: W * 0.085, top: H * 0.4, width: W * 0.045, height: H * 0.135 }, mustDraw && styles.boneyardOn]}
      >
        <View style={{ flexDirection: 'row' }}>
          <View style={[styles.byTile, { transform: [{ rotate: '-8deg' }] }]} />
          <View style={[styles.byTile, { marginLeft: -4, transform: [{ rotate: '8deg' }] }]} />
        </View>
        <Text style={styles.byCount}>{g.boneyard.length}</Text>
      </Pressable>

      {/* som da mesa: um botão só; ao tocar abre Música e Sons (pedras, Olê...) */}
      <View style={{ position: 'absolute', left: W * 0.862, top: H * 0.305, zIndex: 40 }}>
        <Pressable
          onPress={() => setSomAberto(!somAberto)}
          style={[styles.chatBtn, !som.musica && !som.efeitos && styles.somOffBtn, { width: W * 0.057, height: H * 0.08 }]}
        >
          <Text style={{ fontSize: H * 0.042 }}>{som.musica || som.efeitos ? '🔊' : '🔇'}</Text>
        </Pressable>
        {somAberto && (
          <View style={[styles.somPop, { right: W * 0.057 + 8, top: -H * 0.02 }]}>
            {[
              { k: 'musica' as const, label: '🎵 Música', on: som.musica },
              { k: 'efeitos' as const, label: '🔔 Sons', on: som.efeitos },
            ].map((b) => (
              <Pressable key={b.k} onPress={() => setSoundPrefs({ [b.k]: !b.on })} style={[styles.somItem, b.on && styles.somOn]}>
                <Text style={styles.somTxt} numberOfLines={1}>{b.label}</Text>
                <Text style={[styles.somSub, { marginTop: 0, marginLeft: 8 }]}>{b.on ? 'ligado' : 'desligado'}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* chat */}
      <View style={{ position: 'absolute', left: W * 0.862, top: H * 0.395 }}>
        {[
          { k: 'emoji', icon: '🙂' },
          { k: 'phrase', icon: '💬' },
        ].map((b) => (
          <Pressable
            key={b.k}
            onPress={() => setPanel(panel === b.k ? null : (b.k as 'emoji' | 'phrase'))}
            style={[styles.chatBtn, { width: W * 0.057, height: H * 0.08, marginBottom: H * 0.01 }]}
          >
            <Text style={{ fontSize: H * 0.042 }}>{b.icon}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => setPanel('menu')} hitSlop={12} style={[styles.gear, { left: W * 0.885, top: H * 0.045 }]}>
        <Text style={{ fontSize: H * 0.05, color: '#fff' }}>⚙︎</Text>
      </Pressable>

      {/* adversários */}
      {topSeats.map((seat, i) => {
        const p = g.players[seat];
        const turn = g.phase === 'playing' && g.turn === seat;
        return (
          <View key={seat} style={{ position: 'absolute', left: topX(i) - avatarSize / 2, top: H * 0.035, zIndex: 10 }}>
            <View style={{ position: 'absolute', left: avatarSize * 0.72, top: 0 }}>
              <Plate team={teamOf(seat)} name={p.name} score={scoreOf(seat)} target={g.settings.target} width={W * 0.16} />
            </View>
            <Avatar name={p.name} avatar={p.avatar} photo={p.photo} size={avatarSize} progress={turn && !course ? remaining / TURN_SECONDS : turn ? 1 : null} seconds={turn && !course ? Math.ceil(remaining) : null} />
            <View style={{ position: 'absolute', left: avatarSize * 0.78, top: avatarSize * 0.62 }}>
              <TileCount count={handOf(g, seat).length} size={avatarSize * 0.42} />
            </View>
          </View>
        );
      })}

      {/* balões de emoji/frase numa camada própria, acima das pedras da mesa e da mão */}
      {topSeats.map((seat, i) => (
        <View key={'b' + seat} pointerEvents="none" style={{ position: 'absolute', left: topX(i) - avatarSize / 2 + avatarSize * 0.6, top: H * 0.035 + avatarSize * 1.12, zIndex: 62 }}>
          {bubbleFor(seat)}
        </View>
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', left: W * 0.145 - avatarSize / 2 + avatarSize * 0.7, top: H * 0.67 - avatarSize * 0.55, zIndex: 62 }}>
        {bubbleFor(me)}
      </View>

      {/* você */}
      <View style={{ position: 'absolute', left: W * 0.145 - avatarSize / 2, top: H * 0.67, zIndex: 10 }}>
        <Avatar name={g.players[me].name} avatar={g.players[me].avatar} photo={g.players[me].photo} size={avatarSize} progress={myTurn && !course ? remaining / TURN_SECONDS : myTurn ? 1 : null} seconds={myTurn && !course ? Math.ceil(remaining) : null} />
      </View>
      <View style={{ position: 'absolute', left: W * 0.087, top: H * 0.835, zIndex: 10 }}>
        <Plate team={teamOf(me)} name="Você" score={scoreOf(me)} target={g.settings.target} width={W * 0.115} me />
      </View>

      {/* mão */}
      {g.phase === 'playing' && (
        <View style={[styles.hand, { top: handTop, left: 0, right: 0 }]} pointerEvents="box-none">
          {myHand.map((t, i) => {
            const ok = myTurn && playableSides(g, t).length > 0;
            const slot = handSlot(i, myHand.length);
            let enter: { dx: number; dy: number; delay: number } | null = null;
            if (freshRound && g.lastAction?.type !== 'draw') enter = { dx: tableCenter.x - slot.x, dy: tableCenter.y - slot.y, delay: 400 + i * 150 };
            else if (freshMove && la?.type === 'draw' && la.seat === me && la.tile === t) enter = { dx: boneyardPt.x - slot.x, dy: boneyardPt.y - slot.y, delay: 0 };
            return (
              <View key={`${g.dealNo ?? g.round}-${t}`} style={{ marginHorizontal: W * 0.005 }}>
                <HandTile
                  a={lo(t)}
                  b={hi(t)}
                  size={handHalf}
                  slotX={slot.x}
                  locked={handLocked}
                  bright={ok}
                  selected={selected === t}
                  enter={enter}
                  onTap={() => tapTile(t)}
                  onDragStart={() => {
                    setSelected(null);
                    setDragging(t);
                  }}
                  onDragEnd={() => setDragging(null)}
                  onDrop={(x, y) => dropTile(t, x, y)}
                />
              </View>
            );
          })}
        </View>
      )}

      {/* distribuição: pedras viradas voando do centro até os adversários */}
      {g.phase === 'playing' &&
        freshRound &&
        topSeats.map((seat, i) =>
          Array.from({ length: 7 }).map((_, k) => (
            <FlyingBack key={`deal-${g.dealNo ?? g.round}-${seat}-${k}`} from={tableCenter} to={seatCenter(seat)} size={H * 0.035} delay={400 + k * 150 + i * 40} />
          )),
        )}
      {/* compra do adversário: pedra virada sai do monte até o avatar */}
      {freshMove && la?.type === 'draw' && la.seat !== me && (
        <FlyingBack key={`draw-${g.moveNo}`} from={boneyardPt} to={seatCenter(la.seat)} size={H * 0.035} delay={0} />
      )}

      {/* duplas sorteadas (1ª partida de mesa online cheia) */}
      {room.pairsDrawn && g.settings.teams && g.round === 1 && g.scores.every((v) => v === 0) && now - roundSeenAt < 4000 && (
        <View style={{ position: 'absolute', top: H * 0.27, left: 0, right: 0, alignItems: 'center', zIndex: 66 }} pointerEvents="none">
          <PopIn>
            <View style={styles.noticeBox}>
              <Text style={[styles.noticeTxt, { fontSize: 13, opacity: 0.85 }]}>🎲 Duplas sorteadas</Text>
              <Text style={styles.noticeTxt}>
                {[0, 2].map((i) => (i === me ? 'Você' : g.players[i].name)).join(' e ')} × {[1, 3].map((i) => (i === me ? 'Você' : g.players[i].name)).join(' e ')}
              </Text>
            </View>
          </PopIn>
        </View>
      )}

      {/* 5 dobres: pergunta para quem tirou */}
      {deciding && g.redealOffer.includes(me) && !freshRound && (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', zIndex: 75, backgroundColor: 'rgba(0,0,0,0.35)' }]}>
          <PopIn>
            <View style={styles.redealBox}>
              <Text style={styles.redealTitle}>Você tirou {doublesIn(myHand)} dobres!</Text>
              <Text style={styles.redealTxt}>Pode voltar a mão: as pedras são embaralhadas de novo e a mesa fica sabendo o motivo.</Text>
              <View style={{ flexDirection: 'row', marginTop: 12 }}>
                <Pressable style={[styles.bigBtn, { backgroundColor: '#2f8fe6', borderBottomColor: '#1a5fa6', marginRight: 10 }]} onPress={() => act({ type: 'redeal' })}>
                  <Text style={styles.bigBtnTxt}>VOLTAR A MÃO</Text>
                </Pressable>
                <Pressable style={styles.bigBtn} onPress={() => act({ type: 'keep' })}>
                  <Text style={styles.bigBtnTxt}>JOGAR ASSIM</Text>
                </Pressable>
              </View>
              <Text style={[styles.redealTxt, { marginTop: 8, opacity: 0.8 }]}>{Math.ceil(remaining)} s para decidir</Text>
            </View>
          </PopIn>
        </View>
      )}
      {deciding && !g.redealOffer.includes(me) && !freshRound && (
        <View style={{ position: 'absolute', top: H * 0.43, left: 0, right: 0, alignItems: 'center', zIndex: 60 }} pointerEvents="none">
          <View style={styles.roundBanner}>
            <Text style={styles.roundTxt}>Aguardando jogadores…</Text>
          </View>
        </View>
      )}
      {/* aviso para a mesa: alguém voltou a mão por causa dos 5 dobres */}
      {g.phase === 'playing' && g.redealNotice && g.redealNotice.dealNo === g.dealNo && now - roundSeenAt < 4500 && (
        <View style={{ position: 'absolute', top: H * 0.3, left: 0, right: 0, alignItems: 'center', zIndex: 65 }} pointerEvents="none">
          <PopIn>
            <View style={styles.noticeBox}>
              <Text style={styles.noticeTxt}>
                🔄 {g.redealNotice.seat === me ? 'Você' : g.players[g.redealNotice.seat].name} tirou {g.redealNotice.doubles} dobres e pediu para voltar a mão
              </Text>
              <Text style={[styles.noticeTxt, { fontSize: 13, fontWeight: '700', opacity: 0.85 }]}>As pedras foram embaralhadas de novo</Text>
            </View>
          </PopIn>
        </View>
      )}

      {hint && now - hint.at < 3000 && g.phase === 'playing' && (
        <View style={{ position: 'absolute', top: H * 0.42, left: 0, right: 0, alignItems: 'center', zIndex: 60 }} pointerEvents="none">
          <PopIn key={hint.at}>
            <View style={styles.hint}>
              <Text style={styles.hintTxt}>🚫 {hint.text}</Text>
            </View>
          </PopIn>
        </View>
      )}

      {/* fim de partida (1ª etapa): pedras reveladas + resultado */}
      {reveal && res && (
        <>
          {[...topSeats.map((seat, i) => ({ seat, x: topX(i) + avatarSize * 0.9, y: H * 0.22 })), { seat: me, x: W * 0.5, y: H * 0.585 }].map(({ seat, x, y }) => {
            const hand = res.hands[String(seat)] ?? [];
            const won = res.winnerSide !== null && sideOf(g, seat) === res.winnerSide;
            // pedras que sobraram, bem visíveis (sem encostar nas do vizinho quando tem muitas)
            const tSize = Math.max(H * 0.045, Math.min(H * 0.08, (seat === me ? W * 0.6 : W * 0.26) / Math.max(1, hand.length) - 4));
            return (
              <View key={seat} style={{ position: 'absolute', left: x - Math.max(1, hand.length) * (tSize + 4) / 2 - 20, top: y, alignItems: 'center', minWidth: 80 }}>
                <View style={{ flexDirection: 'row' }}>
                  {hand.map((t, k) => (
                    <PopIn key={t} delay={k * 120}>
                      <View style={{ marginHorizontal: 2 }}>
                        <Tile a={lo(t)} b={hi(t)} size={tSize} />
                      </View>
                    </PopIn>
                  ))}
                </View>
                <View style={[styles.ptsPill, won && { backgroundColor: 'rgba(60,140,40,0.85)' }]}>
                  <Text style={styles.ptsTxt}>{res.winnerSeat === seat && res.reason === 'domino' ? 'Bateu!' : `${res.pips[seat]} ${res.pips[seat] === 1 ? 'ponto' : 'pontos'}`}</Text>
                </View>
              </View>
            );
          })}
          <View style={{ position: 'absolute', top: H * 0.47, left: 0, right: 0, alignItems: 'center', zIndex: 60 }}>
            <PopIn delay={300}>
              <View style={styles.resultBanner}>
                <Text style={styles.resultTxt}>{resultText}</Text>
              </View>
            </PopIn>
          </View>
        </>
      )}

      {showRoundBanner && (
        <View style={{ position: 'absolute', top: H * 0.43, left: 0, right: 0, alignItems: 'center', zIndex: 60 }}>
          <PopIn>
            <View style={styles.roundBanner}>
              <Text style={styles.roundTxt}>
                Partida {g.round} · sai {g.roundStarter === me ? 'você' : g.players[g.roundStarter].name}
              </Text>
            </View>
          </PopIn>
        </View>
      )}

      {/* cartões de placar / fim de jogo */}
      {cards && (
        <View style={[StyleSheet.absoluteFill, styles.cardsBg]}>
          {/* rola se não couber (celular baixinho na horizontal): nada fica para fora da tela */}
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: H * 0.02 }} showsVerticalScrollIndicator={false}>
          {lambreta && (
            <PopIn>
              <View style={[styles.lambreta, { paddingVertical: H * 0.012, marginBottom: H * 0.015, maxWidth: W * 0.9 }]}>
                <Text style={[styles.lambretaTxt, { fontSize: Math.min(30, H * 0.07) }]} numberOfLines={1} adjustsFontSizeToFit>
                  {texts.lambretinha}
                </Text>
                <Text style={[styles.lambretaSub, { fontSize: Math.min(15, H * 0.036) }]}>
                  {lambretaVitimas} de {g.settings.target} a 0
                </Text>
              </View>
            </PopIn>
          )}
          {g.phase === 'gameOver' && (
            <PopIn>
              <Text style={[styles.gameOver, { fontSize: Math.min(26, H * 0.06), marginBottom: H * 0.02 }]}>
                {g.winnerSide === sideOf(g, me) ? '🏆 VITÓRIA!' : 'Não foi dessa vez…'}{' '}
                <Text style={{ fontSize: Math.min(18, H * 0.042), color: '#fff' }}>
                  {g.settings.teams ? (g.winnerSide === sideOf(g, me) ? 'Sua dupla fechou o raio' : 'A dupla adversária fechou o raio') : `${g.winnerSide === me ? 'Você' : g.players[g.winnerSide!].name} fechou o raio`}
                </Text>
              </Text>
            </PopIn>
          )}
          <View style={{ alignItems: 'center' }}>
            <PopIn>
              <RaioBoard sides={raioSides} size={H * (lambreta ? 0.22 : 0.27)} lastWinner={raioLastWinner} />
            </PopIn>
          </View>
          {g.phase === 'roundEnd' ? (
            <View style={{ alignItems: 'center', marginTop: H * 0.04 }}>
              <Text style={styles.waitTxt}>Próxima partida…</Text>
              <ActivityIndicator color="#ddd" style={{ marginTop: 6 }} />
            </View>
          ) : (
            <View style={{ alignItems: 'center', marginTop: H * 0.025 }}>
              {/* votação da revanche: todos os jogadores de verdade precisam aceitar */}
              <View style={styles.votes}>
                {g.players.map((p) => {
                  const bot = isBot(p.uid);
                  const v = bot ? 'yes' : room.rematchVotes?.[p.uid];
                  return (
                    <Text key={p.uid} style={[styles.voteTxt, v === 'no' && { color: '#ff8a7a' }, v === 'yes' && { color: '#8ff59a' }]}>
                      {v === 'yes' ? '✅' : v === 'no' ? '❌' : '⏳'} {p.uid === g.players[me].uid ? 'Você' : p.name}
                    </Text>
                  );
                })}
              </View>
              {(() => {
                const myVote = room.rematchVotes?.[g.players[me].uid];
                const someoneNo = g.players.some((p) => !isBot(p.uid) && room.rematchVotes?.[p.uid] === 'no');
                return (
                  <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 10 }}>
                    {!someoneNo && (
                      <Pressable
                        disabled={myVote === 'yes'}
                        style={[styles.bigBtn, { marginRight: 12 }, myVote === 'yes' && { opacity: 0.6 }]}
                        onPress={() => showEndGameAd(onRematch)}
                      >
                        <Text style={styles.bigBtnTxt}>{myVote === 'yes' ? 'ESPERANDO OS OUTROS…' : 'REVANCHE'}</Text>
                      </Pressable>
                    )}
                    <Pressable style={[styles.bigBtn, { backgroundColor: '#5a5560', borderBottomColor: '#3a3540' }]} onPress={() => showEndGameAd(onExit)}>
                      <Text style={styles.bigBtnTxt}>SAIR</Text>
                    </Pressable>
                  </View>
                );
              })()}
            </View>
          )}
          </ScrollView>
        </View>
      )}

      {/* painéis */}
      {panel === 'emoji' && (
        <View style={[styles.panel, { right: W * 0.15, top: H * 0.16, width: H * 0.11 * 4 + H * 0.008 * 8 + 20 }]}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
            {EMOJIS.map((e) => (
              <Pressable key={e} onPress={() => (onBubble(e), setPanel(null))} style={emojiCell(H)}>
                {e === PLEAD ? <PleadFace size={H * 0.07} /> : <Text style={{ fontSize: H * 0.07 }}>{e}</Text>}
              </Pressable>
            ))}
            {stickersFor(uid).map((k) => (
              <Pressable key={k} onPress={() => (onBubble(k), setPanel(null))} style={emojiCell(H)}>
                <Image source={STICKERS[k]} style={{ width: H * 0.08, height: H * 0.072 }} resizeMode="contain" />
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {panel === 'phrase' && (
        <View style={[styles.panel, { right: W * 0.15, top: H * 0.08, width: W * 0.34, height: H * 0.72 }]}>
          <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {texts.frases.map((ph) => (
              <Pressable key={ph} onPress={() => (onBubble(ph), setPanel(null))} style={[styles.phrase, { width: '49%' }]}>
                <Text style={styles.phraseTxt}>
                  {ph}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
      <Modal transparent visible={panel === 'menu'} animationType="fade" supportedOrientations={['landscape']} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={styles.menuBg} onPress={() => setPanel(null)}>
          <View style={styles.menu}>
            <Text style={styles.menuTitle}>{room.code === 'BOTS' ? 'Partida contra bots' : `Mesa ${room.code}`}</Text>
            <View style={styles.somRow}>
              <Pressable style={[styles.somBtn, som.efeitos && styles.somOn]} onPress={() => setSoundPrefs({ efeitos: !som.efeitos })}>
                <Text style={styles.somTxt}>{som.efeitos ? '🔊' : '🔈'} Sons</Text>
                <Text style={styles.somSub}>{som.efeitos ? 'ligados' : 'desligados'}</Text>
              </Pressable>
              <Pressable style={[styles.somBtn, som.musica && styles.somOn]} onPress={() => setSoundPrefs({ musica: !som.musica })}>
                <Text style={styles.somTxt}>🎵 Música</Text>
                <Text style={styles.somSub}>{som.musica ? 'ligada' : 'desligada'}</Text>
              </Pressable>
            </View>
            <Pressable style={[styles.bigBtn, { marginBottom: 10 }]} onPress={() => setPanel(null)}>
              <Text style={styles.bigBtnTxt}>CONTINUAR</Text>
            </Pressable>
            <Pressable style={[styles.bigBtn, { backgroundColor: '#a33', borderBottomColor: '#722' }]}
              onPress={() => {
                setPanel(null); // fecha o menu antes: a confirmação de sair aparece por baixo dele
                onExit();
              }}
            >
              <Text style={styles.bigBtnTxt}>SAIR DA PARTIDA</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

/** "Olê!" ao passar a vez: desligado (ficou repetitivo). Agora o Olê toca só na LAMBRETINHA. */
const OLE_LIGADO = false;

/** A pedra de saída voa depois que a distribuição termina (ms). */
const SAIDA_DELAY = 1700;

/** Instante em que `key` mudou (para animações e etapas por tempo). */
function useSeenAt(key: string, now: number) {
  const ref = useRef({ key, at: now });
  if (ref.current.key !== key) ref.current = { key, at: now };
  return ref.current.at;
}

/** Ordem dos cartões: sua dupla primeiro (você, parceiro), depois a outra. */
function orderForCards(g: GameState, me: number): number[] {
  const n = g.players.length;
  if (!g.settings.teams) return Array.from({ length: n }, (_, i) => (me + i) % n);
  return [me, (me + 2) % 4, (me + 1) % 4, (me + 3) % 4];
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  vignette: { position: 'absolute', backgroundColor: '#3a2150', opacity: 0.55 },
  wood: { position: 'absolute', backgroundColor: '#6e3a1c', borderWidth: 3, borderColor: '#3e1f0d', shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 18, elevation: 12 },
  woodInner: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, margin: 4, borderWidth: 3, borderColor: '#9a5a2e' },
  felt: { position: 'absolute', backgroundColor: '#1d8a3e', borderWidth: 3, borderColor: '#14632c' },
  feltLight: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, margin: '8%', backgroundColor: '#22a049', opacity: 0.3 },
  boneyard: { position: 'absolute', backgroundColor: 'rgba(20,18,26,0.85)', borderRadius: 8, alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  boneyardOn: { borderWidth: 2, borderColor: '#ffd84a', backgroundColor: 'rgba(60,50,10,0.9)' },
  byTile: { width: 12, height: 22, borderRadius: 2, backgroundColor: '#cfcfcf', borderWidth: 1, borderColor: '#888' },
  byCount: { color: '#ddd', fontWeight: '800', marginTop: 4, fontSize: 15 },
  somPop: { position: 'absolute', backgroundColor: 'rgba(30,26,46,0.96)', borderRadius: 10, padding: 6, gap: 6 },
  somItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minWidth: 190, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: '#3a3352', borderWidth: 2, borderColor: '#4a4362' },
  somOffBtn: { backgroundColor: '#5a5560', borderBottomColor: '#3a3540' },
  somRisco: { position: 'absolute', height: 3, backgroundColor: '#ff4d4d', borderRadius: 2, transform: [{ rotate: '-35deg' }] },
  chatBtn: { backgroundColor: '#2f8fe6', borderRadius: 8, borderBottomWidth: 4, borderBottomColor: '#1a5fa6', alignItems: 'center', justifyContent: 'center' },
  gear: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: '#2f8fe6', alignItems: 'center', justifyContent: 'center' },
  hand: { position: 'absolute', flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', zIndex: 40 },
  ptsPill: { marginTop: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 30, paddingHorizontal: 14, paddingVertical: 4 },
  ptsTxt: { color: '#f3ead6', fontWeight: '800', fontSize: 14 },
  resultBanner: { backgroundColor: 'rgba(20,24,48,0.92)', borderRadius: 30, borderWidth: 2, borderColor: '#ffd84a', paddingHorizontal: 22, paddingVertical: 8 },
  resultTxt: { color: '#ffd84a', fontWeight: '900', fontSize: 17 },
  redealBox: { backgroundColor: '#2a2342', borderRadius: 16, borderWidth: 2, borderColor: '#ffd84a', padding: 18, alignItems: 'center', maxWidth: 460 },
  redealTitle: { color: '#ffd84a', fontWeight: '900', fontSize: 22 },
  redealTxt: { color: '#e8e2f4', fontSize: 14, textAlign: 'center', marginTop: 6 },
  noticeBox: { backgroundColor: 'rgba(20,24,48,0.95)', borderRadius: 18, borderWidth: 2, borderColor: '#7fd0ff', paddingHorizontal: 20, paddingVertical: 10, alignItems: 'center' },
  noticeTxt: { color: '#fff', fontWeight: '900', fontSize: 16, textAlign: 'center' },
  lambreta: { alignSelf: 'center', backgroundColor: '#e8471c', borderRadius: 20, borderWidth: 3, borderColor: '#ffe14a', paddingHorizontal: 26, paddingVertical: 8, marginBottom: 10, alignItems: 'center', shadowColor: '#ffe14a', shadowOpacity: 0.9, shadowRadius: 16 },
  lambretaTxt: { color: '#fff', fontWeight: '900', fontSize: 30, letterSpacing: 1, textShadowColor: '#7a1a00', textShadowRadius: 4 },
  lambretaSub: { color: '#fff3c4', fontWeight: '800', fontSize: 15 },
  hint: { backgroundColor: 'rgba(190,30,30,0.95)', borderRadius: 24, borderWidth: 2, borderColor: '#ffd84a', paddingHorizontal: 22, paddingVertical: 10 },
  hintTxt: { color: '#fff', fontWeight: '900', fontSize: 18 },
  roundBanner: { backgroundColor: '#2d9b3f', borderRadius: 30, borderWidth: 2, borderColor: '#d9f36a', paddingVertical: 6, paddingHorizontal: 22, shadowColor: '#d9f36a', shadowOpacity: 0.9, shadowRadius: 14 },
  roundTxt: { color: '#fff', fontWeight: '900', fontSize: 15 },
  cardsBg: { backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', zIndex: 70 },
  card: { backgroundColor: '#2c9a5a', borderRadius: 10, borderWidth: 3, borderColor: '#7fe39a', alignItems: 'center', paddingTop: 12, overflow: 'visible' },
  cardWin: { borderColor: '#ffd84a', shadowColor: '#ffd84a', shadowOpacity: 0.9, shadowRadius: 12 },
  cardName: { color: '#fff', fontWeight: '900', fontSize: 16, marginTop: 6, maxWidth: '90%' },
  cardScore: { color: '#e6c25a', fontWeight: '900', fontSize: 34, marginTop: 2 },
  cardTarget: { fontSize: 20, color: '#d8c27a' },
  winDot: { width: 14, height: 14, borderRadius: 7, marginHorizontal: 3, backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  winDotOn: { backgroundColor: '#f2d21c', borderColor: '#fff3a0' },
  ribbon: { position: 'absolute', right: -14, top: '40%', width: 28, height: 52, borderRadius: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#f2d27a' },
  ribbonTxt: { color: '#fff', fontWeight: '900', fontSize: 18 },
  gameOver: { color: '#ffcf3a', fontWeight: '900', fontSize: 26, textAlign: 'center', marginBottom: 12, textShadowColor: '#000', textShadowRadius: 4 },
  waitTxt: { color: '#eee', fontSize: 16, fontWeight: '600' },
  bigBtn: { backgroundColor: '#3fae2a', borderRadius: 10, paddingHorizontal: 22, paddingVertical: 10, borderBottomWidth: 4, borderBottomColor: '#257a16' },
  votes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  voteTxt: { color: '#fff', fontWeight: '800', fontSize: 14, marginHorizontal: 8 },
  bigBtnTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  panel: { position: 'absolute', backgroundColor: 'rgba(32,36,64,0.96)', borderRadius: 12, padding: 8, zIndex: 80 },
  phrase: { backgroundColor: '#f3ead2', borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8, marginVertical: 2 },
  phraseTxt: { color: '#3b2a12', fontWeight: '700', fontSize: 12 },
  menuBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  menu: { backgroundColor: '#2a2342', borderRadius: 14, padding: 20, width: 300, alignItems: 'stretch' },
  menuTitle: { color: '#fff', fontWeight: '900', fontSize: 18, textAlign: 'center', marginBottom: 14 },
  somRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  somBtn: { flex: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center', backgroundColor: '#3a3352', borderWidth: 2, borderColor: '#4a4362' },
  somOn: { borderColor: '#ffd84a', backgroundColor: '#4a4030' },
  somTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  somSub: { color: '#cfc8e0', fontSize: 12, marginTop: 2 },
});
