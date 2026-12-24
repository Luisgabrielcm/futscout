# Publicação da infraestrutura masculina FC27

Aprovação do proprietário nesta conversa: migration de duas tabelas, infraestrutura e 1.754 inclusões, condicionadas aos controles existentes. Não há autorização para inventar atributos ou contornar o writer.

Preflight direcionado: Production rknsog8tmbl5u4xqbogxfux5 atestado pela conexão direct protegida existente; 33 migrations concluídas; nenhuma outra migration pendente na base f4be74b; nenhum dos 1.754 IDs já cadastrado; hashes anteriores de mercado e identidade preservados. Trinta diferenças locais de checksum eram apenas CRLF/LF, três correspondiam aos bytes originais; não houve alteração do histórico do banco.

Migration 20261204220000_ea_roster_tracking_metadata aplicada uma vez pelo Prisma, com espera curta por lock, e confirmada por leitura independente. Exclusivamente metadados novos, sem UPDATE/INSERT em Player ou economia. Painel e seleção versionada exigem autenticação e aprovação exata; não há escrita automática irrestrita.

## Inclusões retidas por controles técnicos

Os 1.754 candidatos têm subatributos brutos, mas não possuem seis agregados necessários ao modelo atual: pace, shooting, passing, dribbling (agregado), defending e physical. Nenhum desses IDs foi encontrado no cache oficial de Ratings que poderia fornecer esses agregados. O schema PlayerAttributes exige todos como NOT NULL e o leitor público rejeita jogadores sem esse registro. Não são zero: o dribbling individual do arquivo corresponde a dribblingStat no modelo, e não ao agregado de drible.

O writer vigente também grava potential diretamente em Player.potential; isso não deve receber automaticamente o potencial EA quando a política exige potencial FutScout separado. A projeção Game nova preserva essa separação, mas não modifica o contrato legado de criação.

Há 1.396 candidatos com clube local exato e 358 sem clube local correspondente; não se cria vínculo por nome. O manifesto aprovado é de candidatos, não de linhas integralmente compatíveis com o writer legado.

Por isso, nenhum dos 1.754 foi inserido ou publicado. A infraestrutura independente foi preparada para publicação, mantendo os cadastros retidos. A solução necessária antes da inclusão é representar ausência dos agregados no schema/DTO/UI e no writer de criação, preservando os subatributos disponíveis; ou obter os agregados de fonte comprovada. Não aplicar uma migration adicional não revisada sob o nome da migration das duas tabelas. Resolver também as FKs de clube/ligas com IDs EA exatos, sem inventar país ou criar associação aproximada.

Os 20 casos de identidade e as 2.328 femininas continuam fora. Os 213 sem referência no Economico A não recebem estimativa; salários já publicados permanecem como estavam.

## Evidências e rollback

Recibos locais privados em audit/output/fc27-male-publication-20261204: preflight-eol-amendment.private.json, migration-receipt.private.json, metadata-receipt.private.json e postflight.private.json, quando confirmado. Não incluir credenciais, arquivos privados ou datasets no commit/deployment source.

A release é isolada a partir de f4be74b, preservando o checkout beta-next e suas alterações alheias. O rollback do site é o deployment anterior dpl_8bnK7Rn9aL1XMnMezrFUgR6tx4dz. As tabelas novas são aditivas e podem permanecer sem uso durante rollback, sem apagar histórico. Não reverter migration nem seleção automaticamente. Uma seleção confirmada é revertida somente pelo procedimento de rollback versionado e nova decisão auditável.
