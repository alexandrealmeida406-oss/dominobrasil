// Depois do "expo prebuild": faz o build de release usar a chave de envio da Play Store
// (em vez da chave de teste) e coloca o número da versão (VERSION_CODE).
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'android/app/build.gradle';
let g = readFileSync(file, 'utf8');

const code = parseInt(process.env.VERSION_CODE || '1', 10);
g = g.replace(/versionCode\s+\d+/, `versionCode ${code}`);

// nova assinatura "upload" ao lado da "debug"
g = g.replace(
  /signingConfigs\s*\{/,
  `signingConfigs {
        upload {
            storeFile file('upload.keystore')
            storePassword System.getenv('PLAY_UPLOAD_PASSWORD')
            keyAlias 'clubedodomino'
            keyPassword System.getenv('PLAY_UPLOAD_PASSWORD')
        }`,
);

// dentro de buildTypes { release { ... } } troca a assinatura de teste pela de envio
const rel = g.indexOf('release {', g.indexOf('buildTypes'));
if (rel < 0) throw new Error('não achei buildTypes.release no build.gradle');
const end = g.indexOf('}', rel);
const block = g.slice(rel, end).replace(/signingConfig\s+signingConfigs\.debug/, 'signingConfig signingConfigs.upload');
if (!block.includes('signingConfigs.upload')) throw new Error('não consegui trocar a assinatura do release');
g = g.slice(0, rel) + block + g.slice(end);

writeFileSync(file, g);
console.log(`build.gradle: assinatura de envio + versionCode ${code}`);
