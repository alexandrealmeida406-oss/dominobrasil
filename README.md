# Dominó de Ponta 🁣

Dominó de Ponta online: parceirada 2X2, raio de 4, sai o dobre de sena. Funciona no **iPhone, no Android e no navegador (site)**, tudo a partir do mesmo código (Expo + React Native + Firebase).

- Online com busca de partida (prioridade para jogadores de verdade; bots só depois de 1 minuto)
- Contra bots, offline
- Ranking de duplas, de quem mais vence e de quem mais perde
- Regras: só fecha naturalmente; no fechamento ganha a menor soma; 5 dobres podem voltar a mão; LAMBRETINHA no 4 a 0

---

## 1. Rodar no seu computador / celular

```bash
git clone https://github.com/alexandrealmeida406-oss/dominobrasil.git
cd dominobrasil
npm install
cp src/kozel/firebaseConfig.example.ts src/kozel/firebaseConfig.ts   # depois cole as suas chaves nele
npx expo start
```
- **iPhone ou Android:** instale o **Expo Go** na loja e leia o QR code.
- **Navegador:** aperte `w` no terminal.

> O `firebaseConfig.ts` não vai para o GitHub (está no `.gitignore`): cada computador usa as suas chaves.

## 2. Banco de dados e login (grátis — Firebase plano Spark)

No console.firebase.google.com, projeto **domino-app-c02c4**:
1. **Authentication → Método de login →** ative **Anônimo**.
2. **Firestore Database →** crie o banco (padrão `(default)`, região `southamerica-east1`).
3. **Regras:** cole o `firestore.rules` e clique em Publicar. Pelo terminal também dá: `npm run rules:deploy`.

O plano grátis aguenta **50 mil leituras e 20 mil gravações por dia**. Cada jogo online completo usa umas 120 gravações, então dá para dezenas de mesas por dia sem pagar nada.

## 3. Publicar o site (grátis — Firebase Hosting)

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # escolha domino-app-c02c4
npm run web:deploy            # gera o site e publica
```
O site sai em **https://domino-app-c02c4.web.app**.

### Usar o seu domínio (ex.: clubedomino.com.br)
1. Registre o domínio em **registro.br**. É o único custo: cerca de R$ 40 por ano.
2. No Firebase: **Hosting → Adicionar domínio personalizado →** digite o domínio.
3. O Firebase mostra os registros (TXT e A). Cadastre-os no registro.br, em **DNS → Editar zona**.
4. Em algumas horas o site abre no seu domínio, com cadeado (HTTPS) grátis.

## 3b. Publicar no Cloudflare (alternativa grátis, publica sozinho a cada envio ao GitHub)

O repositório já está ligado ao Cloudflare (projeto **dominobrasil3**). O `wrangler.jsonc` já diz como montar o site.
1. dash.cloudflare.com → **Workers & Pages → dominobrasil3 → Settings → Build**.
2. **Variables (build):** cadastre as 6 chaves do Firebase, com os mesmos valores do seu `firebaseConfig.ts`:
   `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`.
3. **Deploy command:** `npx wrangler deploy`. A montagem do site (`npm run web:build`) já roda junto.
4. Em **Deployments**, clique em **Retry**. O site sai em `dominobrasil3.<sua-conta>.workers.dev`.
5. No Firebase, em **Authentication → Configurações → Domínios autorizados**, adicione esse endereço e, depois, o seu domínio.
6. **Domínio próprio:** em **Settings → Domains & Routes → Add → Custom domain**. Antes, no registro.br, aponte o domínio para os servidores DNS que o Cloudflare indicar.

## 4. Android

- **Testar agora:** Expo Go no Android, lendo o mesmo QR code.
- **Gerar o app (.apk) para instalar e mandar para os amigos** (grátis no plano free da Expo):
  ```bash
  npm install -g eas-cli
  eas login
  npm run android:apk
  ```
  No fim, aparece um link e um QR code para baixar o APK.
- **Publicar na Play Store:** conta de desenvolvedor Google (**US$ 25, pagos uma vez**), depois `eas build -p android --profile production` e `eas submit -p android`.

## 5. iPhone (App Store)
Precisa da conta Apple Developer (**US$ 99 por ano**). Depois:
`eas build -p ios --profile production` e `eas submit -p ios`.

## 6. Anúncios (AdMob)
Anúncio em tela cheia no fim do jogo (REVANCHE / SAIR). No Expo Go e no site não aparece nada. Os IDs de teste já estão no `app.json`. Para produção, troque pelos IDs do seu AdMob e preencha `src/kozel/ads.ts`.

## Testes das regras
```bash
npm test
```

## Estrutura
- `src/kozel/engine.ts` — regras do jogo
- `src/kozel/online.ts` — mesas, busca de partida, ranking (Firestore)
- `src/kozel/screens/` — telas (início, espera, mesa, ranking, contra bots)
- `src/kozel/components/` — pedras, avatares, placar em raio, animações
