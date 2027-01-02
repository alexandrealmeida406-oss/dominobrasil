// Clube do Dominó — tela raiz: Início → (Contra bots | Online: Espera "VS" → Mesa).
import { CANAL, VERSAO } from './src/kozel/version';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar'; // esconde hora/bateria/wifi também no Android novo (tela cheia)
import * as ScreenOrientation from 'expo-screen-orientation';
import * as NavigationBar from 'expo-navigation-bar';
import { AppState, Linking } from 'react-native';
import { deleteAccount, ensureSignedIn, googleInfo, googleLoginAvailable, completeRedirectLogin, REDIRECT_NONE, handoffCodeFromUrl, isGoogleUser, resumeSafariHandoff, signInWithGoogle, signOutGoogle, watchUser } from './src/kozel/firebase';
import SafariLoginScreen from './src/kozel/screens/SafariLoginScreen';
import SafariOffer from './src/kozel/components/SafariOffer';
import { botAction, botRedealChoice, isBot, Player } from './src/kozel/engine';
import {
  fillWithBots,
  getRoom,
  closeExpiredRoom,
  lobbyExpired,
  ADMIN_EMAIL,
  countGame,
  trackUser,
  isAway,
  markAway,
  presence,
  PRESENCE_MS,
  PRESENCE_CHECK_MS,
  quitGame,
  findOrCreateMatch,
  heartbeat,
  HEARTBEAT_INTERVAL,
  mergeIntoOlder,
  joinRoom,
  leaveRoom,
  leaveOtherLobbies,
  markInvited,
  rematch,
  voteRematch,
  Room,
  RoomOptions,
  sendAction,
  sendBubble,
  sendTimeout,
  watchRoom,
  deleteMyData,
  isReserved,
  fetchRoom,
  TURN_SECONDS,
  leaveOnline,
  pingOnline,
  OnlineStatus,
  OnlinePerson,
  Invite,
  INVITE_MS,
  sendInvite,
  clearInvite,
  watchInvite,
  createInviteRoom,
} from './src/kozel/online';
import HomeScreen from './src/kozel/screens/HomeScreen';
import LobbyScreen from './src/kozel/screens/LobbyScreen';
import GameScreen from './src/kozel/screens/GameScreen';
import LocalGame from './src/kozel/screens/LocalGame';
import CourseScreen from './src/kozel/screens/CourseScreen';
import ClubScreen from './src/kozel/screens/ClubScreen';
import SplashScreen from './src/kozel/screens/SplashScreen';
import { activateKeepAwakeAsync } from 'expo-keep-awake';
import RankingScreen from './src/kozel/screens/RankingScreen';
import AdminScreen from './src/kozel/screens/AdminScreen';
import { loadActiveRoom, loadLoginChoice, loadProfile, LoginChoice, Profile, saveActiveRoom, saveLoginChoice, saveProfile } from './src/kozel/storage';
import LoginScreen from './src/kozel/screens/LoginScreen';
import { loadTexts, useTexts } from './src/kozel/texts';
import UpdateRequired from './src/kozel/components/UpdateRequired';
import ExitApp from './src/kozel/components/ExitApp';
import { initAds } from './src/kozel/ads';

/** Código da mesa num link de convite: /?mesa=ABCDE ou /mesa/ABCDE. */
function inviteFromUrl(url: string): string | null {
  const m = url.match(/[?&]mesa=([A-Za-z0-9]{5})/) || url.match(/\/mesa\/([A-Za-z0-9]{5})/);
  return m ? m[1].toUpperCase() : null;
}
const tabId = Math.random().toString(36).slice(2);

