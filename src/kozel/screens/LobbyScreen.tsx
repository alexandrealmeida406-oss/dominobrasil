// Tela de espera "VS" — cadeiras vazias girando até a mesa encher. Sem cronômetro:
// a mesa espera os amigos o tempo que for, e qualquer um que está nela pode apertar "Completar com bots".
import React from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Avatar } from '../components/Seat';
import Tile from '../components/Tile';
import { isReserved, OnlinePerson, RESERVED_MS, Room } from '../online';
import OnlineNow from '../components/OnlineNow';
import BotLevelPicker from '../components/BotLevelPicker';
import { BotLevel } from '../engine';

interface Props {
  room: Room;
  uid: string;
  error: string | null;
  onLeave: () => void;
  onFillBots: (level: BotLevel) => void;
  onInvite?: () => void; // mandou o convite: vira mesa de amigos
  onExpired?: () => void; // (sem uso: mesa com alguém dentro espera sem prazo)
  myUid?: string | null;
  onCallOnline?: (p: OnlinePerson) => Promise<void>; // chamar quem está online para esta mesa
}

const SITE = 'https://clubedodomino.com.br';

/** Abre o WhatsApp com o convite pronto: o link já leva o amigo direto para esta mesa. */
async function inviteWhatsApp(code: string) {
  const msg = `Bora jogar Clube do Dominó! 🎲 Entra na minha mesa: ${SITE}/mesa/${code}  (código ${code})`;
  const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  try {
    if (Platform.OS === 'web') window.open(url, '_blank');
    else await Linking.openURL(url);
  } catch {
    Share.share({ message: msg }).catch(() => {});
  }
}

