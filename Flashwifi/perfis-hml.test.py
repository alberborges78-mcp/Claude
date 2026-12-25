from pathlib import Path
import tomllib
import unittest


ROOT = Path(__file__).resolve().parent


class CoordinatedProfiles(unittest.TestCase):
    def profile(self, file):
        with (ROOT / file).open('rb') as source:
            return tomllib.load(source)

    def test_paid_and_bb_share_the_guarded_entrypoint_and_d1(self):
        services = {
            'EVENTS_ADMIN': ('flashwifi-eventos-hml-1214', 'EventAdministration'),
            'EVENTS_EDGE': ('flashwifi-eventos-hml-1214', 'EventEdge'),
            'EVENTS_GUEST': ('flashwifi-eventos-hml-1214', 'EventGuest'),
        }
        for file in ('wrangler.preview.toml', 'wrangler.bb.preview.toml'):
            with self.subTest(profile=file):
                profile = self.profile(file)
                self.assertEqual(profile['main'], 'worker-hml.mjs')
                self.assertEqual(profile['name'], 'flashwifi-api-homologacao')
                self.assertEqual(profile['vars']['FLASH_MODE_CONTROL'], 'exclusive')
                self.assertEqual(profile['assets'], {
                    'directory': './portal', 'binding': 'ASSETS', 'run_worker_first': True,
                })
                self.assertEqual(profile['triggers']['crons'], ['* * * * *'])
                self.assertEqual(profile['d1_databases'], [{
                    'binding': 'DB', 'database_name': 'flashwifi-db-preview',
                    'database_id': '5ab15dac-6a0d-49a3-9d99-8b2d6e66167b',
                }])
                self.assertEqual(len(profile['services']), len(services))
                self.assertEqual({item['binding']: (item['service'], item['entrypoint'])
                                  for item in profile['services']}, services)

    def test_bb_keeps_payment_and_mtls_configuration(self):
        profile = self.profile('wrangler.bb.preview.toml')
        self.assertEqual(profile['vars']['PAYMENT_PROVIDER'], 'bb')
        self.assertEqual(profile['vars']['BB_PIX_ENV'], 'sandbox')
        self.assertEqual(profile['vars']['BB_TRANSPORT'], 'relay')
        self.assertEqual(profile['vars']['BB_RELAY_URL'],
                         'https://webhook-flashwifi-hml.sevenservicos-ap.com.br/api/bb-pix')
        self.assertEqual(profile['mtls_certificates'], [{
            'binding': 'BB_MTLS', 'certificate_id': '47212d18-4773-4c36-851b-0b1dc3df45e9',
        }])


if __name__ == '__main__':
    unittest.main()
