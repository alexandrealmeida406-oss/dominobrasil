// "🟢 N online" na tela inicial: toca e abre a lista de quem está com o app aberto agora,
// o que cada um está fazendo e, se alguém espera gente numa mesa aberta, um botão para entrar.
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import FaceAvatar from './avatars';
import { INVITE_MS, listOnline, OnlinePerson } from '../online';

export type InviteMode = { capacity: 2 | 4; teams: boolean };
const INVITE_MODES: { label: string; sub: string; mode: InviteMode }[] = [
  { label: '1X1', sub: 'você contra ele', mode: { capacity: 2, teams: false } },
  { label: '2X2', sub: 'em dupla (completa com gente ou bots)', mode: { capacity: 4, teams: true } },
];

const STATUS: Record<string, string> = {
  home: 'na tela inicial',
  lobby: 'esperando numa mesa',
  playing: 'jogando online',
  bots: 'jogando contra bots',
};

export default function OnlineNow({
  myUid,
  compact,
  onJoin,
  onInvite,
  asButton = false,
  chooseMode = false,
}: {
  myUid: string | null;
  compact: boolean;
  onJoin?: (code: string) => void;
  onInvite?: (p: OnlinePerson, mode?: InviteMode) => Promise<void>; // CHAMAR quem está livre (na tela inicial)
  chooseMode?: boolean; // tela inicial: antes de chamar, escolhe 1X1 ou 2X2
  asButton?: boolean; // na sala de espera: botão "Chamar quem está online" em vez do selo
}) {
  const { width: W, height: H } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<OnlinePerson[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [called, setCalled] = useState<Record<string, 'sending' | 'ok' | 'fail'>>({});
  const [callErr, setCallErr] = useState<string | null>(null);
  const [pickFor, setPickFor] = useState<OnlinePerson | null>(null); // escolhendo 1X1 / 2X2 para chamar
  async function call(p: OnlinePerson, mode?: InviteMode) {
    if (!onInvite) return;
    if (chooseMode && !mode) return setPickFor(p);
    setPickFor(null);
    setCallErr(null);
    setCalled((c) => ({ ...c, [p.uid]: 'sending' }));
    try {
      await onInvite(p, mode);
      setCalled((c) => ({ ...c, [p.uid]: 'ok' }));
      setTimeout(() => setCalled((c) => ({ ...c, [p.uid]: undefined as any })), INVITE_MS); // venceu: libera o botão
    } catch (e: any) {
      setCalled((c) => ({ ...c, [p.uid]: 'fail' }));
      setCallErr(e?.message ?? 'Não consegui chamar. Tente de novo.');
    }
  }

  async function refresh() {
    setErr(null);
    setCallErr(null);
    setCalled({}); // QA-06: ao abrir/atualizar, dá para chamar de novo (o convite antigo vence em 3 min)
    setList(null);
    try {
      const l = await listOnline();
      // eu primeiro; depois quem espera gente numa mesa; depois o resto
      const rank = (p: OnlinePerson) => (p.uid === myUid ? 0 : p.room ? 1 : 2);
      l.sort((a, b) => rank(a) - rank(b));
      setList(l);
    } catch (e: any) {
      setErr('Não consegui carregar a lista. Tente de novo.');
    }
  }

  if (!myUid) return null;
  return (
    <>
      {asButton ? (
        <Pressable
          onPress={() => {
            setOpen(true);
            refresh();
          }}
          style={styles.callBtn}
        >
          <Text style={styles.callBtnTxt}>🟢 CHAMAR ONLINE</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => {
            setOpen(true);
            refresh();
          }}
          hitSlop={8}
          style={[styles.badge, compact && { paddingHorizontal: 6, paddingVertical: 3 }]}
        >
          <View style={styles.dot} />
          <Text style={[styles.badgeTxt, compact && { fontSize: 10 }]}>Alguém Online?</Text>
        </Pressable>
      )}

      <Modal transparent visible={open} animationType="fade" supportedOrientations={['landscape']} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={styles.bg} onPress={() => setOpen(false)}>
          <Pressable onPress={() => {}} style={[styles.box, { width: Math.min(W * 0.6, 520), maxHeight: H * 0.85 }]}>
            <View style={styles.head}>
              <Text style={styles.title}>🟢 Quem está online {list ? `(${list.length})` : ''}</Text>
              <Pressable onPress={refresh} hitSlop={8} style={styles.refresh}>
                <Text style={styles.refreshTxt}>↻ Atualizar</Text>
              </Pressable>
            </View>
            {err ? (
              <Text style={styles.empty}>{err}</Text>
            ) : !list ? (
              <ActivityIndicator color="#ffd84a" style={{ marginVertical: 16 }} />
            ) : list.length === 0 ? (
              <Text style={styles.empty}>Ninguém por aqui agora.</Text>
            ) : (
              <ScrollView style={{ flexGrow: 0 }}>
                {list.map((p) => {
                  const me = p.uid === myUid;
                  return (
                    <View key={p.uid} style={styles.row}>
                      <FaceAvatar id={p.avatar} size={34} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {p.name}
                          {me ? ' (você)' : ''}
                        </Text>
                        <Text style={styles.status}>{STATUS[p.status] ?? ''}</Text>
                      </View>
                      {!me && p.status === 'home' && onInvite && (
                        <Pressable disabled={!!called[p.uid] && called[p.uid] !== 'fail'} onPress={() => call(p)} style={[styles.join, styles.call, called[p.uid] === 'ok' && { opacity: 0.6 }]}>
                          <Text style={[styles.joinTxt, { color: '#fff' }]}>
                            {called[p.uid] === 'ok' ? 'CHAMADO ✓' : called[p.uid] === 'sending' ? '…' : called[p.uid] === 'fail' ? 'TENTAR DE NOVO' : 'CHAMAR'}
                          </Text>
                        </Pressable>
                      )}
                      {!me && !!p.room && onJoin && (
                        <Pressable
                          onPress={() => {
                            setOpen(false);
                            onJoin(p.room);
                          }}
                          style={styles.join}
                        >
                          <Text style={styles.joinTxt}>ENTRAR</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            )}
            {pickFor && (
              <View style={styles.pick}>
                <Text style={styles.pickTitle}>Chamar {pickFor.name} para jogar:</Text>
                <View style={{ flexDirection: 'row' }}>
                  {INVITE_MODES.map((m) => (
                    <Pressable key={m.label} onPress={() => call(pickFor, m.mode)} style={styles.modeBtn}>
                      <Text style={styles.modeTxt}>{m.label}</Text>
                      <Text style={styles.modeSub}>{m.sub}</Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => setPickFor(null)} style={[styles.modeBtn, styles.modeCancel]}>
                    <Text style={[styles.modeTxt, { fontSize: 14 }]}>Cancelar</Text>
                  </Pressable>
                </View>
              </View>
            )}
            {!!callErr && <Text style={[styles.foot, { color: '#ff8a80', fontSize: 13 }]}>{callErr}</Text>}
            <Text style={styles.foot}>
              {onInvite ? 'CHAMAR manda um convite para quem está na tela inicial. ' : ''}Aparece quem abriu o app nos últimos 2 minutos.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0b3a4a', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, marginRight: 8, borderWidth: 1, borderColor: '#2fbf5b' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#35d66a', marginRight: 4 },
  badgeTxt: { color: '#fff', fontWeight: '800', fontSize: 11 },
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  box: { backgroundColor: '#062c3a', borderRadius: 16, padding: 14, borderWidth: 2, borderColor: '#e2b23f' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { color: '#fff', fontWeight: '900', fontSize: 17 },
  refresh: { backgroundColor: '#14414f', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  refreshTxt: { color: '#fff', fontWeight: '800', fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  name: { color: '#fff', fontWeight: '800', fontSize: 15 },
  status: { color: '#9fd8c0', fontSize: 12, marginTop: 1 },
  join: { backgroundColor: '#4dbb2a', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 3, borderBottomColor: '#2d7d14' },
  call: { backgroundColor: '#2f8fe6', borderBottomColor: '#1a5fa6' },
  callBtn: { backgroundColor: '#0b3a4a', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1.5, borderColor: '#2fbf5b', marginLeft: 8 },
  callBtnTxt: { color: '#fff', fontWeight: '900', fontSize: 14 },
  pick: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: '#0b3a4a', borderWidth: 1.5, borderColor: '#2f8fe6' },
  pickTitle: { color: '#fff', fontWeight: '900', fontSize: 14, marginBottom: 8, textAlign: 'center' },
  modeBtn: { flex: 1, alignItems: 'center', backgroundColor: '#2f8fe6', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 6, marginHorizontal: 4, borderBottomWidth: 4, borderBottomColor: '#1a5fa6' },
  modeCancel: { flex: 0.6, backgroundColor: '#5a5560', borderBottomColor: '#3a3540', justifyContent: 'center' },
  modeTxt: { color: '#fff', fontWeight: '900', fontSize: 17 },
  modeSub: { color: '#fff', fontSize: 10, opacity: 0.9, textAlign: 'center', marginTop: 2 },
  joinTxt: { color: '#123a06', fontWeight: '900', fontSize: 13 },
  empty: { color: '#cfc6e6', textAlign: 'center', marginVertical: 16 },
  foot: { color: '#8fa9b3', fontSize: 11, textAlign: 'center', marginTop: 8 },
});
