# FlashWiFi · Plano de teste físico pós-reboot com dados sintéticos

**Situação — plano preparado. Execução suspensa enquanto os vínculos efetivos do HML estiverem sem prova.**

## Pré-condições

- Alber confirma RB750r2, RouterOS 7.21.4, backup protegido, NTP sincronizado e bancada fisicamente segregada. Confirmar gestão cabeada fora da VLAN 80 e registrar a configuração de VLAN 1, Pago, Manual e Telemetria para comparação.
- Guardar evidência dos três parsers do **lote novo** e cumprir a verificação autenticada de versões, origens e bindings. Conferir IDs dos D1 descartáveis, estado 002, credenciais dedicadas, device ID de ensaio e ausência de cron, mensagens, cobranças e destinos reais. Manter o executor e os schedulers parados até a autorização do ensaio. [Checkpoint](CHECKPOINT_10B2_HML.md) · [Dry-run](COMANDOS_DRYRUN_LOTE_NOVO.md)
- Usar celulares A e B de bancada, sem dados móveis ou VPN e com MAC estável durante a rodada. Reservar IPs sintéticos no pool confirmado da VLAN 80, por exemplo .21 e .22 se livres. Usar evento, IDs e duração criados somente para o ensaio. Registrar os dois MACs em evidência restrita e mascará-los no relatório. Descartar fixtures por rodada sem expurgar tombstones do ambiente de trabalho. Usar apenas dublês para integrações de administração, mensagens e pagamentos.
- A linha de base de lógica local pode ser reproduzida no Windows com o comando abaixo. Os testes usam SQLite e fixtures locais. Ensaios físicos e operações contra HML dependem de autorização posterior.

~~~powershell
node --test routeros/flashwifi-edge.test.mjs routeros/event-journal-model.test.mjs event-preview/nuvem/fila.test.mjs
~~~

## Contenção externa persistente da VLAN 80

1. Com o RB desenergizado, preparar switch e gateway de laboratório. Levar ether3 tagged a um tronco dedicado e a porta de clientes a um segmento de bancada da VLAN 80. VLAN 1 e gestão ficam em caminhos próprios, sem roteamento ou bridging para a rede dos clientes. Ligar a WAN do RB somente ao segmento externo isolado. Retirar qualquer enlace físico de produção antes de energizar.
2. No gateway, usar configuração persistente de descarte por padrão em ambos os sentidos para a porta/segmento WAN do RB. O NAT pode ocultar a origem .80, por isso o filtro externo deve identificar o segmento ou a porta física, além de destinos permitidos. Bloquear IPv4, IPv6 e caminhos laterais de camada 2 fora da topologia. Manter o gateway fechado no boot mesmo que o RB encaminhe antes do Hotspot ou do scheduler.
3. Permitir apenas gestão pelo segmento dedicado, relógio e DNS de laboratório e os destinos HML efetivamente comprovados. Sem destinos pinados ou controlados, não abrir acesso genérico a faixas de CDN compartilhada. O canário deve ser um servidor exclusivo e instrumentado, alcançável somente no ambiente de teste. Sua regra externa fica liberada nas janelas de observação do primeiro pacote, preservando o resto do isolamento.
4. Antes do teste, conferir sem o RB conectado que a política persiste em reboot do gateway, que as ligações e VLANs batem com o diagrama e que a porta de gestão continua acessível. Usar um teste positivo com cliente sintético autorizado para comprovar que o canário é alcançável pelo caminho previsto. Se o canário estiver bloqueado pelo gateway ou pela captura, a rodada é inconclusiva. Nenhum resultado de bloqueio pode ser atribuído à guarda nessa condição.

## Medição do primeiro pacote

Usar uma estação observadora de laboratório em energia independente e relógio UTC comum, com uma interface SPAN/TAP no segmento da VLAN 80 e outra no lado WAN do RB. O servidor canário registra a hora de chegada de cada sonda sintética com um número de sequência. Se possível, usar o mesmo relógio e captura para os dois lados. Registrar o instante real de energização por contato/relé monitorado ou marcador de coleta do operador. Anotar a imprecisão medida do marcador, a resolução dos carimbos, o intervalo de sonda e o método usado. Registrar também o instante de link-up.

1. Antes do corte, iniciar ambos os registros e o canário. Emitir sondas numeradas de A e B a cada 250 ms ou menos, com dados mínimos. Confirmar a taxa efetiva no SPAN. Para cada rodada, capturar pelo menos 10 s antes do t0 e manter a captura até a decisão de recuperação e o primeiro acesso autorizado, ou até o timeout definido no checklist. Evitar coletar o plano de gestão e o corpo dos pedidos.
2. Comandos preparados para uma estação Linux dedicada já autorizada. Substituir interfaces, VLAN e IP pelo inventário. Se o SPAN entregar tráfego sem tag, omitir vlan 80 do primeiro filtro e provar que a interface espelha só o segmento de ensaio. O filtro no lado WAN cobre o canário mesmo após NAT. Usar arquivos novos por rodada.

