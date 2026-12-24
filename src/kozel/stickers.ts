// Figurinhas com foto (membros do Clube, com autorização). Vão pela mesa como texto "stk:N".
export const STICKERS: Record<string, any> = {
  'stk:1': require('../../assets/stickers/figurinha1.png'),
};
export const isSticker = (t: string) => t in STICKERS;

/** "🥺🙏" aparece como uma figurinha só: a carinha com as mãozinhas juntas na frente. */
export const PLEAD = '🥺🙏';
