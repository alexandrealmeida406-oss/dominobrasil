// Dominó de Ponta — tela raiz: Início → (Contra bots | Online: Espera "VS" → Mesa).
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StatusBar, View } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { ensureSignedIn, googleInfo, googleLoginAvailable, isGoogleUser, signInWithGoogle, signOutGoogle, watchUser } from './src/kozel/firebase';
import { botAction, botRedealChoice, isBot, Player } from './src/kozel/engine';
import {
  fillWithBots,
  findOrCreateMatch,
  heartbeat,
  HEARTBEAT_INTERVAL,
  mergeIntoOlder,
  joinRoom,
  leaveRoom,
  rematch,
  Room,
  RoomOptions,
  sendAction,
  sendBubble,
  sendTimeout,
  watchRoom,
} from './src/kozel/online';
import HomeScreen from './src/kozel/screens/HomeScreen';
import LobbyScreen from './src/kozel/screens/LobbyScreen';
import GameScreen from './src/kozel/screens/GameScreen';
import LocalGame from './src/kozel/screens/LocalGame';
import RankingScreen from './src/kozel/screens/RankingScreen';
import { loadLoginChoice, loadProfile, LoginChoice, Profile, saveLoginChoice, saveProfile } from './src/kozel/storage';
import LoginScreen from './src/kozel/screens/LoginScreen';
import { initAds } from './src/kozel/ads';

