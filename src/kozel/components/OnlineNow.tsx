// "🟢 N online" na tela inicial: toca e abre a lista de quem está com o app aberto agora,
// o que cada um está fazendo e, se alguém espera gente numa mesa aberta, um botão para entrar.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import FaceAvatar from './avatars';
import { countOnline, listOnline, OnlinePerson } from '../online';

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
}: {
  myUid: string | null;
  compact: boolean;
  onJoin?: (code: string) => void;
  onInvite?: (p: OnlinePerson) => Promise<void>; // CHAMAR quem está livre (na tela inicial)
  asButton?: boolean; // na sala de espera: botão "Chamar quem está online" em vez do selo
}) {
  const { width: W, height: H } = useWindowDimensions();
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<OnlinePerson[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [called, setCalled] = useState<Record<string, 'sending' | 'ok' | 'fail'>>({});
  const [callErr, setCallErr] = useState<string | null>(null);
  async function call(p: OnlinePerson) {
    if (!onInvite) return;
    setCallErr(null);
    setCalled((c) => ({ ...c, [p.uid]: 'sending' }));
    try {
      await onInvite(p);
      setCalled((c) => ({ ...c, [p.uid]: 'ok' }));
    } catch (e: any) {
      setCalled((c) => ({ ...c, [p.uid]: 'fail' }));
      setCallErr(e?.message ?? 'Não consegui chamar. Tente de novo.');
    }
  }

  // o número se atualiza sozinho a cada 90 s (só com a tela visível)
  useEffect(() => {
    if (!myUid || asButton) return;
    const load = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      countOnline()
        .then(setCount)
        .catch(() => {});
    };
    const first = setTimeout(load, 1500); // dá tempo do meu "estou aqui" chegar
    const id = setInterval(load, 90_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [myUid]);

  async function refresh() {
    setErr(null);
    setList(null);
    try {
      const l = await listOnline();
      // eu primeiro; depois quem espera gente numa mesa; depois o resto
      const rank = (p: OnlinePerson) => (p.uid === myUid ? 0 : p.room ? 1 : 2);
      l.sort((a, b) => rank(a) - rank(b));
      setList(l);
      setCount(l.length);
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
          style={[styles.badge, compact && { paddingHorizontal: 9, paddingVertical: 7 }]}
        >
          <View style={styles.dot} />
          <Text style={[styles.badgeTxt, compact && { fontSize: 13 }]}>
            {count === null ? '…' : count}
            {compact ? '' : ' online'}
          </Text>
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
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0b3a4a', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, borderWidth: 1.5, borderColor: '#2fbf5b' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#35d66a', marginRight: 6 },
  badgeTxt: { color: '#fff', fontWeight: '900', fontSize: 15 },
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
  joinTxt: { color: '#123a06', fontWeight: '900', fontSize: 13 },
  empty: { color: '#cfc6e6', textAlign: 'center', marginVertical: 16 },
  foot: { color: '#8fa9b3', fontSize: 11, textAlign: 'center', marginTop: 8 },
});
