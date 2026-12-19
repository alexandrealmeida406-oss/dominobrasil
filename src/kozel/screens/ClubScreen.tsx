// "O Clube" — a história do Clube do Dominó, membros, homenagem e código de conduta (texto do Alexandre).
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

const MEMBROS = [
  'Alexandre Almeida', 'Bruno Almeida', 'Calão', 'Ciderval', 'Eduardo', 'Erick Almeida', 'Gabriel Almeida',
  'Gabriel Rezende', 'Leonardo Moreira', 'Luis Shibata', 'Marcelo Sá', 'Rafael (Andrade)', 'Silvão', 'Thiago',
];
const EX = ['Isaac Almeida', 'Douglas Almeida', 'Junior'];
const CONDUTA = [
  'Respeitar todos os participantes, inclusive os que não sabem jogar.',
  'Manter a amizade acima de qualquer resultado.',
  'Brincadeiras e zoeiras são permitidas, mas insultos e ofensas pessoais não.',
  'Ajudar os integrantes menos experientes (principalmente quando forem seus parceiros).',
  'Saber ganhar e, principalmente, aprender a perder.',
  'Aceitar a lambretinha com dignidade, quando possível.',
  'Não desaparecer do grupo depois de uma derrota.',
  'Não inventar problemas de conexão quando estiver perdendo.',
  'Participar dos encontros e fortalecer o clube.',
  'Nunca esquecer que estamos aqui para nos divertir.',
];

// Fotos do clube — para adicionar mais: coloque o .jpg em assets/club/ e uma linha aqui
const FOTOS: { src: any; legenda: string; ratio: number }[] = [
  {
    src: require('../../../assets/club/trofeus-calao.jpg'),
    legenda: 'Os troféus que o Calão diz ter comprado… ops, GANHADO em torneios de dominó em Barueri 🏆😂',
    ratio: 720 / 960,
  },
];

const B = ({ children }: { children: React.ReactNode }) => <Text style={{ fontWeight: '900', color: '#fff' }}>{children}</Text>;

