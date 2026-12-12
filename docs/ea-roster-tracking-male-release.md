# FC27 — release de acompanhamento masculino para aprovação

Escopo: futebol masculino nesta fase. Fontes e snapshots femininos são preservados e adiados. Não há exclusões, cadastros, migrations, importações econômicas ou deployment em Production nesta operação.

## População e fontes

Baseline: Squads oficial PC64 **1199**, melhor versão oficial completa comprovada localmente, sem afirmar atualidade no servidor. Data de publicação desconhecida; não é inferida do nome. O Squads local de hash `406dd9300f489f51a764bc36ace8223e69bf8cbc3f3bb855a213c6d1253b4e55` foi processado uma vez, com exports/checkpoint reutilizados nas etapas seguintes. A comparação inclui os 152 campos por ID EA e as relações de clubes/ligas. Versão e data próprias continuam null: não pode ser promovido como atualização mais nova.

| População | Quantidade | Tratamento |
|---|---:|---|
| Masculinos no elenco 1199 | 19.826 | Universo masculino bruto |
| Masculinos com identidade pessoal corroborada | 19.806 | Denominador prioritário comprovado |
| Corroborados já cadastrados | 18.052 | Preservados; cobertura de cadastro 91,14% |
| Corroborados ainda não cadastrados | 1.754 | Manifesto de inclusão, sem execução |
| Masculinos sem prova pessoal suficiente | 20 | Retidos individualmente |
| Femininos no elenco | 2.328 | Arquivados/adiados, fora da prioridade |

Corroboração: ID EA e dados pessoais compatíveis entre elenco oficial, banco estático, catálogo existente, Ratings oficial em cache ou carreira existente. Não se exige vínculo API-Football. O dicionário **dcplayernames já exportado no elenco oficial** completa nomes que não estavam no dicionário estático antigo; não se inventam rótulos. Retidos não são classificados automaticamente como fictícios ou gerados.

Não foram encontrados no baseline os seis fictícios anteriormente classificados; nenhum status de jogador gerado é inferido por faixa numérica de ID. Os 5.032 cadastros com ID EA fora deste snapshot são preservados: isso não comprova ausência em toda atualização FC27 nem aposentadoria. Continuam preservados os 183 aposentados confirmados, sete deles presentes nesse elenco, com sua política de salário Real zero. Ativos fora do elenco e clubes não licenciados não bloqueiam esta release.

## Cobertura por campo e inclusões

Dados privados em `audit/output/ea-male-roster-final-20261204/`:

- `summary.private.json`: cobertura dos 152 campos, denominador corroborado, comparação do Squads e limitações.
- `male-inclusion.private.json`: 1.754 candidatos com identidade, evidência, nascimento, nacionalidade EA, nome, vínculos de clube/liga, campos Game brutos e referências econômicas disponíveis. publicationAllowed=false.
- `male-retained.private.json`: os 20 casos retidos e motivo individual.
- `male-priority.private.json`: coorte masculina completa, com categorias distintas.
- `women-deferred.private.json`: 2.328 femininas preservadas.
- `pending-equivalence-receipt.private.json`: conclusão técnica da conferência, sem promoção cronológica.

Entre os 19.806 corroborados: nome para todos; 19.593 referências econômicas do Economico A com EUR/WEEK USER_CONFIRMED; vencimento anual disponível para todos; 96 cláusulas positivas disponíveis; zeros continuam UNKNOWN. Os 213 restantes não estão no Economico A: não se afirma que estejam sem salário publicado, nem se cria estimativa. Há 11.301 referências de foto no cache oficial, sem novo download ou validação de bytes nesta etapa. Referências do jogo não são comprovação documental de contratos Real.

Não foram inventadas estatísticas reais, fotos, funções sem mapeamento, contratos ou salários. PlayStyles/funções e atributos brutos disponíveis são preservados. Potencial EA é separado do potencial FutScout. Estatísticas reais e fotos já publicadas permanecem intactas, não foram reauditadas nem substituídas por null de um manifesto. Vínculos múltiplos de clube/seleção ficam explícitos, sem escolher arbitrariamente o primeiro. Aprovação de candidatos não dispensa validar as FKs de clube/ligas existentes no momento da inclusão.

## Writer Game/Real e cache

`buildEaGameProjection` cria patches versionados, masculinos, de até 100 IDs explicitamente aprovados. Fontes incompletas, conflitos e sucessão temporal não comprovada são rejeitados. Snapshot inicial de um novo escopo não declara uma atualização histórica. Uma atualização posterior exige ordem de datas comprovadas; se a fonte só fornecer sequência oficial, é necessário comprovar e incorporar essa evidência antes da promoção, não converter a versão arbitrariamente em data.

`publishAcceptedRosterObservation` reutiliza transação Prisma Serializable, CAS da seleção/versão, journal durável, recibo determinístico e leitura independente. A nova via gameEaIds grava o estado Game no payload imutável das duas tabelas de publicação, depois de confirmar que o ID EA já existe e o nascimento é compatível. Não chama o writer legado de Player. Divergências de nascimento exigem evidência/exceção já aprovada; não se altera a data original nem se reverte uma identidade resolvida silenciosamente.

