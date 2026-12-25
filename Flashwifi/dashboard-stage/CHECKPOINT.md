# Dashboard Flash WiFi — 01/12/2026

Dashboard publicado em https://flashwifi-api.alberborges78.workers.dev/admin/.
Versão ativa validada: f7b609e6-5926-490c-b9a3-8d41e93a0929. Versão anterior ao trabalho: 940a449a-d9d5-43e4-bee9-14ed4c4dc100.

Migração dashboard-telemetry.sql aplicada no D1 flashwifi-db. Coletor nativo flashwifi-telemetry ativo na RB a cada 30 segundos. A amostra RouterOS exige envolver cada mapa como item de lista ao conservar JSON composto. O fetch usa saída descartada e a recepção é verificada pelo dashboard.

Visão geral: RB FLASH-WIFI (hEX lite), APs cadastrados, portas, vizinhos detectados, dispositivos vistos no hotspot, volumes e gráfico real de tráfego. Grandstream GWN7660E detectado na ether3 (10.88.50.250), sem resposta ICMP na verificação. Contagem de associações ao AP depende da fonte do Grandstream.

Vendas e financeiro: vendas por hora ou por dia, Pix confirmados, ranking e CSV. Editor em /admin/plans. O layout-base permanece em layout-aprovado.html.

Validação: 37 testes do Worker passaram. Saúde, planos, painel autenticado, vendas nos dois períodos e exportação retornaram HTTP 200. A consulta de telemetria sem autenticação retornou HTTP 401. Dados reais confirmados com 5 portas e 6 pontos no gráfico na última verificação, incluindo intervalo de 30 segundos. A suíte separada do portal exige sessionStorage no ambiente de teste.

## Acesso manual em desenvolvimento local

A aba Clientes e acessos permite solicitar ou encerrar uma concessão de 1 a 1.440 minutos. A sessão ganha um limite de tempo no Hotspot e uma expiração de relógio limpa pelo coletor manual. O registro é separado da contabilidade Pix e usa o operador compartilhado admin.

Implantação pendente de autorização específica. Aplicar manual-access.sql no D1 antes de publicar o Worker. Depois rodar instalar-acesso-manual.py --instalar na rede da RB. O instalador adiciona flashwifi-manual e atualiza somente a origem da telemetria. Validar em aparelho de teste a concessão, o encerramento, a expiração e a prioridade à fila paga. O caminho de liberação em RouterOS ainda precisa de teste nessa etapa.

## Acesso manual publicado em 01/12/2026

Migração D1 concluída. Worker ativo: 2db99269-8cad-454f-a4cd-29ecfefe94da. Versão anterior: f7b609e6-5926-490c-b9a3-8d41e93a0929.
Coletor flashwifi-manual agendado de 10 em 10 segundos com execução em segundo plano. A leitura agendada da fila vazia foi confirmada na RB com diagnóstico transitório, removido do script após o teste. O painel autenticado, o histórico e as rotas de vendas passaram pela verificação em produção. O hotspot tinha zero clientes no momento do teste. A liberação, revogação e expiração em aparelho real continuam pendentes.
