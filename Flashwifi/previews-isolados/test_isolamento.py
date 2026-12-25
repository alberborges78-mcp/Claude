import sqlite3
import unittest
from contextlib import closing
from pathlib import Path

from validate import COORDINATOR, EVENTS, PRODUCTION, ROOT, profiles, validate


class PreviewBindings(unittest.TestCase):
    def test_candidate_graph(self):
        validate(*profiles())

    def test_production_uuid_under_hml_alias_is_rejected_in_both_scopes(self):
        for worker, binding in [(1, "DB"), (2, "EVENT_DB")]:
            for preview in [False, True]:
                with self.subTest(binding=binding, preview=preview):
                    configs = profiles()
                    scope = configs[worker]["previews"] if preview else configs[worker]
                    scope["d1_databases"][0]["database_id"] = PRODUCTION
                    with self.assertRaises(ValueError):
                        validate(*configs)

    def test_no_preview_base_may_inherit_production_d1(self):
        configs = profiles()
        configs[0]["previews"]["d1_databases"] = configs[0]["d1_databases"]
        with self.assertRaisesRegex(ValueError, "Production Preview Base"):
            validate(*configs)

    def test_remote_dev_resource_is_checked_separately(self):
        configs = profiles()
        configs[1]["d1_databases"][0]["preview_database_id"] = PRODUCTION
        with self.assertRaises(ValueError):
            validate(*configs)

    def test_missing_or_transitively_unsafe_service_is_rejected(self):
        for binding in ("EVENTS_ADMIN", "EVENTS_GUEST", "EVENTS_EDGE"):
            configs = profiles()
            preview = configs[1]["previews"]
            next(row for row in preview["services"] if row["binding"] == binding)["service"] = "flashwifi-api"
            with self.subTest(binding=binding), self.assertRaises(ValueError):
                validate(*configs)
        configs = profiles()
        configs[1]["previews"]["services"].pop()
        with self.assertRaises(ValueError):
            validate(*configs)

    def test_event_preview_cannot_omit_d1_or_disable_shared_edge(self):
        for field in ("d1_databases", "vars"):
            configs = profiles()
            del configs[2]["previews"][field]
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(*configs)

    def test_preview_disallows_unknown_bindings_and_live_payment_configuration(self):
        for entry in ({"queues": {"producers": []}}, {"mtls_certificates": []},
                      {"vars": {"PAYMENT_PROVIDER": "bb", "BB_PIX_ENV": "production"}}):
            configs = profiles()
            configs[1]["previews"].update(entry)
            with self.subTest(entry=entry), self.assertRaises(ValueError):
                validate(*configs)


EVENT_FOLDER = Path("event-preview/nuvem")
COORDINATOR_SQL = (
    "schema-preview.sql", "plan-admin.sql", "checkout-windows.sql",
    "payment-reconciliation.sql", "order-contacts.sql", "dashboard-telemetry.sql",
    "manual-access.sql", "dashboard-asset-names.sql", "portal-carousel.sql",
    "starlink-costs.sql", "modalidade-hml.sql", "recuperacao-pago-001.sql",
)
EVENT_SQL = (
    "eventos.sql", "portal.sql", "admin-eventos.sql", "contrato-revisado.sql",
    "convidados.sql", "convidados-sem-otp.sql", "fluxo-unico.sql", "recuperacao-eventos-001.sql",
)
SCHEMA_QUERIES = {
    COORDINATOR: (
        "SELECT mode, revision, busy FROM flash_mode WHERE id=1",
        "SELECT id, state, receiver FROM flash_guest_verify_outbox LIMIT 0",
        "SELECT id, order_id FROM device_queue LIMIT 0",
    ),
    EVENTS: (
        "SELECT id, state, claim, expires_at FROM event_cloud_sessions LIMIT 0",
        "SELECT id, claim, nonce, valid_until FROM event_cloud_grant_permits LIMIT 0",
        "SELECT identity FROM event_guest_verify_receiver WHERE singleton=1",
        "SELECT id, receiver, outcome FROM event_guest_verify_inbox LIMIT 0",
        "SELECT access_id, email_tag, email_verified_at FROM event_open_registrations LIMIT 0",
        "SELECT access_id, token_hash, expires_at FROM event_open_email_confirmations LIMIT 0",
        "SELECT id FROM event_admin_records LIMIT 0",
    ),
}


def load_sql(connection, files):
    for name in files:
        connection.executescript((ROOT / name).read_text(encoding="utf-8-sig"))


class PreviewSchemas(unittest.TestCase):
    def test_disposable_schemas_support_own_contract_and_fail_on_swap(self):
        with closing(sqlite3.connect(":memory:")) as coordinator, closing(sqlite3.connect(":memory:")) as events:
            load_sql(coordinator, COORDINATOR_SQL)
            load_sql(events, (EVENT_FOLDER / name for name in EVENT_SQL))
            for db_id, connection, other in [(COORDINATOR, coordinator, events), (EVENTS, events, coordinator)]:
                for query in SCHEMA_QUERIES[db_id]:
                    connection.execute(query).fetchall()
                    with self.assertRaisesRegex(sqlite3.OperationalError, "no such table"):
                        other.execute(query)
                self.assertEqual(connection.execute("PRAGMA foreign_key_check").fetchall(), [])
            triggers = {row[0] for row in events.execute("SELECT name FROM sqlite_master WHERE type='trigger'")}
            self.assertTrue({"event_cloud_clear_permit", "event_cloud_close_admissions"} <= triggers)

    def test_pre_002_event_schema_needs_migration(self):
        schema = (ROOT / EVENT_FOLDER / "eventos.sql").read_text(encoding="utf-8")
        previous = (ROOT / EVENT_FOLDER / "rollback-routeros-002.sql").read_text(encoding="utf-8")
        with closing(sqlite3.connect(":memory:")) as events:
            events.executescript(schema.split("CREATE TABLE event_cloud_grant_permits")[0])
            events.executescript(previous[previous.index("CREATE TRIGGER event_cloud_close_admissions"):])
            with self.assertRaisesRegex(sqlite3.OperationalError, "no such table"):
                events.execute("SELECT claim FROM event_cloud_grant_permits")
            load_sql(events, [EVENT_FOLDER / "recuperacao-routeros-002.sql"])
            self.assertEqual(events.execute("SELECT claim FROM event_cloud_grant_permits").fetchall(), [])


if __name__ == "__main__":
    unittest.main()
