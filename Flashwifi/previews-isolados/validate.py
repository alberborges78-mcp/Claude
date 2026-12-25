"""Validate the local binding graph without reading credentials or contacting Cloudflare."""
from copy import deepcopy
from pathlib import Path
import tomllib

ROOT = Path(__file__).resolve().parent.parent
FOLDER = Path(__file__).resolve().parent
PRODUCTION = "bd059dc4-7d8a-4a2a-b85c-e6a617c180a8"
COORDINATOR = "5ab15dac-6a0d-49a3-9d99-8b2d6e66167b"
EVENTS = "4eb5d268-6309-44c4-ab25-0fa270b08623"
EVENT_WORKER = "flashwifi-eventos-hml-1214"
SERVICES = {
    "EVENTS_ADMIN": "EventAdministration",
    "EVENTS_EDGE": "EventEdge",
    "EVENTS_GUEST": "EventGuest",
}


def read_config(path):
    with path.open("rb") as source:
        return tomllib.load(source)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def d1(binding, name, database_id, preview_id=None):
    row = {"binding": binding, "database_name": name, "database_id": database_id}
    if preview_id:
        row["preview_database_id"] = preview_id
    return [row]


def validate(production, hml, events, original_production):
    require(len({PRODUCTION, COORDINATOR, EVENTS}) == 3, "D1 IDs must be distinct")
    baseline = deepcopy(original_production)
    baseline["main"] = "../worker.js"
    baseline["assets"]["directory"] = "../portal"
    baseline["d1_databases"] = d1("DB", "flashwifi-db", PRODUCTION, COORDINATOR)
    require(production.get("previews") == {}, "Production Preview Base must have no bindings")
    require(production == {**baseline, "previews": {}}, "Production candidate differs from its preserved baseline")

    coordinator_flags = {"FLASH_MODE_CONTROL": "exclusive", "PAYMENT_PROVIDER": "disabled"}
    hotspot_origin = "https://bancada-flashwifi.sevenservicos-ap.com.br"
    services = [
        {"binding": binding, "service": EVENT_WORKER, "entrypoint": entrypoint}
        for binding, entrypoint in SERVICES.items()
    ]
    hml_base = {
        "name": "flashwifi-api-homologacao",
        "main": "../worker-hml.mjs",
        "compatibility_date": "2026-11-09",
        "workers_dev": True,
        "preview_urls": False,
        "assets": {"directory": "../portal", "binding": "ASSETS", "run_worker_first": True},
        "vars": {**coordinator_flags, "FLASH_DEVICE_ID_SOURCE": "routerboard",
                 "FLASH_EVENT_EXECUTOR": "dedicated",
                 "FLASH_GUEST_VERIFY_RECOVERY": "v1", "EVENT_SINGLE_ORIGIN": hotspot_origin},
        "secrets": {"required": ["FLASH_ADMIN_PASSWORD", "FLASH_DEVICE_TOKEN",
                                 "FLASH_EVENT_QUEUE_TOKEN", "FLASH_EVENT_RECOVERY_TOKEN", "EVENT_DEVICE_ID"]},
        "triggers": {"crons": ["* * * * *"]},
        "d1_databases": d1("DB", "flashwifi-db-preview", COORDINATOR, COORDINATOR),
        "services": services,
    }
    hml_preview = {
        "vars": coordinator_flags,
        "d1_databases": d1("DB", "flashwifi-db-preview", COORDINATOR),
        "services": services,
    }
    require(hml == {**hml_base, "previews": hml_preview}, "Coordinator D1, service, or isolation policy differs")

    event_flags = {"FLASH_MODE_CONTROL": "exclusive", "EVENT_SHARED_EDGE": "true"}
    event_base = {
        "name": EVENT_WORKER,
        "main": "../event-preview/nuvem/worker-web.mjs",
        "compatibility_date": "2026-12-14",
        "workers_dev": True,
        "preview_urls": False,
        "vars": {
            **event_flags,
            "FLASH_DEVICE_ID_SOURCE": "routerboard",
            "EVENT_SINGLE_ENABLE": "true",
            "EVENT_SINGLE_ENABLE_ZAPZAP": "false",
            "EVENT_OPEN_ENABLE_ZAPZAP": "false",
            "EVENT_SINGLE_ORIGIN": hotspot_origin,
            "EVENT_OPEN_ENABLE_REGISTRATION": "true",
            "EVENT_OPEN_BIND_ORIGIN": hotspot_origin,
        },
        "secrets": {"required": ["EVENT_DEVICE_ID", "EVENT_PORTAL_HMAC", "EVENT_OPEN_BIND_KEY"]},
        "d1_databases": d1("EVENT_DB", EVENT_WORKER, EVENTS, EVENTS),
        "r2_buckets": [{"binding": "EVENT_MEDIA", "bucket_name": "flashwifi-eventos-media-hml"}],
        "triggers": {"crons": ["*/15 * * * *"]},
    }
    event_preview = {
        "vars": {**event_flags, "EVENT_SINGLE_ENABLE": "false", "EVENT_SINGLE_ENABLE_ZAPZAP": "false",
                 "EVENT_OPEN_ENABLE_ZAPZAP": "false"},
        "d1_databases": d1("EVENT_DB", EVENT_WORKER, EVENTS),
        "r2_buckets": [{"binding": "EVENT_MEDIA", "bucket_name": "flashwifi-eventos-media-hml"}],
    }
    require(events == {**event_base, "previews": event_preview}, "Event D1, private edge, or isolation policy differs")


def profiles():
    return [read_config(FOLDER / name) for name in (
        "wrangler.production.toml", "wrangler.hml.toml", "wrangler.eventos.toml"
    )] + [read_config(ROOT / "wrangler.production.toml")]


if __name__ == "__main__":
    validate(*profiles())
    print("OK: local Preview binding graph. Remote deployment and old URLs require separate evidence.")
