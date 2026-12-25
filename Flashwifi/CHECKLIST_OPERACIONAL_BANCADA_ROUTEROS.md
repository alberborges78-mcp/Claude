# FlashWiFi | Bancada isolada RB750r2 • RouterOS 7.21.4

Roteiro futuro, sujeito a autorização da bancada. A variante de execução escolhida é o edge compartilhado. Reservar dois celulares A e B, uma porta de gestão cabeada fora da VLAN 80, WAN de laboratório e um destino de teste externo à lista de pré-login. Usar somente dados sintéticos. O observador de tráfego serve ao ensaio e não participa da operação do sistema.

## 1. Identificar e preservar

- [ ] Desconectar fisicamente a rede de produção. Conferir etiqueta do RB e manter acesso de gestão durante a queda da WAN. Anotar firmware, proprietário, interfaces, rede, espaço disponível e relógio de referência UTC. Executar apenas as consultas abaixo nesta fase. Omitir source, on-event, senhas e comentários do diário das capturas.

```routeros
/system/resource/print
/system/package/print
/system/clock/print
/system/ntp/client/print
/system/device-mode/print
/interface/vlan/print
/ip/dhcp-server/print
/ip/hotspot/print
/ip/hotspot/user/profile/print proplist=name,shared-users,add-mac-cookie,address-list
/ip/hotspot/profile/print proplist=name,login-by
/ip/hotspot/user/print count-only where server="hotspot-bancada"
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/system/script/print proplist=name,owner,policy,run-count
/system/scheduler/print proplist=name,disabled,interval,policy,run-count,next-run
/system/script/job/print proplist=script,owner,started
/ip/firewall/filter/print stats
/ip/firewall/address-list/print count-only where list~"^fw80-(journal|deny)-"
```

- [ ] Conferir em sessão protegida a associação nomeada dos schedulers aos scripts. Validar VLAN, rotas, ordem de firewall, FastTrack, IPv6, NAT, DHCP e destinos de pré-login nos dois sentidos. Parar se houver tráfego comercial real ou caminho alternativo. Registrar 10 minutos de linha de base com cargas sintéticas de Pago, Manual e Telemetria.
- [ ] Seguir a seção de preservação do plano de rollback. Exigir backup verificado e restauração ensaiada antes da primeira escrita de configuração.

## 2. Preparar HML descartável

- [ ] Criar cópias segregadas dos dois bancos, coordenador e Evento. Confirmar identificadores descartáveis com o operador. Desativar cron e integrações externas, usar dublês para mensagens e pagamentos. Conferir os entrypoints EventEdge, EventGuest e EventAdministration, o DB do coordenador, EVENT_DB e EVENT_DEVICE_ID do RB de teste. Usar FLASH_MODE_CONTROL=exclusive. O exemplo wrangler.homologacao.toml traz EVENT_SHARED_EDGE=false. A variante integrada requer true após drenagem do legado.
- [ ] Conferir tabelas de eventos, sessões, portal, convidados, fluxo único e coordenação. Banco existente pré-002 requer o SQL recuperacao-routeros-002.sql uma única vez com escritores parados. Banco criado com eventos.sql atual já inclui 002. Conferir os dois triggers e a tabela de permissões via sqlite_schema. Arquivar o resultado de PRAGMA foreign_key_check. Parar perante diferenças.
- [ ] Conferir URL de destino do builder e a origem permitida no Worker. O edge gerado aponta a um host HML fixo. Exigir prova de isolamento desse host e de seus bindings antes de qualquer fetch. Se o laboratório usar outra origem, gerar e revisar um par Worker/edge coerente e repetir validação local antes do ensaio.
- [ ] Conferir por respostas HTTP a capacidade exclusiva e o token comum, com material sintético mantido em canal protegido. Recovery e permit exigem token exclusivo. Esperar 401 para token comum ou anterior, 400 para corpo de 513 bytes, 409 para grant fora de Evento e manutenção durante drenagem. Observar busy voltar a zero. Manter a API standalone pública desabilitada.

## 3. Parser e instalação progressiva

- [ ] Validar com ajuda contextual do próprio 7.21.4 que dry-run está disponível. Transferir apenas os arquivos sanitizados de routeros/bancada-final para área temporária do RB de laboratório. Após autorização física, validar separadamente os três arquivos. Parar se faltar a opção, se o parser acusar erro ou se aparecer conteúdo sensível. Nunca executar import simples.

```routeros
/import file-name=guard.dry-run.rsc verbose=yes dry-run
/import file-name=edge.dry-run.rsc verbose=yes dry-run
/import file-name=standalone.dry-run.rsc verbose=yes dry-run
```

