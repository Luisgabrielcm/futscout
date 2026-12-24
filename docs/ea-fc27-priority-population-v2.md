# FC27: população prioritária masculina v2

Decisão operacional: diretiva do proprietário nesta conversa em 04/12/2026. Substitui a interpretação de que todos os 19.826 registros masculinos são atletas reais ativos. Não autoriza incluir Classic, genéricos, fictícios, gerados ou identidades conflitantes. Não exclui cadastros anteriores.

## Denominador e limites da evidência

Baseline oficial disponível: Squads 1199, SHA-256 `1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864`. Não comprova ser a versão mais recente no servidor. A situação esportiva é a corroborada pelas fontes locais desse snapshot, não uma conferência em tempo real de todos os atletas.

19.258 elegíveis: 19.066 com clube masculino ordinário, um sem clube com evidência profissional anterior e 191 com presença em carreira/seleção e vínculo de clube não resolvido. Já cadastrados: 17.730; ausentes: 1.528. Cobertura inicial: 92,07%.

568 fora da prioridade ou em revisão: 190 Classic exclusivos (não chamados automaticamente de aposentados), sete aposentados confirmados, dois genéricos explícitos, 14 conflitos de identidade, 40 registros exclusivamente especiais/marketing, 30 identidades não comprovadas, 276 registros com evidência explícita anterior de uso exclusivo Game/simulação e nove sem atividade comprovada. Os 2.328 registros femininos ficam adiados, preservados nos arquivos.

Não há um campo universal de tipo Legend/Icon nestes exports. `icontrait` representa PlayStyles+, e `isretiring=0` não prova atividade. NG-FA não comprova desemprego real ou falta de licença. Registros brasileiros de licenciamento cuja identidade pessoal não foi demonstrada ficam UNKNOWN, sem presumir que sejam fictícios.

## Inclusão seletiva

Manifestos congelados em `audit/output/fc27-priority-correction-20261204/import-manifest.private.json` e `keeper/import-manifest.private.json`: 1.242 jogadores de linha e 148 goleiros com clube EA exato já cadastrado, todos dentro dos 1.754 anteriormente autorizados. Outros 138 vínculos de clube não resolvidos, incluindo 25 goleiros, ficam retidos. Nenhum clube novo é criado por aproximação.

Hash da decisão congelada de importação: `e162223a95b9fc598b24568b1e9d8db2038fcff2d7bdb451a6e36aa3f3689463`. A evidência pessoal segue a política autorizada de ID EA e dados pessoais compatíveis, sem exigir API externa. A classificação não converte uma identidade desconhecida em VERIFIED.

Os agregados de linha são os campos armazenados `pacdiv/shohan/paskic/driref/defspe/phypos`, separados de `dribblingStat`. Não são médias calculadas. Em 238 pares entre versões com os 29 subatributos idênticos, os seis grupos coincidiram integralmente. Em 2.199 goleiros, os campos duais correspondem aos atributos de goleiro; por isso não entram como grupos de linha. O modo `keeperAttributesOnly` exige posição GOL e evidência da política, grava os cinco atributos originais na tabela de goleiros e deixa ausente a relação opcional de agregados de linha. O perfil existente já lê a tabela própria. Não há DDL novo nem zeros fabricados.

Potencial EA é preservado separadamente em `gamePotential`/projeção Game. Potencial FutScout desconhecido permanece null. Nacionalidade e posições secundárias vêm da fonte. Fotos, estatísticas e mapeamentos nominais de PlayStyles/funções ausentes não são inventados; códigos brutos permanecem no manifesto privado.

## Economia e preservação

Referências do Economico A: EUR/WEEK, confirmação prévia USER_CONFIRMED; contrato com precisão YEAR; cláusula zero UNKNOWN. A flag individual `FUTSCOUT_FC27_PRIORITY_ENABLED` libera somente estados vinculados ao hash exato desta política nos dois contextos. São referências FC27, não contratos reais documentalmente comprovados. Políticas e estados anteriores continuam intactos. Nenhum valor de mercado é importado ou substituído.

## Execução e recuperação

Conexão direct DPAPI atestada exclusivamente para Production `rknsog8tmbl5u4xqbogxfux5`; não usa dotenv. `launch.mjs preflight` verifica IDs ausentes, clubes, 34 migrations e hashes dos registros antigos. Os checksums são comparados com os bytes originais já atestados: blob Git ou arquivo original conforme a evidência de cada migration; nenhuma normalização permissiva, reaplicação ou modificação do histórico.

`launch.mjs stage` usa `stageEaMaleBatch`: lote serializável oculto, identidade/versão/destino exigidos, recibo e atributos atômicos. Após cada lote, leitura independente. `launch.mjs economics` reutiliza o writer econômico com até 150 estados por transação, sem selecionar ou sobrescrever referências antigas. `launch.mjs publish` libera exclusivamente lotes confirmados. `launch.mjs verify` compara novamente todos os registros protegidos preexistentes, distinguindo inclusões legítimas dos hashes dos IDs antigos.

Intenção durável precede cada escrita; recibo temporário é publicado por rename antes de remover o marcador pendente. Marcador pendente ou conflito encerra as escritas e exige reconciliação em leitura; nenhum retry automático. A reversão existente marca as inclusões como ROLLED_BACK sem apagar jogadores ou histórico. Rollback do deployment usa o deployment anterior `dpl_CN72kwvV4Z6V5LyEXJT8aSqLBqmj`; não remove dados do banco.

O painel administrativo apresenta `priorityPopulation` v2 separadamente do relatório histórico de identidade. Snapshots e observações anteriores permanecem imutáveis. Escrita automática irrestrita continua desativada.

## Validação

49 testes direcionados de classificação, atributos e writer; ensaios PostgreSQL isolados para linha e goleiro com cadastro oculto, idempotência, economia nos dois contextos, confirmação e reversão; leitura com flag desligada e ligada; TypeScript, lint e build. Recibos reais e listas por OVR ficam fora do pacote público em `audit/output/fc27-priority-correction-20261204/`. `launch-keeper.mjs` usa os mesmos modos, com manifestos e recibos separados e sem escrita simultânea com o lote de linha.

A revisão final v2.1 reutiliza retained-game-only-276.private.csv: 36 registros anteriormente contados como ativos foram retirados da prioridade; outros 240 já estavam retidos. Nenhum deles pertence aos 1.390 novos cadastros. Os manifestos congelados e seus hashes não foram reescritos. A classificação corrigida e o novo denominador ficam em final-population/. O mapper e a listagem aceitam goleiros com cinco atributos nativos e agregados de linha null, sem fabricar valores. A validação pública inicial identificou essa dependência e a correção foi testada antes da conclusão.
