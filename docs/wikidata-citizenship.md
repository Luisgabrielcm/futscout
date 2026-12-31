# Cidadania pessoal corroborada — Wikidata

Wikidata é uma fonte identificada, comunitária e não oficial. Declarações explícitas de cidadania (`P27`) podem complementar a bandeira primária quando a associação pessoal estiver corroborada pelo ID EA, ID interno, nascimento com precisão de dia e crosswalk pessoal previamente documentado. Nome isolado, país de nascimento (`P19`), representação esportiva (`P1532`) ou convocação não comprovam cidadania.

O artefato privado opcional `private/nationality-evidence/<sha256>.json` mantém o formato versionado e o binding por hash. Os registros Wikidata usam `sourceKind: WIKIDATA`, `status: CORROBORATED`, `context: PERSONAL`, URL da entidade, hash da resposta original, declaração P27, hash da seleção, evidência de identidade, query de identidade e mapeamento explícito QID/ISO. Nunca usar `OFFICIAL_CITIZENSHIP` ou `EA_SQUADS` para essa fonte.

A cidadania pessoal é apresentada nos dois contextos por meio do leitor compartilhado, sem modificar a nacionalidade esportiva nativa EA ou vínculos com seleções. O diretório completo de nacionalidades usa a mesma evidência antes de contar, filtrar, ordenar ou paginar. Apenas a nacionalidade adicional e a identificação da fonte chegam à apresentação; caches e evidências de identidade ficam no servidor. A bandeira adicional identifica “Fonte: Wikidata”/“Source: Wikidata” em seu título e nome acessível e continua direcionando ao diretório, nunca à convocação.

O gate exige duas cidadanias distintas, primária dentro do par, apenas uma adicional, países reconhecidos, unicidade de jogador/ID EA/entidade e identidade exata em cada leitura. A preparação confere os bytes originais, os crosswalks e os vínculos históricos das queries. Declarações depreciadas, temporariamente qualificadas, pares divergentes, datas conflitantes e mapeamentos ausentes permanecem em quarentena. Ausência do binding não cria nacionalidades; corrupção falha explicitamente.

A preparação local da seleção de 66 não ativa Production nem altera os 48 casos em quarentena. A incorporação do artefato em uma futura publicação exige os controles de admissão, integridade e promoção existentes. Remover o binding na próxima release restaura o comportamento anterior sem exclusão de dados ou migrations.

Os resumos e contagens do diretório incluem o hash das evidências validadas na chave da projeção persistente. Trocar o artefato invalida a projeção sem escrita de dados; remover o binding recupera a chave anterior. Isso impede que as novas bandeiras direcionem a contagens antigas após uma futura promoção.

Quando o cadastro canônico não possui nacionalidade primária, o leitor projeta os dois países explicitamente documentados no par P27 admitido. Os componentes e diretórios deduplicam a nacionalidade primária existente; não se escreve uma nacionalidade no banco nem se usa a convocação como substituto da evidência. As duas bandeiras provenientes do par identificam Wikidata quando não há bandeira nativa equivalente.
