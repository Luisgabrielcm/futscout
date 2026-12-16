# Classificação e calendário para o catálogo inteiro — inventário inicial

Estado em 16/12/2026: LaLiga 2026/27 foi publicada para 20 clubes, com 380
partidas da liga, outras 110 partidas de cinco competições e 20 linhas de
classificação. Isso não cobre todas as ligas e clubes do catálogo.

`scripts/auditClubCoverageInventory.ts` é somente leitura. No ambiente que já
tem `DATABASE_URL` configurada, executar:

```sh
node --import tsx scripts/auditClubCoverageInventory.ts > club-coverage.private.json
```

O JSON contém uma linha por clube público e resumos por liga: identidade da
equipe na API-Football, identidade de liga VERIFIED no registry e apontadores
de publicação que mencionam o clube. `primaryPointerCandidate` e
`extraPointerSeasons` **não** comprovam que a página pública autenticou o
snapshot. O leitor exige também temporada vigente, frescor, hashes e vínculo
com o clube. Não publicar uma contagem de cobertura final a partir deste
inventário sem validar a leitura de cada liga e clube.

O inventário conserva a liga do catálogo como agrupamento e usa, quando
aplicável, a associação Real da temporada para procurar o apontador. Isso
inclui participantes da LaLiga cuja liga no catálogo global é diferente,
sem reatribuir seus vínculos globais.

O inventário não chama API-Football nem muda banco. Guardar sua saída fora do
repositório, pois ela identifica individualmente o catálogo. Se faltar o
schema novo em outro ambiente, resolver primeiro a identidade do banco; não
confundir uma exceção de tabela ausente com ausência de calendário.

## Próximas etapas por liga

1. Conferir a edição vigente, país, participantes e IDs da API-Football.
   Vínculo de marca VERIFIED é candidato, não autorização para publicar a
   temporada. Separar ligas com grupos, playoffs e ano civil.
2. Auditar `/standings` e `/fixtures` completos, incluindo paginação, status,
   número de jogos, calendário futuro e o formato específico da competição.
   Não deduzir tabela para uma copa eliminatória nem inventar partida ainda
   não sorteada.
3. Publicar snapshots imutáveis por liga e clube com writer, recibos,
   idempotência, leitura independente, rollback e Preview. Não consultar a
   API na renderização. Medir cobertura real após cada lote e preservar a
   LaLiga publicada.
4. Exibir indisponibilidade explícita quando a fonte não oferecer tabela
   confiável ou quando o clube não disputar uma liga na edição. O objetivo é
   cobertura auditável dos clubes, sem uma posição fictícia.

Nenhuma sincronização automática é ativada por este inventário.