export default function ClubScreen({ onBack }: { onBack: () => void }) {
  const { width: W } = useWindowDimensions();
  const pad = W > 900 ? W * 0.16 : W * 0.06;
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={10} style={styles.back}>
          <Text style={styles.backTxt}>‹ Voltar</Text>
        </Pressable>
        <Text style={styles.title}>🀄 Clube do Dominó</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: 40, paddingTop: 14 }}>
        <Text style={styles.tagline}>Uma tradição de gerações, agora digital. A tecnologia evoluiu, mas a resenha continua a mesma!</Text>

        <Text style={styles.h}>📖 Nossa história e origem</Text>
        <Text style={styles.p}>
          O Clube do Dominó tem suas raízes nas casas e nos tradicionais botecos do bairro da <B>Vila Rica (Vila Nova Cachoeirinha – Zona Norte de São Paulo)</B>, nas
          memoráveis resenhas da chácara <B>Sítio Rivendel (Porta do Sol – Mairinque)</B> e nos estabelecimentos de respeito (ou quase isso) de <B>Barueri</B>.
        </Text>
        <Text style={styles.p}>
          Uma tradição passada de geração em geração, acompanhada de muita risada, competitividade, discussões sobre as regras e jogadores que nunca admitem que
          jogaram mal. Afinal, a culpa é sempre do parceiro!
        </Text>
        <Text style={styles.p}>
          Durante os finais de semana, sempre que possível, a galera se reúne para jogar aquele tradicional dominó, onde amizades são colocadas à prova, estratégias
          duvidosas são apresentadas e todo mundo se considera especialista.
        </Text>
        <Text style={styles.p}>
          Porém, com a correria do dia a dia, a distância e as desculpas cada vez mais criativas para não comparecer aos encontros, surgiu a necessidade de
          modernizar nossa tradição.
        </Text>
        <Text style={styles.p}>
          <B>Foi assim que nasceu o Clube do Dominó e seu aplicativo oficial!</B>
        </Text>
        <Text style={styles.p}>
          Agora, não precisa sair de casa, pegar trânsito ou esperar o próximo churrasco. Basta entrar no aplicativo, chamar a galera e preparar o psicológico para
          uma possível lambretinha.
        </Text>
        <Text style={styles.p}>A distância deixou de ser desculpa. A falta de habilidade, infelizmente, ainda não tem solução! 😂</Text>

        <Text style={styles.h}>📸 Galeria do Clube</Text>
        <View style={styles.gallery}>
          {FOTOS.map((f) => {
            const w = Math.min(W - pad * 2, 340);
            return (
              <View key={f.legenda} style={[styles.photo, { width: w }]}>
                <Image source={f.src} style={{ width: w - 12, height: (w - 12) / f.ratio, borderRadius: 8 }} resizeMode="cover" />
                <Text style={styles.caption}>{f.legenda}</Text>
              </View>
            );
          })}
        </View>
        <Text style={[styles.p, { fontStyle: 'italic', opacity: 0.8 }]}>Logo logo mais fotos por aqui!</Text>

        <Text style={styles.h}>👥 Membros oficiais do Clube</Text>
        <Text style={styles.p}>Nosso seleto grupo de atletas de alto rendimento, especialistas em dominó e comentaristas profissionais das jogadas alheias:</Text>
        <View style={styles.chips}>
          {MEMBROS.map((m) => (
            <View key={m} style={styles.chip}>
              <Text style={styles.chipTxt}>{m}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.p}>
          <B>14 integrantes. Todos craques, segundo eles mesmos.</B>
        </Text>

        <Text style={styles.h}>🏳️ Ex-membros: Departamento dos Desistentes</Text>
        <Text style={styles.p}>Aqueles que abandonaram as mesas, mas continuam fazendo parte da nossa história e amizade:</Text>
        <View style={styles.chips}>
          {EX.map((m) => (
            <View key={m} style={[styles.chip, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
              <Text style={[styles.chipTxt, { color: '#cfc6e6' }]}>{m}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.p}>Não sabemos se desistiram por falta de tempo, pressão psicológica ou medo de tomar lambretinha.</Text>
        <Text style={styles.p}>De qualquer forma, as portas do clube permanecem abertas para uma eventual recuperação esportiva. 😂</Text>

        <View style={styles.memorial}>
          <Text style={[styles.h, { marginTop: 0 }]}>🕊️ Nossa eterna homenagem</Text>
          <Text style={styles.memName}>In memoriam: Gerson Almeida</Text>
          <Text style={styles.p}>
            Não poderíamos contar a história do nosso clube sem homenagear Gerson Almeida, que, com toda certeza, estaria aqui conosco, dando risadas, participando
            das nossas resenhas e colocando lenha nas discussões de final de semana.
          </Text>
          <Text style={styles.p}>
            É verdade que a grande paixão dele era mesmo o <B>truco</B>, com sua técnica exclusiva de embaralhamento, acompanhada daquele inconfundível toque de
            sedução salivar, um método artesanal jamais reconhecido pelas federações oficiais de baralho. 😂
          </Text>
          <Text style={styles.p}>
            Mas está valendo! Com certeza teria espaço no nosso clube, nem que fosse para gritar truco no meio de uma partida de dominó!
          </Text>
          <Text style={styles.p}>
            Brincadeiras à parte, sua saudade é eterna, e manter viva essa tradição de reunir familiares e amigos também é uma maneira de homenageá-lo.
          </Text>
          <Text style={[styles.p, { marginBottom: 0 }]}>
            <B>Gerson, você sempre terá um lugar reservado em nossa mesa. E pode deixar que a gente embaralha por aqui! ❤️</B>
          </Text>
          <Text style={[styles.memName, { marginTop: 16 }]}>In memoriam: Marcão</Text>
          <Text style={styles.p}>
            O Marcão talvez nem tivesse paciência para o dominó online, mas na mesa de verdade era um excelente jogador, daqueles que todo mundo queria como
            parceiro e ninguém queria como adversário.
          </Text>
          <Text style={[styles.p, { marginBottom: 0 }]}>
            <B>Marcão, a sua cadeira na mesa continua guardada. ❤️</B>
          </Text>
        </View>

        <Text style={styles.h}>🤝 Nosso código de conduta</Text>
        {CONDUTA.map((c) => (
          <Text key={c} style={styles.li}>
            • {c}
          </Text>
        ))}

        <Text style={styles.h}>🎯 Nosso propósito</Text>
        <Text style={styles.p}>
          Muito além das pedras de dominó, dos rankings e das lambretinhas, nosso objetivo é manter viva uma tradição familiar, aproximar amigos e fortalecer os
          laços que construímos ao longo de gerações.
        </Text>
        <Text style={styles.p}>
          Queremos transformar nossos finais de semana em momentos de descontração, amizade e competição saudável, preservando aquele espírito de boteco que nem a
          tecnologia consegue substituir.
        </Text>
        <Text style={styles.p}>
          Nosso aplicativo é apenas uma ferramenta. O verdadeiro patrimônio do clube é a galera, as risadas, as histórias e a amizade.
        </Text>

        <View style={{ alignItems: 'center', marginTop: 18 }}>
          <Text style={styles.motto}>O dominó é o jogo.</Text>
          <Text style={styles.motto}>A amizade é o que nos mantém unidos.</Text>
          <Text style={styles.motto}>A resenha é obrigatória.</Text>
          <Text style={[styles.p, { textAlign: 'center', marginTop: 14 }]}>🏆 Vida longa ao Clube do Dominó!{'\n'}🛵 Que venham muitas lambretinhas!</Text>
          <Text style={[styles.motto, { fontSize: 22, color: '#ffd84a' }]}>🀄 É nóis!</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#2b1838' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: '4%', paddingTop: 12, paddingBottom: 8, backgroundColor: 'rgba(10,12,40,0.55)' },
  back: { paddingVertical: 8, paddingRight: 16 },
  backTxt: { color: '#cfc6e6', fontWeight: '800', fontSize: 16 },
  title: { color: '#ffd84a', fontWeight: '900', fontSize: 22 },
  tagline: { color: '#ffe9a8', fontStyle: 'italic', fontSize: 16, textAlign: 'center', marginBottom: 6 },
  h: { color: '#ffd84a', fontWeight: '900', fontSize: 19, marginTop: 20, marginBottom: 8 },
  p: { color: '#e6dff5', fontSize: 15, lineHeight: 22, marginBottom: 8 },
  li: { color: '#e6dff5', fontSize: 15, lineHeight: 22, marginBottom: 4, paddingLeft: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  chip: { backgroundColor: 'rgba(47,143,230,0.3)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, marginRight: 6, marginBottom: 6 },
  chipTxt: { color: '#fff', fontWeight: '800', fontSize: 14 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginBottom: 6 },
  photo: { backgroundColor: '#fff', padding: 6, paddingBottom: 10, borderRadius: 10, margin: 6, transform: [{ rotate: '-1.5deg' }] },
  caption: { color: '#2b1838', fontWeight: '800', fontSize: 14, marginTop: 8, textAlign: 'center' },
  memorial: { marginTop: 20, backgroundColor: 'rgba(255,216,74,0.08)', borderLeftWidth: 4, borderLeftColor: '#ffd84a', borderRadius: 10, padding: 14 },
  memName: { color: '#fff', fontWeight: '900', fontSize: 17, marginBottom: 8 },
  motto: { color: '#fff', fontWeight: '900', fontSize: 17, marginBottom: 2 },
});
