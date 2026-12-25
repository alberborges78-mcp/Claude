# Wrangler R2 helper

O arquivo fica em:
`C:\Users\Alecrim\Claude\Flashwifi\scripts\wrangler-r2.ps1`

Se o PowerShell estiver em qualquer outra pasta, use sempre o caminho absoluto:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\Alecrim\Claude\Flashwifi\scripts\wrangler-r2.ps1" r2 bucket list
```

Se já estiver na raiz do projeto `C:\Users\Alecrim\Claude\Flashwifi`, também pode usar:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\scripts\wrangler-r2.ps1" r2 bucket list
```

O wrapper lê `CLOUDFLARE_R2_API_TOKEN` do `.env` e injeta o valor apenas no processo PowerShell do comando Wrangler. Não altera a variável geral nem a ExecutionPolicy global.

Exemplos adicionais: substitua `r2 bucket list` por `r2 object put ...`, `r2 object get ...` ou `r2 object delete ...`, conforme a operação pretendida. Nunca exiba ou registre o token.
