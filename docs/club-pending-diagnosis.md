# Cobertura pendente de Classificação e Calendário

Estado informado em 16/12/2026: 487/2.161 clubes com liga publicada e 128
com competições adicionais. Os outros 1.674 foram classificados inicialmente
como 1.555 sem ID da API-Football, 30 sem identidade de liga verificada, dois
com conflito de ID e 87 sem publicação autenticada da edição vigente. Essas
contagens são do relatório de publicação, não de uma leitura deste ambiente.

## Diagnóstico dos 87

No ambiente que já possui `DATABASE_URL`, crie um arquivo **privado** com um
array JSON de até 100 IDs internos de clube obtidos do relatório individual.
Execute:

```sh
node --import tsx scripts/diagnosePendingClubCoverage.ts --ids-file /caminho/privado/ids.json > /caminho/privado/diagnosis.json
```

O script usa transações READ ONLY por clube, a associação Real da edição e o
mesmo leitor de snapshots da aplicação. Ele distingue ausência de equipe,
liga ou publicação, clube fora do manifesto, snapshot vencido, edição fora
do período e recusa do leitor que exige revisão individual. Não consulta
API-Football e não altera apontadores, tabelas ou variáveis. Um erro de
integridade ou conexão encerra a rodada; não transforma falha operacional em
"sem dados". A saída é privada, pois contém IDs e estado por clube.

## Frescor

`competitionFresh` permite no máximo 48 horas após `fetchedAt`. Como a
sincronização automática continua desligada, mesmo um snapshot publicado
pode ficar indisponível após esse prazo. Não remover esse controle só para
aumentar a contagem. É necessário validar uma atualização incremental com
diário persistente, limites de API, reconciliação, idempotência, leitura
independente e rollback antes de ativar o job. O relatório público deve
separar cobertura publicada histórica de cobertura **legível agora**.

Após os 87, revisar os 30 vínculos de liga e os dois conflitos por IDs e
temporada. Os 1.555 sem ID exigem descoberta conservadora e classificação de
clubes reais sem cobertura, históricos, reservas ou entidades do Game;
sem correspondência verificável não há classificação real a publicar.
