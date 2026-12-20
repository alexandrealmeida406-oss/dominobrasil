export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const helper = url.pathname.startsWith('/__/auth/') || url.pathname === '/__/firebase/init.json';
    if (!helper) return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, POST' } });
    }
    const project = env.PREVIEW_FIREBASE_PROJECT_ID;
    if (typeof project !== 'string' || !/^[a-z][a-z0-9-]{4,29}$/.test(project)) {
      return new Response('Preview Firebase project not configured', { status: 503 });
    }
    const upstream = new URL('https://' + project + '.firebaseapp.com');
    upstream.pathname = url.pathname;
    upstream.search = url.search;
    const forwarded = new Request(upstream, request);
    return fetch(forwarded, { redirect: 'manual' });
  }
};
