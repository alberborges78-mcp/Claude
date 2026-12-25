# Missão — FlashWiFi (integração Codex + Claude)

## Contexto
Projeto FlashWiFi: portal de hotspot Wi-Fi com Cloudflare Worker, perfis, eventos e integração RouterOS/MikroTik. Pasta raiz: `C:\Users\Alecrim\Claude\Flashwifi`.

## Ponto de partida (último relatório do Claude)
O último relatório gerado pelo Claude foi:
`RELATORIO_OS01B_CORRECOES_OTP_EVENTOS_20261224.md` (raiz do projeto).
Ele registra a OS-01B concluída: correções de continuidade, mensagens/estados e
fiscalização preventiva do OTP de eventos, com testes verdes (275/275) e nenhum
deploy. A próxima OS aguardava autorização do ChatGPT.
O Codex deve ler esse relatório primeiro e partir dele: a próxima tarefa deve
ser a continuação natural da OS-01B (ex.: próxima correção de código/teste
relacionada ao OTP de eventos), e NÃO deve repetir o que já foi feito.

## Papéis (fixos)
- **Codex (ChatGPT) = PLANEJADOR:** é o ÚNICO responsável por definir a OS (ordem de serviço). Ele lê o último relatório, decide a próxima tarefa e escreve `integracao/ordem.md`. Só declara `CONCLUIDO` depois que o Claude executar a OS que ele definiu e o relatório confirmar.
- **Claude = EXECUTOR:** só executa o que está em `integracao/ordem.md`. NUNCA escolhe tarefa por conta própria. Se `ordem.md` não existir, escreve o relatório informando a ausência da ordem e para — não improvisa.

## Primeira tarefa — DECIDIDA PELO CODEX
O Codex (planejador) deve analisar o projeto (estrutura, `package.json`, `RELATORIO_CLAUDE.md` e arquivos recentes) e escolher **UMA tarefa pequena, segura e verificável** para começar. Exemplos aceitáveis:
- Documentar algo que falta (README, comentário, nota técnica).
- Corrigir um erro visível ou pequeno bug.
- Organizar/renomear arquivos de forma reversível.
- Adicionar um teste simples para uma função existente.

## Regras de segurança (obrigatórias)
- NÃO editar `.env`, `.wrangler/`, `.safety/`, `.chrome-debug/`, `.deploy-*/` nem arquivos de backup.
- NÃO apagar arquivos sem criar backup antes.
- NÃO fazer deploy, push ou reiniciar serviços.
- NÃO abrir navegador nem executar comandos interativos.
- Preferir tarefas reversíveis e com verificação (ex.: rodar `npm test` se a tarefa tocar código testado).

## Fluxo
- O Codex lê esta missão e o relatório anterior (se houver), escreve a ordem em `integracao/ordem.md` e decide se a missão está concluída.
- O Claude lê `integracao/ordem.md`, executa na raiz do projeto e escreve o relatório em `integracao/relatorio.md`.
- O ciclo se repete até o Codex escrever `CONCLUIDO` em `integracao/status.txt`.
