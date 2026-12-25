# FlashWiFi · Retomada da madrugada 1213

Trabalhar em `C:\Users\Alecrim\Claude\Flashwifi`. Ler MADRUGADA_STATUS_1213.md, MADRUGADA_FINAL_1213.md e HOMOLOGACAO_BANCADA_1213.md. As prévias são locais. Nunca compartilhar atalhos de administração.

- Painel em http://127.0.0.1:62960/ pelo [atalho privado](<C:/Users/Alecrim/Backups/Flashwifi/Etapa07A_Lab/web-Xl7oXm/abrir-a4fd1a79-2bdc-492e-93ed-58afa67c852e.html>). Caminho local `C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\web-Xl7oXm\abrir-a4fd1a79-2bdc-492e-93ed-58afa67c852e.html`. Não compartilhar o arquivo.
- [Encontro das Águas](http://127.0.0.1:62961/e/7ce6161c-42fa-479d-89e1-e3eeee127244) com duas mídias de laboratório.
- [Festival do Norte](http://127.0.0.1:62961/e/9afbd7fd-c3a9-4f51-8be9-3a9e29120f81) com banner padrão.
- [Piloto 07C.2](http://127.0.0.1:53736/) em modo desativado.

## Retomar o laboratório

1. Verificar `netstat -ano` e `Get-Process -Id 23624`. Usar a instância existente enquanto as portas 62960 e 62961 pertencerem ao Node desta rodada. Abrir o atalho e acessar Meus eventos. Os dois exemplos foram criados em 13/12/2026 por volta de 02h34, por 24 h. Após o término criar outro evento pelo painel.
2. Em Editar, abrir Laboratório · Entrega simulada. Testar os contadores e o seletor de rede. No portal, usar somente exemplo fictício, aceitar os termos e abrir a caixa simulada. Acompanhar Participantes e Auditoria. Repor a rede simulada em Restabelecer rede após cada cenário. O servidor de laboratório não usa o piloto real.
3. Para encerrar, confirmar PID, portas e identidade do processo. Só nesse caso usar `Stop-Process -Id 23624`. Em primeiro plano usar Ctrl+C no terminal correspondente. Não encerrar processos desconhecidos. Sessões em memória não retornam após reiniciar.
4. Para reabrir **a mesma base privada de demonstração**, após encerramento confirmado e portas livres, usar `node event-preview/integracao/server.mjs --lab07a "C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\web-Xl7oXm" 62960 62961`. O processo informa um novo atalho. O SQLite local mantém eventos, mídias, contratos, histórico e recebimentos. A opção `node event-preview/integracao/server.mjs --lab07a` sem caminho cria outra base descartável, sem transferir dados.
5. Preservar separadamente 4360/4361, 50662/50663 e demais prévias anteriores. Não mesclar bases por nome nem reutilizar atalhos de outra origem. Backup dos fontes em `C:\Users\Alecrim\Backups\Flashwifi\Madrugada1213_1797139382469`. Comparar SHA-256 com manifest.csv antes de qualquer restauração. Restaurar só fontes selecionados após conferir edições posteriores. Não restaurar bases antigas por cima de trabalho novo.

## Piloto real desativado

O processo 43220 foi observado em 127.0.0.1:53736. Encerrar somente se confirmado que ainda corresponde a esse piloto. Não usar para testes automáticos de envio.

- Executar `node event-preview/madrugada/pilot-check.mjs`. O diagnóstico local verifica presença por nome e existência do bloqueio. Não consulta a API nem valida valores. Não usar listagem de ambiente, arquivos de configuração, área de transferência, argumentos com valores ou captura de tela de credenciais.
- O proprietário deve usar o provisionador seguro já aprovado para injetar somente no processo dedicado ZAPZAP_INSTANCE_ID, ZAPZAP_API_KEY e ZAPZAP_API_SECRET. Escopo exclusivo da instância VENDAS-PRINCIPAL. Sem infraestrutura de injeção aprovada, manter desativado. Não enviar valores ao assistente. Após autorização específica, o responsável deve habilitar FLASHWIFI_07C2_ENABLED com ONE_SHOT exclusivamente nesse processo.
- Com a prévia antiga encerrada pelo responsável, iniciar `node event-preview/madrugada/pilot-check.mjs --abrir` no contexto provisionado. Sem requisitos, o assistente encerra bloqueado. Mesmo com nomes presentes, o servidor verifica o formato e a ativação. Usar a URL impressa apenas no computador local. Nenhum envio na inicialização.
- Somente o operador digita o número autorizado final 1173 e clica deliberadamente uma vez. A identidade e o estado CONNECTED são consultados apenas nesse fluxo. Hash obrigatório após normalização. O POST tem reserva exclusiva em Backups/Flashwifi/Piloto07C2/flashwifi-07c2-1173.used no perfil local. **Nunca remover, mover ou contornar a reserva**. Prazo de consulta 10 s e envio 35 s. Em resposta incerta, interromper e revisar. Não repetir.
- Conferir aceitação, chegada declarada e validação do código em até 180 s separadamente. Limite de cinco tentativas. Login somente simulado. Ctrl+C encerra a instância em primeiro plano. Não registrar conteúdo da mensagem, número completo ou identificadores de sessão.

## Repetir os ensaios sem serviços reais

Na raiz, com os executáveis já disponíveis, usar PowerShell. Não ativar o piloto para estes comandos.

```powershell
node --test event-preview/madrugada/*.test.mjs event-preview/etapa07c2/pilot.test.mjs event-preview/etapa07a/portal.test.mjs event-preview/integracao03/*.test.mjs event-preview/noite/*.test.mjs event-preview/integracao/*.test.mjs
node --test event-preview/model.test.mjs event-preview/contracts/*.test.mjs
pwsh -NoProfile -File event-lab/check.ps1
python -B event-preview/integracao03/profiles.py
python -B event-preview/integracao03/draft_r1.py
python -B event-preview/noite/regression.py
python -B event-preview/etapa07a/browser.py
python -B event-preview/etapa07c2/interface.py
node event-preview/integracao/load.mjs --madrugada
```

Para o fluxo de mídias, executar `node --test event-preview/integracao/media.test.mjs` e passar o diretório midia recém-impresso como primeiro argumento de `python -B event-preview/integracao/flow.py DIRETORIO --shared`. As rotinas usam portas de teste e dados fictícios. Os artefatos devem permanecer privados. Não instalar dependências nem alterar permissões para superar falhas.