`readSelectedEaGameProjections` lê até 100 IDs em uma consulta de histórico, respeita rollback e combina campos conhecidos sem apagar valores anteriores quando a nova fonte omite um campo. Limites de profundidade/linhas falham com revisão requerida, sem apresentar truncamento como cobertura completa. A base compartilhada permanece separada; `selectEaGameContext` retorna projeção apenas para GAME. Real não recebe esses patches. `potential` EA é armazenado como eaPotential; salário, contrato, cláusula e mercados não entram no patch. Economia existente continua no writer econômico próprio e não foi reimportada.

Não há cache persistente desse leitor. Se o consumidor público adotar cache, sua chave deve incluir selectionVersion; mudanças de seleção deixam de reutilizar o estado antigo sem invalidação global do catálogo compartilhado. UNCHANGED não gera campos Game regravados. Não há escrita automática ou criação de jogador pelo monitor. O consumo público dos estados novos permanece não ativado; a infraestrutura de leitura e seleção está preparada, sem alterar as páginas existentes antes da aprovação.

## Migration e ensaio executado

Migration preparada: `20261204220000_ea_roster_tracking_metadata`, duas tabelas, FK composta, checks, índices e trigger de imutabilidade. Seus bytes correspondem ao SQL ensaiado, SHA-256 `123d636fc5d7a249db08d3750a54f6462e567a196fc0f9635eb25ba20a635e79`. Não altera schema dos jogadores ou economia. Os acessos são SQL tipado pelo cliente Prisma existente, sem necessidade de regenerar modelos para estas tabelas geridas em SQL.

Ensaio: PostgreSQL 14 instalado, cluster novo em 127.0.0.1:55439, usuário e bancos sintéticos próprios. Sem dotenv, DATABASE_URL, DIRECT_URL ou acesso ao FutScout. O cluster foi encerrado, sem apagar dados de teste. Recibos em `audit/output/ea-roster-disposable-20261204/`.

Passaram: DDL; índices/checks/FK; identidade prévia; writer Game; idempotência; remoção sem DELETE; seleção anterior por rollback; histórico imutável; falha de INSERT com rollback integral; concorrência com exatamente um vencedor; confirmação independente; campos ausentes preservados e isolamento Real. Hash protegido sintético antes/depois: `53451c487e8b74e44480193f0756678cb0ba48aab28a2c0acebd0786ac8f7cdf`.

Esses são dados **sintéticos**, não uma nova auditoria de Production. Não se usou um ensaio PostgreSQL 14 para alegar inspeção do catálogo real de Production.

## Painel e operação

O painel autenticado está preparado para ler apenas publicações selecionadas com processingScope=MEN. Exibe população masculina, denominador corroborado, candidatos, retidos, femininas adiadas, alterações e última confirmação. A leitura Production depende da migration e da flag FUTSCOUT_EA_TRACKING_METADATA_READ_ENABLED; não foram aplicadas/habilitadas. Não há endpoint público de escrita.

Monitor diário e conferência quinzenal continuam ACTIVE no Codex deste dispositivo, com instruções atualizadas de escopo masculino, somente leitura e sem busca salarial histórica obrigatória. Dependem do computador/Codex disponível. O arquivo local equivalente foi conferido sem virar nova versão oficial; a fila só é reconhecida mediante recibo técnico. Nenhuma nova carreira é necessária para esses dados equivalentes.

## Aprovação e execução posterior

1. Revisar manifesto seletivo da infraestrutura e estes resultados. Preservar todas as alterações anteriores do checkout.
2. Aprovar a migration ensaiada; no destino identificado, conferir novamente histórico e pendências antes de aplicá-la pelo fluxo Prisma, uma vez. Não executar reset/db push.
3. Aprovar os IDs de inclusão e a resolução das FKs por lote; os 20 retidos e femininos ficam fora. Nenhum candidato foi inserido nesta etapa.
4. Publicar metadados e estados Game explicitamente aprovados, com head/version esperados, journal e confirmação independente. Habilitar leitura do painel/consumidor somente no SHA validado e revisado. Escrita automática continua desligada.
5. Em falha indeterminada, usar reconcileRosterPublication somente leitura; não repetir a escrita nem reverter automaticamente. Rollback de seleção exige referência de decisão, mantém histórico e passa por confirmação independente.

Estado: infraestrutura e manifesto preparados **para aprovação**, não release já instalada ou cobertura nova publicada. Produção e valores de mercado Game/Real não foram alterados.

Validação final: 22 testes unitários afetados passaram; ensaio PostgreSQL com 14 controles passou; TypeScript, lint afetado e diff check sem erros. Os hashes do manifesto seletivo identificam o pacote local; não foi criado commit ou SHA de deployment nem incluídas as alterações alheias do checkout.
