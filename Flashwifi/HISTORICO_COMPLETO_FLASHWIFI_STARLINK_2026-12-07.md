# FLASHWI-FI — HISTÓRICO TÉCNICO E CHECKPOINT DO PROJETO

**Data do registro:** 07/12/2026  
**Projeto:** FlashWi-Fi / Hotspot MikroTik + Grandstream + Cloudflare  
**Pasta:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Painel de produção:** https://wifi.sevenservicos-ap.com.br/admin/  
**Worker:** `flashwifi-api`  
**Banco D1 de produção:** `flashwifi-db`  
**Status:** evolução Starlink e responsividade do calendário homologadas pelo usuário em produção.

---

## 1. Resumo executivo

Nesta etapa foi concluída a evolução do módulo **Custos Operacionais | Starlink**, incluindo planejamento financeiro por ciclo, calendário de melhores datas para ativação, cálculo de ponto de equilíbrio por valor de acesso, identidade visual das faixas do calendário, correção do carregamento em produção e adaptação responsiva para celular.

O calendário foi homologado visualmente pelo usuário no computador e no celular. A publicação mais recente foi confirmada pelo fluxo de deploy e o endpoint de saúde respondeu HTTP 200.

## 2. Planejamento financeiro Starlink

### 2.1 Objetivo operacional

Estimar o custo adicional de ativar o Plano Viagem em determinada data até o fechamento mensal, que ocorre no **dia 21**, e calcular quantos acessos pagos são necessários para cobrir o custo estimado.

O calendário é a principal ferramenta para identificar as melhores datas de ativação.

### 2.2 Configurações do módulo

O painel disponibiliza configurações para:

- Valor do Plano Viagem.
- Valor do Modo de Espera.
- Dia de fechamento do ciclo.
- Valor por acesso.
- Abatimento proporcional, quando aplicável e confirmado.

A data de fechamento homologada é dia **21**.

### 2.3 Cálculo de acessos

Regra solicitada e implementada:

`acessos necessários = arredondar para cima(valor aproximado a pagar / valor por acesso)`

O valor por acesso deve influenciar diretamente a quantidade exibida em cada card do calendário. A persistência das configurações foi corrigida e testada anteriormente após falhas em que o valor salvo voltava para R$ 5,00.

**Importante:** o número de acessos é uma média de equilíbrio, não uma garantia de receita ou lucro.

### 2.4 Correção do parser monetário

Foi identificada uma falha em `starlink-ui.mjs`: o JavaScript era produzido dentro de uma template string e escapes de expressões regulares eram removidos. Isso comprometia a interpretação de valores monetários e podia fazer o sistema recorrer a valores anteriores.

O parser foi substituído por uma implementação que não depende dessas expressões regulares frágeis.

Casos de conversão testados:

| Entrada | Valor interno |
|---|---:|
| R$ 600,00 | 60.000 centavos |
| R$ 36,00 | 3.600 centavos |
| R$ 1,00 | 100 centavos |
| R$ 5,00 | 500 centavos |
| R$ 15,00 | 1.500 centavos |
| R$ 1.234,56 | 123.456 centavos |

Os seis casos foram aprovados.

## 3. Calendário — classificação visual

A classificação dos cards deixou de depender do nível de custo e passou a depender do dia do mês exibido.

| Dias do mês | Cor | Identidade visual |
|---|---|---|
| 21 a 31 e 1 a 4 | Vermelho | Fundo vermelho, gradiente, borda e sombra avermelhada |
| 5 a 14 | Laranja | Fundo laranja, gradiente, borda e sombra alaranjada |
| 15 a 20 | Verde | Fundo verde, gradiente, borda e sombra esverdeada |

Regra implementada em `starlink-ui.mjs`:

```js
const dom = dt.getUTCDate();
const level = (dom >= 21 || dom <= 4)
  ? "red"
  : (dom <= 14 ? "orange" : "green");
```

Classes CSS utilizadas:

- `.sl-day-red`
- `.sl-day-orange`
- `.sl-day-green`

A legenda foi atualizada para **Vermelho / Laranja / Verde**.

### Seleção do dia

O dia selecionado mantém a cor de sua faixa e recebe contorno ciano. A regra anterior que substituía o fundo do card selecionado por azul foi removida/substituída por realce de brilho e sombra.

## 4. Correção de produção — erro HTTP 500

### 4.1 Sintoma

Em produção, a seção Starlink aparecia, mas o calendário e os dados financeiros não carregavam.

A chamada:

`GET /admin/api/starlink-costs?date=2026-12-07`

retornava:

```json
{"error":"admin_request_failed"}
```

com HTTP 500.

### 4.2 Causa raiz

A consulta direta ao banco D1 de produção identificou que as tabelas Starlink necessárias não existiam no banco remoto:

- `starlink_settings`
- `starlink_cycles`
- `operational_expenses`

A tabela `payments` já existia.

### 4.3 Migração autorizada e executada

O usuário autorizou expressamente a aplicação de `starlink-costs.sql` no banco D1 remoto `flashwifi-db`.

A migração foi executada com Wrangler e criou as três tabelas ausentes, com estrutura inicial idempotente.

Configuração inicial verificada após a migração:

| Campo | Valor inicial |
|---|---:|
| Plano Viagem | R$ 0,00 |
| Modo de Espera | R$ 36,00 |
| Fechamento | Dia 21 |
| Valor por acesso | R$ 5,00 |
| Abatimento proporcional | Desativado |