export default function App() {
  const [uid, setUid] = useState<string | null>(null);
  const [google, setGoogle] = useState<{ name: string; email: string; photo: string } | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  // convite do WhatsApp: domino.bolaocopa.com/?mesa=ABCDE leva direto para a mesa
  const [invite, setInvite] = useState<string | null>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const c = new URLSearchParams(window.location.search).get('mesa');
    return c ? c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) : null;
  });
  // tela de entrada (Google ou visitante) antes do jogo; só no site, onde o Google funciona
  const [choice, setChoice] = useState<LoginChoice | null | undefined>(undefined);
  useEffect(() => {
    loadLoginChoice().then(setChoice);
  }, []);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [photo, setPhoto] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [local, setLocal] = useState<RoomOptions | null>(null); // partida contra bots
  const [ranking, setRanking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {}); // no navegador não trava
    initAds(); // anúncios de fim de jogo (não faz nada no Expo Go)
  }, []);

  // nome e avatar salvos no celular
  useEffect(() => {
    loadProfile().then((p) => {
      if (p) {
        setName(p.name);
        setAvatar(p.avatar);
        setPhoto(p.photo ?? '');
      } else setAvatar('a1');
      setProfileLoaded(true);
    });
  }, []);
  const remember = (p: Profile) => {
    setName(p.name);
    setAvatar(p.avatar);
    setPhoto(p.photo ?? '');
    saveProfile(p);
  };
  const me = (): Player => ({ uid: uid ?? '', name, avatar, photo });

  useEffect(() => {
    ensureSignedIn().catch((e) => setError('Falha no login: ' + e.message));
    // acompanha quem está logado (sem conta ou Google) — o id muda ao entrar numa conta Google antiga
    return watchUser((u) => {
      if (!u) return;
      setUid(u.uid);
      setGoogle(isGoogleUser(u) ? googleInfo(u) : null);
    });
  }, []);

  // entra sozinho na mesa do convite assim que o jogador estiver pronto (logado e com apelido)
  useEffect(() => {
    if (!invite || invite.length !== 5 || !uid || !profileLoaded || code) return;
    if (googleLoginAvailable && !choice && !google) return; // ainda na tela de entrada
    if (name.trim().length < 2) return; // sem apelido: o código fica preenchido na tela inicial
    const c = invite;
    setInvite(null);
    if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
    run(async () => {
      await joinRoom(c, { uid, name, avatar, photo });
      setCode(c);
    });
  }, [invite, uid, profileLoaded, choice, google, name]);

  async function loginGoogle(current: Profile) {
    await run(async () => {
      const g = googleInfo(await signInWithGoogle());
      // com Google, a foto da conta entra no lugar do avatar (o jogador ainda pode trocar depois)
      const p: Profile = {
        name: g.name.split(' ')[0].slice(0, 14) || current.name.trim(), // 1º nome do Google; o apelido continua editável
        avatar: current.avatar || 'a1',
        photo: g.photo || current.photo || '',
      };
      remember(p);
      setChoice('google');
      saveLoginChoice('google');
    });
  }

  // já logado com Google e ainda sem foto no perfil (ex.: entrou antes desta correção): usa a do Google
  useEffect(() => {
    if (!profileLoaded || !google?.photo || photo) return;
    remember({ name: name || google.name.split(' ')[0].slice(0, 14), avatar: avatar || 'a1', photo: google.photo });
  }, [profileLoaded, google?.photo]);

  useEffect(() => {
    if (!code) return;
    return watchRoom(
      code,
      (r) => {
        setRoom(r);
        if (!r) setCode(null);
      },
      (e) => setError(e.message),
    );
  }, [code]);

  // esperando no lobby: avisa que ainda tem gente aqui e, se eu estiver sozinho,
  // procuro uma mesa igual mais antiga para juntar (prioridade para gente de verdade)
  useEffect(() => {
    if (!room || room.status !== 'lobby' || !uid) return;
    const id = setInterval(async () => {
      heartbeat(room.code).catch(() => {});
      const moved = await mergeIntoOlder(room, me()).catch(() => null);
      if (moved) setCode(moved);
    }, HEARTBEAT_INTERVAL);
    return () => clearInterval(id);
  }, [room?.code, room?.status, room?.players.length, uid]);

  // mesa online com bots: o celular do dono da mesa joga por eles
  const lastBotMove = useRef(-1);
  useEffect(() => {
    const g = room?.game;
    if (!room || !g || !uid || room.hostUid !== uid || g.phase !== 'playing') return;
    // bot com 5 dobres decide se volta a mão
    const botSeat = (g.redealOffer ?? []).find((i) => isBot(g.players[i].uid));
    if (botSeat !== undefined) {
      const id = setTimeout(() => sendAction(room.code, g.players[botSeat].uid, botRedealChoice(g, botSeat)).catch(() => {}), 1800);
      return () => clearTimeout(id);
    }
    if (g.redealOffer?.length) return;
    const botUid = g.players[g.turn].uid;
    if (!isBot(botUid) || lastBotMove.current === g.moveNo) return;
    const id = setTimeout(() => {
      lastBotMove.current = g.moveNo;
      sendAction(room.code, botUid, botAction(g)).catch(() => {});
    }, 1400 + Math.random() * 1000 + (g.chain.length <= 1 ? 1600 : 0));
    return () => clearTimeout(id);
  }, [room?.game?.moveNo, room?.game?.phase, uid]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  // contra bots funciona mesmo sem internet / sem login
  if (ranking) return <RankingScreen uid={uid} onBack={() => setRanking(false)} />;
  if (local) return <LocalGame name={name || 'Você'} avatar={avatar} photo={photo} opt={local} onExit={() => setLocal(null)} />;

  const needLogin = googleLoginAvailable && choice !== undefined && !choice && !google && uid;
  if (needLogin) {
    return (
      <>
        <StatusBar hidden />
        <LoginScreen
          busy={busy}
          error={error}
          onGoogle={() => loginGoogle({ name, avatar, photo })}
          onGuest={() => {
            setChoice('guest');
            saveLoginChoice('guest');
          }}
        />
      </>
    );
  }

  if ((!uid && !error) || (googleLoginAvailable && choice === undefined)) {
    return (
      <View style={{ flex: 1, backgroundColor: '#2b1838', justifyContent: 'center' }}>
        <ActivityIndicator color="#ffd84a" />
      </View>
    );
  }

  const exit = () => {
    if (code && uid) leaveRoom(code, uid).catch(() => {});
    setCode(null);
    setRoom(null);
  };

  return (
    <>
      <StatusBar hidden />
      {!code || !room || !uid ? (
        <HomeScreen
          busy={busy}
          error={error}
          defaultName={name}
          defaultAvatar={avatar}
          defaultPhoto={photo}
          defaultCode={invite ?? ''}
          onRanking={() => setRanking(true)}
          google={google}
          onGoogle={loginGoogle}
          onSignOut={() =>
            run(async () => {
              await signOutGoogle();
              setChoice(null); // volta para a tela de entrada
              saveLoginChoice(null);
            })
          }
          onBots={(p, opt) => {
            remember(p);
            setLocal(opt);
          }}
          onCreate={(p, opt) =>
            run(async () => {
              if (!uid) throw new Error('Sem conexão com o servidor. Tente "Contra bots".');
              remember(p);
              setCode(await findOrCreateMatch({ uid, ...p }, opt));
            })
          }
          onJoin={(p, c) =>
            run(async () => {
              if (!uid) throw new Error('Sem conexão com o servidor.');
              remember(p);
              await joinRoom(c, { uid, ...p });
              setCode(c);
            })
          }
        />
      ) : room.status === 'lobby' || !room.game ? (
        <LobbyScreen room={room} uid={uid} error={error} onLeave={exit} onFillBots={() => run(() => fillWithBots(room.code, uid))} />
      ) : (
        <GameScreen
          room={room}
          uid={uid}
          onAction={(a) => sendAction(room.code, uid, a)}
          onTimeout={(moveNo) => sendTimeout(room.code, moveNo).catch(() => {})}
          onBubble={(t) => sendBubble(room.code, uid, t).catch(() => {})}
          onRematch={() => run(() => rematch(room.code, uid))}
          onExit={exit}
        />
      )}
    </>
  );
}
