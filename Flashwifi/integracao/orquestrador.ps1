# Orquestrador FlashWiFi: Codex planeja/revisa -> Claude executa -> repete ate CONCLUIDO
# Uso: powershell -ExecutionPolicy Bypass -File "C:\Users\Alecrim\Claude\Flashwifi\integracao\orquestrador.ps1"
# Os arquivos de troca ficam em integracao/; o trabalho acontece na raiz do projeto.

$Integracao = Split-Path -Parent $MyInvocation.MyCommand.Path
$Raiz = Split-Path -Parent $Integracao
Set-Location $Raiz

$MaxRodadas = 10
$Rodada = 0

function Registrar($msg) {
    $linha = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $msg"
    Add-Content -Path "$Integracao\historico.log" -Value $linha -Encoding UTF8
    Write-Host $linha
}

# --- Limpeza inicial (preserva o relatorio.md anterior: o Codex comeca a partir dele) ---
foreach ($f in @("status.txt", "ordem.md")) {
    if (Test-Path "$Integracao\$f") { Remove-Item "$Integracao\$f" -Force }
}
if (Test-Path "$Integracao\historico.log") { Remove-Item "$Integracao\historico.log" -Force }
Set-Content -Path "$Integracao\status.txt" -Value "EM_ANDAMENTO" -Encoding UTF8

Registrar "=== INICIO DA MISSÃO (FlashWiFi) ==="

while ($Rodada -lt $MaxRodadas) {
    $Rodada++
    Registrar "--- Rodada $Rodada ---"

    # 1) Codex (ChatGPT) planeja ou revisa
    $promptCodex = @"
Você é o PLANEJADOR (ChatGPT/Codex). Leia o arquivo integracao/missao.md nesta pasta (raiz do projeto FlashWiFi).
Se o arquivo integracao/relatorio.md existir, leia-o também: é o relatório da execução anterior do Claude.
Se o arquivo RELATORIO_OS01B_CORRECOES_OTP_EVENTOS_20261224.md existir na raiz, leia-o primeiro: é o último relatório do Claude e o ponto de partida desta missão.
Sua tarefa: escrever o arquivo integracao/ordem.md com a PRÓXIMA ordem clara e executável para o Claude.
- Se ainda não houver integracao/relatorio.md, esta é a primeira ordem: analise o projeto e escolha UMA tarefa pequena, segura e verificável, seguindo as regras de segurança da missão.
- Se houver integracao/relatorio.md, avalie o trabalho executado e defina a PRÓXIMA OS (nova ordem em integracao/ordem.md), partindo do que já foi feito. Só escreva CONCLUIDO em integracao/status.txt se a OS que você definiu já foi executada e o relatório confirmar que está completo e correto — não declare CONCLUIDO só porque o relatório anterior estava bom.
Regras: NÃO crie nem edite nenhum outro arquivo além de integracao/ordem.md e integracao/status.txt. NÃO execute o trabalho você mesmo. NÃO toque em .env, .wrangler/, .safety/, .chrome-debug/ nem em arquivos de backup.
Escreva integracao/ordem.md em português, com passos numerados e critérios de aceite.
"@
    Registrar "Codex (planejador) trabalhando..."
    & codex exec --ephemeral --skip-git-repo-check -s workspace-write $promptCodex 2>&1 |
        Out-File -FilePath "$Integracao\saida-codex-$Rodada.log" -Encoding UTF8

    if (-not (Test-Path "$Integracao\ordem.md") -and (Get-Content "$Integracao\status.txt" -Raw).Trim() -ne "CONCLUIDO") {
        Registrar "AVISO: ordem.md nao foi gerada pelo Codex na rodada $Rodada. Tentando novamente..."
        & codex exec --ephemeral --skip-git-repo-check -s workspace-write $promptCodex 2>&1 |
            Out-File -FilePath "$Integracao\saida-codex-$Rodada-retry.log" -Encoding UTF8
    }
    if (-not (Test-Path "$Integracao\ordem.md")) {
        Registrar "ERRO: ordem.md ausente apos 2 tentativas. O Claude executara a partir da missao."
    }

    $status = (Get-Content "$Integracao\status.txt" -Raw).Trim()
    if ($status -eq "CONCLUIDO") {
        Registrar "Codex declarou CONCLUIDO. Missão finalizada."
        break
    }

    # 2) Claude executa a ordem
    $promptClaude = @"
Você é o EXECUTOR (Claude). Leia o arquivo integracao/ordem.md nesta pasta (raiz do projeto FlashWiFi) e execute a ordem exatamente como descrita.
Se integracao/ordem.md NÃO existir, NÃO improvise: escreva integracao/relatorio.md informando que a ordem estava ausente e pare. A OS é definida pelo Codex, nunca por você.
Depois, escreva o arquivo integracao/relatorio.md relatando: o que foi feito, arquivos criados/modificados, testes executados e qualquer problema encontrado.
Regras: NÃO edite integracao/ordem.md nem integracao/status.txt. NÃO crie arquivos fora da raiz do projeto.
Segurança: NÃO toque em .env, .wrangler/, .safety/, .chrome-debug/ nem em arquivos de backup. NÃO faça deploy, push nem reinicie serviços. NÃO abra navegador nem execute comandos interativos.
IMPORTANTE: trabalhe de forma autônoma e termine a tarefa.
"@
    Registrar "Claude (executor) trabalhando..."
    & claude -p $promptClaude --dangerously-skip-permissions |
        Out-File -FilePath "$Integracao\saida-claude-$Rodada.log" -Encoding UTF8
}

$statusFinal = (Get-Content "$Integracao\status.txt" -Raw).Trim()
if ($statusFinal -ne "CONCLUIDO") {
    Registrar "Limite de rodadas ($MaxRodadas) atingido sem CONCLUIDO."
}
Registrar "=== FIM (status final: $statusFinal) ==="
