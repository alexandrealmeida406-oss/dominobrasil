// Testa a regra dos 5 dobres: oferta, voltar a mão (aviso + mesma partida) e jogar assim.
import { createGame, applyAction, autoAction, botRedealChoice, doublesIn, handOf, type GameState } from '../src/kozel/engine.ts';

let ofertas = 0, voltas = 0, ficou = 0, jogos = 0;
function check(s: GameState) {
  const all: number[] = [...s.boneyard];
  for (const k of Object.keys(s.hands)) all.push(...s.hands[k]);
  for (const p of s.chain) all.push(Math.min(p.a, p.b) * 10 + Math.max(p.a, p.b));
  if (all.length !== 28 || new Set(all).size !== 28) throw new Error('pedras erradas');
}
for (let g = 0; g < 4000; g++) {
  const n = [2, 4][g % 2];
  let s = createGame(Array.from({ length: n }, (_, i) => ({ uid: 'u' + i, name: 'P' + i })), { teams: n === 4 });
  let guard = 0;
  while (s.phase !== 'gameOver' && ++guard < 20000) {
    check(s);
    if (s.phase === 'roundEnd') { s = applyAction(s, 0, { type: 'nextRound' }); continue; }
    if (s.redealOffer.length) {
      ofertas++;
      const seat = s.redealOffer[0];
      if (doublesIn(handOf(s, seat)) < 5) throw new Error('ofereceu sem 5 dobres');
      if (s.chain.length !== 0) throw new Error('jogo começou antes da decisão');
      // ninguém pode jogar enquanto espera
      let threw = false; try { applyAction(s, s.turn, autoAction({ ...s, redealOffer: [] })); } catch { threw = true; }
      if (!threw) throw new Error('aceitou jogada durante a decisão');
      // quem não tem a opção não pode pedir
      const other = [...Array(n).keys()].find((i) => !s.redealOffer.includes(i))!;
      threw = false; try { applyAction(s, other, { type: 'redeal' }); } catch { threw = true; }
      if (!threw) throw new Error('aceitou voltar a mão de quem não tinha 5 dobres');
      const round = s.round, deal = s.dealNo;
      const choice = botRedealChoice(s, seat);
      s = applyAction(s, seat, choice);
      if (choice.type === 'redeal') {
        voltas++;
        if (s.round !== round) throw new Error('voltar a mão mudou o número da partida');
        if (s.dealNo !== deal + 1) throw new Error('não redistribuiu');
        if (!s.redealNotice || s.redealNotice.seat !== seat || s.redealNotice.doubles < 5) throw new Error('aviso para a mesa errado');
      } else {
        ficou++;
        if (s.redealOffer.includes(seat)) throw new Error('decisão não registrada');
      }
      continue;
    }
    s = applyAction(s, s.turn, autoAction(s));
  }
  if (s.phase !== 'gameOver') throw new Error('jogo travou');
  jogos++;
}
console.log(`OK: ${jogos} jogos, ${ofertas} mãos com 5+ dobres, ${voltas} voltaram a mão (com aviso), ${ficou} jogaram assim`);
