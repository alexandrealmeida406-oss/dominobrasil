# Backlog — próxima versão (12)

Nada disto está no ar. Cada item entra só depois de testado e com o OK do Alexandre.

1. **Mesa reservada por 5 minutos** — pronto nesta branch (`mesa-reservada-5min`), 20 testes no emulador passando.
   Nos 5 primeiros minutos só entra quem tem o link/código; depois a mesa aparece no "Jogar online".
2. **Painel: de onde veio cada Android** — o app da Play avisa "Play" e o APK do site avisa "APK";
   resumo no topo do Painel: Android pela Play · Android pelo APK · iPhone · Site.
3. **"Jogar online" com duas opções** (precisa testar bem antes de liberar):
   - criar mesa nova (como hoje);
   - ver as mesas abertas, com os assentos vazios, e escolher onde sentar (ou não entrar).
   Respeitar a reserva de 5 min e as mesas de amigos (convite) — essas não aparecem na lista.
4. **Número da versão visível no app** (ex.: "v11" no cantinho da tela inicial), para saber o que está instalado.

## Já incluído na versão 12 (não publicada)
- Mesa reservada 5 min · Painel Play/APK · número da versão · figurinha do Carlos (só ele envia)
- Presença ("estou aqui") só quando passa de 28 s sem sinal; lance e emoji contam como sinal. Simulador: −35% a −50% de leituras.
- Logo 422 KB → 72 KB (mesma aparência).

## Próxima versão (13) — pronto, não publicado
- Faixa da LAMBRETINHA e placar do fim de jogo cabendo em celular baixinho (rola se não couber).
- Login com Google aparecendo na hora (antes só ao fechar e abrir o app — caso do Silvio).
- Botão "Atualizar app" no cantinho da tela inicial (Android): abre a Play (ou a página do APK).
  Fica amarelo "⬆️ Nova versão" quando config/textos → versaoAtual (Firebase) for maior que a do celular.
- Painel mostra a versão do app de cada jogador (v13 em diante; antes: "versão antiga").

## Próxima versão (14) — pronto, não publicado
- Voz "Olê!" do Alexandre agora toca só na LAMBRETINHA (4 a 0), depois da batida e da vitória/derrota. Ao passar a vez: desligado (OLE_LIGADO).
- **Sons**: pedra batendo na mesa (3 variações), batida forte ao bater/fechar, comprar, embaralhar, vitória e derrota.
  Feitos do zero para o jogo (sem direitos de terceiros). Não cortam a música que a pessoa já estiver ouvindo.
- **Música** (feita pelo Alexandre em outra IA): Roda de Boteco → Choro na Mesa → Xote da Resenha, emendadas sem corte (1 min 43 s), bem baixinha, só durante a partida. Cada partida começa por uma música diferente (alterna e lembra no celular), entrando suave.
- Na mesa: um botão 🔊 (no lugar do antigo 🔒, que saiu) que abre 🎵 Música e 🔔 Sons (inclui o Olê!), cada um liga/desliga com um toque; fecha sozinho em 5 s. Vira 🔇 se tudo estiver desligado. Também no menu ⚙️. Salvo no celular. Padrão: tudo ligado.
- **Pedra de saída voando**: espera a distribuição terminar e voa da mão de quem saiu até o centro.

- **Login Google no computador:** se o navegador bloquear a janelinha do Google, entra pela página inteira (vai ao Google e volta), sem pedir para liberar pop-up.
- **"Fechar app" some no computador** (no site, só aparece no celular Android).

- **Balões de emoji/frase por cima das pedras** (camada própria acima da mesa e da mão).

- **Mesa não trava quando alguém sai rapidinho:** no app (Android) sair para outro app avisa a mesa na hora (antes levava 40 s); e se quem "pilota" os bots sumir sem avisar, outro jogador presente joga pelo bot/ausente depois de ~6 s (o servidor aceita só uma jogada por vez).

- **Atualização obrigatória (Android):** campo `versaoMinima` em config/textos; app abaixo dele mostra "Atualize para continuar jogando" com botão para a Play. Nunca no meio de uma partida. 0 = desligado.

- **Vez no sentido anti-horário** na tela (depois de você joga quem está à direita). Só muda a posição na tela; o servidor e as versões antigas continuam iguais. Curso atualizado.

## Backlog (versões futuras)
- **Notificação push (depois de liberar em produção):** mensagem na tela do celular chamando para jogar ("Bora uma partidinha de dominó raiz?").
  Android: Firebase Cloud Messaging + expo-notifications (pede permissão de notificação). iPhone: web push só com o app na tela inicial (iOS 16.4+).
  Envio manual pelo console do Firebase (campanhas, grátis, sem servidor); automático (ex.: "sua dupla está online") precisa do plano Blaze.
  Cuidado com frequência: no máximo 1–2 por semana para não irritar.
- **Presença a cada 60 s / fora do documento da mesa** — só depois que todos estiverem na 12+ (as versões 10/11 acham que saiu quem some por 40 s).
- **"Jogar online" com lista de mesas e escolha de assento** — testar muito bem.
- **JavaScript inicial (~500 KB comprimido)** — medido: Firestore 434 KB, React Native Web 234 KB, React DOM 203 KB,
  re2js 150 KB (vem junto com o Firebase 13), Auth 150 KB; as telas do jogo (curso, ranking, painel, clube) somam só ~40 KB.
  Carregar telas sob demanda ganha pouco (~2–3%). O ganho real: avaliar Firebase 12 (sem re2js, ~−150 KB) — exige testar login, regras e partidas.
- **Resposta do site** — medido direto (sem intermediário): TTFB ~50 ms, 1ª visita ~220 ms com DNS. Os 3 s do relatório eram o intermediário. Nada a fazer agora.
