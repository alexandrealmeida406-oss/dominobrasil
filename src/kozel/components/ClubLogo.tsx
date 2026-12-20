// Logo oficial do Clube do Dominó (PNG com fundo transparente, criado pelo Alexandre).
import React from 'react';
import { Image } from 'react-native';

const LOGO = require('../../../assets/logo.png');
const RATIO = 591 / 600; // altura / largura

export default function ClubLogo({ size = 220 }: { size?: number }) {
  return <Image source={LOGO} style={{ width: size, height: size * RATIO }} resizeMode="contain" />;
}
