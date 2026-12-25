# Relatório de correção do intervalo do carrossel


## Correção do intervalo do carrossel Eventos HML — 24/12/2026

- Auditoria somente leitura do D1 HML: evento d2d67b68-47f6-4a92-a650-cd003e901aed tinha carouselSeconds=2 salvo corretamente.
- HTML público antes da correção já recebia data-interval="2000" e Cache-Control: no-store.
- Causa identificada: o JavaScript suspendia completamente a rotação quando o dispositivo informava prefers-reduced-motion: reduce. Isso ignorava o intervalo escolhido pelo administrador e podia deixar a primeira imagem fixa.
- Correção: timer respeita o intervalo configurado independentemente da preferência de movimento; continua pausando quando a aba fica oculta e retoma ao voltar. Troca é instantânea, sem animação de deslocamento.
- Teste de regressão atualizado para persistência e renderização de 2 segundos, além de assegurar que prefers-reduced-motion não bloqueie a rotação.
- Testes: módulo convidados 66/66; suíte completa 268/268 Node, 2/2 agente, 2/2 perfis, 9/9 isolamento; exit code 0.
- Deploy exclusivamente HML: flashwifi-eventos-hml-1214. Versão: 395f7dfc-c4bc-433a-a796-5674332370bc.
- Verificação HTTP após deploy: 200; data-interval=2000; autoplay presente; reduced-motion gate ausente; contador ausente.
- Production, Worker Pago e banco flashwifi-db não foram alterados.
- Backup pré-alteração: backups/eventos-hml-20261224/carousel-timing-before/.
