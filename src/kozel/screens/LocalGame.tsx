// Jogo offline contra bots — usa a mesma mesa (GameScreen) do modo online,
// mas o estado fica só no celular. Os bots jogam sozinhos com um pequeno atraso.
import React, { useEffect, useRef, useState } from 'react';
import GameScreen from './GameScreen';
import { Action, applyAction, autoAction, botAction, botRedealChoice, createGame, isBot, pickBots } from '../engine';
import { recordBotGame, Room, RoomOptions } from '../online';
import { AVATARS } from '../components/avatars';
import { getTexts } from '../texts';


function newRoom(name: string, avatar: string, opt: RoomOptions, photo = ''): Room {
  // avatares dos bots: sorteados entre os que não são o seu
  const bots = pickBots(opt.capacity - 1, [avatar]); // nomes de políticos, sempre avatar masculino
  const players = [{ uid: 'me', name, avatar, photo }, ...bots.map((b, i) => ({ uid: `bot_${i}`, name: b.name, avatar: b.avatar }))];
  return {
    code: 'BOTS',
    hostUid: 'me',
    status: 'playing',
    players,
    playerUids: players.map((p) => p.uid),
    capacity: opt.capacity,
    teams: opt.teams,
    target: opt.target,
    game: createGame(players, { teams: opt.teams, target: opt.target, botLevel: opt.botLevel ?? 'medio' }),
    turnStartedAt: Date.now(),
    bubbles: {},
    createdAt: Date.now(),
  };
}

export default function LocalGame({ name, avatar, photo = '', opt, onExit, uid = null }: { name: string; avatar: string; photo?: string; opt: RoomOptions; onExit: () => void; uid?: string | null }) {
  const [room, setRoom] = useState<Room>(() => newRoom(name, avatar, opt, photo));
  const ref = useRef(room);
  ref.current = room;

  function apply(seat: number, a: Action) {
    const r = ref.current;
    const game = applyAction(r.game!, seat, a); // lança erro se a jogada for inválida
    const next = { ...r, game, turnStartedAt: Date.now() };
    ref.current = next;
    setRoom(next);
  }

  // vez de um bot → joga depois de ~1 s
  const g = room.game!;

  // fim do raio → soma no ranking "Contra bots" (uma vez por partida)
  const recorded = useRef<any>(null);
  useEffect(() => {
    if (g.phase !== 'gameOver' || g.winnerSide === null || !uid || recorded.current === g) return;
    recorded.current = g;
    const mySide = 0; // eu sou sempre o assento 0 (no 2X2 o lado 0 = assentos 0 e 2)
    const won = g.winnerSide === mySide;
    const lambreta = g.scores.every((v, i) => i === g.winnerSide || v === 0);
    recordBotGame(uid, { name, avatar, photo }, won, lambreta).catch(() => {});
  }, [g.phase]);

  // bot com 5 dobres decide se volta a mão
  useEffect(() => {
    const botSeat = g.redealOffer.find((i) => isBot(g.players[i].uid));
    if (g.phase !== 'playing' || botSeat === undefined) return;
    const id = setTimeout(() => {
      const cur = ref.current.game!;
      if (cur.redealOffer.includes(botSeat)) apply(botSeat, botRedealChoice(cur, botSeat));
    }, 1800);
    return () => clearTimeout(id);
  }, [g.moveNo, g.phase]);

  useEffect(() => {
    if (g.phase !== 'playing' || g.redealOffer.length || !isBot(g.players[g.turn].uid)) return;
    // no começo da partida espera a distribuição terminar
    const delay = 1400 + Math.random() * 1000 + (g.chain.length <= 1 ? 1600 : 0);
    const id = setTimeout(() => {
      const cur = ref.current.game!;
      if (cur.moveNo !== g.moveNo) return;
      apply(cur.turn, botAction(cur));
      // de vez em quando o bot manda um emoji/frase
      if (Math.random() < 0.08) {
        const uid = cur.players[cur.turn].uid;
        const bp = getTexts().frases; // bots usam as MESMAS frases da mesa (config/textos → frases)
        const text = bp[Math.floor(Math.random() * bp.length)];
        setRoom((r) => (ref.current = { ...r, bubbles: { ...r.bubbles, [uid]: { text, at: Date.now() } } }));
      }
    }, delay);
    return () => clearTimeout(id);
  }, [g.moveNo, g.phase]);

  return (
    <GameScreen
      room={room}
      uid="me"
      onAction={async (a) => {
        const cur = ref.current.game!;
        if (a.type === 'nextRound' && cur.phase !== 'roundEnd') return;
        apply(0, a);
      }}
      onTimeout={(moveNo) => {
        const cur = ref.current.game!;
        if (cur.phase === 'playing' && cur.moveNo === moveNo) {
          if (cur.redealOffer.length) apply(cur.redealOffer[0], { type: 'keep' });
          else apply(cur.turn, autoAction(cur));
        }
      }}
      onBubble={(text) => setRoom((r) => (ref.current = { ...r, bubbles: { ...r.bubbles, me: { text, at: Date.now() } } }))}
      onRematch={() => setRoom((ref.current = newRoom(name, avatar, opt, photo)))}
      onExit={onExit}
    />
  );
}
