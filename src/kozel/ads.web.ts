// Versão web (site): o AdMob não existe no navegador, então aqui não faz nada
// e o jogo segue normalmente. (Para anúncio no site, o caminho é o Google AdSense.)
export async function initAds(): Promise<void> {}
export function showEndGameAd(then: () => void) {
  then();
}
