# FC IQ — reutilização de identidade e estados públicos

## Escopo de 07/12/2026

Preserva os 92 códigos comprovados em `d814bfe` e as 19.258 relações de jogadores do baseline 1199. Nenhuma data, identidade, valor de mercado, salário, atributo ou informação Real é atualizada no banco.

Os 204 casos retidos foram cruzados com as 204 exceções aprovadas na integração econômica: `final-identity-v3/run-4522d921cd27b9ec-096b5f8b/birth-exceptions.private.json`, SHA-256 `4a78efdbde549d9468d2fee16267d1a5c5360a901c82647340c1a12694e76035`, conferido contra o manifesto anterior. A publicação econômica anterior está confirmada no recibo `global-final-release.private.json`. Não há nova pesquisa externa nem nova decisão de identidade.

Todos os 204 IDs EA, datas de origem, nomes, IDs locais e datas canônicas corresponderam às provas existentes e à leitura pontual atual, dentro de `withPrismaReadOnly` no destino Production atestado. Nenhum conflito efetivo permaneceu neste grupo. A extensão da associação para FC IQ é autorizada pelo pedido atual; as datas originais permanecem intocadas.

## Vínculo de leitura

O artefato privado mantém todos os códigos e datas de origem. Somente nas 204 linhas aprovadas adiciona-se `identityException`, contendo data canônica, data de origem e referência de evidência. O hash exato do artefato é exigido pelo reader; a data de origem da prova deve corresponder à linha e a data canônica deve corresponder ao jogador atual. Uma nova data divergente continua retida. A exceção não vale para outro ID EA. Provas malformadas, hash inválido e fonte ausente nunca produzem funções ou falsa ausência de especialização.

Artefato anterior: `52513106ac52a5c5c0fde2f0bd682b3fcbd70eb51e7edc9f148d6dae9f8975c7`. Novo artefato: `7d7958128ff2153ee10034ddd00c65f91eceb4874b4bd91b91022a083be93606`. Ambos permanecem fora do Git, da pasta pública e do bundle cliente. A única mudança de configuração do deployment é o hash FC IQ; as demais configurações privadas são preservadas.

## Estados públicos

- `SPECIALIZED`: pelo menos uma especialização Role+ ou Role++ interpretada. Códigos adicionais desconhecidos continuam explícitos.
- `NO_SPECIALIZATION`: linha válida e slots sem códigos de especialização. Não significa ausência das funções básicas disponíveis no jogo.
- `UNAVAILABLE`: fonte, identidade mínima ou interpretação indisponível. Nunca equivale a ausência de especialização.
- `WITHHELD_CONFLICT`: fonte existe, mas o vínculo de identidade não corresponde ao nascimento exato nem à exceção aprovada. Nenhuma função é liberada.

Perfis Game sempre mostram a seção e o estado. Comparações Game mostram o estado de cada jogador mesmo quando ambos estão indisponíveis. Vida Real permanece sem FC IQ. Focos disponíveis não são confundidos com foco selecionado.

## Cobertura e validação

Antes: 19.054/19.258 exibíveis, 44.739 atribuições; 204 retidos. Depois: 19.258/19.258 exibíveis, 45.232 atribuições; zero conflitos restantes neste conjunto. Role+: 19.228; Role++: 161; ambas: 131; exclusivamente Role+: 19.097; exclusivamente Role++: 30. Zero linhas com todos os slots zerados e zero códigos desconhecidos no baseline; os estados vazios e de conflito são exercitados com mocks, sem inventar casos reais.

Testes direcionados verificam os quatro estados em português e inglês, prova com ID/par de datas exatos, rejeição de prova inválida ou outra data, preservação do objeto original, filtros, comparação e isolamento Real. TypeScript, lint, build isolado e HTTP do candidato precedem a promoção. Não há migration ou escrita no banco.

Recibos privados: `audit/output/fc27-fciq-identity-20261207/`, incluindo provas reutilizadas, leitura atual dos 204, decisões individuais, artefato, validações e publicação. Rollback: promover o deployment `dpl_H2RSvrHJoXBvbHD25NqbFPW65vGP`, SHA `d814bfe7740bc450980d3d91d75b372b663aaf53`, que contém o artefato e hash anteriores. Não é necessário reverter dados.
