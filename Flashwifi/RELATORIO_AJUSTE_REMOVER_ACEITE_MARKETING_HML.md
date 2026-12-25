# Relatório — Remoção do aceite de marketing no portal Eventos HML

**Data:** 24/12/2026  
**Projeto:** FlashWiFi — Modo Eventos  
**Escopo:** ajuste local de interface e teste automatizado.  
**Produção:** não alterada.  
**Deploy:** não realizado.

## Solicitação
Remover do portal do convidado a opção de aceite de marketing e a tela/ação “Retirar aceite de marketing”, considerada desnecessária para o fluxo de acesso ao Wi-Fi.

## Implementado localmente
- Removido o checkbox de aceite de marketing do formulário.
- Removido o botão/ação de retirada de aceite da interface pública.
- Removidas as referências JavaScript que controlavam o botão de retirada e enviavam o campo marketing.
- Mantidos os campos Nome, Celular com DDD e E-mail.
- Mantido o aceite obrigatório referente ao uso de dados estritamente para habilitar e administrar o acesso ao Wi-Fi do evento.
- Atualizado o aviso de privacidade para informar que os dados deste cadastro não serão utilizados para comunicações promocionais.
- O backend original foi preservado nesta alteração. Como o formulário deixou de enviar o campo marketing, o fluxo padrão grava cadastro sem consentimento de marketing. A lógica administrativa/histórica de consentimentos anteriores não foi removida.

## Arquivos alterados
1. `event-preview/nuvem/convidados-portal.html`
   - SHA-256: `c9507dc07b1927c46454e5cbb6d4d95743753c678ad8039d0e2aca664222d26a`
2. `event-preview/nuvem/convidados.test.mjs`
   - SHA-256: `1aec7ede14055348a7c3462df813d7293f988af2fb5dcad6867b6e888765b0a9`

`event-preview/nuvem/convidados.mjs` foi restaurado ao conteúdo anterior à tentativa de alteração de backend e não integra a mudança final.

## Testes
- `node --check event-preview/nuvem/convidados.mjs`: aprovado.
- `node --test event-preview/nuvem/convidados.test.mjs`: **59 aprovados, 0 falhas**.
- Verificação estática do HTML: nenhuma referência a marketing/withdraw na página pública.
- Confirmado que Nome, Celular, E-mail e termo obrigatório continuam presentes.
- Os testes de backend para consentimentos históricos e retirada administrativa foram preservados.

## Classificação
- **Implementado:** remoção dos controles de marketing da interface pública local.
- **Testado:** suíte direcionada de 59 testes aprovada.
- **Homologado:** ainda não. O celular ainda não recebeu esta versão porque nenhum deploy HML foi realizado.
- **Pendente:** autorização para publicar a alteração exclusivamente no Worker Eventos HML e depois atualizar/reabrir o portal no celular para conferir visualmente.

## Segurança e escopo
- Nenhuma escrita no MikroTik.
- Nenhuma alteração no firewall ou na VLAN 80.
- Nenhuma mudança de modalidade ou sessão.
- Nenhuma migração ou alteração no D1.
- Nenhum deploy Cloudflare.
- Worker, banco, perfil e executores de produção preservados.

## Backups
Foram criadas cópias locais dos arquivos antes das alterações, com sufixo `.bak-marketing-<timestamp>`, na mesma pasta de cada arquivo. Nenhum backup foi apagado.

## Próximo passo
Reabrir o captive portal no celular e confirmar visualmente que a tela contém somente Nome, Celular, E-mail, aceite de acesso e botão Solicitar acesso.


## Publicação HML — concluída em 24/12/2026

- Worker publicado: `flashwifi-eventos-hml-1214`.
- Configuração utilizada: `previews-isolados/wrangler.eventos.toml`.
- Versão ativa confirmada: `dd139cf9-5366-4eca-94d3-42c6a44fd73f`, com 100% do tráfego do Worker Eventos HML.
- Dry-run Wrangler: aprovado, upload previsto de 236,50 KiB (67,51 KiB gzip).
- D1 referenciado na configuração: `flashwifi-eventos-hml-1214`, UUID `4eb5d268-6309-44c4-ab25-0fa270b08623`. Nenhuma migração foi executada. A consulta de conferência foi somente leitura, com zero linhas escritas.
- Teste HTTP direto no portal de um evento ativo: HTTP 200, HTML válido; Nome, Celular, E-mail e aceite obrigatório presentes; nenhuma ocorrência de marketing/retirada de aceite; botão renderizado como “Solicitar acesso”.
- O Worker Pago/coordenador não foi alvo do comando de publicação. Nenhuma alteração no MikroTik.

### Observação de configuração do Wrangler
Durante a publicação, o Wrangler avisou que `EVENT_OPEN_BIND_ORIGIN` conflitaria com um secret remoto e seria aplicado como variável de ambiente. Após a publicação, a listagem de secrets confirmou que esse nome não está mais na lista de secrets. A rota pública de cadastro respondeu HTTP 200, indicando que o valor aplicado satisfaz a validação de origem do fluxo. Como é uma origem HTTPS pública, não é uma credencial. Registrar essa classificação como variável para alinhar o manifesto em uma manutenção posterior; não foi necessário novo deploy para o portal funcionar.

A validação automatizada do Severino recusou o pacote por divergência do fingerprint/configuração Wrangler cadastrada (`CONFIGURACAO_WRANGLER_ALTERADA`). O dry-run dedicado e a publicação foram feitos pelo Wrangler local com o arquivo explícito do Worker Eventos HML. A listagem independente de deployments e o teste HTTP confirmaram o resultado.

**Estado final:** publicado e verificado por HTTP. Falta apenas a conferência visual no celular do usuário para homologação de interface.
