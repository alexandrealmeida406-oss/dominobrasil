// No app do celular não precisa ampliar nem girar nada (ver webScale.web.ts).
export function setupWebScale() {}
export function pointToApp(x: number, y: number) {
  return { x, y };
}
export function deltaToApp(dx: number, dy: number) {
  return { x: dx, y: dy };
}
