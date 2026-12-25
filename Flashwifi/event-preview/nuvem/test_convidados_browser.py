"""Fluxo local em Chromium. O vínculo HTTPS e o executor são simulados."""
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright


def run(browser, origin, evidence):
    anon = browser.new_context()
    assert anon.request.get(origin + "/admin/events/convidados/").status == 401
    anon.close()
    admin = browser.new_context(http_credentials={
        "username": "admin", "password": os.environ["FLASHWIFI_HML_TEST_PASSWORD"]
    }, viewport={"width": 1366, "height": 850})
    page = admin.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(origin + "/admin/")
    page.get_by_role("link", name="Modo Evento", exact=True).click()
    page.get_by_role("link", name="Meus eventos", exact=True).click()
    date = datetime.now(timezone(timedelta(hours=-3)))
    title = "Evento HML Navegador " + date.strftime("%H%M%S")
    page.get_by_label("Nome do evento").fill(title)
    page.get_by_label("Nome do contratante").fill("Pessoa de Teste")
    page.get_by_label("Local do evento").fill("Local de Teste")
    page.get_by_label("Início do serviço").fill((date - timedelta(minutes=10)).isoformat(timespec="minutes")[:16])
    page.get_by_label("Fim do serviço").fill((date + timedelta(hours=1)).isoformat(timespec="minutes")[:16])
    page.get_by_label("Evento cortesia").check()
    page.get_by_role("button", name="Salvar evento").click()
    card = page.locator("#events-list article").filter(has=page.get_by_role("heading", name=title))
    card.get_by_role("link", name="Cadastro de convidados").click()
    page.get_by_role("button", name="Disponibilizar portal").click()
    link = page.get_by_role("link", name="Abrir portal de convidados")
    expect(link).to_be_visible()
    public = urlsplit(link.get_attribute("href")).path
    assert public.startswith("/convidados/")
    event_id = public.split("/")[-1]
    guests = []
    for index, (ip, mac) in enumerate((("10.88.80.94", "02:00:00:00:00:94"), ("10.88.80.96", "02:00:00:00:00:96"))):
        context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        guest = context.new_page()
        guest.on("pageerror", lambda error: errors.append(str(error)))

        def bridge(route, _request, source=ip, hardware=mac):
            query = parse_qs(urlsplit(route.request.url).query)
            assert query["evento"] == [event_id]
            response = route.request.frame.page.context.request.post(origin + "/device/events/bind", headers={
                "Authorization": "Bearer " + "H" * 48, "Content-Type": "application/json"
            }, data={"id": event_id, "challenge": query["desafio"][0], "ip": source, "mac": hardware})
            assert response.ok
            route.fulfill(status=303, headers={"Location": origin + public + "#" + urlencode({"prova": response.json()["proof"]})})

        guest.route("https://vlan80.invalid:48881/**", bridge)
        guest.goto(origin + public)
        guest.get_by_role("button", name="Confirmar meu aparelho na rede").click()
        guest.get_by_label("Nome", exact=True).fill("Pessoa " + str(index + 1))
        guest.get_by_label("WhatsApp com DDD").fill("9199000001" + str(index))
        terms = guest.get_by_label("Aceito o uso dos meus dados", exact=False)
        consent = guest.get_by_label("Aceito receber contatos futuros", exact=False)
        expect(terms).not_to_be_checked()
        expect(consent).not_to_be_checked()
        terms.check()
        if index:
            consent.check()
        guest.get_by_role("button", name="Solicitar código").click()
        expect(guest.get_by_label("Código recebido no WhatsApp")).to_be_visible()
        assert guest.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        guests.append(guest)

    guests[0].get_by_label("Código recebido no WhatsApp").fill("135792")
    guests[0].get_by_role("button", name="Validar código").click()
    expect(guests[0].get_by_role("status")).to_contain_text("Código incorreto")
    def rpc(path, body=None):
        response = admin.request.post(origin + "/device/events/" + path, headers={
            "Authorization": "Bearer " + "X" * 48, "Content-Type": "application/json"
        }, data=body or {})
        assert response.ok
        return response.json()
    for index, guest in enumerate(guests):
        guest.get_by_label("Código recebido no WhatsApp").fill(str(135791 + index))
        guest.get_by_role("button", name="Validar código").click()
        expect(guest.get_by_role("status")).to_contain_text("Aguardando o MikroTik")
        grant = rpc("claim")["job"]
        assert grant["event"] == event_id and grant["action"] == "grant"
        rpc("ack", {"id": grant["id"], "claim": grant["claim"], "result": "applied"})
        expect(guest.get_by_role("status")).to_contain_text("Pode continuar navegando.")
    page.get_by_role("button", name="Suspender entradas").click()
    expect(page.get_by_text("Entradas suspensas", exact=True)).to_be_visible()
    expect(page.get_by_text("2 convidado(s) confirmado(s) · 2 sessão(ões) ativa(s)")).to_be_visible()
    if evidence:
        page.screenshot(path=evidence / "painel-convidados-desktop.png")
        guests[0].screenshot(path=evidence / "portal-convidado-celular.png")
    page.once("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Encerrar evento").click()
    expect(page.get_by_text("Aguardando confirmação de corte", exact=True)).to_be_visible()
    for _ in guests:
        cut = rpc("claim")["job"]
        assert cut["event"] == event_id and cut["action"] == "revoke"
        rpc("ack", {"id": cut["id"], "claim": cut["claim"], "result": "removed"})
    expect(page.get_by_text("Encerrado", exact=True)).to_be_visible()
    for guest in guests:
        expect(guest.get_by_role("status")).to_have_text("O acesso foi encerrado.")
    assert not errors, errors
    print("Chromium 1366/390 px: vínculo e código em duas sessões, consentimento opcional, suspensão e duas revogações.")


if __name__ == "__main__":
    output = Path(sys.argv[1])
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        run(playwright.chromium.launch(), "http://127.0.0.1:18142", output)
