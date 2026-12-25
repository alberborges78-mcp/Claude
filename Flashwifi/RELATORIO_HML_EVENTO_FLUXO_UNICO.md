# FlashWiFi · Acesso pré-login do Modo Evento em homologação

## Janela de pré-login da VLAN 80 · 15/12/2026

- A consulta autenticada executada no PowerShell do operador retornou `hotspot-bancada`, `perfil-bancada` e zero sessões ativas. Nesta rodada, o mesmo cliente HTTPS validou o certificado em `10.88.10.1` e recebeu HTTP 401 numa leitura sem credencial. A credencial digitada no terminal anterior ficou naquele processo. O perfil detalhado, a pasta instalada, as 12 regras e o registro DNS estático ainda exigem inventário autenticado atualizado.
- O DNS do MikroTik respondeu `10.88.10.199`, TTL de 60 segundos, para `bancada-flashwifi.sevenservicos-ap.com.br`. A consulta direta ao resolvedor público retornou NXDOMAIN. O alvo da correção é o registro interno de bancada, que deve passar a `10.88.80.1` depois de confirmar o tipo, o valor e o escopo do registro na configuração.
- A entrada `flashwifi-api-homologacao` devolveu 404 ao preflight de `/fluxo-evento/atual`. No Worker de eventos HML, o mesmo preflight retornou 204 com CORS para o portal da bancada. A versão de eventos `11efd01f-e6fb-45f9-bb8c-a611c403502f` estava com `EVENT_SINGLE_ENABLE=false`, `EVENT_SINGLE_ENABLE_ZAPZAP=false` e `EVENT_OPEN_ENABLE_ZAPZAP=false`. O D1 HML tinha zero eventos vigentes, zero vínculos vigentes e zero sessões abertas.
- A versão candidata `601a32c0-6f2b-4fb8-b7e1-5a8e28c751a4` foi carregada somente em `flashwifi-api-homologacao`. A comparação confirmou a manutenção dos bindings da versão anterior, inclusive o D1, e a adição de `EVENTS_GUEST` apontando ao Worker de eventos HML. A versão de reversão da entrada é `25692ba0-bc36-4016-a5b7-80d3d7b2d6d5`. A regressão de entrada, convidados, fila e cliente HTTPS passou em 65 testes.
- A candidata foi promovida a 100% na entrada HML. O smoke test confirmou preflight `204` com CORS correto, origem alheia recusada com `404`, `POST /fluxo-evento/atual` com `200` e `status=paid` e raiz da entrada com `200`. A reversão automática da promoção estava condicionada a falha nessas verificações e ficou sem disparo. Para reverter a entrada manualmente, usar `wrangler rollback 25692ba0-bc36-4016-a5b7-80d3d7b2d6d5 -c wrangler.preview.toml`. O Worker de eventos e os controles de WhatsApp permaneceram na versão verificada. [Reversão no Cloudflare Workers](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
- Da rede de gestão, a tentativa HTTPS direta a `10.88.80.1` com o nome do portal apresentou o certificado de gestão, cujo SAN é apenas `10.88.10.1`. Essa observação não confirma qual certificado o Hotspot apresenta a um cliente da VLAN 80. Validar o certificado associado ao perfil, o SAN do portal e a cadeia antes de usar o novo DNS.

### Reversão do roteador antes da ativação

O mesmo cliente HTTPS do MikroTik agora pode coletar o inventário pelo PowerShell. O comando pede a credencial localmente com entrada oculta, transfere-a ao Node por stdin e faz apenas GETs sobre TLS validado. O JSON inclui perfil, certificado associado, nomes dos arquivos do portal, sessões, DNS e ordem das regras relevantes no forward. O fluxo passou com respostas simuladas. As rotas de inventário permanecem separadas das usadas pelo executor do Hotspot. [Script de inventário](event-preview/nuvem/CONSULTAR_INVENTARIO_PRELOGIN_VLAN80.ps1) · [REST API do RouterOS](https://manual.mikrotik.com/docs/developer-guides/rest-api/)

```powershell
& 'C:\Users\Alecrim\Claude\Flashwifi\event-preview\nuvem\CONSULTAR_INVENTARIO_PRELOGIN_VLAN80.ps1'
```

Numa sessão administrativa já autenticada do RouterOS, o bloco a seguir permite a mesma conferência inicial diretamente no terminal. O forward completo preserva a ordem para localizar as regras genéricas que também se aplicam à VLAN 80.

```routeros
/ip/hotspot/print detail where name="hotspot-bancada"
{
    :local hotspot [/ip/hotspot/find where name="hotspot-bancada"];
    :if ([:len $hotspot] != 1) do={ :error "Hotspot nao identificado"; };
    :local profileName [/ip/hotspot/get $hotspot profile];
    /ip/hotspot/profile/print proplist=name,dns-name,hotspot-address,html-directory,html-directory-override,login-by,ssl-certificate where name=$profileName;
    :local certificateName [/ip/hotspot/profile/get [find where name=$profileName] ssl-certificate];
    /certificate/print proplist=name,common-name,subject-alt-name,invalid-before,invalid-after where name=$certificateName;
};
/file/print proplist=name,type,size where name~"^flash/hotspot-bancada"
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/ip/dns/static/print detail where name="bancada-flashwifi.sevenservicos-ap.com.br"
/ip/hotspot/walled-garden/ip/print detail where comment~"^FlashWiFi HML vinculo "
/ip/firewall/mangle/print detail where comment~"^FlashWiFi HML vinculo "
/ip/firewall/filter/print detail where chain=forward
/ipv6/firewall/filter/print detail where chain=forward
```

O arquivo candidato define 1 regra de Walled Garden, 1 de mangle e 10 de filtro. Conferir comentários exatos, ordem efetiva, escopo da VLAN 80 e estados antes de aproveitar essas entradas. As duas permissões `evento ida` e `evento retorno` são de navegação após autenticação e ficam desativadas nesta prova. Conferir os arquivos da pasta apontada pelo perfil e o HTTPS do nome do portal em `10.88.80.1` antes da janela física.

O [script de preparação da reversão](event-preview/nuvem/armar-reversao-prelogin-vlan80.rsc) exige as 12 entradas desativadas e o A interno em `10.88.10.199`. Ele arma uma tarefa recorrente de um minuto, com prazo de 15 minutos, no próprio RouterOS. A reversão fecha primeiro o Walled Garden de HML, desativa as regras de mangle e filtro usadas na prova e restaura somente o endereço do A, preservando o TTL e os demais atributos. Conferir `next-run` e o primeiro incremento de `run-count` antes de trocar o DNS ou ativar as permissões. Para encerrar a janela imediatamente, executar `/system/script/run fw80-prelogin-reverter` e conferir as regras e o DNS novamente após o TTL. A sintaxe do arquivo, a instalação do agendamento e a reversão efetiva ainda precisam ser verificadas no roteador. [Scheduler do RouterOS](https://manual.mikrotik.com/docs/system-information-and-utilities/scheduler/) · [Verificação de sintaxe do import](https://manual.mikrotik.com/docs/cli-reference/import/)

**Teste físico após a ativação confirmada.** Com o PC Arte e os dados móveis desligados, conecte o iPhone 1173 e o Android 5151 à `FlashWiFi-Bancada`, abra o portal HTTPS e, sem solicitar código, abra `https://flashwifi-api-homologacao.alberborges78.workers.dev/fluxo-evento/atual` e `https://example.org/` em cada aparelho. Registre se a API mostrou `{"error":"method"}` (HTTP 405 para GET) e se o segundo endereço permaneceu bloqueado. O 405 mede o alcance da API pelo aparelho. O preflight e o POST foram medidos separadamente pela rede de gestão.

**Resultado físico e reversão da VLAN 80.** Pendentes. O A interno observado continua em `10.88.10.199`. A janela ainda não foi aberta.

O candidato local usa o endereço do Hotspot pago de homologação para chegar à API do Modo Evento. O convidado permanece na página HTTPS local de `hotspot-bancada`. O navegador envia `/fluxo-evento/*` para `flashwifi-api-homologacao.alberborges78.workers.dev`, e um vínculo entre os Workers encaminha o pedido para o serviço de eventos. O executor continua usando sua API própria pela saída do roteador. Nesta rodada, as consultas ao MikroTik foram somente de leitura. O candidato ainda precisa ser aplicado e o encaminhamento da VLAN 80 continua condicionado à validação abaixo.

## Comparação e alteração mínima

| | Pago em operação | Candidato para `FlashWiFi-Bancada` |
| --- | --- | --- |
| Entrada | O `login.html` instalado em `hotspot-flash` aponta para `wifi.sevenservicos-ap.com.br`. A cópia local da entrada paga de HML aponta para `flashwifi-api-homologacao.alberborges78.workers.dev` e leva o MAC no fragmento. | A página local conserva o retorno pago de HML e usa o mesmo endereço para chamar a API do evento em segundo plano. |
| Pré-login | Na `bridge-clientes`, o Walled Garden IP autoriza o destino pago em TCP/443. A entrada HML observada no encadeamento dinâmico estava limitada ao cliente `10.88.50.240`. O portal instalado de produção tem autorização própria. A leitura não atribuiu o acesso pago a uma regra `tls-host`. | Uma exceção TCP/443 por nome, desativada no arquivo, restrita a `hotspot-bancada` e `10.88.80.0/24`. O candidato anterior declarava duas exceções e duas marcas SNI para endereços de Workers distintos. A revisão concentra isso no host pago de HML. |
| Encaminhamento | A configuração paga opera em `bridge-clientes`. As faixas `/16` de Cloudflare aparecem como sugestão no guia histórico. | A VLAN 80 tem bloqueios explícitos nos dois sentidos. O destino passa pelo Walled Garden e ainda precisa da marca `fw80-evento-api` em `forward`. As permissões de piloto lidas no roteador estavam vinculadas a `.99`, `.96` e `.94`, com listas vazias e três contadores SNI em zero. O candidato usa o escopo da VLAN e o host exato. |

O Worker de entrada só encaminha o preflight e os POSTs públicos do evento no endereço de HML. O CORS e a verificação da sessão continuam no Worker de eventos. A conta provisória continua com até 90 segundos de prazo e 25 segundos de uso. O executor termina essa sessão antes de confirmar o vínculo. O WhatsApp simulado usa a fila existente, e a conexão ganha navegação geral só com sessão autenticada e endereço no perfil final. Pix, o acesso manual e a configuração de banda do Grandstream ficam como referências para a regressão física. [Entrada paga local](hotspot/login.html) · [Instalador de HML](mikrotik-setup.py) · [Rota no Worker](worker.js) · [Configuração de HML](wrangler.preview.toml) · [Gerador do Hotspot](event-preview/nuvem/gerar-hotspot-fluxo-unico.mjs) · [Firewall candidato](event-preview/nuvem/firewall-fluxo-unico.rsc)

## Evidência e ponto de parada

- A regressão local passou com **114 testes**. Em `workerd`, dois Workers ligados pelo vínculo de serviço, com D1 descartável, validaram CORS, confirmação do vínculo, WhatsApp interceptado e concessão pela fila. Em Chromium móvel emulado, a tela gerada usou o endereço pago de HML e permaneceu em `/login` durante o código. Esses testes não exercitaram o firewall nem o navegador cativo do celular. [Regressão](.wrangler/fluxo-unico-prelogin-regressao.log) · [Teste dos Workers](.wrangler/fluxo-unico-prelogin-workerd.cjs) · [Teste da tela](.wrangler/fluxo-unico-browser.py)
- O DNS publicou os mesmos IPv4 (`104.21.72.140` e `172.67.151.40`) para os dois Workers HML. Os registros HTTPS dos dois nomes de HML e do portal pago instalado anunciaram ECH e HTTP/3. A exceção por IP, sozinha, admite a borda compartilhada. A seleção por `tls-host` exige o nome do portal visível no ClientHello TCP e pode falhar se ele estiver dividido entre segmentos. [Walled Garden e encaminhamento RouterOS](https://manual.mikrotik.com/docs/authentication-authorization-accounting/hotspot-captive-portal/) · [Matcher `tls-host`](https://help.mikrotik.com/docs/spaces/ROS/pages/250708064/Common%20Firewall%20Matchers%20and%20Actions) · [ECH na Cloudflare](https://developers.cloudflare.com/ssl/edge-certificates/ech/)
- **Ponto de parada na VLAN 80.** Se o TCP 443 chegar ao roteador, mas `mangle/forward`, regra `FlashWiFi HML vinculo SNI`, ficar sem acerto, a conexão não obtém `fw80-evento-api`. O ClientHello cai em `filter/forward`, regra `FlashWiFi HML vinculo borda sem SNI ida`, antes de alcançar a API. Na autenticação provisória, a guarda `bloquear ida` barra o tráfego que não caiu na exceção marcada. HTTP/3 em UDP/443 fica fora da exceção TCP. Esses são pontos do candidato local, não contadores medidos nele. Os contadores zero das regras antigas não identificam, isoladamente, ECH no iPhone ou no Android. **A prova física para nesse ponto se o nome não puder ser verificado.** Não houve novo piloto.

## Roteiro físico único

1. Em janela autorizada, usar a versão de HML com o vínculo de serviço e a página gerada, mantendo WhatsApp real desligado. Conferir DNS local para `10.88.80.1`, certificado e ordem das regras preparadas. Desligar PC Arte e dados móveis. No iPhone 1173 e Android 5151, conectar à `FlashWiFi-Bancada` e abrir a página do Hotspot sem iniciar o piloto de OTP.
2. Exigir `/fluxo-evento/atual` e `/session` no host pago a partir dos dois aparelhos. Conferir a marca SNI, UDP/443 e os descartes, e verificar que um destino comum, outro nome nos mesmos IPv4 e a rede de gestão ficam inacessíveis. Se a marca não aparecer ou a API não responder, registrar a etapa exata (DNS, TCP, ClientHello/`tls-host` ou HTTP) e parar antes do piloto.
3. Só com o acesso pré-login comprovado nos dois aparelhos, verificar o bloqueio geral durante o vínculo e a habilitação de **Solicitar código** após confirmação do roteador. Validar os códigos simulados na mesma tela e conferir concessão, banda no Grandstream e revogação ao encerrar. Conferir o retorno pago, Pix e acesso manual pelas referências existentes.