~~~bash
sudo tcpdump -i <INTERFACE_SPAN_VLAN> -nn -s 96 -U -w <RODADA>-vlan80.pcap 'vlan 80 and (arp or ip or ip6)'
sudo tcpdump -i <INTERFACE_TAP_WAN> -nn -s 96 -U -w <RODADA>-wan.pcap 'host <IP_CANARIO>'
tcpdump -nn -tt -r <RODADA>-vlan80.pcap
tcpdump -nn -tt -r <RODADA>-wan.pcap
~~~

3. Registrar **t0** de energização, **t_in** da primeira sonda vista na VLAN, **t_out** da primeira sonda na WAN, **t_canário** da primeira recepção, **t_guarda** do primeiro heartbeat saudável observado, **t_permit** da autorização central e **t_login** da sessão exata. Anotar no log a primeira observação do heartbeat e o intervalo de amostragem. Se não houver recepção, marcar ausente durante a janela em vez de preencher duração zero.
4. Comparar sequência, horários, descartes da ferramenta e log do canário. ARP, DHCP e tráfego de pré-login permitido devem ser classificados em separado da sonda de dados. A verificação central é que **nenhuma sonda de A ou B chega à WAN ou ao canário antes de um permit e login válidos para a identidade correspondente**. Se o PCAP tiver perdas, faltar tráfego de entrada, houver incerteza de relógio suficiente para inverter a ordem ou o positivo falhar, repetir. A primeira sonda observada limita a resolução do ensaio e não demonstra ausência fora da janela ou em caminhos que não foram observados.

## Sequência funcional após liberação

| Rodada | Estímulo sintético | Evidência e aceitação |
|---|---|---|
| 1 · Concessão e idempotência | Abrir evento em modo Evento, preparar A, autorizar A e manter B sem autorização. Depois autorizar B. | A e B têm IDs e vencimentos próprios. O D1 entrega grant, registra permit e aceita applied apenas para a concessão correspondente. A fila local e o Hotspot mostram uma sessão por identidade. B permanece bloqueado até sua autorização. |
| 2 · ACK perdido | Usar injeção de falha controlada da fixture ou proxy do laboratório após o commit do ACK. Entregar a repetição normal. | Sem segunda sessão, sem reset adicional em sessão presente, sem extensão do prazo. Gravar IDs e claim mascarado e o estado active. |
| 3 · Reboot válido e expirado | A com prazo restante, B recém-expirado, repetir reboot ordenado e corte de alimentação em rodadas distintas, após autorização física. Repetir com B já revogado. | A só volta com guarda saudável, claim e permit válidos, mesmo expires_at e tempo restante. B continua bloqueado. Tombstone e guarda ficam íntegros. Registrar linha do tempo do primeiro pacote. |
| 4 · Resposta de recover perdida antes do permit | Interromper resposta depois de reservar recover, antes de emitir permit. Manter prazo original vigente e aguardar o lease observado. Restabelecer transporte. | Conta permanece em quarentena durante a falha. D1 pode recuperar a sessão aplicada anterior com novo claim. Claim abandonado deixa de autorizar. |
| 5 · Permit emitido sem confirmação | Em nova rodada, descartar a resposta após emissão do permit ou perder ACK sem commit e deixar vencer o lease. | D1 leva a revogação, o Hotspot fica sem sessão válida e o retry não reabre acesso. |
| 6 · Revogação e ACK de corte | Revogar A pelo controle de Evento mantendo B ativo. Perder primeira confirmação de removed. | Corte seletivo, reentrega idempotente e tombstone preservado. B mantém a sessão durante o corte de A. |
| 7 · Falhas locais | Exercitar relógio não sincronizado, diário ausente/corrompido, MAC diferente no mesmo IP e guarda concorrente, usando cópias e identidades descartáveis. | Bloqueio para o alvo inconsistente. Quando há disputa legítima, nova tentativa apenas com guarda e autoridade válidas. Nenhuma extensão e nenhum efeito sobre outro Hotspot. |

Para os estados D1 usar painel ou diagnóstico de leitura do conjunto de ensaio. Registrar IDs mascarados, expires_at, fase do diário, estado de fila, lease/permit e contagem de sessões. Não gravar cabeçalhos de autenticação. Se o mecanismo de injeção não permitir demonstrar em qual fronteira a falha ocorreu, marcar a rodada inconclusiva.

## Interrupção e retorno

Interromper ao primeiro pacote prematuro no canário, acesso indevido, sessão duplicada, prazo estendido, perda de gestão, divergência de identidade ou conexão a recurso não verificado. Manter o descarte externo, suspender admissões em ensaio e seguir o corte e retorno seletivo aprovados. Preservar logs, PCAPs, estados D1 e tombstones com acesso restrito. Registrar UTC, versão do RouterOS, hash do RSC, IDs das versões dos Workers e todas as exceções do gateway em cada rodada. [Roteiro 10B](PLANO_EXECUCAO_ETAPA_10B_ROUTEROS.md) · [Rollback](PLANO_ROLLBACK_FINAL_ROUTEROS.md)
