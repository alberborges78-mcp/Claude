# Flash Wi-Fi — Arquitetura do site institucional

**Posicionamento:** hotspot profissional para aniversários, festas e eventos, com atendimento presencial (in loco).  
**Estado:** LP publicada em produção, validada tecnicamente e com visualização v2 homologada pelo usuário em 12/12/2026.  
**Produção:** https://flashwifi.sevenservicos-ap.com.br/ (Cloudflare Pages, projeto `flashwifi-site`).  
**Preview local:** http://127.0.0.1:4178/site/

## 1. Objetivo comercial
Divulgar e captar solicitações para o serviço de hotspot em eventos. Não apresentar a Flash Wi-Fi como provedor residencial ou prestador genérico de TI.

## 2. Proposta de valor
**Mensagem central:** “Seu evento conectado. Todo mundo online.”

A Flash Wi-Fi leva equipamentos e tecnologia embarcada até o local, monta/configura o hotspot e prepara a rede para distribuir melhor a conexão e aproveitar a velocidade disponível.

Pilares:
- Atendimento presencial no local do evento.
- Access points e equipamentos de rede.
- Hotspot e organização/controle de acessos.
- Configuração e monitoramento técnico.
- Planejamento conforme ambiente e quantidade estimada de dispositivos.

A experiência depende da internet de origem, das condições do ambiente, do posicionamento dos equipamentos e da quantidade de dispositivos. Não prometer velocidade ou cobertura sem avaliação.

## 3. Público e ocasiões
- Aniversários e festas.
- Confraternizações e comemorações.
- Encontros e outros eventos.

## 4. Mapa da landing page
1. Header compacto com marca Flash Wi-Fi e CTA direto para o WhatsApp.
2. Hero com proposta de valor: “Seu evento conectado. Todo mundo online.”
3. Faixa de diferenciais: atendimento in loco, equipamentos, hotspot organizado e planejamento da conexão.
4. Tipos de evento: aniversários/festas e eventos/encontros.
5. Nossa estrutura: três imagens de equipamento e operação.
6. Como funciona: informar evento, planejar estrutura, levar/configurar e acompanhar.
7. CTA final e informações necessárias para solicitar orçamento.

## 5. As três imagens da estrutura
As três imagens exibidas na LP representam o conjunto apresentado pelo usuário:
- **Access point:** distribuição Wi-Fi.
- **Equipamentos de rede:** roteador, switch e conexões.
- **Configuração/monitoramento:** notebook e acompanhamento da rede.

Os três arquivos foram recortados da fotografia original de referência, mantendo o mesmo cenário e identidade visual:
- `images/access-point.webp`
- `images/network-equipment.webp`
- `images/monitoring-laptop.webp`

A fotografia de origem foi preservada em `flashwifi-event-tech.webp`. As imagens são ilustrativas; a composição real dos equipamentos pode variar conforme o evento.

## 6. Jornada do cliente
Site → cliente informa tipo de evento, data, local e público estimado → avaliação da internet de origem e do ambiente → dimensionamento dos equipamentos → atendimento, montagem e configuração no local.

## 7. Identidade visual
Tema escuro azul-marinho, ciano/azul elétrico, detalhes verdes nos CTAs, gradientes, cartões arredondados e layout responsivo. O design segue as referências visuais fornecidas para a Flash Wi-Fi.

## 8. Arquivos
Diretório: `portal/site/`
- `index.html`: conteúdo e estrutura semântica.
- `styles.css`: identidade visual, layout e responsividade.
- `script.js`: revelação progressiva ao rolar a página e atualização automática do ano.
- `images/access-point.webp`: foto de access point.
- `images/network-equipment.webp`: foto de equipamentos de rede.
- `images/monitoring-laptop.webp`: foto de configuração/monitoramento.
- Fotografia original de referência preservada em `site-docs/flashwifi-event-tech.webp` (fora da pasta pública).
- `SITE-README.md`: instruções técnicas.

## 9. Contato
Número comercial de WhatsApp definido: **(96) 99131-1173**. O cabeçalho, CTA principal, cartão de contato e rodapé abrem conversa pelo `wa.me/5596991311173` com mensagem pré-preenchida.

A área geográfica de atendimento ainda precisa ser definida.