export default function App() {
  // Safari aberto pelo atalho do iPhone para entrar com Google (antes de tudo)
  const [handoff, setHandoff] = useState<string | null>(() => handoffCodeFromUrl());
  const [uid, setUid] = useState<string | null>(null);
  const [google, setGoogle] = useState<{ name: string; email: string; photo: string } | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  // convite do WhatsApp: clubedodomino.com.br/?mesa=ABCDE leva direto para a mesa
  // (também clubedodomino.com.br/mesa/ABCDE, que no Android abre direto no app instalado)
  const [invite, setInvite] = useState<string | null>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    return inviteFromUrl(window.location.href);
  });
  // app instalado: link do convite abre o app (frio ou já aberto) e entra na mesa
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Linking.getInitialURL().then((u) => {
      const c = u ? inviteFromUrl(u) : null;
      if (c) setInvite(c);
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      const c = inviteFromUrl(url);
      if (c) setInvite(c);
    });
    return () => sub.remove();
  }, []);
  // site: se o jogo já está aberto em outra aba, o convite vai para ela e esta aba avisa
  const [otherTab, setOtherTab] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('clube-convite');
    const mine = invite;
    ch.onmessage = (ev) => {
      const m = ev.data || {};
      // só a aba que está livre (fora de uma mesa) pega o convite
      if (m.t === 'convite' && m.code && m.from !== tabId && !codeRef.current) {
        setInvite(m.code); // a aba antiga entra na mesa
        ch.postMessage({ t: 'peguei', to: m.from });
      }
      if (m.t === 'peguei' && m.to === tabId) {
        setInvite(null); // a outra aba já entrou na mesa
        setOtherTab(mine);
      }
    };
    if (mine) ch.postMessage({ t: 'convite', code: mine, from: tabId });
    // app instalado pelo Chrome (Android/PC): o link abre na janela que já estava aberta
    const lq = (window as any).launchQueue;
    lq?.setConsumer?.((p: any) => {
      const c = p?.targetURL ? inviteFromUrl(String(p.targetURL)) : null;
      if (c) setInvite(c);
    });
    return () => ch.close();
  }, []);
  // tela de entrada (Google ou visitante) antes do jogo; só no site, onde o Google funciona
  const [choice, setChoice] = useState<LoginChoice | null | undefined>(undefined);
  useEffect(() => {
    loadLoginChoice().then(setChoice);
  }, []);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [photo, setPhoto] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const codeRef = useRef<string | null>(null);
  codeRef.current = code;
  // chegou convite (link da mesa): ele manda — o "voltar para a mesa antiga" não pode passar por cima
  const inviteSeen = useRef(false);
  if (invite) inviteSeen.current = true;
  const [room, setRoom] = useState<Room | null>(null);
  const [local, setLocal] = useState<RoomOptions | null>(null); // partida contra bots
  const [course, setCourse] = useState<{ name: string; avatar: string; photo?: string } | null>(null); // Curso Dominó
  const [ranking, setRanking] = useState(false);
  const [club, setClub] = useState(false); // história do Clube do Dominó
  const [splashDone, setSplashDone] = useState(false); // abertura com o logo
  const [confirmDelete, setConfirmDelete] = useState(false); // excluir conta

  // tela não apaga/bloqueia enquanto o app está aberto (Android, iPhone e site).
  // No site o navegador solta a trava quando o app vai pro fundo, então pede de novo ao voltar.
  useEffect(() => {
    const keep = () => activateKeepAwakeAsync('clube').catch(() => {});
    keep();
    if (Platform.OS !== 'web') {
      const sub = AppState.addEventListener('change', (st) => st === 'active' && keep());
      return () => sub.remove();
    }
    if (typeof document === 'undefined') return;
    const onVis = () => document.visibilityState === 'visible' && keep();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [admin, setAdmin] = useState(false);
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
    // sem internet no primeiro boot: tenta de novo (2 s, 4 s, 8 s… até 30 s) e quando a rede volta (QA v20)
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const attempt = () => {
      if (stopped) return;
      ensureSignedIn()
        .then(() => setError(null))
        .catch((e) => {
          setError('Sem conexão com o servidor. Tentando de novo…');
          tries++;
          timer = setTimeout(attempt, Math.min(30_000, 2000 * 2 ** (tries - 1)));
        });
    };
    attempt();
    const online = () => {
      if (timer) clearTimeout(timer);
      attempt();
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('online', online);
    // acompanha quem está logado (sem conta ou Google) — o id muda ao entrar numa conta Google antiga
    const unsub = watchUser((u) => {
      if (!u) return;
      setUid(u.uid);
      loadTexts(); // frases/avisos editáveis no Firebase
      const g = isGoogleUser(u);
      setGoogle(g ? googleInfo(u) : null);
      if (g) {
        // logado com Google uma vez: nunca mais mostra a tela de entrada (até ele clicar em Sair)
        setChoice('google');
        saveLoginChoice('google');
      }
    });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      unsub();
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('online', online);
    };
  }, []);

  // ---- painel do administrador: "estou com o app aberto" (ao abrir e a cada minuto) ----
  const isAdmin = !!google && google.email.toLowerCase() === ADMIN_EMAIL;
  const platform = (() => {
    // app instalado: ios / android-play (Play Store) / android-apk (APK do site)
    if (Platform.OS === 'android') return CANAL === 'play' ? 'android-play' : CANAL === 'apk' ? 'android-apk' : 'android';
    if (Platform.OS !== 'web') return Platform.OS;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    if (/iPhone|iPad|iPod/.test(ua)) return 'site-iphone';
    if (/Android/.test(ua)) return 'site-android';
    return 'computador';
  })();
  const trackedOpen = useRef(false);
  useEffect(() => {
    if (!uid || !profileLoaded || !name) return;
    const info = () => ({ name, avatar: avatar || 'a1', photo: photo || '', google: !!google, email: google?.email ?? '', platform, versao: VERSAO });
    trackUser(uid, info(), !trackedOpen.current).catch(() => {});
    trackedOpen.current = true;
    // QA DOM-09: a cada 3 min e só com o app na tela (antes: todo minuto, mesmo em segundo plano)
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      trackUser(uid, info(), false).catch(() => {});
    }, 180_000);
    return () => clearInterval(id);
  }, [uid, profileLoaded, name, avatar, photo, google?.email]);
  // conta partida online iniciada (uma vez por mesa)
  const countedRoom = useRef<string | null>(null);
  useEffect(() => {
    if (!uid || !code || !room || room.status === 'lobby' || !room.game || countedRoom.current === code) return;
    countedRoom.current = code;
    countGame(uid, 'onlineGames').catch(() => {});
  }, [uid, code, room?.status]);

  // ---- voltar para a partida (app fechado no meio do jogo) ----
  const [resume, setResume] = useState<string | null>(null);
  const resumeChecked = useRef(false);
  const [resumeRetry, setResumeRetry] = useState(0);
  // aparece uma vez para quem ainda não escolheu (mesmo quem já jogava com apelido); depois só após Sair
  const gateNeeded = googleLoginAvailable && !choice && !google;
  const ready = !!uid && profileLoaded && choice !== undefined && !gateNeeded;
  useEffect(() => {
    if (!ready || resumeChecked.current) return;
    resumeChecked.current = true;
    loadActiveRoom().then(async (c) => {
      if (!c || codeRef.current || inviteSeen.current) return;
      let r: Room | null;
      try {
        r = await getRoom(c);
      } catch {
        // sem rede: NÃO esquece a mesa — tenta de novo daqui a pouco (QA v20)
        setTimeout(() => {
          resumeChecked.current = false;
          setResumeRetry((n) => n + 1);
        }, 5000);
        return;
      }
      // enquanto lia a mesa antiga, o convite pode ter levado a pessoa para outra mesa (bug do Calão)
      if (codeRef.current || inviteSeen.current) {
        if (r?.status === 'lobby' && r.playerUids?.includes(uid!) && c !== codeRef.current) leaveRoom(c, uid!).catch(() => {});
        return;
      }
      const mine = !!r && r.playerUids?.includes(uid!) && !r.quit?.[uid!];
      if (mine && r!.status === 'lobby' && lobbyExpired(r!)) {
        closeExpiredRoom(c).catch(() => {}); // ficou 5 min sozinha enquanto estava fora
        saveActiveRoom(null);
        return;
      }
      if (mine && r!.status === 'lobby') {
        setCode(c); // estava esperando a mesa encher (ex.: saiu pra mandar o convite): volta direto
        return;
      }
      const alive = mine && r!.game && r!.game.phase !== 'gameOver';
      if (alive) setResume(c);
      else saveActiveRoom(null);
    });
  }, [ready, resumeRetry]);
  // uma mesa por vez: ao entrar numa mesa, sai de qualquer outra em que ainda estava esperando
  useEffect(() => {
    if (!code || !uid) return;
    leaveOtherLobbies(uid, code).catch(() => {});
  }, [code, uid]);
  // guarda a mesa desde que entrou (espera e partida); apaga quando a partida termina
  useEffect(() => {
    if (!code || !room) return;
    saveActiveRoom(room.game?.phase === 'gameOver' ? null : code);
  }, [code, room?.status, room?.game?.phase]);

  // entra sozinho na mesa do convite assim que o jogador estiver pronto (logado e com apelido)
  useEffect(() => {
    if (!invite || invite.length !== 5 || !uid || !profileLoaded) return;
    if (code === invite) return setInvite(null); // já está nela
    // esperando em outra mesa (ainda sem partida): sai dela e vai para a do convite; no meio de uma partida, espera
    if (code && room?.status !== 'lobby') return;
    if (gateNeeded) return; // ainda na tela de entrada
    if (name.trim().length < 2) return; // sem apelido: o código fica preenchido na tela inicial
    const c = invite;
    const old = code;
    setInvite(null);
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.history.replaceState(null, '', '/');
    run(async () => {
      const got = await joinRoom(c, { uid, name, avatar, photo });
      if (old && old !== got) leaveRoom(old, uid).catch(() => {});
      setCode(got);
    });
  }, [invite, uid, profileLoaded, choice, google, name, code, room?.status]);

  // Android: tela cheia de verdade — esconde a barra de navegação (◁ ○ □); ela volta só ao
  // arrastar a borda e some de novo. Reaplica ao voltar para o app (o Android às vezes mostra).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const hide = () => NavigationBar.setVisibilityAsync('hidden').catch(() => {});
    hide();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && hide());
    const vis = NavigationBar.addVisibilityListener?.(({ visibility }) => {
      if (visibility === 'visible') setTimeout(hide, 2500);
    });
    return () => {
      sub.remove();
      vis?.remove();
    };
  }, []);
  useEffect(() => {
    if (Platform.OS === 'android') NavigationBar.setVisibilityAsync('hidden').catch(() => {});
  }, [ranking, club, course, local, admin, code]);

  // perfil atual sempre à mão (para quando o login do Safari termina depois do iPhone recarregar o atalho)
  const profileRef = useRef<Profile>({ name: '', avatar: 'a1', photo: '' });
  profileRef.current = { name, avatar, photo };
  function applyGoogle(u: Parameters<typeof googleInfo>[0], current: Profile) {
    const g = googleInfo(u);
    setUid((u as any).uid ?? null);
    setGoogle(g);
    const p: Profile = {
      name: g.name.split(' ')[0].slice(0, 14) || current.name.trim(),
      avatar: current.avatar || 'a1',
      photo: g.photo || current.photo || '',
    };
    remember(p);
    setChoice('google');
    saveLoginChoice('google');
  }
  // iPhone (atalho da tela inicial): login feito no Safari volta para cá — ao abrir e ao voltar para o app
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || handoff) return;
    let alive = true;
    let checking = false;
    const check = () => {
      if (document.visibilityState !== 'visible' || checking) return;
      checking = true;
      resumeSafariHandoff()
        .finally(() => (checking = false))
        .then((u) => {
          if (u && alive) {
            setError(null);
            setBusy(false); // some o "pensando" do botão: já entrou
            applyGoogle(u, profileRef.current);
          }
        })
        .catch((e) => alive && setError(e?.message ?? String(e)));
    };
    // login que foi ao Google e voltou na mesma tela (atalho do iPhone)
    const redirectBack = () =>
      completeRedirectLogin()
        .then((u) => u && alive && (setError(null), applyGoogle(u, profileRef.current)))
        .catch((e) => {
          if (!alive) return;
          if (e?.message === REDIRECT_NONE) setSafariOffer(true); // Google barrou: oferece o Safari, bem claro
          else setError(e?.message ?? String(e));
        });
    const onShow = () => {
      check();
      redirectBack();
    };
    onShow();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    window.addEventListener('pageshow', onShow); // voltar do Google pelo "voltar" (página restaurada)
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
      window.removeEventListener('pageshow', onShow);
    };
  }, [handoff]);

  const [safariOffer, setSafariOffer] = useState(false);
  async function loginGoogle(current: Profile, viaSafari = false) {
    await run(async () => {
      const u = await signInWithGoogle((m) => setError(m), { viaSafari });
      const g = googleInfo(u);
      // a conta de visitante vira Google sem trocar o id, e aí o aviso de "mudou o usuário" não dispara:
      // atualiza na hora (senão o botão "Entrar" só sumia ao fechar e abrir o app — caso do Silvio)
      setUid(u.uid);
      setGoogle(g);
      setError(null);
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

  // escuta da mesa em tempo real. No iPhone (app na tela inicial) essa escuta às vezes para sem avisar
  // depois que o app vai para o fundo: a tela congela numa jogada antiga e nenhuma pedra entra
  // (o servidor já andou). Por isso há uma "vigia": relê a mesa direto do servidor e reinicia a escuta.
  const [resub, setResub] = useState(0);
  const codeLatest = useRef(code);
  codeLatest.current = code;
  const lastSnapAt = useRef(Date.now());
  useEffect(() => {
    if (!code) return;
    return watchRoom(
      code,
      (r) => {
        lastSnapAt.current = Date.now();
        setRoom(r);
        if (!r) setCode(null);
      },
      (e) => setError(e.message),
    );
  }, [code, resub]);
  const refreshing = useRef(false);
  const refreshRoom = (why: string) => {
    const c = code;
    if (!c || refreshing.current) return;
    refreshing.current = true;
    fetchRoom(c)
      .then((r) => {
        lastSnapAt.current = Date.now();
        const cur = roomLatest.current;
        if (!r || codeLatest.current !== c) return; // troquei de mesa enquanto buscava: descarta (QA-04)
        // só aceita se for igual ou mais nova do que a que está na tela
        if (!cur || (r.game?.moveNo ?? -1) >= (cur.game?.moveNo ?? -1) || r.status !== cur.status) setRoom(r);
        setResub((n) => n + 1);
      })
      .catch(() => {})
      .finally(() => {
        refreshing.current = false;
      });
  };

  // esperando no lobby: avisa que ainda tem gente aqui e, se eu estiver sozinho,
  // procuro uma mesa igual mais antiga para juntar (prioridade para gente de verdade)
  useEffect(() => {
    if (!room || room.status !== 'lobby' || !uid) return;
    // voltou para o app (ex.: depois de mandar o convite no WhatsApp): avisa na hora que está aqui
    const beat = () => heartbeat(room.code, uid).catch(() => {});
    beat();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && beat());
    const onVis = () => typeof document !== 'undefined' && document.visibilityState === 'visible' && beat();
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    const id = setInterval(async () => {
      heartbeat(room.code, uid).catch(() => {});
      const moved = await mergeIntoOlder(room, me()).catch(() => null);
      if (moved) setCode(moved);
    }, HEARTBEAT_INTERVAL);
    return () => {
      clearInterval(id);
      sub.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    };
  }, [room?.code, room?.status, room?.players.length, uid]);

  // ---- presença na partida: "estou aqui" só quando o último sinal (jogada/emoji/presença) passa de 28 s;
  // ao fechar/ir pro fundo avisa na hora ----
  const playing = !!room?.game && room.status !== 'lobby';
  const roomLatest = useRef(room);
  roomLatest.current = room;
  useEffect(() => {
    if (!code || !uid || !playing) return;
    const here = (force = false) => {
      const t = roomLatest.current?.seen?.[uid];
      if (!force && t && Date.now() - t < PRESENCE_MS) return; // jogou ou avisou há pouco: não grava
      presence(code, uid).catch(() => {});
    };
    const gone = () => markAway(code, uid).catch(() => {});
    here(true);
    const id = setInterval(() => here(), PRESENCE_CHECK_MS);
    const onVis = () => (typeof document !== 'undefined' && document.visibilityState === 'hidden' ? gone() : here(true));
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
      window.addEventListener('pagehide', gone);
    }
    // app instalado: saiu para outro app / tela apagou → a mesa sabe na hora (antes esperava 40 s)
    const appSub = Platform.OS !== 'web' ? AppState.addEventListener('change', (st) => (st === 'active' ? here(true) : st === 'background' && gone())) : null;
    return () => {
      clearInterval(id);
      appSub?.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('pagehide', gone);
      }
    };
  }, [code, uid, playing]);

  // relógio para perceber quem saiu (presença velha)
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(id);
  }, [playing]);

  // vigia da escuta: mesa parada há muito tempo, ou tempo da vez já estourado sem novidade → relê do servidor
  useEffect(() => {
    const g = room?.game;
    if (!code || !g || g.phase !== 'playing') return;
    const quiet = Date.now() - lastSnapAt.current;
    const overdue = Date.now() - (room?.turnStartedAt ?? Date.now()) > (TURN_SECONDS + 3) * 1000;
    if (quiet > 25_000 || (overdue && quiet > 6_000)) refreshRoom('vigia');
  }, [tick]);
  // app voltou para a frente: relê na hora (a escuta pode ter morrido enquanto estava no fundo)
  useEffect(() => {
    if (!code || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onVis = () => document.visibilityState === 'visible' && refreshRoom('voltou');
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onVis);
    };
  }, [code]);
  useEffect(() => {
    if (!code || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (st) => st === 'active' && refreshRoom('voltou'));
    return () => sub.remove();
  }, [code]);

  // convite direto (alguém tocou CHAMAR na lista de online): aparece quando estou livre
  const [invite2, setInvite2] = useState<Invite | null>(null);
  useEffect(() => {
    if (!uid) return;
    return watchInvite(uid, (inv) => setInvite2(inv && Date.now() - inv.at < INVITE_MS ? inv : null));
  }, [uid]);
  const callOnline = async (room: string, mode: string, person: OnlinePerson, p = { name, avatar }) => {
    if (!uid) throw new Error('Sem conexão com o servidor.');
    await sendInvite(person.uid, { from: uid, fromName: (p.name || 'Jogador').slice(0, 14), fromAvatar: p.avatar || '', room, mode, at: Date.now() });
  };
  const modeLabel = (o: { capacity: number; teams: boolean }) => (o.capacity === 2 ? '2' : o.teams ? '2X2' : '4');

  // "estou online" para a lista da tela inicial: a cada minuto com o app aberto, e na hora em que
  // muda o que a pessoa está fazendo (tela inicial / esperando mesa / jogando / contra bots)
  const onlineStatus: OnlineStatus = local || course ? 'bots' : room && code ? (room.status === 'lobby' || !room.game ? 'lobby' : 'playing') : 'home';
  const openRoom =
    onlineStatus === 'lobby' && room && room.public !== false && !isReserved(room, Date.now()) && room.players.length < room.capacity ? room.code : '';
  useEffect(() => {
    if (!uid) return;
    const ping = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      pingOnline(uid, { name, avatar }, onlineStatus, openRoom).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 60_000);
    const onVis = () => (document.visibilityState === 'hidden' ? leaveOnline(uid).catch(() => {}) : ping());
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    const appSub = Platform.OS !== 'web' ? AppState.addEventListener('change', (st) => (st === 'active' ? ping() : st === 'background' && leaveOnline(uid).catch(() => {}))) : null;
    return () => {
      clearInterval(id);
      appSub?.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    };
  }, [uid, name, avatar, onlineStatus, openRoom]);

  // quem "pilota" os bots e os ausentes: o 1º jogador de verdade que está na mesa
  const driverUid = (() => {
    const g = room?.game;
    if (!room || !g) return null;
    const p = g.players.find((pl) => !isBot(pl.uid) && !isAway(room, pl.uid));
    return p?.uid ?? null;
  })();

  // ausente na vez dele → jogada automática rápida (o servidor confere)
  const lastAwayMove = useRef(-1);
  useEffect(() => {
    const g = room?.game;
    if (!room || !g || !uid || driverUid !== uid || g.phase !== 'playing') return;
    const seat = g.redealOffer?.length ? g.redealOffer[0] : g.turn;
    const who = g.players[seat]?.uid;
    if (!who || isBot(who) || who === uid || !isAway(room, who)) return;
    const id = setTimeout(() => {
      lastAwayMove.current = g.moveNo;
      sendTimeout(room.code, g.moveNo).catch(() => {});
    }, 1800);
    return () => clearTimeout(id);
  }, [room?.game?.moveNo, room?.game?.phase, driverUid, tick, uid]);

  // avisos para a mesa: saiu (automático) / voltou / desistiu
  const [toast, setToast] = useState<{ text: string; at: number; global?: boolean } | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const awayPrev = useRef<Record<string, boolean>>({});
  useEffect(() => {
    const g = room?.game;
    if (!room || !g || !playing) {
      awayPrev.current = {};
      return;
    }
    for (const p of g.players) {
      if (isBot(p.uid) || p.uid === uid) continue;
      const now = isAway(room, p.uid);
      const before = awayPrev.current[p.uid];
      if (before !== undefined && now !== before && !room.quit?.[p.uid]) {
        setToast({ text: now ? `${p.name} saiu da mesa — jogando no automático até voltar` : `${p.name} voltou para a mesa`, at: Date.now() });
      }
      awayPrev.current[p.uid] = now;
    }
  }, [room, tick]);
  useEffect(() => {
    if (room?.notice && Date.now() - room.notice.at < 15000) setToast(room.notice);
  }, [room?.notice?.at]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast?.at]);

  // reserva de quem pilota (vigia): se a vez do bot/ausente não andar, qualquer jogador de verdade
  // na mesa joga por ele — inclusive o próprio piloto, se a jogada dele falhou. Conta o tempo pelo
  // relógio deste celular (desde que viu a jogada), não pelo horário gravado por outro aparelho,
  // e tenta de novo a cada 5 s; o servidor só aceita uma jogada por vez (confere o número da jogada).
  const myRealIdx = room?.game ? room.game.players.filter((pl) => !isBot(pl.uid)).findIndex((pl) => pl.uid === uid) : -1;
  const moveSeen = useRef<{ moveNo: number; at: number }>({ moveNo: -1, at: 0 });
  useEffect(() => {
    const g = room?.game;
    if (!room || !g || !uid || g.phase !== 'playing' || myRealIdx < 0) return;
    if (moveSeen.current.moveNo !== g.moveNo) moveSeen.current = { moveNo: g.moveNo, at: Date.now() };
    const seat = g.redealOffer?.length ? g.redealOffer[0] : g.turn;
    const who = g.players[seat]?.uid;
    if (!who || who === uid) return;
    const bot = isBot(who);
    if (!bot && !isAway(room, who)) return; // vez de alguém presente: o cronômetro de 25 s resolve
    const moveNo = g.moveNo;
    const wait = (driverUid === uid ? 6000 : 5000 + myRealIdx * 1000) - (Date.now() - moveSeen.current.at);
    const id = setTimeout(() => {
      const cur = roomLatest.current?.game;
      if (!cur || cur.moveNo !== moveNo || cur.phase !== 'playing') return;
      if (!bot) return void sendTimeout(room.code, moveNo).catch(() => {});
      if (cur.redealOffer?.length) sendAction(room.code, who, botRedealChoice(cur, seat), moveNo).catch(() => {});
      else sendAction(room.code, who, botAction(cur), moveNo).catch(() => {});
    }, Math.max(0, wait));
    return () => clearTimeout(id);
  }, [room?.game?.moveNo, room?.game?.phase, driverUid, tick, uid]);

  // mesa online com bots: quem pilota a mesa joga por eles
  const lastBotMove = useRef(-1);
  // jogada do bot que falhou (rede/conflito com outro celular): tenta de novo em vez de esperar o cronômetro
  const [botRetry, setBotRetry] = useState(0);
  const retryBot = (moveNo: number) => () => {
    if (lastBotMove.current === moveNo) lastBotMove.current = -1;
    setTimeout(() => setBotRetry((n) => n + 1), 1200);
  };
  useEffect(() => {
    const g = room?.game;
    if (!room || !g || !uid || driverUid !== uid || g.phase !== 'playing') return;
    // bot com 5 dobres decide se volta a mão
    const botSeat = (g.redealOffer ?? []).find((i) => isBot(g.players[i].uid));
    if (botSeat !== undefined) {
      const id = setTimeout(() => sendAction(room.code, g.players[botSeat].uid, botRedealChoice(g, botSeat), g.moveNo).catch(retryBot(-2)), 1800);
      return () => clearTimeout(id);
    }
    if (g.redealOffer?.length) return;
    const botUid = g.players[g.turn].uid;
    if (!isBot(botUid) || lastBotMove.current === g.moveNo) return;
    const id = setTimeout(() => {
      lastBotMove.current = g.moveNo;
      sendAction(room.code, botUid, botAction(g), g.moveNo).catch(retryBot(g.moveNo));
    }, 1400 + Math.random() * 1000 + (g.chain.length <= 1 ? 1600 : 0));
    return () => clearTimeout(id);
  }, [room?.game?.moveNo, room?.game?.phase, uid, driverUid, botRetry]);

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

  // atualização obrigatória (só no app Android): config/textos → versaoMinima. Nunca no meio de uma partida.
  const { versaoMinima } = useTexts();
  const emPartida = !!room?.game && room.status !== 'lobby';
  if (Platform.OS === 'android' && versaoMinima > VERSAO && !emPartida) return <UpdateRequired minima={versaoMinima} />;

  // contra bots funciona mesmo sem internet / sem login
  if (otherTab)
    return (
      <View style={[rs.bg, { backgroundColor: '#04212c' }]}>
        <StatusBar hidden />
        <View style={rs.box}>
          <Text style={rs.title}>Mesa {otherTab} aberta 👍</Text>
          <Text style={rs.txt}>O Clube do Dominó já estava aberto em outra aba, e a mesa abriu lá. Pode fechar esta aba.</Text>
          <Pressable
            onPress={() => {
              setInvite(otherTab);
              setOtherTab(null);
            }}
            style={[rs.btn, { marginTop: 16 }]}
          >
            <Text style={rs.btnTxt}>Jogar nesta aba</Text>
          </Pressable>
        </View>
      </View>
    );
  if (admin && isAdmin)
    return (
      <>
        <StatusBar hidden />
        <AdminScreen onBack={() => setAdmin(false)} />
      </>
    );
  // 1º a abertura com o logo; depois a entrada (Google ou visitante); depois o menu
  if (!splashDone)
    return (
      <>
        <StatusBar hidden />
        <SplashScreen onDone={() => setSplashDone(true)} />
      </>
    );
  if (club)
    return (
      <>
        <StatusBar hidden />
        <ClubScreen onBack={() => setClub(false)} />
        <ExitApp />
      </>
    );
  if (handoff)
    return (
      <>
        <StatusBar hidden />
        <SafariLoginScreen
          code={handoff}
          onSkip={() => {
            setHandoff(null);
            if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
          }}
        />
      </>
    );
  if (ranking)
    return (
      <>
        <StatusBar hidden />
        <RankingScreen uid={uid} onBack={() => setRanking(false)} />
        <ExitApp />
      </>
    );
  if (course)
    return (
      <>
        <StatusBar hidden />
        <CourseScreen name={course.name} avatar={course.avatar} photo={course.photo} uid={uid} onExit={() => setCourse(null)} />
      </>
    );
  if (local)
    return (
      <>
        <StatusBar hidden />
        <LocalGame name={name || 'Você'} avatar={avatar} photo={photo} opt={local} uid={uid} onExit={() => setLocal(null)} />
      </>
    );

  const needLogin = profileLoaded && choice !== undefined && gateNeeded && uid;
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
        {safariOffer && (
          <SafariOffer
            onSafari={() => {
              setSafariOffer(false);
              loginGoogle({ name, avatar, photo }, true);
            }}
            onClose={() => setSafariOffer(false)}
          />
        )}
        <ExitApp />
      </>
    );
  }

  if ((!uid && !error) || (googleLoginAvailable && choice === undefined)) {
    return (
      <View style={{ flex: 1, backgroundColor: '#04212c', justifyContent: 'center' }}>
        <ActivityIndicator color="#ffd84a" />
      </View>
    );
  }

  const leaveNow = () => {
    if (code && uid) leaveRoom(code, uid).catch(() => {});
    setCode(null);
    setRoom(null);
  };
  const exit = () => {
    const live = !!room?.game && room.status !== 'lobby' && room.game.phase !== 'gameOver';
    if (live) {
      setConfirmQuit(true); // no meio da partida: pergunta antes (sair = desistir)
      return;
    }
    // fim do raio: sair = votar "não" na revanche (a mesa fica sabendo)
    if (code && uid && room?.game?.phase === 'gameOver') voteRematch(code, uid, false).catch(() => {});
    saveActiveRoom(null);
    leaveNow();
  };
  const quitNow = () => {
    setConfirmQuit(false);
    if (code && uid) quitGame(code, uid, name || 'Jogador').catch(() => {});
    saveActiveRoom(null);
    leaveNow();
  };

  return (
    <>
      <StatusBar hidden />
      {safariOffer && (
        <SafariOffer
          onSafari={() => {
            setSafariOffer(false);
            loginGoogle({ name, avatar, photo }, true);
          }}
          onClose={() => setSafariOffer(false)}
        />
      )}
      {!code || !room || !uid ? (
        <HomeScreen
          busy={busy}
          error={error}
          defaultName={name}
          defaultAvatar={avatar}
          defaultPhoto={photo}
          defaultCode={invite ?? ''}
          onRanking={() => setRanking(true)}
          onClub={() => setClub(true)}
          onAdmin={isAdmin ? () => setAdmin(true) : undefined}
          google={google}
          onGoogle={loginGoogle}
          onSignOut={() =>
            run(async () => {
              await signOutGoogle();
              setChoice(null); // volta para a tela de entrada
              saveLoginChoice(null);
            })
          }
          onDeleteAccount={() => setConfirmDelete(true)}
          myUid={uid}
          onInviteOnline={async (p, opt, person) => {
            if (!uid) throw new Error('Sem conexão com o servidor.');
            remember(p);
            const c = await createInviteRoom({ uid, ...p }, opt);
            await callOnline(c, modeLabel(opt), person, p);
            setCode(c);
          }}
          onCourse={(p) => setCourse({ name: p.name.trim(), avatar: p.avatar, photo: p.photo })}
          onBots={(p, opt) => {
            remember(p);
            setLocal(opt);
            if (uid) countGame(uid, 'botGames').catch(() => {});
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
              setCode(await joinRoom(c, { uid, ...p }));
            })
          }
        />
      ) : room.status === 'lobby' || !room.game ? (
        <LobbyScreen
          room={room}
          uid={uid}
          error={error}
          onLeave={exit}
          onFillBots={(level) => run(() => fillWithBots(room.code, uid, level))}
          onInvite={() => markInvited(room.code).catch(() => {})}
          myUid={uid}
          onCallOnline={(person) => callOnline(room.code, modeLabel(room), person)}
          onExpired={() => {
            closeExpiredRoom(room.code).catch(() => {});
            saveActiveRoom(null);
            setCode(null);
            setRoom(null);
            setError('Mesa encerrada: ninguém entrou em 5 minutos.');
          }}
        />
      ) : (
        <GameScreen
          room={room}
          uid={uid}
          onAction={async (a) => {
            // minha jogada: se foi aceita mas a tela não mudou em 2,5 s, a escuta parou → relê
            const before = room.game?.moveNo ?? -1;
            try {
              await sendAction(room.code, uid, a);
            } catch (e) {
              refreshRoom('erro');
              throw e;
            }
            setTimeout(() => {
              if ((roomLatest.current?.game?.moveNo ?? -1) === before) refreshRoom('sem eco');
            }, 2500);
          }}
          onTimeout={(moveNo) => sendTimeout(room.code, moveNo).catch(() => {})}
          onBubble={(t) => sendBubble(room.code, uid, t).catch(() => {})}
          onRematch={() => run(() => rematch(room.code, uid))}
          onExit={exit}
        />
      )}
      {(!room || !room.game || room.status === 'lobby') && <ExitApp />}
      {toast && ((code && playing) || toast.global) && (
        <View style={rs.toastWrap} pointerEvents="none">
          <View style={rs.toast}>
            <Text style={rs.toastTxt}>{toast.text}</Text>
          </View>
        </View>
      )}
      {confirmDelete && (
        <View style={rs.bg}>
          <View style={rs.box}>
            <Text style={rs.title}>Excluir sua conta?</Text>
            <Text style={rs.txt}>Apaga seu perfil, sua posição nos rankings e o registro do curso. Não dá para desfazer.</Text>
            <View style={{ flexDirection: 'row', marginTop: 14 }}>
              <Pressable style={rs.btn} onPress={() => setConfirmDelete(false)}>
                <Text style={rs.btnTxt}>CANCELAR</Text>
              </Pressable>
              <Pressable
                style={[rs.btn, { backgroundColor: '#c0392b', borderBottomColor: '#7a1f16' }]}
                onPress={() => {
                  setConfirmDelete(false);
                  run(async () => {
                    // 1º apaga os dados (precisa estar logado), depois a conta; erro aparece na tela
                    if (uid) await deleteMyData(uid);
                    await deleteAccount();
                    setChoice(null);
                    saveLoginChoice(null);
                    setToast({ text: '✅ Conta e dados excluídos.', at: Date.now(), global: true });
                  });
                }}
              >
                <Text style={rs.btnTxt}>EXCLUIR</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {invite2 && !code && !local && !course && Date.now() - invite2.at < INVITE_MS && (
        <View style={rs.bg}>
          <View style={rs.box}>
            <Text style={rs.title}>🎲 {invite2.fromName} te chamou para jogar!</Text>
            <Text style={rs.txt}>Partida {invite2.mode} online. Bora?</Text>
            <View style={{ flexDirection: 'row', marginTop: 14 }}>
              <Pressable
                style={[rs.btn, { backgroundColor: '#6a6478', borderBottomColor: '#4a4458' }]}
                onPress={() => {
                  clearInvite(uid!).catch(() => {});
                  setInvite2(null);
                }}
              >
                <Text style={rs.btnTxt}>AGORA NÃO</Text>
              </Pressable>
              <Pressable
                style={[rs.btn, { backgroundColor: '#4dbb2a', borderBottomColor: '#2d7d14' }]}
                onPress={() => {
                  const inv = invite2;
                  setInvite2(null);
                  if (Date.now() - inv.at >= INVITE_MS) {
                    clearInvite(uid!).catch(() => {});
                    setError('Esse convite venceu. Peça para chamar de novo.');
                    return;
                  }
                  run(async () => {
                    const c = await joinRoom(inv.room, { uid: uid!, name: name || 'Jogador', avatar, photo });
                    clearInvite(uid!).catch(() => {}); // só apaga depois de entrar (QA-05)
                    setCode(c);
                  });
                }}
              >
                <Text style={rs.btnTxt}>ENTRAR</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {confirmQuit && code && (
        <View style={rs.bg}>
          <View style={rs.box}>
            <Text style={rs.title}>Desistir da partida?</Text>
            <Text style={rs.txt}>A mesa vai ser avisada que você desistiu e sua cadeira joga no automático até o fim.</Text>
            <View style={{ flexDirection: 'row', marginTop: 14 }}>
              <Pressable style={rs.btn} onPress={() => setConfirmQuit(false)}>
                <Text style={rs.btnTxt}>CONTINUAR JOGANDO</Text>
              </Pressable>
              <Pressable style={[rs.btn, { backgroundColor: '#c0392b', borderBottomColor: '#7a1f16' }]} onPress={quitNow}>
                <Text style={rs.btnTxt}>DESISTIR</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {resume && !code && (
        <View style={rs.bg}>
          <View style={rs.box}>
            <Text style={rs.title}>Partida em andamento</Text>
            <Text style={rs.txt}>Você saiu no meio da partida da mesa {resume}. Quer voltar para ela?</Text>
            <View style={{ flexDirection: 'row', marginTop: 14 }}>
              <Pressable
                style={[rs.btn, { backgroundColor: '#6a6478', borderBottomColor: '#4a4458' }]}
                onPress={() => {
                  setResume(null);
                  saveActiveRoom(null);
                }}
              >
                <Text style={rs.btnTxt}>NÃO</Text>
              </Pressable>
              <Pressable
                style={rs.btn}
                onPress={() => {
                  const c = resume;
                  setResume(null);
                  setCode(c);
                }}
              >
                <Text style={rs.btnTxt}>SIM, VOLTAR</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </>
  );
}

const rs = StyleSheet.create({
  bg: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  box: { backgroundColor: '#2a2342', borderRadius: 16, padding: 20, borderWidth: 2, borderColor: '#4a3f72', alignItems: 'center', maxWidth: 420 },
  title: { color: '#ffd84a', fontWeight: '900', fontSize: 20, marginBottom: 6 },
  txt: { color: '#fff', fontSize: 15, textAlign: 'center' },
  btn: { marginHorizontal: 8, backgroundColor: '#4dbb2a', borderRadius: 10, paddingHorizontal: 22, paddingVertical: 10, borderBottomWidth: 4, borderBottomColor: '#2d7d14' },
  btnTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  toastWrap: { position: 'absolute', top: 70, left: 0, right: 0, alignItems: 'center', zIndex: 45 },
  toast: { backgroundColor: 'rgba(20,16,36,0.92)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9, borderWidth: 2, borderColor: '#ffd84a', maxWidth: 460 },
  toastTxt: { color: '#fff', fontWeight: '800', fontSize: 14, textAlign: 'center' },
});
