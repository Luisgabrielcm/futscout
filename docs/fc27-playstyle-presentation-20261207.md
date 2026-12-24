# PlayStyles Game — apresentação de evidência, 07/12/2026

## Problema e solução

Em Production `98a3fd1`, Marc Roca (235945, UNKNOWN), Adam Smith (190885) e Archie Gray (270208, ambos com ausência visual USER_CONFIRMED) recebiam a mesma mensagem de ausência de cadastro. A comparação também agrupava todos os arrays vazios como informação não cadastrada. Nenhuma máscara foi reaberta ou nomeada nesta alteração.

Perfis e comparação Game passam a distinguir estilos identificados, ausência comprovada na fonte e informação não confirmada. Estilos já publicados sempre prevalecem e continuam com seus nomes, normal/Plus e procedência. Um array vazio, isoladamente, nunca comprova ausência.

- 8.034 jogadores com estilos nomeados: preservados.
- 10.443 jogadores do manifesto `zero10443.private.json`: texto limitado a flags públicas zeradas validadas no elenco FC27 1199; não afirma ausência universal em todos os saves e versões.
- Adam Smith e Archie Gray: ausência visual confirmada pelo usuário, explicitamente identificada como tal.
- Outros 779 do conjunto de 781: informação ainda não confirmada. A semântica bruta das quatro máscaras permanece UNKNOWN em todos os 781.

Os filtros existentes continuam positivos, por estilo identificado e nível Plus. Não há filtro negativo inferindo ausência de um array vazio ou das máscaras. A página Game explica que informação não confirmada não significa ausência. Filtros de salários, mercado, FC IQ e contextos permanecem intactos.

## Entrega e integridade

Artefato privado separado `private/playstyles/state1199.json`, 11.224 linhas, 762.515 bytes, SHA-256 `0b95144d64171a530790929c7970b4bf24eb33809b832a9ae8f852d14e194b3c`. Contém somente ID EA, nascimento para vínculo e categoria de evidência, sem salários, valores, atributos, máscaras ou dados de mercado. Reutiliza as datas canônicas das exceções já aprovadas; não altera datas originais nem cria novas decisões de identidade.

O reader server-only exige flag `FUTSCOUT_PLAYSTYLE_STATE_ENABLED=1`, hash exato em `FUTSCOUT_PLAYSTYLE_STATE_SHA256`, edição FC27, versão 1199, escopo, IDs únicos e nascimento correspondente. Lê somente o caminho fixo, limita tamanho antes da carga e mantém cache por hash. Fonte ausente, inválida, desabilitada ou identidade incompatível resulta em UNKNOWN; Vida Real retorna antes de abrir o arquivo. O artefato não fica em `public`, no Git ou no bundle cliente. Tracing Next.js inclui explicitamente o caminho privado.

O artefato FC IQ, hash `7d7958128ff2153ee10034ddd00c65f91eceb4874b4bd91b91022a083be93606`, seus 92 códigos e cobertura de 19.258/19.258 permanecem inalterados. Nenhuma escrita no banco, migration, API-Football ou modificação em valores de mercado, salários, contratos, atributos, potencial ou Vida Real.

## Validação e operação

Testes direcionados cobrem os três estados em PT/EN, normal/Plus, prioridade dos estilos identificados, confirmação visual versus flags zeradas, hash/identidade/flag e isolamento Real. HTTP do candidato e Production confere Marc Roca, os dois controles negativos, um registro de flags zeradas, Pacho identificado, comparação e filtros positivos. Não são reexecutadas extrações nem investigação das quatro máscaras.

Recibos privados: `audit/output/fc27-playstyles-presentation-20261207/`. Publicar somente o SHA validado e preservar as seis famílias de configuração privada. As únicas flags novas são as duas do estado PlayStyles. Rollback: promover `dpl_F8Fwj6B6CNhu6hbsH41KaDWpDV7E`, SHA `98a3fd10fcb2448a0b32c7d3703d964a44d8a3ea`; nenhuma reversão de dados é necessária.
