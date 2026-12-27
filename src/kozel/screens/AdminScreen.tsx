// Painel do administrador (só a conta Google do Alexandre vê): quem está com o app
// aberto agora, mesas em andamento e todos os jogadores — tudo ao vivo.
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import FaceAvatar from '../components/avatars';
import { AdminUser, backfillRealRanking, isAway, Room, watchLiveRooms, watchUsers } from '../online';
import { isBot } from '../engine';

const ONLINE_MS = 7 * 60_000; // app aberto (o app avisa a cada 3 minutos)

function ago(t?: number, now = Date.now()): string {
  if (!t) return '—';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'agora';
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

const PLAT: Record<string, string> = {
  android: '🤖 App Android',
  'android-play': '🤖 Android (Play)',
  'android-apk': '🤖 Android (APK)',
  ios: '🍎 App iPhone',
  'site-iphone': '🍎 iPhone (atalho/site)',
  'site-android': '🤖 Android (site)',
  computador: '💻 Computador',
  web: '🌐 Site',
};

type Tab = 'agora' | 'jogadores' | 'mais';

export default function AdminScreen({ onBack }: { onBack: () => void }) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('agora');
  const [now, setNow] = useState(Date.now());
  const [importInfo, setImportInfo] = useState('');

  // uma vez só: leva as partidas antigas de 4 pessoas para o Ranking — Duplas Reais
  useEffect(() => {
    backfillRealRanking()
      .then((m) => setImportInfo(m === 'já importado' ? '' : `👥 Duplas reais: ${m}`))
      .catch((e) => setImportInfo(`👥 Duplas reais: não importei (${e?.message ?? e})`));
  }, []);

  useEffect(() => {
    const a = watchUsers(setUsers, (e) => setError(e.message));
    const b = watchLiveRooms(setRooms, (e) => setError(e.message));
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      a();
      b();
      clearInterval(id);
    };
  }, []);

  const online = useMemo(() => (users ?? []).filter((u) => u.lastSeen && now - u.lastSeen < ONLINE_MS), [users, now]);
  const live = useMemo(
    () =>
      rooms.filter((r) => {
        if (r.status === 'lobby') return r.heartbeatAt && now - r.heartbeatAt < 60_000;
        return r.game && r.game.phase !== 'gameOver' && now - r.turnStartedAt < 10 * 60_000;
      }),
    [rooms, now],
  );
  const total = users?.length ?? 0;
  const totals = useMemo(() => {
    const u = users ?? [];
    return {
      google: u.filter((x) => x.google).length,
      online: u.reduce((s, x) => s + (x.onlineGames ?? 0), 0),
      bots: u.reduce((s, x) => s + (x.botGames ?? 0), 0),
      today: u.filter((x) => x.lastSeen && now - x.lastSeen < 24 * 3600_000).length,
      // de onde cada um joga (o app avisa "Play" ou "APK" a partir da versão 11)
      play: u.filter((x) => x.platform === 'android-play').length,
      apk: u.filter((x) => x.platform === 'android-apk').length,
      androidOld: u.filter((x) => x.platform === 'android').length,
      iphone: u.filter((x) => x.platform === 'ios' || x.platform === 'site-iphone').length,
      site: u.filter((x) => x.platform === 'computador' || x.platform === 'site-android' || x.platform === 'web').length,
    };
  }, [users, now]);
  const most = useMemo(
    () => (users ?? []).slice().sort((a, b) => (b.onlineGames ?? 0) + (b.botGames ?? 0) - ((a.onlineGames ?? 0) + (a.botGames ?? 0))),
    [users],
  );

  const userRow = ({ item: u }: { item: AdminUser }) => {
    const on = u.lastSeen && now - u.lastSeen < ONLINE_MS;
    return (
      <View style={styles.row}>
        <View>
          <FaceAvatar id={u.avatar ?? 'a1'} photo={u.photo} size={40} />
          {on && <View style={styles.dot} />}
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.name}>
            {u.name || 'Sem nome'} <Text style={styles.small}>{u.google ? `· Google${u.email ? ` (${u.email})` : ''}` : '· visitante'}</Text>
          </Text>
          <Text style={styles.small}>
            {PLAT[u.platform ?? ''] ?? u.platform ?? '—'} · {(u as any).versao ? `v${(u as any).versao}` : 'versão antiga'} · {on ? '🟢 com o app aberto' : `visto ${ago(u.lastSeen, now)}`} · abriu {u.opens ?? 0}x
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.num}>{(u.onlineGames ?? 0) + (u.botGames ?? 0)}</Text>
          <Text style={styles.small}>
            🌐 {u.onlineGames ?? 0} · 🤖 {u.botGames ?? 0}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.back} hitSlop={8}>
          <Text style={styles.backTxt}>‹ Voltar</Text>
        </Pressable>
        <Text style={styles.title}>📊 Painel</Text>
        <Text style={styles.stats}>
          {importInfo ? `${importInfo} · ` : ''}{online.length} com o app aberto · {totals.today} hoje · {total} jogadores ({totals.google} Google) · partidas: 🌐 {totals.online} · 🤖 {totals.bots}
        </Text>
        <Text style={[styles.stats, { width: '100%', marginTop: 4, color: '#ffe38a' }]}>
          📱 Android pela Play: {totals.play} · pelo APK: {totals.apk}
          {totals.androidOld ? ` · versão antiga (sem dizer): ${totals.androidOld}` : ''} · 🍎 iPhone: {totals.iphone} · 💻 Site: {totals.site}
        </Text>
      </View>
      <View style={styles.tabs}>
        {(
          [
            ['agora', `🟢 Agora (${online.length})`],
            ['jogadores', `👥 Jogadores (${total})`],
            ['mais', '🔥 Mais jogaram'],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} hitSlop={6} style={[styles.tab, tab === k && styles.tabOn]}>
            <Text style={[styles.tabTxt, tab === k && { color: '#fff' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {error && <Text style={styles.empty}>Não consegui carregar ({error}). Entre com a conta Google do administrador.</Text>}
      {!error && !users && <Text style={styles.empty}>Carregando…</Text>}

      {!error && users && tab === 'agora' && (
        <FlatList
          data={online}
          keyExtractor={(u) => u.uid}
          renderItem={userRow}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View>
              <Text style={styles.section}>Mesas agora ({live.length})</Text>
              {live.length === 0 && <Text style={styles.small}>Nenhuma mesa aberta neste momento.</Text>}
              {live.map((r) => {
                const g = r.game;
                const names = (g ? g.players : r.players).map((p) => {
                  const bot = isBot(p.uid);
                  const away = !bot && isAway(r, p.uid, now);
                  return `${bot ? '🤖 ' : ''}${p.name}${away ? ' (saiu)' : ''}`;
                });
                const score = g ? (g.settings.teams ? `${g.scores[0]} x ${g.scores[1]}` : g.scores.join(' · ')) : '';
                return (
                  <View key={r.code} style={styles.room}>
                    <Text style={styles.name}>
                      Mesa {r.code} · {r.status === 'lobby' ? `esperando (${r.players.length}/${r.capacity})` : `jogando · placar ${score}`}
                    </Text>
                    <Text style={styles.small}>{names.join(', ')}</Text>
                  </View>
                );
              })}
              <Text style={[styles.section, { marginTop: 14 }]}>Com o app aberto ({online.length})</Text>
              {online.length === 0 && <Text style={styles.small}>Ninguém com o app aberto agora.</Text>}
            </View>
          }
        />
      )}
      {!error && users && tab === 'jogadores' && <FlatList data={users} keyExtractor={(u) => u.uid} renderItem={userRow} contentContainerStyle={styles.list} />}
      {!error && users && tab === 'mais' && <FlatList data={most} keyExtractor={(u) => u.uid} renderItem={userRow} contentContainerStyle={styles.list} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#2a1838' },
  header: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingHorizontal: '4%', paddingTop: 12, paddingBottom: 6, backgroundColor: 'rgba(0,14,20,0.55)' },
  back: { paddingVertical: 8, paddingRight: 16 },
  backTxt: { color: '#cfc6e6', fontWeight: '800', fontSize: 16 },
  title: { color: '#ffd84a', fontWeight: '900', fontSize: 22, marginRight: 14 },
  stats: { color: '#d8cff0', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  tabs: { flexDirection: 'row', paddingHorizontal: '3%', paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(0,14,20,0.35)' },
  tab: { flex: 1, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 12, borderRadius: 10, marginHorizontal: 4, backgroundColor: 'rgba(255,255,255,0.1)' },
  tabOn: { backgroundColor: '#2f8fe6' },
  tabTxt: { color: '#c9c2dc', fontWeight: '800', fontSize: 15 },
  list: { paddingHorizontal: '4%', paddingBottom: 30 },
  section: { color: '#ffd84a', fontWeight: '900', fontSize: 15, marginTop: 10, marginBottom: 6 },
  room: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 10, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: 10, marginTop: 6 },
  dot: { position: 'absolute', right: -2, bottom: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#3ddc55', borderWidth: 2, borderColor: '#2a1838' },
  name: { color: '#fff', fontWeight: '800', fontSize: 14 },
  small: { color: '#b9b0cf', fontSize: 12, marginTop: 2 },
  num: { color: '#ffd84a', fontWeight: '900', fontSize: 20 },
  empty: { color: '#d8cff0', textAlign: 'center', marginTop: 30, paddingHorizontal: 20 },
});
