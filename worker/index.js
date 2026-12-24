// Site do Clube do Dominó (Cloudflare Workers): serve os arquivos do jogo e, em /__/auth e
// /__/firebase, repassa para o domino-app-c02c4.firebaseapp.com. Assim o login com Google
// acontece no próprio clubedodomino.com.br (o iPhone não bloqueia, e a janela mostra o nosso
// endereço em vez de domino-app-c02c4.firebaseapp.com).
const FIREBASE_HOST = 'domino-app-c02c4.firebaseapp.com';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/__/auth/') || url.pathname.startsWith('/__/firebase/')) {
      const target = new URL(url.pathname + url.search, `https://${FIREBASE_HOST}`);
      const init = { method: request.method, headers: new Headers(request.headers), redirect: 'manual' };
      init.headers.set('host', FIREBASE_HOST);
      if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
      const res = await fetch(target, init);
      const out = new Response(res.body, res);
      return out;
    }
    return env.ASSETS.fetch(request);
  },
};