## 10. Preservação e produção
O site institucional fica isolado em `portal/site/`. Não substituir nem editar:
- `portal/index.html` (portal operacional/captive portal).
- Scripts do portal e pagamento.
- API Pix / Banco do Brasil.
- Painel administrativo em `/admin/`.
- Banco D1 e tabelas operacionais.

Endereço institucional confirmado: `https://flashwifi.sevenservicos-ap.com.br/`, publicado no projeto Cloudflare Pages `flashwifi-site`. O portal operacional continua em `https://wifi.sevenservicos-ap.com.br/` no Worker `flashwifi-api`.

## 11. Pendências de evolução
1. Definir e informar a área geográfica de atendimento.
2. Definir como será fornecida a internet de origem em cada evento.
3. Formalizar critérios de orçamento e disponibilidade.
4. Fazer conferência visual final em aparelhos físicos após publicação.

## 12. Validação desta versão
- HTML parseado sem erro.
- 13 âncoras internas conferidas e com destino existente.
- Exatamente três imagens de equipamento referenciadas no HTML.
- Os três WebP foram validados com Pillow, em 960 × 720 px.
- CSS com chaves balanceadas.
- JavaScript aprovado em `node --check`.
- Página, CSS, JS e três imagens responderam HTTP 200 no servidor local.
- Raiz do portal operacional continuou respondendo HTTP 200.
- Publicação concluída no Cloudflare Pages e validada em produção em 12/12/2026.

## 13. Contato comercial e cabeçalho simplificado
Número comercial informado: **(96) 99131-1173**.
- Menu superior removido integralmente.
- Cabeçalho mantém a marca à esquerda e CTA verde do WhatsApp à direita.
- O número é clicável e abre conversa com o número informado via `wa.me`.
- CTA principal do hero, cartão de contato e rodapé também apontam para o mesmo WhatsApp.
- Layout do cabeçalho ajustado para telas móveis estreitas.

## 14. Ajuste final do cabeçalho
- Navegação superior removida por completo: Início, Serviços, Nossa Estrutura, Como Funciona e Contato não aparecem mais no cabeçalho.
- Rótulo “Fale Conosco” removido do botão superior.
- Marca à esquerda e número **(96) 99131-1173** em botão verde à direita.
- Número também aparece no bloco de contato e no rodapé.
- Todos os botões de contato usam o endereço `wa.me/5596991311173`.
- Validação final: HTML sem menu antigo, CSS balanceado, JavaScript válido e todos os recursos locais/portal respondendo HTTP 200.

## 15. Camada de animações
Implementada e publicada em produção, sem bibliotecas externas. A versão v2 reforçou a percepção do movimento e invalidou o cache dos assets CSS/JS:
- Entrada inicial suave do texto principal e da ilustração do sinal.
- Órbitas em rotação contínua (18 s e 25 s no desktop; 24 s e 31 s no mobile), pulso mais evidente do sinal Wi-Fi (3,8 s no desktop; 4,6 s no mobile) e pontos luminosos flutuantes.
- Elementos de seção, cartões, equipamentos e etapas revelados progressivamente ao entrar na área visível (IntersectionObserver).
- Hover com elevação, brilho e zoom sutil nas imagens de equipamentos.
- Brilho e halo periódicos nos CTAs de contato (3,8 s) e faixa de luz nos botões (4,8 s).
- Respeito a `prefers-reduced-motion`; desativa movimentos para quem configurou redução de animação.
- Movimento baseado em CSS e APIs nativas, sem dependências de terceiros.
- Verificações: `node --check` aprovado; CSS com 306 chaves de abertura/fechamento balanceadas; runtime Edge confirmou animação de órbitas/sinal, 19 alvos de revelação e 11 elementos revelados após rolagem; mobile 390×844 sem overflow horizontal; página, CSS, JS e imagens responderam HTTP 200.
- Deploy Pages v2 realizado no projeto `flashwifi-site`, branch `main`, deployment `068e5660-8148-42a1-b858-29db9e88c5f5`. Assets CSS/JS usam `?v=20261212-motion-v2` para invalidar versões antigas em cache.
- Deploy anterior no Worker mantém a cópia estática em `/site/` no host do portal, sem substituir a raiz operacional.