- [ ] Examinar especialmente o filtro de tombstones, expressões regulares, funções passadas por argumento, :jobname, globais, arrays, JSON, :tonsec, get status do NTP, reset-counters e active/login. Conferir em execução de teste o retorno de cada comando. O dry-run imprime linhas e deve receber somente placeholders. [Referência de importação](https://manual.mikrotik.com/docs/cli-reference/import/)
- [ ] Com VLAN de clientes bloqueada e executores de Evento parados, confirmar hotspot-bancada, dhcp-bancada, faixa 10.88.80.20–99 e perfil fw80-evento-final, shared-users=1 e add-mac-cookie=no. Conferir login-by sem cookie, MAC automático ou trial. Verificar fw80-vinculo e regras do fluxo único, sem aplicar o template de firewall às cegas. Nenhuma regra de acesso pode usar fw80-journal-* ou fw80-deny-*.
- [ ] Cadastrar primeiro o corpo da guarda em System → Scripts como flashwifi-event-guard. Usar o mesmo proprietário do edge, permissões efetivas mínimas verificadas e sem bypass. Criar scheduler inicialmente desativado, chamando o nome do script, intervalo proposto 2 s. Rodar a guarda sozinha com conta sintética identificada, conferir desativação, ausência de sessão e primeiro heartbeat saudável. Habilitar a guarda e verificar ao menos dez ciclos. Simular erro da primeira leitura e exigir que o primeiro heartbeat fique ausente até sucesso.
- [ ] Cadastrar o corpo gerado pelo builder como flashwifi-edge. Resolver placeholders de dispositivo, senha MAC e recovery apenas no ambiente de teste protegido. Conferir sensitive efetivo pela leitura validada sem imprimir a senha. Manter flashwifi-eventos ausente ou desativado. Criar scheduler por nome a cada 5 s e confirmar apenas um executor de rede. Conferir Manual e Telemetria com o inventário. Remover o bloqueio externo da VLAN somente dentro da rede isolada de ensaio, com captura ativa. O bloqueio externo não pode mascarar falhas do controle em teste.

## 4. Matriz de execução

1. Desativar dados móveis, VPN e troca automática de rede em A e B. Fixar o MAC de cada um durante a rodada. Registrar IP, MAC mascarado e hora UTC. Sem concessão, ambos devem alcançar apenas o pré-login. Autorizar A, confirmar sessão única e D1 active. B continua bloqueado. Autorizar B e cortar A. Exigir D1 closed, ausência de conta e sessão de A, e tráfego de B contínuo. Inverter os papéis.
2. Com o transporte de teste, descartar separadamente primeira resposta de fila, recover e ACK de aplicação e remoção. Conferir ID, mesmo claim mascarado dentro do lease, expires_at original e ausência de reset adicional com sessão presente. Forçar permit atrasado em 1, 3 e 5 s. Com validade insuficiente, exigir conta desabilitada e zero login. Disparar duas execuções sobre a mesma reserva e pausar ou encerrar antes e depois do permit. Conferir uma única sessão e prioridade do corte.
3. Reutilizar o IP de A com MAC de B. Simular dois hosts no mesmo IP, lease divergente, perda de sensitive, NTP indisponível, registro duplicado, ilegível e conta sem diário. Verificar ausência de acesso indevido, conta protegida intacta e corte do outro telefone ainda disponível. Conferir o encerramento restritivo do órfão com identidade completa.
4. Repetir reboot ordenado e interrupção da alimentação por chave apropriada, três vezes por ponto observado em prepared, conta criada, permit, login, applied, commit de ACK, confirmed, revoking e revoked. Registrar a fronteira efetivamente atingida. Repetir se a captura não permitir identificá-la. Testar sessão válida e outra encerrada durante a indisponibilidade. Observar desde o primeiro pacote de boot até a reconciliação. Exigir zero tráfego fora do pré-login antes da decisão válida, inclusive antes da primeira guarda.
5. Desconectar só a WAN por 90 s com sessão curta e outra longa. Conferir guarda e corte local do prazo curto. Registrar o efeito de perda de sincronismo. Encerrar uma sessão pelo lado HML e medir a convergência após reconexão. Validar ausência de extensão e distinguir encerramento remoto ainda desconhecido de expiração já conhecida localmente.
6. Medir com 0, 100, 256, 511 e 512 linhas sintéticas, usando uma cópia descartável por cenário. Passar de 511 para 512 perdendo o ACK da última sessão. Verificar repetição de ACK, bloqueio de novos grants e relogins, consulta maintenance e corte de B. Conferir também o teto com uma anomalia simultânea. Preservar todas as linhas. Ao atingir o limite, suspender entradas e drenar. Para repetir, usar outra bancada vazia isolada com novo banco e outra identidade.

## 5. Medições e decisão

- [ ] Consultar /system/resource/print a cada 10 s e anotar free-memory, free-hdd-space, cpu-load e escritas disponíveis. Amostrar jobs e run-count, medir início/fim com observador externo e usar :time em invocação controlada apenas com scheduler correspondente pausado e sem acesso de clientes. Registrar duração p50/p95/p99 e máximo, maior idade do heartbeat e ciclos perdidos por 10 min em cada carga. Cronometrar tráfego contínuo com resolução de até 250 ms.
- [ ] Critérios conservadores propostos para esta bancada — zero acesso indevido, duplicidade ou extensão além do vencimento, guarda com idade máxima de 6 s, corte online em até 10 s da decisão e recuperação da fila em até 30 s após retorno da WAN saudável. Exigir ao menos 8 MiB RAM e 2 MiB flash livres e p95 dos ciclos comerciais até 20% acima da linha de base. São critérios de interrupção do ensaio, sujeitos à revisão operacional.
- [ ] Interromper no primeiro desvio de segurança, perda de gestão, parser inválido, credencial exposta ou recurso abaixo do piso. Isolar VLAN e seguir o plano de retorno. Resultado inconclusivo requer nova medição. Aprovar somente com todos os cenários registrados.

| Rodada e UTC | Firmware e variante | A/B e ID mascarado | Fase, D1 e prazo | Guarda e permit | Tráfego e corte | RAM/flash e ciclos | Evidência e resultado |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