O usuário posteriormente confirmou que o calendário estava homologado e que o valor estava correto. **Os valores finais configurados pelo usuário não foram registrados numericamente neste documento.** Não substituir a configuração atual de produção pelos valores iniciais desta tabela.

### 4.4 Preservação dos dados

- Não houve exclusão de tabelas existentes.
- Nenhum pagamento foi apagado ou alterado pela migração.
- A contagem de registros de `payments` verificada após a migração foi **29**.
- Nenhuma migração destrutiva foi executada.

## 5. Responsividade do calendário

Foi reportado que, no celular, os valores monetários ultrapassavam os limites dos cards.

Causa visual identificada: textos monetários mantidos em uma única linha (`white-space: nowrap`) dentro de sete colunas estreitas.

### Ajustes aplicados

- Grade responsiva com sete colunas de largura mínima zero.
- Valores podem quebrar linha.
- `overflow-wrap: anywhere` e quebra de palavras para evitar transbordamento.
- Fontes adaptáveis com `clamp()`.
- Redução de gaps e paddings em telas pequenas.
- Ajustes específicos para largura de até 380 px.
- Preservação das cores, gradientes, sombras e seleção.
- Nenhuma alteração na lógica de cálculo financeiro.

Arquivos envolvidos:

- `dashboard-page.mjs`
- `starlink-professional.css`

### Homologação

O usuário confirmou explicitamente: **“homologado no celular”**.

Portanto, a responsividade foi aprovada pelo usuário em dispositivo móvel real.

## 6. Arquivos técnicos relevantes

Arquivos principais do projeto:

- `worker.js`
- `starlink-ui.mjs`
- `starlink-costs.mjs`
- `starlink-costs.sql`
- `dashboard-page.mjs`
- `dashboard.mjs`
- `starlink-professional.css`
- `wrangler.production.toml`
- `wrangler.preview.toml`
- `worker.test.mjs`
- `testar-calculo-acessos.mjs`
- `verificar-script-dashboard.mjs`

Scripts auxiliares criados durante a correção:

- `corrigir-calendario-mobile.py`
- `intensificar-cores-calendario.py`
- `diagnosticar-starlink-producao.cjs`

Os scripts auxiliares são registros de trabalho/diagnóstico; não são necessários para a execução normal do Worker.

## 7. Testes e publicações

### Testes

- `node --check starlink-ui.mjs`: aprovado.
- `node --check dashboard-page.mjs`: aprovado.
- `node verificar-script-dashboard.mjs`: aprovado.
- `node --test worker.test.mjs`: 41 testes aprovados.
- `node testar-calculo-acessos.mjs`: aprovado em execução anterior.
- Testes de parser monetário: 6 casos aprovados.
- Dry-run de produção: aprovado nas etapas de publicação.

### Publicações registradas

Publicação anterior do calendário e correções Starlink:

- Worker: `flashwifi-api`
- Versão registrada: `624ce62c-febe-405e-9101-81e4a279a6c8`

Publicação posterior da correção responsiva:

- Worker: `flashwifi-api`
- Versão registrada: `7d40b4c1-9f09-41a7-aa37-60be9c085ad4`

Após a publicação responsiva, o health check foi consultado e respondeu HTTP 200.

**Não confundir:** HTTP 200 no health check comprova disponibilidade do endpoint de saúde, não substitui os testes funcionais do painel.

## 8. Backup anterior

Foi criado um backup da evolução Starlink em:

`C:\Users\Alecrim\Claude\Flashwifi\BACKUP_EVOLUCAO_STARLINK_20261207-005645.zip`

O backup anterior contém:

- Exportação SQL do banco D1 de produção.
- Arquivos-fonte da evolução Starlink.
- Configurações Wrangler.
- Checkpoint técnico.
- Hash SHA-256 para conferência da exportação SQL.

A exportação SQL contém dados operacionais e deve ser armazenada em local protegido.

**Este documento é o histórico consolidado e não substitui o backup binário do banco.**

## 9. Estado final homologado

| Item | Estado |
|---|---|
| Calendário Planejamento do Ciclo | Homologado |
| Faixas de cores por dia | Homologadas |
| Gradientes e sombras | Homologados visualmente |
| Seleção do dia | Preservada |
| Parser monetário | Corrigido e testado |
| Valor por acesso e média de acessos | Homologados pelo usuário |
| Migração das tabelas Starlink em produção | Executada |
| Preservação de pagamentos | Verificada |
| Responsividade no celular | Homologada pelo usuário |
| Deploy da correção responsiva | Publicado |
| Health check pós-deploy | HTTP 200 |

## 10. Pendências / cuidados para a próxima sessão

1. Não reaplicar a migração SQL sem necessidade: as tabelas já existem em produção.
2. Não sobrescrever as configurações Starlink atuais com os valores iniciais descritos na seção 4.3.
3. Não executar restore do backup sem conferir destino e obter autorização explícita.
4. Em futuras alterações do calendário, preservar os cálculos e a classificação visual já homologados.
5. Em futuras alterações mobile, testar ao menos 390 px e 360 px.
6. Antes de novas publicações, executar os testes automatizados e dry-run de produção.

---

**Checkpoint:** FlashWi-Fi / módulo Starlink — evolução do calendário financeiro, correção do D1 e responsividade concluídas e homologadas em produção pelo usuário em 07/12/2026.
