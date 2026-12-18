"""Teste de toque no Android virtual (roda no GitHub Actions depois de montar o APK).

Abre o app, passa pela tela de entrada como visitante, digita um apelido e toca no
botão do ranking. Confere se a tela do ranking abriu. Imprime a árvore da tela no log.
"""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

PKG = 'br.com.clubedomino.app'


def adb(*a):
    return subprocess.run(['adb', *a], capture_output=True, text=True).stdout


def dump():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    xml = adb('shell', 'cat', '/sdcard/ui.xml')
    try:
        return ET.fromstring(xml[xml.index('<?xml'):] if '<?xml' in xml else xml)
    except Exception:
        return None


def nodes(root):
    return [] if root is None else list(root.iter('node'))


def center(n):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
    return (x1 + x2) // 2, (y1 + y2) // 2


def find(root, *texts):
    for n in nodes(root):
        label = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
        if any(t in label for t in texts):
            return n
    return None


def tap(n, why):
    x, y = center(n)
    print(f'TOQUE: {why} em ({x},{y}) bounds={n.get("bounds")}')
    adb('shell', 'input', 'tap', str(x), str(y))
    time.sleep(3)


def show(root, title):
    print(f'----- TELA: {title} -----')
    for n in nodes(root):
        t = (n.get('text') or '').strip()
        if t:
            print(f'  {t!r:40} {n.get("bounds")} clicavel={n.get("clickable")}')


time.sleep(5)
root = dump()
show(root, 'inicio')
n = find(root, 'Jogar como visitante')
if n is not None:
    tap(n, 'Jogar como visitante')
    root = dump()
    show(root, 'depois do visitante')

field = find(root, 'Seu nome')
if field is not None:
    tap(field, 'campo apelido')
    adb('shell', 'input', 'text', 'Teste')
    adb('shell', 'input', 'keyevent', '111')  # fecha o teclado (ESC)
    time.sleep(2)
    root = dump()

rank = find(root, 'RANKING', '🏆')
if rank is None:
    show(root, 'sem botao de ranking')
    print('RESULTADO_RANKING: BOTAO_NAO_ENCONTRADO')
    sys.exit(0)
tap(rank, 'ranking')
root = dump()
show(root, 'depois do ranking')
ok = find(root, 'Maiores perdedores', 'Voltar') is not None
print('RESULTADO_RANKING:', 'ABRIU' if ok else 'NAO_ABRIU')
aba = find(root, 'Maiores perdedores')
if aba is not None:
    tap(aba, 'aba Maiores perdedores')
    root = dump()
    show(root, 'depois da aba perdedores')
    print('RESULTADO_ABA: TOCOU')
