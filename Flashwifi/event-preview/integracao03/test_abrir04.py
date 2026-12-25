"""Valida troca de navegador antes da autenticação, sem alterar o laboratório."""
from contextlib import redirect_stdout
from io import StringIO
from types import SimpleNamespace
import unittest
from unittest.mock import Mock
from abrir04 import start_browser


class Abertura(unittest.TestCase):
    def test_ordem_prazo_e_sigilo(self):
        for failures in range(4):
            launch = Mock()
            browser = Mock()
            launch.side_effect = [TimeoutError('marcador-privado')]*failures + [browser]
            log = StringIO()
            with redirect_stdout(log):
                pw = SimpleNamespace(chromium=SimpleNamespace(launch=launch))
                if failures==3:
                    with self.assertRaises(RuntimeError):
                        start_browser(pw, False)
                else:
                    self.assertIs(start_browser(pw, False)[0],browser)
            self.assertNotIn('marcador-privado',log.getvalue())
            self.assertEqual([c.kwargs.get('channel') for c in launch.call_args_list],
                             [None,'chrome','msedge'][:failures+1])
            for call in launch.call_args_list:
                self.assertEqual(call.kwargs['timeout'],60000)
                self.assertFalse(call.kwargs['headless'])

    def test_falha_contexto_fecha_so_perfil_proprio(self):
        pw=Mock()
        first,second=Mock(),Mock()
        first.new_context.side_effect=RuntimeError()
        pw.chromium.launch.side_effect=[first,second]
        self.assertIs(start_browser(pw,True)[0],second)
        first.close.assert_called_once()
        second.close.assert_not_called()

    def test_selecao_explicita(self):
        pw=Mock()
        start_browser(pw,False,'edge')
        pw.chromium.launch.assert_called_once_with(channel='msedge',timeout=60000,headless=False)


if __name__=='__main__':
    unittest.main(verbosity=2)
