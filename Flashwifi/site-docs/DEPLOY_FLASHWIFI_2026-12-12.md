# Deploy Flash Wi-Fi — 12/12/2026

## Resultado
**Publicado e validado em produção.**

- Site institucional: https://flashwifi.sevenservicos-ap.com.br/
- Plataforma: Cloudflare Pages
- Projeto: `flashwifi-site`
- Ambiente: Production
- Branch: `main`
- Deployment ID atual: `068e5660-8148-42a1-b858-29db9e88c5f5`
- Preview de homologação: https://068e5660.flashwifi-site.pages.dev/

## Conteúdo publicado
- Landing page Flash Wi-Fi para hotspot em aniversários, festas e eventos.
- Cabeçalho sem menu, com número de WhatsApp **(96) 99131-1173**.
- CTAs do hero, contato e rodapé ligados ao WhatsApp.
- Três imagens de equipamentos.
- Animações de hero, órbitas, pulsação do sinal, revelação na rolagem, hover e brilho dos botões, com movimento reforçado na versão v2.
- CSS e JavaScript versionados por `?v=20261212-motion-v2` para impedir reaproveitamento dos arquivos antigos em cache.
- `Cache-Control: no-cache, no-store, must-revalidate` na raiz HTML.
- Suporte a `prefers-reduced-motion`.
- Layout responsivo.

## Validação
- 44/44 testes do Worker aprovados, incluindo isolamento do host institucional.
- Cálculo auxiliar Starlink: PASS.
- Preview Pages: HTML, CSS, JS e três imagens HTTP 200.
- Produção Pages: raiz, CSS, JS e três imagens HTTP 200.
- HTML de produção contém o número informado, não contém o menu antigo e referencia CSS/JS com versão `20261212-motion-v2`.
- CSS de produção contém os keyframes e regras de animação v2; CSS, JS e três imagens responderam HTTP 200.
- Teste de runtime no Edge: `prefers-reduced-motion=false`, `motionReady=true`, 19 elementos preparados para revelação; 5 visíveis no primeiro viewport desktop e 11 após rolagem.
- O teste mediu alteração real do `transform` das órbitas e pulsação do sinal Wi-Fi.
- Teste mobile 390×844: animação do sinal ativa, órbita em movimento e sem overflow horizontal.
- Caminho de documentação interna não expõe o arquivo; Pages responde com fallback HTML sem o conteúdo documental.
- Portal operacional `https://wifi.sevenservicos-ap.com.br/`: HTTP 200.
- API operacional `https://wifi.sevenservicos-ap.com.br/healthz`: HTTP 200.
- Painel `https://wifi.sevenservicos-ap.com.br/admin/`: HTTP 401 sem autenticação, comportamento esperado.

## Publicação complementar do Worker
A cópia estática da LP também foi publicada em `/site/` no Worker `flashwifi-api`, sem substituir a raiz do captive portal.
- Worker Version ID: `08f3fc39-e56b-4904-9963-b5a918ef0354`
- A raiz de `wifi.sevenservicos-ap.com.br` permaneceu operacional.

## Backup
Arquivo local criado antes da publicação:
`BACKUP_LP_FLASHWIFI_PRE_DEPLOY_20261212.zip`

Contém o site local, arquivos de arquitetura, Worker, testes e configuração de produção.

## Rollback
Deployment Pages imediatamente anterior à versão v2 (rollback):
`69e44a93-0840-4339-8ec7-a45e00cc1601`

Se houver regressão, o projeto Pages pode ser revertido para esse deployment anterior pelo painel Cloudflare Pages ou pelo comando de rollback do Wrangler.

## Homologação visual
- Em 12/12/2026, o usuário confirmou: **visualização homologada** para a versão v2 publicada.
- A aprovação visual não exige novo deploy; a versão aprovada permanece no deployment `068e5660-8148-42a1-b858-29db9e88c5f5`.

## Pendências não bloqueantes
- Definir a área geográfica atendida.
- Formalizar como será fornecida a internet de origem em cada evento.
- Formalizar critérios de orçamento e disponibilidade.
- Conferir a experiência em aparelhos físicos, além da validação automatizada em Edge desktop e viewport mobile.
