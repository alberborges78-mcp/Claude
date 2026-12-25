"""Prova pelo menu do admin na homologação. Cria dois eventos fictícios no D1."""
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ORIGIN = "https://flashwifi-api-homologacao.alberborges78.workers.dev"
PUBLIC = "https://flashwifi-eventos-hml-1214.alberborges78.workers.dev"
CADASTRO = "/admin/events/cadastro/"


def download(page, card, button, name, output, contents):
    with page.expect_download() as result:
        card.get_by_role("link", name=button).click()
    pdf = result.value
    assert pdf.suggested_filename == name
    path = output / name
    pdf.save_as(path)
    data = path.read_bytes()
    assert data.startswith(b"%PDF-1.4") and data.endswith(b"%%EOF")
    assert all(text.encode("cp1252") in data for text in contents)
    return data


def run(browser, output, origin=ORIGIN, public=PUBLIC):
    anonymous = browser.new_context()
    assert anonymous.request.get(origin + CADASTRO + "dados").status == 401
    if public:
        assert anonymous.request.get(public + CADASTRO).status == 404
        print("Worker público: cadastro 404.", flush=True)
    assert anonymous.request.get(origin + "/admin/api/manual-access?page=1").status == 401
    anonymous.close()
    print("Sem login: cadastro e acesso manual 401.", flush=True)

    credentials = {"username": "admin", "password": os.environ["FLASHWIFI_HML_TEST_PASSWORD"]}
    context = browser.new_context(http_credentials=credentials, accept_downloads=True, viewport={"width": 1366, "height": 850})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    login = page.goto(origin + "/admin/", wait_until="domcontentloaded")
    assert login and login.status == 200, f"Login admin: HTTP {login.status if login else 'sem resposta'}"
    for label in ("Clientes e acessos", "Vendas e financeiro", "Visão geral"):
        page.get_by_role("button", name=label, exact=True).click()
        expect(page.get_by_role("button", name=label, exact=True)).to_have_class("active")
    page.get_by_role("link", name="Editar planos").click()
    expect(page.get_by_role("link", name="Modo Evento", exact=True)).to_be_visible()
    page.get_by_role("link", name="Modo Evento", exact=True).click()
    expect(page.get_by_role("heading", name="Controles do evento")).to_be_visible()
    expect(page.locator("#event-participant-count")).to_contain_text("participante(s)")
    page.get_by_role("link", name="Meus eventos", exact=True).click()
    expect(page.get_by_role("heading", name="Meus eventos", exact=True)).to_be_visible()
    response = page.request.get(origin + CADASTRO + "dados")
    assert response.ok, f"Carregamento do cadastro: HTTP {response.status}"
    initial = response.json()["events"]
    base_received = sum(event["received"] for event in initial)
    base_balance = sum(event["total"] - event["received"] for event in initial)
    print("Login admin e navegação Modo Evento → Controles → Meus eventos aprovados.", flush=True)

    tag = datetime.now(timezone.utc).strftime("%H%M%S%f")
    courtesy = "HML Cortesia " + tag
    paid = "HML Evento São João " + tag
    clients = ["Ana Homologação " + tag, "João Homologação " + tag]
    for name, free in ((courtesy, True), (paid, False)):
        page.get_by_label("Nome do evento").fill(name)
        page.get_by_label("Nome do contratante").fill(clients[not free])
        page.get_by_label("Local do evento").fill("Salão fictício")
        page.get_by_label("Início do serviço").fill("2027-01-15T20:00")
        page.get_by_label("Fim do serviço").fill("2027-01-16T01:00")
        if free:
            page.get_by_label("Evento cortesia").check()
            expect(page.get_by_label("Valor contratado")).to_be_disabled()
        else:
            page.get_by_label("Valor contratado").fill("1.200,00")
            page.get_by_label("Forma de pagamento").select_option("Pix")
        page.get_by_role("button", name="Salvar evento").click()
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
    page.reload(wait_until="domcontentloaded")
    for name in (courtesy, paid):
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
    assert page.get_by_text("15/01/2027 20:00 a 16/01/2027 01:00", exact=True).count() >= 2
    print(f"Gravados e recuperados após recarga: {courtesy} e {paid}.", flush=True)

    page.get_by_role("link", name="Contratos e recibos").click()
    cards = page.locator("#documents-list article")
    free_card = cards.filter(has=page.get_by_role("heading", name=courtesy, exact=True))
    paid_card = cards.filter(has=page.get_by_role("heading", name=paid, exact=True))
    expect(free_card.get_by_role("button", name="Registrar recebimento")).to_have_count(0)
    paid_card.get_by_label("Valor recebido").fill("450,00")
    paid_card.get_by_label("Forma do recebimento").select_option("Pix")
    paid_card.get_by_role("button", name="Registrar recebimento").click()
    receipt_name = "RECIBO-" + paid + ".pdf"
    receipt = download(page, paid_card, "Baixar recibo", receipt_name, output, ("450,00", "750,00", "Pix"))
    contracts = []
    for card, client, free in ((free_card, clients[0], True), (paid_card, clients[1], False)):
        card.get_by_text("Preencher contrato revisado", exact=True).click()
        for field, value in {
            "provider": "Prestadora de Exemplo", "providerDoc": "00.000.000/0000-00",
            "providerAddress": "Rua fictícia, 100", "providerRep": "Representante Exemplo",
            "clientDoc": "000.000.000-00", "clientAddress": "Travessa fictícia, 200",
            "setup": "2027-01-15T18:00", "remove": "2027-01-16T02:00",
            "equipment": "Antena Starlink, 1 un., da contratada\nRoteador MikroTik, 1 un., da contratada"
        }.items():
            card.locator(f"[name={field}]").fill(value)
        if not free:
            card.get_by_label("Vencimento").fill("2027-01-14")
        card.get_by_role("button", name="Gerar contrato").click()
        contract_name = "CONTRATO-" + client + ".pdf"
        common = ("Antena Starlink", "12. Clima.", "15. Velocidade.", "31. Assinaturas", "Testemunha 2")
        finance = ("Cortesia",) if free else ("450,00", "750,00", "14/01/2027")
        data = download(page, card, "Baixar contrato", contract_name, output, common + finance)
        contracts.append((card, contract_name, data))
    page.reload(wait_until="domcontentloaded")
    for card, contract_name, data in contracts:
        assert download(page, card, "Baixar contrato", contract_name, output, ("Testemunha 2",)) == data
    assert download(page, paid_card, "Baixar recibo", receipt_name, output, ("750,00",)) == receipt
    print("Contratos de cortesia e com valor e recibo válidos e idênticos após recarga.", flush=True)

    page.get_by_role("link", name="Relatório de recebimentos").click()
    expect(page.locator("#summary small")).to_have_text(["Recebido", "Saldo a receber"])
    for field, cents in (("received", base_received + 45000), ("balance", base_balance + 75000)):
        expected = f"{cents // 100:,}.{cents % 100:02d}".translate(str.maketrans(",.", ".,"))
        expect(page.locator("#" + field)).to_have_text(re.compile(r"R\$\s+" + re.escape(expected)))
    print("Relatório de duas métricas: acréscimos de R$ 450,00 recebido e R$ 750,00 a receber.", flush=True)

    second = browser.new_context(http_credentials=credentials, viewport={"width": 390, "height": 844},
                                 has_touch=True, is_mobile=True)
    persisted = second.request.get(origin + CADASTRO + "dados")
    assert persisted.ok
    rows = {event["name"]: event for event in persisted.json()["events"]}
    assert rows[courtesy]["total"] == 0 and rows[paid]["received"] == 45000
    assert second.request.get(origin + "/admin/api/manual-access?page=1").ok
    assert second.request.get(origin + "/plans").ok
    print("Perfil novo confirmou os registros. Consulta de acesso manual e planos HTTP 200.", flush=True)
    if public:
        pix = second.request.post(origin + "/payments/orders", headers={"Origin": origin}, data={})
        assert pix.status in (400, 401, 403)
        print(f"Pix vazio HTTP {pix.status}.", flush=True)
    mobile = second.new_page()
    mobile.on("pageerror", lambda error: errors.append(str(error)))
    mobile.goto(origin + "/admin/", wait_until="domcontentloaded")
    mobile.get_by_role("link", name="Modo Evento", exact=True).click()
    expect(mobile.get_by_role("heading", name="Controles do evento")).to_be_visible()
    mobile.get_by_role("link", name="Meus eventos", exact=True).click()
    expect(mobile.get_by_role("heading", name=courtesy, exact=True)).to_be_visible()
    mobile.get_by_role("link", name="Contratos e recibos", exact=True).click()
    expect(mobile.get_by_role("heading", name=paid, exact=True)).to_be_visible()
    assert mobile.evaluate("document.documentElement.scrollWidth === window.innerWidth")
    mobile.get_by_role("link", name="Relatório de recebimentos", exact=True).click()
    expect(mobile.locator("#summary small")).to_have_text(["Recebido", "Saldo a receber"])
    assert mobile.evaluate("document.documentElement.scrollWidth === window.innerWidth")
    assert not errors, errors
    if not public:
        page.screenshot(path=output / "recebimentos-desktop.png")
        mobile.screenshot(path=output / "recebimentos-celular.png")
    print("Desktop 1366 px e celular 390 px passaram. Sem erros JavaScript.", flush=True)
    second.close()
    context.close()


if __name__ == "__main__":
    destination = Path(sys.argv[1]).resolve()
    destination.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            run(browser, destination)
        finally:
            browser.close()
