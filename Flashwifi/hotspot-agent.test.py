import importlib.util
from pathlib import Path
import unittest
from urllib.error import HTTPError

spec = importlib.util.spec_from_file_location("agent", Path(__file__).with_name("hotspot-agent.py"))
agent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent)


class FakeRouter:
    def __init__(self):
        self.users = []
        self.active = []

    def call(self, method, path, body=None):
        if method in {"PATCH", "DELETE"}:
            assert "/%2A" not in path, "RouterOS exige o ID com asterisco literal"
        if method == "GET":
            return self.active if "/active?" in path else self.users
        if method == "PUT":
            self.users.append(dict(body, **{".id": "*1", "disabled": "false"}))
        if method == "PATCH":
            self.users[0].update(body)
        if method == "DELETE":
            if "/active/" in path:
                self.active.clear()
            else:
                self.users.clear()


class ProvisionTest(unittest.TestCase):
    def test_failed_expiry_does_not_skip_other_expired_accounts(self):
        class SelectiveRouter:
            def __init__(self):
                self.disabled = []
                self.users = [
                    {".id": "*1", "name": "AA:BB:CC:DD:EE:01", "disabled": "false",
                     "comment": "flashwifi:123e4567-e89b-42d3-a456-426614174000:10"},
                    {".id": "*2", "name": "AA:BB:CC:DD:EE:02", "disabled": "false",
                     "comment": "flashwifi:123e4567-e89b-42d3-a456-426614174001:10"}
                ]

            def call(self, method, path, body=None):
                if method == "GET":
                    return [] if "/active?" in path else self.users
                if path.endswith("/1") or path.endswith("*1") or path.endswith("%2A1"):
                    raise HTTPError("https://router.invalid" + path, 400, "bad", {}, None)
                self.disabled.append(path)

        router = SelectiveRouter()
        agent.expire_accounts(router, 11)
        self.assertEqual(router.disabled, ["/rest/ip/hotspot/user/*2"])

    def test_repeated_provision_does_not_extend_and_expiry_disconnects(self):
        router = FakeRouter()
        mac = "AA:BB:CC:DD:EE:FF"
        item = {"order_id": "123e4567-e89b-42d3-a456-426614174000", "client_id": mac, "duration_seconds": 3600}
        settings = {"server": "hotspot-flash", "profile": "default", "mac_password": "simulado"}
        self.assertEqual(agent.provision(router, item, settings, 100), 3700)
        self.assertEqual(agent.provision(router, item, settings, 110), 3700)
        self.assertEqual(len(router.users), 1)
        self.assertEqual(router.users[0]["limit-uptime"], "3600s")
        router.active = [{".id": "*2", "user": mac}]
        agent.expire_accounts(router, 3700)
        self.assertFalse(router.active)
        self.assertEqual(router.users[0]["disabled"], "true")
        self.assertEqual(agent.provision(router, item, settings, 3701), 3700)
        agent.expire_accounts(router, 4600)
        self.assertFalse(router.users)


if __name__ == "__main__":
    unittest.main()
