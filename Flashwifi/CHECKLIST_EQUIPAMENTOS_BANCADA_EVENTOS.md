# FlashWiFi Eventos | Ficha de bancada A/B

**Estado inicial • BLOQUEADO.** Preencher uma ficha por janela em local protegido. Referências históricas servem para comparação. Nenhum equipamento foi selecionado fisicamente. Não usar o RB que atende clientes, mesmo que coincida com o modelo de referência. Não registrar credenciais, MAC/IP brutos, telefone ou códigos nesta ficha.

Janela UTC ____ a ____ | local ____ | operador ____ | responsável pelo Pago ____ | responsável pelo retorno ____ | autorização e escopo ____ | canal de gestão independente ____.

## 1. Identificação e isolamento

| Verificação | Referência ou condição exigida | Observado, evidência e responsável |
|---|---|---|
| RB de teste | Unidade dedicada, etiqueta patrimonial e identidade únicas. Referência histórica RB750r2/hEX lite, RouterOS 7.21.4 long-term | Patrimônio ____ identidade ____ modelo ____ versão/build ____ |
| AP de teste | Referência Grandstream GWN7660E. Confirmar rádio, firmware, controlador e porta isolada | Etiqueta ____ modelo ____ firmware ____ porta ____ |
| Separação física | Sem usuários reais, uplink, gestão e DHCP segregados de produção | Diagrama ____ clientes reais ____ |
| A • controle Pago | Aparelho exclusivo, MAC privado estável, VPN e dados móveis desligados | Alias A ____ modelo/SO ____ SSID ____ VLAN ____ |
| B • convidado | Aparelho diferente de A, MAC estável, VPN e dados móveis desligados | Alias B ____ modelo/SO ____ SSID ____ VLAN ____ |
| SSID Pago | Nome e VLAN a levantar. Conferir tagging, gateway e DHCP | SSID ____ VLAN ____ DHCP ____ |
| SSID Eventos | Histórico FlashWiFi-Bancada. Exigir VLAN 80 de ponta a ponta sem acesso à gestão | SSID ____ porta/trunk ____ VLAN ____ |
| Hotspot A | hotspot-flash e perfil default no candidato | Servidor ____ perfil ____ vínculo A ____ |
| Hotspot B | hotspot-bancada e dhcp-bancada, lease bound e host únicos na faixa aceita 10.88.80.20–99 | Servidor ____ DHCP ____ faixa ____ vínculo B ____ |
| Perfis B | fw80-vinculo sem navegação e fw80-evento-final com prazo | Perfis ____ limite ____ banda AP ____ |
| Firewall | fw80-vinculo-bloqueado, bloqueios de ida/volta e borda sem SNI, ordem, sem bypass. Testar isolamento e destino externo não liberado | Regras ____ teste negativo ____ |
| DNS e certificados | Portal HTTPS na VLAN, SNI, SAN, cadeia de confiança, validade, relógio e TLS do Worker. Não confundir certificado de gestão com o do portal | Nomes ____ validade ____ relógio ____ resultados ____ |
| Conectividade | Pré-login só destinos autorizados. Pós-login HTTPS externo sem cache, sem PC intermediário | Destino de prova ____ pré ____ pós ____ |

## 2. Exclusividade e preparação

- [ ] Confirmar em HML os dois Workers, versões, D1 separados, bindings privados e flags segundo seção 1 do [roteiro](RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md). Registrar versões ____ e referências de evidência ____.
- [ ] Correlacionar etiqueta RB ____ com identidade lógica Pago FLASH-WIFI ____ e EVENT_DEVICE_ID ____ sem renomear dispositivos. A e B são clientes, não IDs do roteador.
- [ ] Validar autorização de HML e ausência de credenciais de produção por origem controlada. Registrar apenas resultado ____ e igualdade do client_key de referência A ____. Validar destino de manual, telemetria, cron e provedores. Os templates originais de manual e telemetria apontam para produção e não servem para este ensaio. Sem cobrança pendente real.
- [ ] Conferir scripts, jobs, agendas, agentes, tarefas Windows e consumidores externos. Origem de cada consulta ____ | contagem comercial ____ | legado ____ | concorrentes ____.
- [ ] Validar sintaxe na versão alvo isolada antes da troca. Evidência ____ | CPU livre ____ | memória livre ____ | duração máxima aprovada ____ | intervalo máximo Pago ____ | corte máximo ____.
- [ ] Pedido sintético A já disponível sem criar cobrança ____ | E1 cortesia ____ | E2 sequencial ____ | simulação protegida disponível ____ | envio externo bloqueado ____.
- [ ] Cópia protegida e restaurável dos scripts, estado de agendas, versões e flags ____ | acesso alternativo ____ | responsável ____ | autorização para suspender e restaurar ____.

## 3. Registro da janela autorizada

| Marco UTC | Preencher medições e evidência sanitizada |
|---|---|
| Antes ____ | Sessões ____ filas ____ reservas ____ vendas ____ manual ____ última telemetria ____ último poll ____ |
| Referência Pago ____ | 10 intervalos, máximo ____ duração ____ CPU ____ RAM ____ |
| Ocioso e carga ____ | 10 intervalos cada, máximos ____ pulos ____ duração ____ CPU ____ RAM ____ |
| Concessão ____ | A ativo ____ B bloqueado antes do código ____ participante E1/S1 ____ ACK ____ HTTPS ____ |
| Corte E1 ____ | t0 ____ perda do tráfego B ____ ACK ____ estado final ____ A após três ciclos ____ |
| Expiração E2 ____ | E2/S2 ____ prazo ____ perda de tráfego ____ remoção ____ A ____ |
| Restauração ____ | Versões e flags iguais ____ agendas iguais ____ consumidor único ____ resíduos ____ A ____ manual ____ telemetria ____ |

Decisão ____ | desvios ____ | responsável e hora UTC ____. Campos obrigatórios em branco, falha de isolamento, conflito de identidade ou ausência de retorno testável impedem a ativação. Aprovação de bancada não autoriza produção.
