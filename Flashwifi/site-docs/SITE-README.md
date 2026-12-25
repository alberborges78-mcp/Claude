# Flash Wi-Fi — Site institucional

Landing page comercial para **hotspot profissional em aniversários, festas e eventos**, com atendimento presencial no local.

## Estrutura da página
- Início: proposta de valor e chamada para planejar o evento.
- Serviços: aniversários/festas e eventos/encontros.
- Nossa estrutura: três imagens de referência representando access point, equipamentos de rede e configuração/monitoramento.
- Como funciona: briefing, planejamento, instalação/configuração e acompanhamento.
- Contato: informações necessárias para solicitar orçamento.

## Arquivos
- `index.html`: conteúdo e estrutura semântica.
- `styles.css`: identidade visual azul-marinho/ciano e responsividade.
- `script.js`: menu móvel e ano automático.
- `images/access-point.webp`: recorte da imagem de referência do access point.
- `images/network-equipment.webp`: recorte da imagem de referência dos equipamentos de rede.
- `images/monitoring-laptop.webp`: recorte da imagem de referência do notebook de configuração/monitoramento.
- `flashwifi-event-tech.webp`: imagem original que serviu de base para os três recortes.
- `ARQUITETURA_SITE_FLASH_WIFI.md`: escopo, posicionamento, jornada e pendências.

## Endereços
- Produção: `https://flashwifi.sevenservicos-ap.com.br/` (Cloudflare Pages, projeto `flashwifi-site`).
- Preview local: `http://127.0.0.1:4178/site/`

## Posicionamento e precisão
- O serviço divulgado é hotspot para aniversários, festas e eventos.
- Atendimento presencial com equipamentos e configuração no local.
- Não apresentar a Flash Wi-Fi como provedor residencial ou empresa genérica de TI.
- Não prometer velocidade, cobertura ou estabilidade sem avaliação do local.
- A experiência depende da internet de origem, do ambiente e da quantidade de dispositivos.
- As três imagens são ilustrativas e representam a estrutura tecnológica; a composição final dos equipamentos varia conforme o evento.

## Contato
O número oficial de WhatsApp comercial ainda não foi definido. Os CTAs internos direcionam para a seção Contato, mas não simulam um envio nem abrem um número inexistente. Configurar o botão de WhatsApp quando o número comercial for informado.

## Preservação
A página institucional está isolada em `portal/site/`. Não substituir `portal/index.html`, o portal operacional, a API Pix, o painel administrativo ou o banco de dados.

## Deploy
Não publicar na raiz de `wifi.sevenservicos-ap.com.br`, pois ela atende o portal operacional. Usar subdomínio institucional dedicado após validar DNS e roteamento. Deploy ainda não realizado.

## Contato comercial
Número informado: **(96) 99131-1173**.
- Cabeçalho sem menu de navegação, com botão verde de WhatsApp.
- CTA principal do hero abre conversa direta.
- Seção de contato e rodapé também exibem o número.
- Link utilizado: `https://wa.me/5596991311173`, com mensagem inicial pré-preenchida.
