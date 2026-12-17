# Preparação do catálogo oficial 1202

O artefato de seleção associa versão, snapshot, hash do elenco, ID EA, ID interno e nascimento. O leitor usa o mesmo artefato para perfis, catálogo, filtros, favoritos, comparações e elencos de clubes. O contrato de publicação existente continua responsável por criar e promover cadastros. A disponibilidade pertence ao contexto Game. Os perfis históricos usam o último elenco conhecido.

## Resultado do replay

| Evento | Fonte | Staging | Retido |
| --- | ---: | ---: | ---: |
| Entradas | 255 | 254 | 1 |
| Saídas | 152 | 151 | 1 |
| Atualizações | 7.233 | 7.231 | 2 |

O estado local tem 19.920 registros ativos e 151 históricos. O artefato ligado a IDs internos existentes contém 19.511 ativos e 97 históricos. A visibilidade pública de cada registro continua condicionada ao banco. Os totais do ensaio não são uma nova contagem de Production.

Dos 225 IDs originalmente revisados, 210 foram reconciliados por coincidência exata de ID e datas com exceções já aprovadas ou pela convergência do nome, clube e ID no cache oficial. Restam 15 da revisão original e Mac Munro, cuja remoção dependia de uma identidade retida no baseline. O arquivo `identity-review.private.json` contém as datas e as referências de cada decisão. Mudanças de nascimento entre versões continuam retidas quando a ligação exata não foi comprovada.

Os 212 candidatos sem ID interno têm nascimento, overall, potencial, posições e atributos nativos no pacote. Para 141, há clube e camisa no elenco. Os códigos de FC IQ e Body Type são conservados e o AcceleRATE é identificado como cálculo FutScout. Mudanças de flags de PlayStyles sem leitura validada permanecem desconhecidas. Dois candidatos coincidem com o cache oficial. O ensaio dos escritores usou esses dois registros. As duas URLs de retrato devolveram HTTP 403 e nenhum novo retrato foi validado.

A fila reconstituída contabiliza 8.713 tarefas, incluindo as 92 decorrentes das reconciliações. O recibo por tarefa distingue preparação nativa, identificação confirmada e bloqueios por ausência de evidência. O salário bruto do elenco e os dados econômicos sem unidade ou fonte compatível permanecem pendentes. Identificações incompletas da Vida Real e imagens ausentes também continuam na fila.

## Ensaio e ativação

Os arquivos privados ficam no diretório `audit/output/fc27-catalog-release-1202` do workspace principal. Os recibos registram o hash do artefato, a simulação de promoção e rollback para dois cadastros, a falha injetada antes do commit e a seleção concorrente com um único vencedor no PostgreSQL descartável. As consultas do ensaio usam o elenco completo e registros locais de teste. A latência em Production precisa de medição após aprovação.

1. Conferir o SHA atual de Production e preservar o deployment e a seleção anteriores. Revalidar o vínculo dos IDs internos, nascimento, clubes públicos e a versão do snapshot contra o destino. Usar `identity-review.private.json` para excluir os casos retidos da promoção.
2. Empacotar `catalog.json` em `private/ea-catalog/catalog-1202.json` no candidato de deploy. Definir `FUTSCOUT_EA_CATALOG_FILE` com esse caminho e `FUTSCOUT_EA_CATALOG_SHA256` com o hash do recibo. O build inclui arquivos desse diretório no rastreamento do Next. Fazer o ensaio PT/EN com essa configuração antes de promover o deployment.
3. Aprovar separadamente os manifestos de novos cadastros que tenham identidade, elegibilidade e vínculo de clube demonstrados. Usar `stageEaMaleBatch` e `publishEaMaleBatch` no destino atestado e guardar os IDs e recibos. Os IDs `draft-*` do ensaio ficam fora da seleção pública. Gerar a seleção com os IDs internos confirmados após o staging.
4. Para reverter, restaurar o deployment e o SHA do artefato anterior. Reverter somente os novos cadastros da publicação com `rollbackEaMaleEntry`, preservando registros, URLs, observações e histórico. Conciliar commits indeterminados com os recibos antes de retomar.

## Executor semanal

O workflow `.github/workflows/ea-weekly-catalog.yml` prepara a verificação para quarta-feira às 09h em `America/Cuiaba`. Com a mesma revisão, faz a leitura do manifesto e finaliza. Com mudança, usa a última revisão confirmada para detectar alterações e gera um novo candidato privado. O limite de fornecedor é zero. [Comportamento do agendamento do GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

O repositório privado de execução contém o verificador e o ensaio manual. O ensaio adquire os dois elencos no CDN oficial, verifica suas revisões e hashes e usa os descritores publicados pelo leitor. O banco roda no loopback do runner e o log expõe apenas totais e hashes. Os elencos, os caches e o pacote local `seed.tar.gz` permanecem fora do GitHub. O ensaio usa identificadores descartáveis e um lote de controle. A correspondência com perfis reais de Production é verificada em preflight separado, somente de leitura. O agendamento permanece pausado.

O ensaio manual lê um manifesto e dois pacotes. O teto de execução é de 12 minutos. As URLs ficam em secrets do executor e nenhum pacote ou relatório nominal é enviado como artefato. A rotina semanal de escrita exige uma validação separada do destino, das entradas e da promoção antes da ativação.
