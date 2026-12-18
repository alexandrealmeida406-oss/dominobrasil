// Tela de espera "VS" — cadeiras vazias girando até a mesa encher. Prioridade para
// gente de verdade: os bots só ficam disponíveis depois de 1 minuto procurando.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Avatar } from '../components/Seat';
import Tile from '../components/Tile';
import { BOT_WAIT_SECONDS, Room } from '../online';

interface Props {
  room: Room;
  uid: string;
  error: string | null;
  onLeave: () => void;
  onFillBots: () => void;
}

export default function LobbyScreen({ room, uid, error, onLeave, onFillBots }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const cap = room.capacity;
  const seats = Array.from({ length: cap }, (_, i) => room.players[i] ?? null);
  // no 2X2, cadeiras 0+2 = Equipe A, 1+3 = Equipe B (como na mesa)
  const left = cap === 4 && room.teams ? [seats[0], seats[2]] : cap === 4 ? [seats[0], seats[1]] : [seats[0]];
  const right = cap === 4 && room.teams ? [seats[1], seats[3]] : cap === 4 ? [seats[2], seats[3]] : [seats[1]];
  const size = H * 0.21;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const waited = Math.max(0, Math.floor((now - room.createdAt) / 1000));
  const botsReady = waited >= BOT_WAIT_SECONDS;
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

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
      <Pressable onPress={() => Share.share({ message: `Bora jogar Dominó de Ponta! Código da mesa: ${room.code}` })} style={styles.prize}>
        <Text style={styles.prizeTxt}>Mesa </Text>
        <Text style={[styles.prizeTxt, { color: '#ffd84a', letterSpacing: 3 }]}>{room.code}</Text>
        <Text style={styles.prizeSmall}>  · raio de {room.target} · toque para convidar</Text>
      </Pressable>

      <View style={[styles.table, { width: W * 0.78, height: H * 0.62, borderRadius: H * 0.31 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {left.map((p, k) => seat(p, null, k))}
          <Text style={[styles.vs, { fontSize: H * 0.11, marginHorizontal: W * 0.03 }]}>VS</Text>
          {right.map((p, k) => seat(p, null, k + 10))}
        </View>
      </View>

      <Text style={styles.wait}>
        {room.players.length}/{cap} jogadores · procurando jogadores de verdade… {mmss(waited)}
        {teams ? ' · as duplas são sorteadas quando a mesa encher' : ''}
      </Text>
      <View style={{ flexDirection: 'row' }}>
        <Pressable onPress={onLeave} style={styles.cancel}>
          <Text style={styles.cancelTxt}>Cancelar</Text>
        </Pressable>
        {room.hostUid === uid && (
          <Pressable disabled={!botsReady} onPress={onFillBots} style={[styles.cancel, styles.botsBtn, !botsReady && { opacity: 0.45 }]}>
            <Text style={[styles.cancelTxt, { color: '#fff' }]}>
              {botsReady ? 'Completar com bots' : `Bots em ${mmss(BOT_WAIT_SECONDS - waited)}`}
            </Text>
          </Pressable>
        )}
      </View>
      {error && <Text style={{ color: '#ff8a80', marginTop: 6 }}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#161420', alignItems: 'center', justifyContent: 'center' },
  prize: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1d2140', paddingHorizontal: 22, paddingVertical: 8, borderRadius: 4, marginBottom: 10 },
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
