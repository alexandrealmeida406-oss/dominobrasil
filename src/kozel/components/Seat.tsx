// Avatar + plaquinha do jogador (equipe, nome, placar), contador de peças,
// cronômetro de jogada e balões (PASSOU / emoji / frase).
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { PLEAD, STICKERS } from '../stickers';
import Svg, { Circle } from 'react-native-svg';
import FaceAvatar, { avatarById } from './avatars';
import { RaioCross } from './Raio';

const AVATAR_COLORS = ['#3f7cac', '#8e5bb5', '#c0703a', '#3a9a7a', '#b5476b', '#6b7f3a', '#4b5bbf', '#9a6b3a'];
export const avatarColor = (name: string) => AVATAR_COLORS[[...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];

export const TEAM = {
  A: { label: 'Equipe A', bar: '#f0b3c4', text: '#4a1d2a' },
  B: { label: 'Equipe B', bar: '#b8cdee', text: '#1b2b4a' },
  none: { label: '', bar: '#d9d2bd', text: '#2b2618' },
};

export function Avatar({ name, avatar, photo, size, progress, seconds }: { name: string; avatar?: string; photo?: string; size: number; progress: number | null; seconds: number | null }) {
  const face = avatarById(avatar);
  const stroke = Math.max(3, size * 0.07);
  const R = size / 2 - stroke / 2;
  const C = 2 * Math.PI * R;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: avatarColor(name),
          borderWidth: stroke,
          borderColor: '#1d5a63',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {photo || face ? (
          <FaceAvatar id={face?.id} photo={photo} size={size - stroke * 2} />
        ) : (
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</Text>
        )}
        {seconds !== null && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,10,30,0.55)', alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={{ color: '#ffb23d', fontWeight: '900', fontSize: size * 0.44, textShadowColor: '#000', textShadowRadius: 3 }}>{seconds}</Text>
          </View>
        )}
      </View>
      {progress !== null && (
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={R}
            stroke={progress < 0.3 ? '#ff4b2b' : '#ff9a1f'}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${C * progress} ${C}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
      )}
    </View>
  );
}

/** Peça pequena inclinada com o número de peças na mão. */
export function TileCount({ count, size }: { count: number; size: number }) {
  return (
    <View
      style={{
        width: size * 0.62,
        height: size * 0.82,
        borderRadius: size * 0.1,
        backgroundColor: '#efe6c8',
        borderWidth: 1,
        borderColor: '#b9aa82',
        borderBottomWidth: 3,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: '-12deg' }],
      }}
    >
      <Text style={{ fontWeight: '900', color: '#2a2418', fontSize: size * 0.45 }}>{count}</Text>
    </View>
  );
}

export function Plate({ team, name, score, target, width, me }: { team: 'A' | 'B' | null; name: string; score: number; target: number; width: number; me?: boolean }) {
  const t = team ? TEAM[team] : TEAM.none;
  return (
    <View style={{ width }}>
      {(team || me) && (
        <View style={styles.plateTop}>
          <Text style={styles.plateTopTxt}>{team ? t.label : 'Jogador'}</Text>
        </View>
      )}
      <View style={[styles.plateName, { backgroundColor: t.bar }]}>
        <Text style={[styles.plateNameTxt, { color: t.text, fontSize: me ? 15 : 12 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
          {name}
        </Text>
      </View>
      <View style={[styles.plateScore, { flexDirection: 'row', justifyContent: 'center' }]}>
        <RaioCross wins={score} size={15} color="#e8e2d4" />
        <Text style={[styles.plateScoreTxt, { marginLeft: 6 }]}>
          {score}/{target}
        </Text>
      </View>
    </View>
  );
}

/** Carinha 🥺 com as mãozinhas 🙏 juntas na frente (uma figurinha só). */
export function PleadFace({ size }: { size: number }) {
  return (
    <View style={{ width: size * 1.25, height: size * 1.3, alignItems: 'center' }}>
      <Text style={{ fontSize: size, lineHeight: size * 1.2 }}>🥺</Text>
      <Text style={{ fontSize: size * 0.55, lineHeight: size * 0.6, position: 'absolute', bottom: 0 }}>🙏</Text>
    </View>
  );
}

export function Bubble({ text, kind }: { text: string; kind: 'pass' | 'emoji' | 'phrase' }) {
  if (kind === 'pass')
    return (
      // mesmo lugar e formato dos balões de frase, mas laranja: dá pra ver na hora quem passou
      <View style={{ width: 190, alignItems: 'flex-start' }}>
        <View style={styles.passBox}>
          <Text style={styles.passTxt}>✋ PASSOU</Text>
        </View>
      </View>
    );
  if (text === PLEAD)
    return (
      <View style={{ width: 190, alignItems: 'flex-start' }}>
        <View style={[styles.bubble, { paddingHorizontal: 6, paddingVertical: 2 }]}>
          <PleadFace size={30} />
        </View>
      </View>
    );
  if (STICKERS[text])
    return (
      <View style={{ width: 190, alignItems: 'flex-start' }}>
        <View style={[styles.bubble, { paddingHorizontal: 6, paddingVertical: 2 }]}>
          <Image source={STICKERS[text]} style={{ width: 40, height: 36 }} resizeMode="contain" />
        </View>
      </View>
    );
  return (
    // caixa externa com largura fixa: o texto quebra linha em vez de virar "..."
    <View style={{ width: 190, alignItems: 'flex-start' }}>
      <View style={[styles.bubble, kind === 'emoji' && { paddingHorizontal: 6, paddingVertical: 2 }]}>
        <Text style={kind === 'emoji' ? { fontSize: 30 } : styles.bubbleTxt}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plateTop: { backgroundColor: 'rgba(28,32,62,0.92)', borderTopLeftRadius: 8, borderTopRightRadius: 8, paddingVertical: 2, alignItems: 'center' },
  plateTopTxt: { color: '#fff', fontWeight: '800', fontSize: 12 },
  plateName: { paddingVertical: 3, paddingHorizontal: 8, alignItems: 'center' },
  plateNameTxt: { fontWeight: '800' },
  plateScore: { backgroundColor: 'rgba(20,14,24,0.75)', borderBottomLeftRadius: 8, borderBottomRightRadius: 8, paddingVertical: 3, alignItems: 'center' },
  plateScoreTxt: { color: '#e8e2d4', fontWeight: '800', fontSize: 13 },
  passBox: { backgroundColor: '#ff8a1f', borderWidth: 2, borderColor: '#fff', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 3, elevation: 4 },
  passTxt: { color: '#fff', fontWeight: '900', fontSize: 14, letterSpacing: 0.5 },
  bubble: { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, maxWidth: 190, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 3, elevation: 4 },
  bubbleTxt: { color: '#222', fontWeight: '700', fontSize: 13 },
});
