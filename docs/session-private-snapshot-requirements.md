# Requisitos da homologação privada

## Código e isolamento

O candidato reconcilia b1e09a271309be4bd58d2b75fa1de60d2c89af72 com o código exato fd86323c56e62c812a7873cf0608a84ca992b3b8, disponível no Git local. Aplicar somente em PostgreSQL independente. Conferir host, porta, database, OID, system_identifier e diretório físico do cluster antes da preparação. Runtime com usuário SELECT separado do usuário preparador. Nenhuma conexão de Production é necessária.

Usar o schema Prisma do HEAD candidato e as views/índices adicionais usados pelos leitores. O dump de novembro não é schema equivalente. Não inferir revisões, identidades ou proveniência a partir das células projetadas do snapshot econômico de dezembro.

## Conjunto relacional necessário

- Player, Club, League, PlayerAttributes e PlayerGoalkeeperAttributes com IDs internos originais, externalId EA, nascimento, visibilidade, relações de clube/liga e slugs. Incluir registros de suporte necessários às chaves estrangeiras.
- PlayStyle e PlayerPlayStyle com IDs e níveis observados. Preservar estado de disponibilidade e os bindings externos, sem transformar ausência em confirmação.
- EaRosterReference -> PlayerClubContextRevision -> PlayerClubContextSelection. Preservar payload, contentHash, rosterReferenceId, metadata, revisionId, version e decisionReference. O jogador selecionado deve manter o vínculo EA e a visibilidade original.
- PlayerEconomicState -> PlayerEconomicObservation -> PlayerEconomicCurrent. Preservar provider, providerPlayerId, field, context, presence, status, confidence, matchState, currency, period, amount, metadata, contentHash, snapshotVersion, policyVersion e os IDs selecionados.
- Estados nativos FC27 precisam manter provider FC27_CAREER, context EA_CAREER e snapshotVersion economico-a-v1. Incluir as evidências de nascimento/identidade e os pins de contexto exigidos por readFC27EconomicBatch e ownerEconomicCompletion, além dos hashes e fontes nativas das cláusulas.
- AdminEconomicRevision/AdminEconomicHead e ResearchEconomicRevision/ResearchEconomicHead com suas revisões e seleções, para reproduzir precedência campo a campo.
- PlayerFutscoutPotentialEstimate/PlayerFutscoutPotentialCurrent, estados/observações econômicas de mercado e decisões de revisão exigidas pelos leitores. Preservar seleção corrente e versões de política.
- Estatísticas, histórico, vínculos reais aprovados e snapshots Game utilizados pelos perfis representativos precisam conservar suas referências, hashes, versão e datas. Não preencher tabelas vazias com evidências inventadas.

A lista deve ser fechada por dependências do schema e pelas consultas dos leitores do HEAD final. Restaurar um subconjunto exige manter todas as relações necessárias e documentar exclusões. Para medir projeção econômica, manter o volume e a composição representativos e contar candidatas reais em cada filtro.

## Artefatos e bindings

Os 21 arquivos locais de market-96/private-source-recovery.private.json foram encontrados e seus SHA-256 conferem. O pacote inclui FC IQ roles1199, PlayStyles state1199, escopo joint-reader, raízes de transição e manifests/lotes official1199. Não publicar seu conteúdo.

FC IQ exige flags FUTSCOUT_FCIQ_ENABLED e FUTSCOUT_FCIQ_EVIDENCE_CONTEXT_CONFIRMED, caminho absoluto FUTSCOUT_FCIQ_FILE quando sobrescrito e FUTSCOUT_FCIQ_SHA256 correspondente. PlayStyles exige FUTSCOUT_PLAYSTYLE_STATE_ENABLED e FUTSCOUT_PLAYSTYLE_STATE_SHA256. Manter os caminhos e hashes do manifesto aprovado.

Para contextos, preservar escopos, raízes e pins aprovados de clubContextReadGate/jointTransferContexts. Conferir hashes canônicos dos payloads, raiz do índice, versão e conjunto de IDs, inclusive o manifest público no código. Os manifests de importação não substituem as seleções relacionais no banco.

