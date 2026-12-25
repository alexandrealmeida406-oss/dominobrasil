// Firestore do emulador, para testar a lógica das mesas (online.ts) sem o app.
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
const app = initializeApp({ projectId: 'demo-clube' });
export const db = getFirestore(app);
connectFirestoreEmulator(db, '127.0.0.1', 8080);
