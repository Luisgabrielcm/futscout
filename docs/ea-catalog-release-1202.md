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

O GitHub atual é público. A instalação do executor exige um repositório privado para o pacote com vínculos internos e checkpoints. O arquivo local `seed.tar.gz` já contém o leitor portável e os insumos. No destino aprovado, disponibilizar o pacote em um run autorizado com o nome `ea-catalog-seed`, configurar o ID em `FUTSCOUT_EA_WEEKLY_SEED_RUN`, o SHA-256 em `FUTSCOUT_EA_WEEKLY_SEED_SHA256` e habilitar `FUTSCOUT_EA_WEEKLY_ENABLED` depois da primeira execução manual de validação. O agendamento usa a branch padrão do destino privado. O run independente ainda precisa ser executado nesse destino. [Repositório FutScout](https://github.com/Luisgabrielcm/futscout)

O orçamento de rede é de quatro a cinco leituras do manifesto por mês e um download adicional por revisão. O 1202 tem aproximadamente 3,9 MB de origem. A seleção ocupa aproximadamente 20 MB sem compressão e o seed preparado mede aproximadamente 166 MB comprimido. O timeout do runner impõe um teto de 80 a 100 minutos mensais para as execuções programadas. Os minutos efetivos e o armazenamento faturável dependem da conta e do histórico retido no destino.
