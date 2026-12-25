# Parecer de prontidão 10B · FlashWiFi

**Preparação local pronta. Validação no equipamento pendente.**

O artefato sanitizado, os hashes e a validação SQLite da migração/retorno estão registrados no checkpoint 10A. O WinBox disponibilizado por Alber aparece no Windows, mas o conector desta sessão não conseguiu acessar suas janelas. A validação do firmware atual, a comprovação do isolamento operacional e a confirmação dos bindings publicados ficaram pendentes.

| Condição para avançar | Evidência ainda necessária |
|---|---|
| Identidade do equipamento | Inventário autenticado de placa, versão, recursos, interfaces, DHCP, Hotspot, scripts, schedulers, permissões, NTP, firewall e sessões. |
| Dry-run | Presença da opção na ajuda do terminal desse firmware, sem invocar o comando. Autorização específica antes da validação por parser. |
| Serviço comercial | Topologia e regras atuais demonstram que a contenção prevista se limita ao caminho da VLAN de Evento e preserva os caminhos de serviço comercial e gestão. Para ensaios de corte de energia, usar equipamento isolado. |
| HML integrado | Metadados autenticados mostram o Worker, seus entrypoints e IDs D1 operacionais em ambiente descartável, com destinos externos controlados. |

Alber pode disponibilizar novamente a janela pelo conector ou compartilhar as consultas sanitizadas da seção 1 dos comandos. A sessão deve manter senhas, tokens, código de scripts e conteúdo de `on-event` no canal protegido. [Inventário complementado](RELATORIO_INVENTARIO_BANCADA_ROUTEROS.md) · [Comandos](COMANDOS_HOMOLOGACAO_ROUTEROS.md) · [Checkpoint 10A](CHECKPOINT_ETAPA_10A_FLASHWIFI.md)
