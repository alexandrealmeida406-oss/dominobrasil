// Tela inicial — cartão do modo "Clube do Dominó" com JOGAR ONLINE / CONTRA BOTS,
// perfil (avatar + apelido, salvos no celular) e a barra inferior de opções.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
const LOGO = require('../../../assets/logo.png');
import { isRotated } from '../webScale';
import FaceAvatar, { AVATARS } from '../components/avatars';
import { RoomOptions } from '../online';
import { RaioCross } from '../components/Raio';
import { pickProfilePhoto } from '../photo';
import { Profile } from '../storage';
import { googleLoginAvailable } from '../firebase';
import { useTexts } from '../texts';
import { abrirAtualizacao, CANAL, VERSAO } from '../version';
import { BotLevel } from '../engine';

interface Props {
  busy: boolean;
  error: string | null;
  defaultName: string;
  defaultAvatar: string;
  defaultPhoto?: string;
  defaultCode?: string;
  onCreate: (p: Profile, opt: RoomOptions) => void;
  onJoin: (p: Profile, code: string) => void;
  onBots: (p: Profile, opt: RoomOptions) => void;
  onCourse?: (p: Profile) => void;
  onRanking: () => void;
  onClub?: () => void;
  onAdmin?: () => void; // só aparece para a conta do administrador
  google: { name: string; email: string } | null;
  onGoogle: (p: Profile) => void;
  onGoogleSafari?: (p: Profile) => void; // atalho do iPhone: plano B, entrar pelo Safari
  onSignOut: () => void;
  onDeleteAccount?: () => void;
}

const LEVELS: { key: BotLevel; label: string; icon: string; sub: string; color: string; dark: string }[] = [
  { key: 'facil', label: 'Fácil', icon: '🙂', sub: 'o bot de sempre', color: '#2e9e5b', dark: '#1d6b3c' },
  { key: 'medio', label: 'Médio', icon: '🤔', sub: 'conta pedra e trava', color: '#d98b1c', dark: '#9a600f' },
  { key: 'dificil', label: 'Difícil', icon: '😈', sub: 'pensa a partida inteira', color: '#c33b3b', dark: '#862525' },
];

const MODES = [
  { key: '2', label: '2', capacity: 2 as const, teams: false },
  { key: '2x2', label: '2X2', capacity: 4 as const, teams: true },
  { key: '4', label: '4', capacity: 4 as const, teams: false },
];

