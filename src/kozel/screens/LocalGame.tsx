// Jogo offline contra bots — usa a mesma mesa (GameScreen) do modo online,
// mas o estado fica só no celular. Os bots jogam sozinhos com um pequeno atraso.
import React, { useEffect, useRef, useState } from 'react';
import GameScreen from './GameScreen';
import { Action, applyAction, autoAction, botAction, botRedealChoice, BOT_NAMES, createGame, isBot } from '../engine';
import { Room, RoomOptions } from '../online';
import { AVATARS } from '../components/avatars';
import { getTexts } from '../texts';


function newRoom(name: string, avatar: string, opt: RoomOptions, photo = ''): Room {
  // avatares dos bots: sorteados entre os que não são o seu
  const pool = AVATARS.map((a) => a.id).filter((id) => id !== avatar).sort(() => Math.random() - 0.5);
  const players = [{ uid: 'me', name, avatar, photo }, ...Array.from({ length: opt.capacity - 1 }, (_, i) => ({ uid: `bot_${i}`, name: BOT_NAMES[i], avatar: pool[i] }))];
  return {
    code: 'BOTS',
    hostUid: 'me',
    status: 'playing',
    players,
    playerUids: players.map((p) => p.uid),
    capacity: opt.capacity,
    teams: opt.teams,
    target: opt.target,
    game: createGame(players, { teams: opt.teams, target: opt.target }),
    turnStartedAt: Date.now(),
    bubbles: {},
    createdAt: Date.now(),
  };
}

export default function LocalGame({ name, avatar, photo = '', opt, onExit }: { name: string; avatar: string; photo?: string; opt: RoomOptions; onExit: () => void }) {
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
        const bp = getTexts().frasesBots; // editável no Firebase (config/textos)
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
