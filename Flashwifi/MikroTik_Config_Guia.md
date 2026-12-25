# FlashWi-fi — Configuração do MikroTik para Homologação

**Data:** 11/11/2026
**Objetivo:** Preparar o Hotspot para teste físico independente do Pix BB.

---

## 1. Instalar a página de redirecionamento do Hotspot

Copie o conteúdo do arquivo `hotspot/login.html` (já atualizado com o host de homologação) para o diretório HTML ativo do perfil `perfil-flash`.

### Via WinBox / WebFig
1. Acesse **Files** → navegue até a pasta do hotspot (geralmente `/flash/hotspot/` ou `/disk/hotspot/`).
2. Faça backup do `login.html` original renomeando para `login.html.bak`.
3. Upload do novo `login.html` da pasta `C:\Users\Alecrim\Claude\Flashwifi\hotspot\`.

### Via REST API (se preferir)
```bash
curl -k -u flashwifi-agent:<SENHA_REST> \
  -X PUT "https://10.88.10.1/rest/file/hotspot/login.html" \
  --data-binary @hotspot/login.html \
  -H "Content-Type: text/html"
```

---

## 2. Configurar o Walled Garden

Permite que o celular acesse **apenas** o portal antes de pagar. Execute no terminal do MikroTik:

```routeros
/ip hotspot walled garden ip-list
add dst-address=104.21.0.0/16 comment="Cloudflare Workers - portal homologacao"
add dst-address=172.67.0.0/16 comment="Cloudflare Workers - portal homologacao"
add dst-address=104.16.0.0/16 comment="Cloudflare CDN"
```

> ⚠️ **Não adicione regras genéricas** como `0.0.0.0/0` ou domínios amplos. O Walled Garden deve ser restritivo.
> Se o app bancário precisar de dados móveis para completar o Pix, o cliente usará a rede móvel nativa (não o Wi-Fi).

### Verificar regras existentes
```routeros
/ip hotspot walled garden ip-list print where comment~"flash|portal|cloudflare"
```

---

## 3. Habilitar autenticação MAC no perfil do Hotspot

Confirme que o perfil `perfil-flash` tem `mac` nos métodos de login e `trial` desativado:

```routeros
/ip hotspot profile set [find name="perfil-flash"] login-by=http-chap,http-pap,mac mac-auth-password=<MESMA_SENHA_DO_ENV> trial-uptime=0s
```

> Substitua `<MESMA_SENHA_DO_ENV>` pelo valor que será usado em `FLASH_HOTSPOT_MAC_PASSWORD` no `.env` do agente.

### Verificar configuração atual
```routeros
/ip hotspot profile print where name="perfil-flash" proplist=name,login-by,mac-auth-password,trial-uptime
```

---

## 4. Validar isolamento da rede administrativa

Confirme que clientes na `bridge-clientes` não alcançam `ether2` (administração):

```routeros
/ip firewall filter print where chain=forward and src-address=10.88.50.0/24 and dst-address=10.88.10.0/24
```

Se não houver regra de bloqueio explícita, adicione:
```routeros
/ip firewall filter add chain=forward src-address=10.88.50.0/24 dst-address=10.88.10.0/24 action=drop comment="Bloqueia clientes -> administracao" place-before=0
```

---

## 5. Checklist pré-teste físico

- [ ] `login.html` instalado no diretório correto
- [ ] Walled Garden configurado apenas com IPs do Cloudflare
- [ ] Perfil `perfil-flash` com `mac` habilitado e senha definida
- [ ] Firewall isolando `bridge-clientes` de `ether2`
- [ ] Agente Python rodando na máquina administrativa (`python hotspot-agent.py`)
- [ ] Celular conectado à `bridge-clientes` via Grandstream
- [ ] Portal abre automaticamente ao conectar (captive portal)
- [ ] Navegação geral bloqueada antes do pagamento

---

## Referências

- Arquivo do portal: `hotspot/login.html`
- Template do agente: `hotspot-agent.env.example`
- Checkpoint: `FlashWiFi-Checkpoint-2026-11-09.md`
- Homologação: `Flashwifi_Homologacao.md`