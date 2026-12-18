// Antes de gerar o site: se não existir src/kozel/firebaseConfig.ts (caso do
// Cloudflare, que monta o site a partir do GitHub), cria o arquivo com as chaves
// das variáveis EXPO_PUBLIC_FIREBASE_* cadastradas no painel do Cloudflare.
// No seu Mac, o arquivo já existe e nada muda.
import { existsSync, writeFileSync } from 'node:fs';

const file = 'src/kozel/firebaseConfig.ts';
if (existsSync(file)) {
  console.log('firebaseConfig.ts já existe — usando as chaves locais.');
  process.exit(0);
}
const env = (k) => process.env[`EXPO_PUBLIC_FIREBASE_${k}`] ?? '';
const cfg = {
  apiKey: env('API_KEY'),
  authDomain: env('AUTH_DOMAIN'),
  projectId: env('PROJECT_ID'),
  storageBucket: env('STORAGE_BUCKET'),
  messagingSenderId: env('MESSAGING_SENDER_ID'),
  appId: env('APP_ID'),
};
if (!cfg.apiKey || !cfg.projectId) {
  console.error('Faltam as variáveis EXPO_PUBLIC_FIREBASE_* (cadastre no painel do Cloudflare).');
  process.exit(1);
}
writeFileSync(file, `export const firebaseConfig = ${JSON.stringify(cfg, null, 2)};\n`);
console.log('firebaseConfig.ts criado a partir das variáveis de ambiente.');
