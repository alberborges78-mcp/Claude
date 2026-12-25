# Retorno controlado da bancada FlashWiFi

Aplicável apenas à futura bancada autorizada. O objetivo é conter o tráfego de Evento e retornar a um conjunto compatível de firmware, scripts e bancos com o histórico preservado.

## Preservação antes do ensaio

1. Identificar fisicamente o RB, confirmar gestão por cabo e manter uma segunda via de acesso testada. Fotografar conexões. Registrar versões, endereços, proprietários, permissões, intervalos e estados de scripts, schedulers, perfis, VLAN, NAT e filtros.
2. Na janela autorizada, gerar backup binário criptografado com senha protegida no diálogo Files → Backup. Guardar fora do RB duas cópias verificadas por SHA-256. Manter export administrativo restrito. Scripts podem conter Bearer em texto mesmo em export com ocultação de campos sensíveis. Redigir uma cópia sanitizada para evidências.
3. Registrar versões de Workers e bindings, identidade de cada banco, esquema, triggers e snapshots consistentes dos dois bancos com escritores parados. Testar restauração em cópia separada e verificar contagens, vínculos, relógio, estados e ausência de acessos cruzados. Confirmar capacidade de retornar à versão anterior sem alterar secrets.
4. Preservar o material local de referência em backups/fiscalizacao-final-routeros-20261222 e backups/correcoes-estruturais-routeros-20261222. O primeiro contém o candidato recebido nesta fiscalização. O segundo antecede as mudanças estruturais. Nenhum dos dois substitui o backup físico.

## Contenção

1. Ao observar acesso indevido, extensão, concorrência, erro de parser, falta de recursos ou perda de gestão, anotar UTC e isolar a VLAN 80 no equipamento de laboratório a montante. Manter gestão e observação da guarda. Se houver risco de corte de conta protegida, parar o executor afetado imediatamente e manter a VLAN isolada.
2. Suspender novas admissões e efetuar drenagem de Evento. Se for seguro manter o candidato, deixar apenas o caminho de manutenção e a guarda até concluir os cortes. Registrar contas, sessões, diário, quarentenas, estado D1, reservas e último ACK. Preservar logs sem tokens, comentários brutos ou credenciais.
3. Confirmar ausência de sessões físicas e de grants abertos, inclusive pending, granting, active e revoking, além de vínculos ou códigos ainda em trânsito. Em caso de busy incerto ou divergência, manter isolamento e confrontar os dois bancos com os registros do serviço. Não zerar busy nem encerrar operações por decurso de prazo.

## Retorno do par compatível

1. Desativar scheduler do candidato, aguardar saída dos jobs e verificar duas vezes, com 5 s de intervalo. Manter a guarda até comprovar ausência de contas de Evento utilizáveis e desativá-la antes de retomar o legado. Preservar a configuração posterior ao incidente para análise.
2. Restaurar perfis, regras e schedulers conforme inventário prévio, mantendo entradas do diário e quarentenas intactas. Se só for possível restauração binária, usar ambiente separado e reconciliar os registros posteriores ao snapshot antes de ligar o serviço. Um backup anterior pode reintroduzir permissões vencidas.
3. Com os escritores de HML parados, conferir no sqlite_schema a presença de event_cloud_grant_permits, event_cloud_clear_permit e a versão 002 de event_cloud_close_admissions. Verificar ausência de permissões pendentes. Havendo divergência, parar. Para retorno lógico ao contrato anterior, usar event-preview/nuvem/rollback-routeros-002.sql somente em cópia autorizada e com aplicação atômica dos comandos completos. O arquivo recompõe o trigger anterior e conserva a tabela auxiliar e os dados. Conferir PRAGMA foreign_key_check vazio e contagens anteriores e posteriores.
4. A migração 002 integral exige esquema anterior sem a tabela auxiliar. Após o retorno lógico, uma nova rodada requer cópia pré-002 separada ou reaplicação revisada apenas dos triggers, depois de confirmar esquema e estado. Nunca repetir o SQL integral sobre instalação parcial. Um restore isolado do D1 pode ressuscitar decisões antigas. Manter a VLAN bloqueada até reconciliar todas as identidades e tombstones.
5. Retomar o Worker compatível e apenas um executor de Evento. Testar primeiro uma identidade sintética vencida e outra revogada. Ambas devem continuar bloqueadas. Conferir Pago, Manual e Telemetria com os mesmos estímulos da linha de base. Só reabrir a rede de ensaio com aprovação do responsável, tempos registrados e evidências de ausência de concessões órfãs.

## Retorno apenas dos arquivos locais

Comparar os quatro arquivos editados com o backup da fiscalização antes de restaurá-los individualmente. Arquivar as versões atuais em pasta própria para preservar trabalho posterior. Os três RSC sanitizados e o SQL de retorno são artefatos auxiliares sem efeito automático. O retorno local dispensa ações no RB e nos serviços remotos.
