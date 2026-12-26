// Figurinhas com foto (membros do Clube, com autorização). Vão pela mesa como texto "stk:N".
export const STICKERS: Record<string, any> = {
  'stk:1': require('../../assets/stickers/figurinha1.png'),
  'stk:carlos': require('../../assets/stickers/figurinha-carlos.png'),
};
// Figurinha de fundador: só o próprio dono (pelo UID da conta) escolhe e envia; os outros só veem quando ele manda.
const OWNER: Record<string, string> = {
  'stk:carlos': '1BZdpxvxNkeX0JY08HSUxkLDOew2', // Carlos
};
/** Figurinhas que esta pessoa pode escolher no painel de emojis. */
export const stickersFor = (uid: string) => Object.keys(STICKERS).filter((k) => !OWNER[k] || OWNER[k] === uid);
export const isSticker = (t: string) => t in STICKERS;

/** "🥺🙏" aparece como uma figurinha só: a carinha com as mãozinhas juntas na frente. */
export const PLEAD = '🥺🙏';
