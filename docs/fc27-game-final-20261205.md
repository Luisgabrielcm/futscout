# FC27 Game — 05/12/2026

Production preservada em `c652b28a46773c081ae6eb245935e7049a2e7900`. Trabalho isolado em `codex/fc27-game-final-20261205`, baseado nesse SHA; checkout principal e alterações anteriores preservados. Nenhuma consulta API-Football, escrita no banco, migration, push ou deployment nesta rodada. Os números abaixo reutilizam recibos existentes, não constituem nova auditoria de Production.

## Cobertura preservada — 19.258 elegíveis

| Campo | Antes | Depois | Pendência |
| --- | ---: | ---: | --- |
| PlayStyles nomeados | 8.034 | 8.034 | 781 com quatro máscaras não interpretadas |
| Flags PlayStyles zeradas no snapshot | 10.443 | 10.443 | Não confundir com ausência universal em outras versões |
| Mercado Game exibível | 11.911 | 11.911 | 7.347 lacunas; nenhum modelo reprovado publicado |
| Referências de foto | 11.905 | 11.905 | 7.353 lacunas; referência não é nova validação dos bytes |
| Cláusulas positivas | 95 | 95 | 19.163 UNKNOWN; zero não convertido em NO |

Salários, contratos, valores existentes Game/Real, identidades, atributos e potencial não foram alterados. Nenhum hash protegido foi recalculado: nenhuma operação de escrita foi executada.

## Implementação local

A seleção/comparação agora lê o batch econômico FC27 Game pela proteção `withPrismaReadOnly`, sob o gate publicado existente. Reutiliza a projeção de salário, contrato e cláusula dos perfis. Não seleciona nem altera valores de mercado novos. Mantém fallback anterior, contrato com precisão da fonte e cláusula desconhecida.

Comparação recebe os cinco atributos nativos de goleiro e compara apenas dois goleiros; comparação mista não equipara atributos de linha. Também exibe PlayStyles normais/Plus e a procedência vinculada ao elenco 1199, reutilizando o mapper existente. Lista vazia é informação não cadastrada, não ausência confirmada. A página passa o idioma à projeção monetária.

Na rodada inicial, `/historico` ainda redirecionava para Vida Real. Na finalização autorizada, passou a ser uma página Game independente, com leitura transacional somente de snapshots persistidos FC27 e metadados públicos selecionados. Vida Real mantém seu histórico existente. O registro global 1199 é identificado como global, sem afirmar alteração individual. Datas de observação não viram datas efetivas de elenco. Snapshots de carreira privada e metadados administrativos não são expostos. Consultas limitadas a 50 snapshots de rating e 25 registros da ancestralidade publicada, sem criar histórico artificial a partir do estado atual.

## Novas provas e limites

SDK `BlueLockPlayerRoleData`: `RoleName` e `RuntimeRoleEnumValue` existem, mas faltam instâncias e ligação comprovada aos códigos individuais. Seu enum de 17 entradas não é equivalente às 49 famílias de banco. As 9.878 atribuições de formação e 11 atribuições do save não comprovam familiaridade individual. Não inferir normal/+/++ por ordinal ou soma de 100.

União `mlvp` existente: 11 lacunas possuem preço bruto (EA 80659, 75917, 80807, 82756, 88073, 75572, 272503, 88560, 89738, 88662, 81685), ainda sem unidade/contexto comprovados nos exports. Economico A e B usam clubes diferentes e não são comparação controlada. Nenhum novo valor foi aceito. O modelo anterior Real com erro mediano perto de 44% não foi renomeado como modelo Game nem executado novamente.

389 textos de localização evidenciam negociação sem cláusula, mas não demonstram a representação binária dessa ausência. Nenhum zero transformado em NO. Nenhuma nova foto identificável comprovada.

## Conferência manual única para a próxima prova

Na carreira existente ou baseline 1199, registrar build/elenco e a tela **individual** de funções de Courtois, Alexander-Arnold, Rüdiger, Valverde, Bellingham, Mbappé, Vinícius e Haaland: posição, nome exato da função, normal/+/++, foco quando exibido. Não apenas a função atribuída à formação. Esses oito cobrem 21/92 códigos, não todas as funções.

Para Adam Smith EA190885 e Archie Gray EA270208: nomes exatos de todos os PlayStyles e variantes Plus. Os dois cobrem as quatro máscaras pendentes, exigindo correspondência de snapshot antes de inferir qualquer bit. Não é necessário iniciar nova carreira ou exportar recursos genéricos do FMT.

## Validação

43 testes direcionados aprovados (seleção, renderização, precedência Game, projeção FC27 em transação de leitura, ausência, goleiros e PlayStyles/Plus com origem). TypeScript, lint geral, build isolado Next16 e `git diff --check` aprovados. Provas adicionais: seis invariantes FC IQ/traits e cinco de reconciliação de mercado. Testes inalterados de extração não repetidos.

Artefatos privados de retomada no checkout principal: `audit/output/fc27-game-final-20261205/{roles-traits,value-clause,photos-ux}/`. Recursos proprietários e exports de jogadores não incluídos no código.

## Publicação da finalização

Autorizada explicitamente pelo proprietário em 05/12/2026: comparação Game e separação do histórico, sem novas associações de funções e sem alteração de dados. Os 43 testes da comparação foram reutilizados. Foram acrescentados cinco testes do leitor/página de histórico e atualizado o teste da rota que antes exigia redirecionamento, preservando os testes do histórico real. Build, TypeScript, lint e diff-check foram refeitos somente por causa dessa implementação posterior. SHA final, deployment e verificações HTTP ficam no recibo privado `audit/output/fc27-game-final-20261205/release/`; rollback permanece c652b28. Nenhuma migration ou importação faz parte desta publicação.
