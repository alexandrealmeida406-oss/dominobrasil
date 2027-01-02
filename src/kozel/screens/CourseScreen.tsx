// Curso Dominó — modo básico: a mesa de verdade (GameScreen) + o cartão do professor.
// Nada acontece sozinho: cada jogada dos outros espera o "Próximo ▶" e vem explicada.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import GameScreen from './GameScreen';
import { Action, applyAction, GameState } from '../engine';
import { recordCourseDone, Room } from '../online';
import { afterMove, beforeMove, coachBotAction, COURSE_PLAYERS, FISH_INTRO, fishGame, INTRO, introGame, Lesson, mustPassNow, OUTRO, roundOver } from '../course';

type Step = Lesson & { next?: () => void; wait?: boolean; finish?: boolean };

function roomOf(game: GameState): Room {
  return {
    code: 'CURSO',
    hostUid: 'me',
    status: 'playing',
    players: game.players,
    playerUids: game.players.map((p) => p.uid),
    capacity: 4,
    teams: true,
    target: 4,
    game,
    turnStartedAt: Date.now(),
    bubbles: {},
    createdAt: Date.now(),
  } as Room;
}

export default function CourseScreen({ name, avatar, photo = '', uid = null, onExit }: { name: string; avatar: string; photo?: string; uid?: string | null; onExit: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const players = useRef(COURSE_PLAYERS(name || 'Você', avatar, photo)).current;
  const [room, setRoom] = useState<Room>(() => roomOf(introGame(players)));
  const game = useRef(room.game!);
  const stage = useRef<'intro' | 'play' | 'fish' | 'outro'>('intro');
  const firsts = useRef(new Set<string>()).current;
  const tipNo = useRef(0);
  const [queue, setQueue] = useState<Step[]>(() => INTRO.map((l, i) => (i === INTRO.length - 1 ? { ...l, wait: true } : l)));
  const [wrong, setWrong] = useState<string | null>(null);
  const [mini, setMini] = useState(false);

  function setGame(g: GameState, fresh = false) {
    game.current = g;
    setRoom((r) => (fresh ? roomOf(g) : { ...r, game: g, turnStartedAt: Date.now() }));
  }

  /** aplica uma jogada e devolve a explicação do que aconteceu */
  function play(a: Action): Step {
    const prev = game.current;
    const g = applyAction(prev, prev.turn, a);
    setGame(g);
    if (stage.current === 'intro') stage.current = 'play';
    return afterMove(prev, g, firsts);
  }

  // fila vazia → o professor decide o próximo passo olhando a mesa
  useEffect(() => {
    if (queue.length) return;
    const g = game.current;
    if (stage.current === 'outro') return;
    if (g.phase !== 'playing') {
      const lessons: Step[] = roundOver(g);
      if (stage.current === 'play') {
        lessons.push({
          ...FISH_INTRO,
          next: () => {
            stage.current = 'fish';
            setGame(fishGame(players), true);
          },
        });
      } else {
        stage.current = 'outro';
        lessons.push(...OUTRO.map((l, i) => (i === OUTRO.length - 1 ? { ...l, finish: true } : l)));
      }
      setQueue(lessons);
      return;
    }
    if (g.turn === 0) {
      const l = beforeMove(g, tipNo.current++);
      if (mustPassNow(g)) setQueue([{ ...l, next: () => setQueue([play({ type: 'pass' })]) }]);
      else setQueue([{ ...l, wait: true }]);
      return;
    }
    // vez de um bot: joga agora e explica. Se a próxima vez for sua, já junta o "sua vez"
    // no mesmo cartão (sem precisar tocar Próximo antes de arrastar a pedra)
    const expl = play(coachBotAction(g));
    const after = game.current;
    if (after.phase === 'playing' && after.turn === 0 && !mustPassNow(after)) {
      const b = beforeMove(after, tipNo.current++);
      setQueue([{ title: `${expl.title} · sua vez! 👇`, text: `${expl.text.replace(/ Agora (as|as duas) pontas[^.]*\./, '')}\n\n${b.text}`, wait: true }]);
    } else setQueue([expl]);
  }, [queue.length]);

  const step = queue[0];

  function next() {
    if (!step) return;
    setWrong(null);
    if (step.finish) {
      // entra na lista "🎓 Curso" do ranking
      // QA-13: sem apelido vai para o ranking como "Visitante 1234" (final do uid), não "Você"
      if (uid) recordCourseDone(uid, { name: name.trim() || `Visitante ${uid.slice(-4).toUpperCase()}`, avatar, photo }).catch(() => {});
      return onExit();
    }
    const rest = queue.slice(1);
    if (step.next) {
      setQueue(rest);
      step.next();
    } else setQueue(rest);
  }

  async function onAction(a: Action) {
    const g = game.current;
    if (g.turn !== 0 || g.phase !== 'playing' || a.type !== 'play') return;
    if (!step?.wait) return; // mão travada durante as explicações
    try {
      const expl = play(a);
      setWrong(null);
      setQueue([expl]);
    } catch (e: any) {
      setWrong(e?.message ?? 'Essa não encaixa. Procure uma pedra com o número da ponta.');
    }
  }

  const small = H < 520; // celular deitado
  const cardW = small ? W * 0.42 : Math.min(W * 0.36, 420);
  const fs = small ? 13 : 15;
  return (
    <View style={{ flex: 1 }}>
      <GameScreen
        room={room}
        uid="me"
        course
        handLocked={!step?.wait} // só mexe nas pedras quando é a sua vez
        onAction={onAction}
        onTimeout={() => {}}
        onBubble={() => {}}
        onRematch={() => {}}
        onExit={onExit}
      />
      {step && (
        <View style={[styles.card, (stage.current === 'play' || stage.current === 'fish') && styles.cardGlass, { right: W * 0.012, top: small ? H * 0.04 : H * 0.1, width: cardW, maxHeight: mini ? undefined : small ? H * 0.66 : H * 0.58 }]}>
          <Pressable onPress={() => setMini((m) => !m)} hitSlop={8} style={styles.head}>
            <Text style={styles.title} numberOfLines={1}>
              🎓 {step.title}
            </Text>
            <Text style={styles.toggle}>{mini ? '▸ abrir' : '▾'}</Text>
          </Pressable>
          {!mini && (
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
              <Text style={[styles.text, { fontSize: fs, lineHeight: fs * 1.38 }]}>{step.text}</Text>
              {wrong && <Text style={styles.wrong}>🚫 {wrong}</Text>}
            </ScrollView>
          )}
          <View style={styles.row}>
            <Pressable onPress={onExit} hitSlop={6} style={styles.quit}>
              <Text style={styles.quitTxt}>Sair do curso</Text>
            </Pressable>
            {step.wait ? (
              <Text style={styles.waitTxt}>👇 sua vez</Text>
            ) : (
              <Pressable onPress={next} hitSlop={8} style={styles.next}>
                <Text style={styles.nextTxt}>{step.finish ? 'CONCLUIR ✔' : 'PRÓXIMO ▶'}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    zIndex: 200,
    backgroundColor: 'rgba(3,26,36,0.94)',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#ffd84a',
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  cardGlass: { backgroundColor: 'rgba(3,26,36,0.62)', borderColor: 'rgba(255,216,74,0.7)' },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  title: { flex: 1, color: '#ffd84a', fontWeight: '900', fontSize: 17 },
  toggle: { color: '#cfc6e6', fontWeight: '800', fontSize: 13, marginLeft: 8 },
  text: { color: '#fff', fontSize: 15, lineHeight: 21, textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 3 },
  wrong: { color: '#ff9a8a', fontWeight: '800', fontSize: 14, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  quit: { paddingVertical: 6 },
  quitTxt: { color: '#b9b2cc', fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  next: { backgroundColor: '#2fb35a', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 3, borderBottomColor: '#1d7a3b' },
  nextTxt: { color: '#fff', fontWeight: '900', fontSize: 15 },
  waitTxt: { color: '#ffd84a', fontWeight: '900', fontSize: 15 },
});