/** Abre onde atualizar: Play Store (app da Play) ou a página do APK (app baixado do site). */
export default function HomeScreen({ busy, error, defaultName, defaultAvatar, defaultPhoto, defaultCode, onCreate, onJoin, onBots, onCourse, onRanking, onClub, onAdmin, google, onGoogle, onGoogleSafari, onSignOut, onDeleteAccount }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const [name, setName] = useState(defaultName);
  const [avatar, setAvatar] = useState(defaultAvatar);
  const [cardY, setCardY] = useState(0); // onde o cartão começa (para não invadir a barra de baixo)
  const [photo, setPhoto] = useState(defaultPhoto ?? '');
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [levelPick, setLevelPick] = useState(false); // escolha do nível antes do jogo contra bots
  const [level, setLevel] = useState<BotLevel>('facil'); // sempre começa no Fácil (o bot de sempre)
  const [code, setCode] = useState(defaultCode ?? ''); // vem preenchido quando chega por convite
  const target = 4; // raio de 4
  const [mode, setMode] = useState('2x2');
  const okName = name.trim().length >= 2;
  const mesa = code.trim().toUpperCase(); // código da mesa em maiúsculas só na hora de usar
  // celular (qualquer tamanho, em pé ou deitado): sempre a barra de cima compacta, para não ficar
  // trocando de forma; a barra completa ("🏆 RANKING") é só para computador/tela grande
  const touch =
    Platform.OS !== 'web' || (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  const narrow = W < 780 || touch;

  // iPhone: link do WhatsApp sempre abre no Safari (não no app da tela inicial). Avisa e copia o código.
  const iosBrowser =
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    /iPhone|iPad|iPod/.test(navigator.userAgent) &&
    !(navigator as any).standalone &&
    !(typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches);
  const [iosTip, setIosTip] = useState(true);
  // app do iPhone (tela inicial) com o sistema em pé: o iOS mostra hora/bateria. Em tela cheia só deitando o
  // celular com o "Bloqueio de Rotação" desligado.
  const iosApp =
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    /iPhone|iPod/.test(navigator.userAgent) &&
    ((navigator as any).standalone || (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches));
  const [rotTip, setRotTip] = useState(() => {
    try {
      return sessionStorage.getItem('rotTip') !== 'off';
    } catch {
      return true;
    }
  });
  const showRotTip = iosApp && rotTip && isRotated();
  const [copied, setCopied] = useState(false);
  const copyCode = async () => {
    try {
      await (navigator as any).clipboard.writeText(code.trim().toUpperCase());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const { aviso, versaoAtual } = useTexts(); // recado editável no Firebase (config/textos → aviso) // celular pequeno deitado: barra de cima compacta
  const m = MODES.find((x) => x.key === mode)!;
  const opt: RoomOptions = { capacity: m.capacity, teams: m.teams, target };

  // o perfil salvo pode chegar depois da 1ª renderização
  useEffect(() => {
    if (defaultName) setName(defaultName); // ex.: nome do Google ao entrar com a conta
  }, [defaultName]);
  useEffect(() => setAvatar((a) => a || defaultAvatar), [defaultAvatar]);
  useEffect(() => {
    if (defaultPhoto) setPhoto(defaultPhoto); // ex.: foto do Google ao entrar com a conta
  }, [defaultPhoto]);
  const profile = (): Profile => ({ name: name.trim(), avatar, photo });

  return (
    <View style={styles.root}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#021a24' }]} />
      <View style={[styles.glow, { width: W, height: H * 0.9, left: 0, top: -H * 0.2, borderRadius: W }]} />

      {/* topo: perfil + entrar com código */}
      <View style={[styles.topBar, { minHeight: H * 0.15 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
          <Pressable onPress={() => setPicker(true)} style={styles.avatarBtn}>
            <FaceAvatar id={avatar} photo={photo} size={H * 0.11} />
            <View style={styles.editDot}>
              <Text style={{ fontSize: 10 }}>✏️</Text>
            </View>
          </Pressable>
          <View style={{ marginLeft: 10 }}>
            <Text style={styles.fieldLbl}>Apelido</Text>
            <TextInput disableFullscreenUI value={name} onChangeText={setName} placeholder="Seu nome" placeholderTextColor="#9a8fb0" style={[styles.input, narrow && styles.inputNarrow]} maxLength={14} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0, marginHorizontal: 6 }}>
          {onAdmin && (
            <Pressable onPress={onAdmin} hitSlop={10} style={[styles.rankBtn, styles.adminBtn, narrow && { paddingHorizontal: 12, paddingVertical: 8 }]}>
              <Text style={[styles.rankTxt, { color: '#fff' }, narrow && { fontSize: 13 }]}>{narrow ? '📊' : '📊 PAINEL'}</Text>
            </Pressable>
          )}
          <Pressable onPress={onRanking} hitSlop={10} style={[styles.rankBtn, narrow && { paddingHorizontal: 12, paddingVertical: 8 }]}>
            <Text style={[styles.rankTxt, narrow && { fontSize: 13 }]}>{narrow ? '🏆' : '🏆 RANKING'}</Text>
          </Pressable>
          {googleLoginAvailable &&
            (google ? (
              <View style={styles.account}>
                {!narrow && <Text style={styles.accountTxt}>✓ {(google.name || google.email).split(' ')[0]}</Text>}
                {narrow && <Text style={styles.accountTxt}>✓</Text>}
                <Pressable onPress={onSignOut} disabled={busy} hitSlop={8}>
                  <Text style={styles.accountOut}>Sair da conta</Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ alignItems: 'center', marginLeft: 10 }}>
                <Pressable disabled={busy} onPress={() => onGoogle(profile())} style={[styles.googleBtn, busy && { opacity: 0.5 }]}>
                  <Text style={styles.googleG}>G</Text>
                  <Text style={styles.googleTxt}>{narrow ? 'Entrar' : 'Entrar com Google'}</Text>
                </Pressable>
                {onGoogleSafari ? (
                  <Pressable onPress={() => onGoogleSafari(profile())} disabled={busy} hitSlop={6}>
                    <Text style={[styles.anonTxt, { textDecorationLine: 'underline' }]}>bloqueou? pelo Safari</Text>
                  </Pressable>
                ) : (
                  !narrow && <Text style={styles.anonTxt}>ou jogue sem conta</Text>
                )}
              </View>
            ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TextInput
            disableFullscreenUI // Android deitado: não abre o teclado em tela cheia
            value={code}
            onChangeText={setCode} // sem mexer no texto enquanto digita (o teclado do iPhone se perdia)
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            placeholder="CÓDIGO"
            placeholderTextColor="#9a8fb0"
            autoCapitalize="characters"
            maxLength={5}
            style={[styles.input, narrow ? styles.inputNarrow : { width: 140, minWidth: 120 }, { letterSpacing: 1, textAlign: 'center', textTransform: 'uppercase' }]}
          />
          <Pressable
            disabled={!okName || mesa.length !== 5 || busy}
            onPress={() => onJoin(profile(), mesa)}
            style={[styles.smallBtn, narrow && { paddingHorizontal: 9, marginLeft: 5 }, (!okName || mesa.length !== 5 || busy) && { opacity: 0.4 }]}
          >
            <Text style={styles.smallBtnTxt}>ENTRAR</Text>
          </Pressable>
        </View>
      </View>

      {/* cartão do modo */}
      <View style={{ alignItems: 'center', marginTop: H * 0.02 }} onLayout={(e) => setCardY(e.nativeEvent.layout.y)}>
        <View style={[styles.modeCard, { width: W * 0.27, minWidth: 200, height: Math.min(H * 0.47 + (onCourse ? (H < 520 ? H * 0.05 : H * 0.1) : 0), cardY ? H * 0.73 - cardY - 8 : 9999) }]}>
          {/* logo do Clube (fundo transparente) no centro do menu */}
          <Image source={LOGO} style={styles.logo} resizeMode="contain" />
          {/* aviso dentro do cartão (antes flutuava por cima do botão do curso) */}
          {!okName && (
            <Text style={styles.hintCard} numberOfLines={2}>
              {mesa.length === 5 ? `Digite seu apelido e toque ENTRAR (mesa ${mesa})` : '👆 Digite seu apelido para jogar'}
            </Text>
          )}
          <Pressable disabled={!okName || busy} onPress={() => onCreate(profile(), opt)} style={[styles.play, { marginTop: 10, marginBottom: 6 }, H < 520 && styles.playSmall, (!okName || busy) && { opacity: 0.45 }]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.playTxt}>JOGAR ONLINE</Text>}
          </Pressable>
          <Pressable disabled={!okName || busy} onPress={() => {
              setLevel('facil');
              setLevelPick(true);
            }} style={[styles.play, styles.botBtn, H < 520 && styles.playSmall, (!okName || busy) && { opacity: 0.45 }]}>
            <Text style={[styles.playTxt, { color: '#fff' }]}>CONTRA BOTS</Text>
          </Pressable>
          {onCourse && (
            <Pressable disabled={busy} onPress={() => onCourse(profile())} style={[styles.play, styles.courseBtn, { marginTop: 6 }, H < 520 && styles.playSmall]}>
              <Text style={[styles.playTxt, { color: '#2b1838' }]}>🎓 CURSO DOMINÓ</Text>
            </Pressable>
          )}
        </View>
      </View>
      {/* recado do Firebase: no espaço livre à direita do cartão, dentro da mesa (não passa da barra de baixo) */}
      {!!aviso && (
        <View pointerEvents="none" style={[styles.aviso, { top: H * 0.2, right: W * 0.025, width: W * 0.3, maxHeight: H * 0.5 }]}>
          <Text style={styles.avisoTxt} numberOfLines={6}>
            📣 {aviso}
          </Text>
        </View>
      )}
      {/* avisos acima da barra de baixo (antes ficavam escondidos atrás dela) */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: H * 0.275, alignItems: 'center', zIndex: 5 }} pointerEvents="none">
        {error && <Text style={styles.error}>{error}</Text>}
      </View>

      {iosBrowser && iosTip && (
        <View style={[styles.iosTip, { top: H * 0.17, left: W * 0.03, width: W * 0.3 }]}>
          <Text style={styles.iosTipTitle}>📲 Você está no Safari</Text>
          {code.trim().length === 5 ? (
            <Text style={styles.iosTipTxt}>
              Tem o app <Text style={{ fontWeight: '900' }}>Clube do Dominó</Text> na tela inicial? Copie o código{' '}
              <Text style={{ color: '#ffd84a', fontWeight: '900' }}>{code.trim().toUpperCase()}</Text>, abra o app e cole em CÓDIGO.
            </Text>
          ) : (
            <Text style={styles.iosTipTxt}>
              Para jogar como app: toque em Compartilhar → <Text style={{ fontWeight: '900' }}>Adicionar à Tela de Início</Text>, e abra pelo ícone.
            </Text>
          )}
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            {code.trim().length === 5 && (
              <Pressable onPress={copyCode} style={[styles.iosTipBtn, { backgroundColor: '#4dbb2a' }]}>
                <Text style={styles.iosTipBtnTxt}>{copied ? '✓ COPIADO' : 'COPIAR CÓDIGO'}</Text>
              </Pressable>
            )}
            <Pressable onPress={() => setIosTip(false)} style={styles.iosTipBtn}>
              <Text style={styles.iosTipBtnTxt}>JOGAR AQUI</Text>
            </Pressable>
          </View>
        </View>
      )}

      {showRotTip && (
        <View style={[styles.iosTip, { top: H * 0.17, left: W * 0.03, width: W * 0.3 }]}>
          <Text style={styles.iosTipTitle}>📱 Quer tela cheia?</Text>
          <Text style={styles.iosTipTxt}>
            Desligue o <Text style={{ fontWeight: '900' }}>Bloqueio de Rotação</Text> (Central de Controle, o cadeado com a setinha) e deite o celular. Aí some
            a barra de hora e bateria.
          </Text>
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            <Pressable
              onPress={() => {
                setRotTip(false);
                try {
                  sessionStorage.setItem('rotTip', 'off');
                } catch {}
              }}
              style={styles.iosTipBtn}
            >
              <Text style={styles.iosTipBtnTxt}>ENTENDI</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* barra inferior */}
      <View style={[styles.bottom, { height: H * 0.27 }]}>
        {Platform.OS === 'android' ? (
          // app Android: tocar abre a loja para atualizar (Play) ou a página do APK; destaca quando há versão nova
          <Pressable onPress={abrirAtualizacao} style={[styles.versaoBtn, versaoAtual > VERSAO && styles.versaoNova]} hitSlop={8}>
            <Text style={[styles.versaoTxt, versaoAtual > VERSAO && { color: '#1a1200' }]}>
              {versaoAtual > VERSAO ? `⬆️ Nova versão (v${versaoAtual}) · Atualizar` : `v${VERSAO} · Atualizar app`}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.versao} pointerEvents="none">v{VERSAO}</Text>
        )}
        {onClub && (
          <Pressable onPress={onClub} hitSlop={8} style={[styles.clubBig, narrow && { paddingHorizontal: 8, paddingVertical: 5 }]}>
            <Text style={[styles.clubBigIcon, narrow && { fontSize: 17 }]}>📖</Text>
            <Text style={[styles.clubBigTxt, narrow && { fontSize: 11, lineHeight: 13 }]}>{'História do\nClube do Dominó'}</Text>
          </Pressable>
        )}
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.segTitle}>Placar</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <RaioCross wins={3} size={H * 0.1} />
            <Text style={[styles.ruleTxt, { marginLeft: 10 }]}>Raio de 4</Text>
          </View>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.segTitle}>Regra</Text>
          <Text style={styles.ruleTxt}>Sai o dobre de sena · parceirada</Text>
        </View>
        <Segment title="Quantidade dos jogadores" options={MODES.map((x) => x.label)} value={m.label} onChange={(v) => setMode(MODES.find((x) => x.label === v)!.key)} width={W * 0.24} />
      </View>

      {/* nível dos bots: aparece ao tocar CONTRA BOTS */}
      <Modal transparent visible={levelPick} animationType="fade" supportedOrientations={['landscape']} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={styles.pickBg} onPress={() => setLevelPick(false)}>
          <Pressable onPress={() => {}} style={[styles.pickBox, { width: Math.min(W * 0.62, 520) }]}>
            <Text style={styles.pickTitle}>Nível dos bots</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
              {LEVELS.map((l) => {
                const on = l.key === level;
                return (
                  <Pressable
                    key={l.key}
                    onPress={() => setLevel(l.key)}
                    style={[styles.levelBtn, on ? { backgroundColor: l.color, borderBottomColor: l.dark, borderColor: '#fff' } : styles.levelOff]}
                  >
                    <Text style={styles.levelIcon}>{l.icon}</Text>
                    <Text style={styles.levelTxt}>{on ? '✓ ' : ''}{l.label}</Text>
                    <Text style={styles.levelSub}>{l.sub}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => {
                setLevelPick(false);
                onBots(profile(), { ...opt, botLevel: level });
              }}
              style={[styles.play, styles.botBtn, { marginTop: 12, alignSelf: 'center', paddingHorizontal: 40 }]}
            >
              <Text style={[styles.playTxt, { color: '#fff' }]}>JOGAR</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* escolha de avatar */}
      <Modal transparent visible={picker} animationType="fade" supportedOrientations={['landscape']} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={styles.pickBg} onPress={() => setPicker(false)}>
          <View style={[styles.pickBox, { width: W * 0.62 }]}>
            <Text style={styles.pickTitle}>Escolha seu avatar</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 8 }}>
              <Pressable
                style={[styles.smallBtn, { marginLeft: 0 }]}
                onPress={async () => {
                  setPhotoErr(null);
                  try {
                    const f = await pickProfilePhoto();
                    if (f) {
                      setPhoto(f);
                      setPicker(false);
                    }
                  } catch (e: any) {
                    setPhotoErr(e?.message ?? 'Não consegui abrir as fotos');
                  }
                }}
              >
                <Text style={styles.smallBtnTxt}>📷 USAR MINHA FOTO</Text>
              </Pressable>
              {!!photo && (
                <Pressable style={[styles.smallBtn, { backgroundColor: '#6a6478', borderBottomColor: '#4a4458' }]} onPress={() => setPhoto('')}>
                  <Text style={styles.smallBtnTxt}>Tirar foto</Text>
                </Pressable>
              )}
            </View>
            {photoErr && <Text style={{ color: '#ff8a80', textAlign: 'center', marginBottom: 6 }}>{photoErr}</Text>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
              {AVATARS.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => {
                    setAvatar(a.id);
                    setPhoto('');
                    setPicker(false);
                  }}
                  style={[styles.pickItem, a.id === avatar && !photo && styles.pickOn]}
                >
                  <FaceAvatar id={a.id} size={H * 0.15} />
                </Pressable>
              ))}
            </View>
            {onDeleteAccount && (
              <Pressable
                onPress={() => {
                  setPicker(false);
                  onDeleteAccount();
                }}
                hitSlop={8}
                style={{ alignSelf: 'center', marginTop: 8 }}
              >
                <Text style={{ color: '#ff9a8a', fontSize: 12, textDecorationLine: 'underline' }}>Excluir minha conta e meus dados</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

function Segment({ title, options, value, onChange, width }: { title: string; options: string[]; value: string; onChange: (v: string) => void; width: number }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={styles.segTitle}>{title}</Text>
      <View style={[styles.seg, { width }]}>
        {options.map((o) => (
          <Pressable key={o} onPress={() => onChange(o)} style={[styles.segItem, o === value && styles.segOn]}>
            <Text style={[styles.segTxt, o === value && { color: '#fff' }]}>{o}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  glow: { position: 'absolute', backgroundColor: '#0f5f74', opacity: 0.4 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: '4%', backgroundColor: 'rgba(0,14,20,0.55)' },
  avatarBtn: { borderWidth: 3, borderColor: '#1d5a63', borderRadius: 100 },
  editDot: { position: 'absolute', right: -4, bottom: -2, backgroundColor: '#fff', borderRadius: 10, width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  fieldLbl: { color: '#cfc6e6', fontSize: 11, marginBottom: 2 },
  input: { backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, fontSize: 15, minWidth: 130, width: 140, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  clubBig: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0b3a4a', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1.5, borderColor: '#e2b23f', borderBottomWidth: 3, borderBottomColor: '#a8801c' },
  clubBigIcon: { fontSize: 20, marginRight: 6 },
  clubBigTxt: { color: '#fff', fontWeight: '800', fontSize: 13, lineHeight: 15 },
  clubBtn: { backgroundColor: '#0b3a4a', borderBottomColor: '#a8801c', marginRight: 8 },
  rankBtn: { backgroundColor: '#f2b51c', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 4, borderBottomColor: '#b07d0a' },
  aviso: { position: 'absolute', backgroundColor: 'rgba(20,16,36,0.85)', borderRadius: 12, borderWidth: 2, borderColor: '#ffd84a', paddingHorizontal: 12, paddingVertical: 8, zIndex: 6 },
  avisoTxt: { color: '#fff', fontWeight: '800', fontSize: 13, lineHeight: 18 },
  adminBtn: { backgroundColor: '#0f4a5c', marginRight: 8 },
  iosTip: { position: 'absolute', backgroundColor: 'rgba(20,16,36,0.94)', borderRadius: 12, borderWidth: 2, borderColor: '#2f8fe6', padding: 10, zIndex: 20 },
  iosTipTitle: { color: '#fff', fontWeight: '900', fontSize: 14, marginBottom: 3 },
  iosTipTxt: { color: '#e9e2fb', fontSize: 12, lineHeight: 16 },
  iosTipBtn: { backgroundColor: '#5a5560', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginRight: 6 },
  iosTipBtnTxt: { color: '#fff', fontWeight: '900', fontSize: 11 },
  inputNarrow: { width: 104, minWidth: 96, fontSize: 14, paddingHorizontal: 7 },
  rankTxt: { color: '#3a2400', fontWeight: '900', fontSize: 15 },
  googleBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  googleG: { color: '#4285F4', fontWeight: '900', fontSize: 16, marginRight: 6 },
  googleTxt: { color: '#3c4043', fontWeight: '800', fontSize: 13 },
  anonTxt: { color: '#b9b0cf', fontSize: 10, marginTop: 2 },
  account: { flexDirection: 'row', alignItems: 'center', marginLeft: 10, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, maxWidth: 230 },
  accountTxt: { color: '#d7f5dc', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  accountOut: { color: '#ffd84a', fontSize: 12, fontWeight: '900', marginLeft: 8 },
  smallBtn: { marginLeft: 8, backgroundColor: '#2f8fe6', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9, borderBottomWidth: 3, borderBottomColor: '#1a5fa6' },
  smallBtnTxt: { color: '#fff', fontWeight: '900' },
  modeCard: { backgroundColor: 'rgba(6,44,58,0.92)', borderRadius: 12, borderWidth: 3, borderColor: '#e2b23f', alignItems: 'center', overflow: 'visible' },
  logo: { width: '96%', flex: 1, minHeight: 40, marginTop: 6 },
  art: { width: '86%', flex: 1, marginTop: 8, borderRadius: 8, backgroundColor: '#1d7a3c', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 3, borderColor: '#6e3a1c' },
  ribbon: { width: '112%', backgroundColor: '#e2b23f', paddingVertical: 6, alignItems: 'center', borderWidth: 2, borderColor: '#8a6410', marginTop: -10, borderRadius: 4 },
  ribbonTxt: { color: '#04212c', fontWeight: '900', fontSize: 17, letterSpacing: 0.5 },
  playSmall: { paddingVertical: 4, marginTop: 4, marginBottom: 4 },
  play: { width: '86%', backgroundColor: '#4dbb2a', borderRadius: 8, paddingVertical: 7, alignItems: 'center', marginVertical: 8, borderBottomWidth: 4, borderBottomColor: '#2d7d14' },
  courseBtn: { backgroundColor: '#ffd84a', borderBottomColor: '#c9a21c' },
  botBtn: { backgroundColor: '#2f8fe6', borderBottomColor: '#1a5fa6', marginTop: 0 },
  playTxt: { color: '#123a06', fontWeight: '900', fontSize: 16 },
  hint: { color: '#f2d27a', fontSize: 12, fontWeight: '700' },
  hintCard: { color: '#ffe38a', fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 2, marginBottom: 2 },
  error: { color: '#ff8a80', marginTop: 2, fontSize: 12, textAlign: 'center', paddingHorizontal: 20 },
  versaoBtn: { position: 'absolute', left: 6, bottom: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  versaoNova: { backgroundColor: '#ffd84a' },
  versaoTxt: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '800' },
  versao: { position: 'absolute', left: 8, bottom: 3, color: 'rgba(255,255,255,0.45)', fontSize: 11, fontWeight: '700' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(3,30,40,0.95)', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', borderTopWidth: 2, borderTopColor: '#e2b23f', paddingBottom: 22 }, // espaço para o "Fechar app"
  segTitle: { color: '#cfe8da', fontWeight: '700', fontSize: 15, marginBottom: 6 },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 8, padding: 3 },
  segItem: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 6 },
  segOn: { backgroundColor: '#2f8fe6' },
  segTxt: { color: '#c9d6da', fontWeight: '800', fontSize: 16 },
  ruleTxt: { color: '#fff', fontWeight: '700' },
  pickBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  pickBox: { backgroundColor: '#062c3a', borderRadius: 16, padding: 14, borderWidth: 2, borderColor: '#e2b23f' },
  levelBtn: { alignItems: 'center', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: 6, flex: 1, borderBottomWidth: 4, borderWidth: 2 },
  levelOff: { backgroundColor: '#14414f', borderColor: 'transparent', borderBottomColor: '#0a2a34', opacity: 0.75 },
  levelIcon: { fontSize: 26 },
  levelTxt: { color: '#fff', fontWeight: '900', fontSize: 17, marginTop: 2 },
  levelSub: { color: '#fff', fontSize: 11, opacity: 0.9, marginTop: 2, textAlign: 'center' },
  pickTitle: { color: '#fff', fontWeight: '900', fontSize: 18, textAlign: 'center', marginBottom: 10 },
  pickItem: { margin: 5, borderRadius: 100, borderWidth: 3, borderColor: 'transparent' },
  pickOn: { borderColor: '#ffd84a' },
});
