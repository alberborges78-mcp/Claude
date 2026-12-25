import json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[2]
out=root/'backups'/'portal-config-local-1798059058486'
data=json.loads((out/'admin-preview.json').read_text(encoding='utf-8'))
settings=dict(title='',brand='FlashWiFi',welcome='',theme='dark',primary='#103252',accent='#57e2cb',logo='',button='Solicitar acesso',privacy='',contact='')
event=dict(id='00000000-0000-4000-8000-000000000001',name='Evento de bancada',client='Anfitrião',place='Local de teste',starts='2026-12-23T18:00',ends='2026-12-23T22:00',total=0,received=0,method='')
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    for width in (1366,390):
        page=browser.new_page(viewport={'width':width,'height':900})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        def routes(route):
            url=route.request.url
            if url.endswith('/dados'):
                route.fulfill(json={'events':[event],'receipts':[]})
            elif url.endswith('/portal'):
                if route.request.method=='POST':
                    settings.update(route.request.post_data_json)
                route.fulfill(json={'settings':settings})
            elif url.endswith('/cadastro/'):
                route.fulfill(status=200,body=data['html'],headers=data['headers'])
            else: route.fulfill(status=404)
        page.route('https://portal-config.test/**',routes)
        page.goto('https://portal-config.test/admin/events/cadastro/')
        page.get_by_text('Configurar portal',exact=True).click()
        form=page.locator('.portal-editor form')
        expect(form).to_be_visible()
        form.locator('[name=title]').fill('Aniversário Seven')
        form.locator('[name=brand]').fill('Seven Eventos')
        form.locator('[name=theme]').select_option('light')
        expect(page.locator('.portal-preview h3')).to_have_text('Aniversário Seven')
        form.get_by_role('button',name='Salvar portal').click()
        expect(page.locator('.portal-message')).to_have_text('Portal salvo.')
        assert settings['title']=='Aniversário Seven'
        form.get_by_role('button',name='Restaurar padrão').click()
        expect(page.locator('.portal-preview h3')).to_have_text(event['name'])
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'Overflow: {width}'
        page.screenshot(path=str(out/f'portal-admin-{width}.png'),full_page=True)
        assert not errors,errors
        page.close()
        print(f'Editor {width}px: OK')
    browser.close()
