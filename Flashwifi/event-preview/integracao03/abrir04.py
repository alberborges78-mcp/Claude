"""Abre a instância preservada do laboratório em um navegador local."""
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
import sys
from time import perf_counter
from contextlib import suppress
sys.stdout.reconfigure(encoding="utf-8")

BASE = 'http://127.0.0.1:62960'
GUEST = 'http://127.0.0.1:62961'
PRIVATE = Path.home() / 'Backups/Flashwifi/Etapa07A_Lab/web-Xl7oXm'

def connect(page, launcher, base, guest, evidence=None):
    page.set_default_timeout(20000)
    print("Abrindo atalho local...",flush=True)
    page.goto(launcher.as_uri())
    link = page.get_by_role('link', name='Abrir painel de eventos')
    # Verificar o destino sem transferir o fragmento privado ao processo Python.
    if not link.evaluate("""(a,base)=>a.origin===base && a.pathname==='/' &&
        !a.search && /^#acesso=[a-f0-9]{64}$/.test(a.hash)""", base):
        raise RuntimeError('Destino inválido')
    print('Autenticando...',flush=True)
    link.click()
    expect(page.locator('h1')).to_have_text('Visão geral')
    expect(page).to_have_url(base+'/#inicio')
    for route,title,selector in [('caixa','Relatório de recebimentos','.moneyCards b'),
                                 ('contratos','Contratos','[data-job=newContract]')]:
        print('Verificando',route,flush=True)
        page.goto(base+'/#'+route)
        expect(page.locator('h1')).to_have_text(title)
        expect(page).to_have_url(base+'/#'+route)
        expect(page.locator(selector).first).to_be_visible()
        if route=='caixa':
            expect(page.locator(selector)).to_have_count(3)
        if evidence:
            page.screenshot(path=evidence/(route+'.png'),full_page=True)
        print('Conferido na mesma aba:',title,flush=True)
    page.bring_to_front()

LAUNCH_MS = 60000
CHANNELS = {'chromium': None, 'chrome': 'chrome', 'edge': 'msedge'}

def start_browser(pw, headless, preferred=None):
    names = [preferred] if preferred else list(CHANNELS)
    for name in names:
        started = perf_counter()
        print(f'Iniciando {name} (limite de 60 segundos)...', flush=True)
        browser = None
        try:
            options = dict(headless=headless, timeout=LAUNCH_MS)
            if CHANNELS[name]:
                options['channel'] = CHANNELS[name]
            browser = pw.chromium.launch(**options)
            print(f'{name} iniciado em {perf_counter()-started:.2f} s.', flush=True)
            ctx = browser.new_context(locale='pt-BR', no_viewport=True)
            page = ctx.new_page()
            if not headless:
                ctx.new_cdp_session(page).send('Page.setDownloadBehavior', {'behavior':'default'})
            return browser, ctx, page
        except Exception as error:
            # Mensagens brutas do driver podem incluir argumentos privados.
            print(f'{name} indisponível após {perf_counter()-started:.2f} s ({type(error).__name__}).', flush=True)
            if browser:
                with suppress(Exception):
                    browser.close()
    raise RuntimeError('Sem navegador disponível')

def main():
    args = sys.argv[1:]
    verify = '--verificar' in args
    window_test = '--verificar-janela' in args
    modes = [n for n in CHANNELS if '--'+n in args]
    if len(modes)>1 or verify and window_test or any(
        arg not in ['--verificar','--verificar-janela',*('--'+n for n in CHANNELS)] for arg in args
    ):
        print('Opções: --chrome, --edge ou --chromium e, opcionalmente, --verificar ou --verificar-janela.')
        return 2
    launcher=max(PRIVATE.glob('abrir-*.html'),key=lambda p:p.stat().st_mtime_ns)
    if launcher.resolve().parent!=PRIVATE.resolve():
        return 2
    with sync_playwright() as pw:
        browser,ctx,page=start_browser(pw,verify,modes[0] if modes else None)
        def local(route):
            url=route.request.url
            if url==launcher.as_uri() or url.startswith((BASE+'/',GUEST+'/')):
                route.continue_()
            else:
                route.abort()
        ctx.route('**/*',local)
        # Uma única autenticação. Não trocar de navegador após acessar o atalho.
        connect(page,launcher,BASE,GUEST)
        if verify or window_test:
            page.reload()
            expect(page.locator('h1')).to_have_text('Contratos')
            expect(page.locator('[data-job=newContract]').first).to_be_visible()
            print('Sessão preservada após recarga.',flush=True)
        else:
            print('Mantenha esta janela aberta durante o uso. Feche o navegador ao terminar.',flush=True)
            while browser.is_connected() and ctx.pages:
                try:
                    ctx.pages[0].wait_for_timeout(1000)
                except Exception:
                    if browser.is_connected() and ctx.pages:
                        raise
        if browser.is_connected():
            browser.close()
    return 0

if __name__=='__main__':
    try:
        sys.exit(main())
    except Exception as error:
        print('Não foi possível concluir a abertura.',type(error).__name__)
        print('Consulte RELATORIO_04_CORRECAO.md para a abertura manual.')
        sys.exit(1)
