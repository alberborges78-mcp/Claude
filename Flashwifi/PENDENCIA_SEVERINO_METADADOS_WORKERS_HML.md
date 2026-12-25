# Pendência técnica — Severino / metadados Cloudflare do FlashWiFi

**Data do registro:** 23/12/2026  
**Projeto:** FlashWiFi  
**Prioridade:** média, bloqueia a auditoria automatizada completa, mas não impede a continuidade manual pelo Desktop Commander.  
**Status:** documentada para retomada posterior. Nenhuma alteração no Severino foi feita nesta etapa.

## 1. Decisão operacional

A continuidade imediata do FlashWiFi será feita pelo **Desktop Commander**, conectado ao computador **Arte**, no projeto:

`C:\Users\Alecrim\Claude\Flashwifi`

A evolução do Severino fica separada e será tratada depois, em uma etapa própria. Não interromper o trabalho atual para ampliar o Severino.

## 2. Problema identificado

As ferramentas atualmente cadastradas no Severino permitem consultar o status de versões dos Workers associados à obra FlashWiFi nos ambientes homologação e produção, mas não oferecem uma visão suficiente dos metadados operacionais dos demais Workers e recursos Cloudflare.

Na auditoria, precisamos verificar diretamente no painel Cloudflare, em modo somente leitura:

- Worker coordenador Pago/HML: `flashwifi-api-homologacao`;
- Worker de Eventos/HML: `flashwifi-eventos-hml-1214`;
- Worker de produção: `flashwifi-api`;
- bindings efetivos de cada Worker;
- IDs dos bancos D1 vinculados;
- entrypoints/serviços privados e bindings de serviço;
- configuração de Preview Base e Preview URLs;
- variáveis não secretas relevantes, cron e destinos de integração;
- separação efetiva entre homologação e produção.

O Severino não apresentou, nesta sessão, uma consulta autenticada que cobrisse todos esses itens e os Workers necessários. O cadastro atual retornou status apenas para o coordenador Pago.

## 3. Evidências registradas em 23/12/2026

Consulta de status pelo Severino:

| Ambiente consultado | Worker retornado | Versão ativa | Tráfego |
|---|---|---|---:|
| Produção | `flashwifi-api` | `991d0e44-f501-4a81-a380-a65dcddf575c` | 100% |
| Homologação | `flashwifi-api-homologacao` | `00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac` | 100% |

O painel Cloudflare estava acessível no navegador, na conta da Seven. A navegação lateral e a página inicial exibiam os três Workers citados acima, mas ainda não foi feita nesta etapa a inspeção individual dos bindings e configurações.

## 4. Risco e limites

- Não inferir isolamento real apenas pelo nome do Worker ou por manifesto local.
- Não considerar a consulta de versão como prova de bindings, D1 ou configuração de Preview.
- Não copiar tokens, secrets, credenciais ou conteúdo sensível para este relatório.
- Não alterar Workers, D1, secrets, rotas, DNS, Preview ou Production durante a futura implementação das consultas.
- Não publicar nem executar migrações como parte dessa melhoria.
- Preservar as consultas atuais e a compatibilidade com as obras já cadastradas no Severino.

## 5. Trabalho futuro no Severino

Quando retomarmos esta pendência:

1. Inspecionar a arquitetura atual do Severino e o cadastro da obra FlashWiFi.
2. Identificar por que a consulta de status só retorna o Worker coordenador.
3. Definir cadastro explícito dos Workers por identificador, ambiente e finalidade, sem depender de suposições por nome.
4. Criar consultas **somente leitura** para metadados de Workers, versões, bindings, D1 e configurações de Preview.
5. Expor os dados sensíveis apenas de forma sanitizada: nomes e IDs de recursos podem ser exibidos quando necessários à auditoria; valores de secrets nunca.
6. Validar que a consulta diferencia Preview Base, Preview URLs e Production.
7. Testar os três Workers do FlashWiFi e confirmar que a consulta não altera recursos.
8. Documentar permissões mínimas, limitações da API Cloudflare e testes de regressão.
9. Só depois avaliar qualquer alteração de cadastro ou autorização adicional.

## 6. Critérios de aceite

- [ ] O Severino identifica os três Workers sem confundir Pago, Eventos e Produção.
- [ ] Retorna ambiente, versão ativa e percentual de tráfego.
- [ ] Lista bindings efetivos e IDs de D1 sem revelar secrets.
- [ ] Distingue Preview Base, Preview URLs e Production.
- [ ] Permite auditar os três Workers em uma única rotina somente leitura.
- [ ] Não altera configuração, banco, secret, rota ou publicação.
- [ ] Mantém compatibilidade com as consultas e obras já existentes.
- [ ] Relatório final registra evidências, limitações e hashes dos arquivos alterados.

## 7. Ponto de retomada

**Retomar somente depois da continuidade atual pelo Desktop Commander.**

Primeiro passo da retomada: revisar o código e o cadastro do Severino, mapear as ferramentas Cloudflare já disponíveis e propor a extensão mínima de consultas somente leitura. Não iniciar alterações estruturais nem deploy sem autorização específica.

---

**Registro:** esta pendência foi separada deliberadamente do trabalho atual para evitar desvio de foco. O caminho operacional escolhido agora é Desktop Commander.
