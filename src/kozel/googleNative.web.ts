// No site o login com Google usa a janelinha do Firebase (ver firebase.ts).
export const nativeGoogleAvailable = false;
export async function nativeGoogleIdToken(): Promise<string | null> {
  return null;
}
export async function nativeGoogleSignOut(): Promise<void> {}