export default function LobbyScreen({ room, uid, error, onLeave, onFillBots, onInvite, onExpired, myUid = null, onCallOnline }: Props) {

  const { width: W, height: H } = useWindowDimensions();
  const [levelPick, setLevelPick] = React.useState(false);
  // relógio da reserva de 5 min (atualiza o aviso a cada 15 s)
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const cap = room.capacity;
  const seats = Array.from({ length: cap }, (_, i) => room.players[i] ?? null);
  // no 2X2, cadeiras 0+2 = Equipe A, 1+3 = Equipe B (como na mesa)
  const left = cap === 4 && room.teams ? [seats[0], seats[2]] : cap === 4 ? [seats[0], seats[1]] : [seats[0]];
  const right = cap === 4 && room.teams ? [seats[1], seats[3]] : cap === 4 ? [seats[2], seats[3]] : [seats[1]];
  const size = H * 0.21;

  const seat = (p: (typeof seats)[number], team: 'A' | 'B' | null, k: number) => (
    <View key={k} style={{ alignItems: 'center', marginHorizontal: W * 0.02 }}>
      {team && (
        <View style={[styles.teamTag, { backgroundColor: team === 'A' ? '#8fb0e0' : '#d58aa0' }]}>
          <Text style={styles.teamTxt}>Equipe {team}</Text>
        </View>
      )}
      {p ? (
        <View>
          <Avatar name={p.name} avatar={p.avatar} photo={p.photo} size={size} progress={null} seconds={null} />
          <View style={{ position: 'absolute', right: -size * 0.12, bottom: -size * 0.02, transform: [{ rotate: '-18deg' }] }}>
            <Tile a={6} b={6} size={size * 0.2} />
          </View>
        </View>
      ) : (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color="#e8e8e8" />
        </View>
      )}
      <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
        {p ? p.name : 'Pesquisar…'}
      </Text>
    </View>
  );

  const teams = cap === 4 && room.teams;
  return (
    <View style={styles.root}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        <View style={styles.prize}>
          <Text style={styles.prizeTxt}>Mesa </Text>
          <Text style={[styles.prizeTxt, { color: '#ffd84a', letterSpacing: 3 }]}>{room.code}</Text>
          <Text style={styles.prizeSmall}>  · raio de {room.target}</Text>
        </View>
        {room.players.length < cap && (
          <Pressable onPress={() => { onInvite?.(); inviteWhatsApp(room.code); }} style={styles.wa}>
            <Text style={styles.waTxt}>📲 CONVIDAR NO WHATSAPP</Text>
          </Pressable>
        )}
        {room.playerUids.includes(uid) && room.players.length < cap && onCallOnline && (
          <OnlineNow myUid={myUid} compact={false} asButton onInvite={onCallOnline} />
        )}
      </View>

      <View style={[styles.table, { width: W * 0.78, height: H * 0.62, borderRadius: H * 0.31 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {left.map((p, k) => seat(p, null, k))}
          <Text style={[styles.vs, { fontSize: H * 0.11, marginHorizontal: W * 0.03 }]}>VS</Text>
          {right.map((p, k) => seat(p, null, k + 10))}
        </View>
      </View>

      <Text style={styles.wait}>
        {room.players.length}/{cap} jogadores · esperando a galera entrar…
        {teams ? ' · as duplas são sorteadas quando a mesa encher' : ''}
      </Text>
      <Text style={[styles.wait, { fontSize: 12, marginTop: 0, opacity: 0.85 }]}>
        {room.invited || room.public === false
          ? '🔒 Mesa de amigos: só entra quem tem o link ou o código'
          : isReserved(room, now)
            ? `🔒 Só entra quem tem o link ou o código · abre para todos em ${Math.max(1, Math.ceil((room.createdAt + RESERVED_MS - now) / 60_000))} min`
            : '🌎 Mesa aberta: quem tocar em "Jogar online" pode entrar'}
      </Text>

      <View style={{ flexDirection: 'row' }}>
        <Pressable onPress={onLeave} style={styles.cancel}>
          <Text style={styles.cancelTxt}>Cancelar</Text>
        </Pressable>
        {room.playerUids.includes(uid) && room.players.length < cap && (
          <Pressable onPress={() => setLevelPick(true)} style={[styles.cancel, styles.botsBtn]}>
            <Text style={[styles.cancelTxt, { color: '#fff' }]}>Completar com bots</Text>
          </Pressable>
        )}
      </View>
      {error && <Text style={{ color: '#ff8a80', marginTop: 6 }}>{error}</Text>}
      <BotLevelPicker
        visible={levelPick}
        onClose={() => setLevelPick(false)}
        onPick={(l) => {
          setLevelPick(false);
          onFillBots(l);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#161420', alignItems: 'center', justifyContent: 'center' },
  prize: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1d2140', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 6 },
  wa: { marginLeft: 10, backgroundColor: '#25D366', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9, borderBottomWidth: 4, borderBottomColor: '#128C4A' },
  waTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  prizeTxt: { color: '#fff', fontWeight: '900', fontSize: 20 },
  prizeSmall: { color: '#aab', fontSize: 12 },
  table: { backgroundColor: '#123524', borderWidth: 6, borderColor: '#3a2216', alignItems: 'center', justifyContent: 'center' },
  teamTag: { paddingHorizontal: 14, paddingVertical: 2, borderRadius: 4, marginBottom: 6 },
  teamTxt: { color: '#fff', fontWeight: '800', fontSize: 13 },
  name: { color: '#fff', fontWeight: '800', fontSize: 15, marginTop: 8, maxWidth: 130 },
  vs: { color: '#f5d34a', fontWeight: '900', textShadowColor: '#f5d34a', textShadowRadius: 12 },
  wait: { color: '#9a98aa', marginTop: 10, fontSize: 12 },
  cancel: { marginTop: 8, borderWidth: 1, borderColor: '#55536a', borderRadius: 8, paddingHorizontal: 40, paddingVertical: 8, backgroundColor: '#1c1a26', marginHorizontal: 6 },
  botsBtn: { backgroundColor: '#2f8fe6', borderColor: '#1a5fa6' },
  cancelTxt: { color: '#c8c6d4', fontWeight: '800', fontSize: 16 },
});