Para economia, preservar FUTSCOUT_FC27_ECONOMICS_ENABLED e o gate FC27_RELEASE_BINDING, identidade EA/nascimento, edição e política de salário. Outros leitores ativados devem usar o mesmo pacote aprovado e seus registros relacionais. Copiar somente nomes de flags e bindings necessários para o ambiente isolado, nunca credenciais de Production.

## Recursos ainda ausentes e verificações bloqueadas

Não foi localizado snapshot relacional recente e compatível nem banco independente preparado com essas cadeias. O dump local de 10/11/2026 antecede os contextos e estados nativos posteriores. As 38.516 linhas projetadas do snapshot de dezembro não restauram essas relações.

Isso impede comprovar correspondência código/banco/artefatos, jornadas com dados privados representativos e medições HTTP/SQL/JavaScript equivalentes ao runtime aprovado. O ensaio sintético permanece complementar. Seguir docs/session-app-rehearsal.md com sete amostras quentes, reinício Next distinguido de cache PostgreSQL, contagem de candidatas e pg_stat_statements do usuário runtime. Não converter sequência em teste de carga.

Nenhuma consulta, exportação ou escrita no banco de Production foi realizada nesta conferência.

## Contratos adicionais extraídos dos leitores reconciliados

Views obrigatórias: AdminEconomicPublic (definição 20261106000000_manual_economic_admin) e ResearchEconomicPublic (20261124003000_research_economic_optional_club). Usar as definições do HEAD, sem executar os scripts administrativos de implantação. Quando os respectivos leitores estiverem habilitados, incluir PlayerWagePublication e WageReferenceObservation, além das tabelas-base acima, pois mesmo a inspeção genérica verifica sua existência.

Os estados FC27 devem ter providerPlayerId EA_<externalId> e metadata.source FC27_ECONOMICO_A, sourceVersion igual a FC27_SAVE_SHA, evidenceRef igual ao artifactHash aprovado e fc27PolicyVersion igual a FC27_SALARY_POLICY_VERSION. Preservar fc27IdentityClass, fc27BirthDate, fc27SourceBirthDate, fc27BirthExceptionRef e fc27RealIdentityRef. As políticas FC27_RELEASE_BINDING, FC27_PRIORITY_POLICY, FC27_BIRTH_REFERENCE_POLICY e FC27_EA_IDENTITY_POLICY do HEAD determinam as exceções autorizadas, sem promover identidade.

Contextos joint exigem JOINT_TRANSFER_READ_ENABLED, JOINT_TRANSFER_READ_MANIFEST_SOURCE, JOINT_TRANSFER_READ_MANIFEST_SHA256, JOINT_TRANSFER_READ_EA_IDS e, conforme o modo, JOINT_TRANSFER_READ_SELECTION_VERSION. Projeções pareadas exigem JOINT_REAL_GAME_PROJECTION_READ_ENABLED e JOINT_REAL_GAME_POLICY_SHA256. Transições exigem seus roots/arquivos e SHA-256 aprovados em JOINT_TRANSFER_READ_TRANSITION_*.

O modo local isolado deve satisfazer o ramo de homologação dos gates (VERCEL_ENV=preview e CLUB_CONTEXTS_PREVIEW_READ_ONLY=1 quando aplicável), sem usar essas flags para contornar hashes ou seleção. Um banco isolado com dados incompatíveis continua inválido. O leitor genérico exige GENERIC_ECONOMICS_READ_ENABLED e somente uma representação aprovada da release, BROTLI ou GZIP, com o SHA-256 correspondente. Os valores dessas variáveis são privados e não pertencem ao relatório público.

As restrições compostas de PlayerClubContextSelection vinculam eaPlayerId e revisionId. As observações/correntes econômicas devem apontar para estados do mesmo playerId, com políticas e hashes originais. A integridade das chaves estrangeiras, das seleções e dos pins precisa ser verificada no ambiente independente antes de iniciar o servidor.
