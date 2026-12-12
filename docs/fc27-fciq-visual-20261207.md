# FC IQ Game — evidência transcrita em 07/12/2026

Etapa histórica inicial. A consolidação posterior, seus novos códigos e a autorização de publicação estão em `docs/fc27-fciq-xbox-20261207.md`.

Base preservada: Production `788b623f28b809ffcca0d2727ce65d8f4dddaa99`. Implementação local isolada em `codex/fc27-fciq-visual-20261207`; sem banco, API-Football, migration, importação, push ou deploy. Vida Real e valores econômicos não foram modificados.

## Fonte e decisão

O usuário forneceu uma transcrição de 23 atribuições em sete jogadores, referindo 34 fotografias. As fotografias não vieram anexadas nesta mensagem e não foram encontradas imagens nos anexos locais disponíveis. Classificação: `USER_TRANSCRIBED_VISUAL`, não inspeção visual independente. GL é normalizado para GOL, sem alterar a posição cadastral do jogador. Save, build/elenco e data das novas telas ainda não foram confirmados.

Foram reutilizados o baseline 1199, os sete vetores `role1..role9`, os 32 nomes localizados e as 90 entradas TacticalRoleType já documentadas. IDs de localização, enums de posição/foco e códigos individuais são namespaces distintos: não se atribuiu nome pela ordem de nenhum deles. Nenhuma reextração foi feita.

## Hipótese e resultado

Hipótese explícita: base positiva representa familiaridade +; base+100 representa ++; cada família identifica uma função/posição. Para cada nome/posição transcrito, foram intersectados os códigos de jogadores que o apresentam, respeitando a familiaridade transcrita e impondo atribuições distintas entre famílias. Campos role1, role2 etc. não entram na decisão; permutar os campos não muda o resultado. Códigos não representados nas telas podem permanecer sem nome.

As 23 atribuições são compatíveis com essa hipótese, mas restam **384 soluções**. Não é prova universal do motor. Os sete jogadores têm 26 slots não zerados e 20 códigos distintos; Valverde tem um slot e Bellingham dois slots além das atribuições transcritas. Não é possível identificar quais códigos são esses extras sem evidência adicional.

| Código bruto | Posição | Função | Familiaridade |
| --- | --- | --- | --- |
| 6 | LD | Ala atacante | + |
| 106 | LD | Ala atacante | ++ |
| 23 | MD | Ala | + |
| 43 | ATA | Falso 9 | + |
| 101 | GOL | Goleiro | ++ |
| 112 | ZAG | Marcador | ++ |
| 118 | MC | Box-to-box | ++ |
| 132 | MEI | Atacante sombra | ++ |

Esses oito códigos resolvem 11 das 23 atribuições observadas, em sete famílias/posições. Não se inferiram contrapartes ainda não observadas (por exemplo, 1, 12, 18 ou 143), nomes para códigos ambíguos, função normal, foco, ícone ou ausência de funções a partir de zero. Slots zerados não demonstram funções normais nem sua ausência.

| Ambiguidade preservada | Candidatos |
| --- | --- |
| Defesa / Sai jogando, ZAG + | 11 ou 13 |
| Corta pra dentro PE ++ / Centroavante ATA ++ | 139 ou 141 |
| Ala PE + / Corta pra dentro ME + | 30 ou 38 |
| Armador recuado MC + / Volante oportunista VOL + | 20, 35 ou 49; há um código extra |
| Armador MEI + / Armador aberto ME + | 29, 31, 40 ou 49; há dois códigos extras |

## População completa, sem nova extração

Foram examinados em memória os 19.258 registros elegíveis já classificados: 173.322 slots, 45.232 não zerados, nenhum slot inválido ou negativo. Os 92 códigos distintos estão nas faixas 1..49 e 101..149; não houve código fora dessas faixas. Isso comprova compatibilidade numérica, não a semântica dos 84 códigos restantes.

Cobertura **potencial**, ainda não publicada: 3.089 jogadores (16,04%) com ao menos uma função nomeada; 3.516 atribuições; 82 jogadores com todos os códigos gravados interpretados. Isso não significa que todas as funções disponíveis na UI desses 82 foram identificadas. Os outros 16.169 não têm função nomeada pelo mapeamento parcial. Não se concluiu que não possuem funções. Conferência de DOB contra o banco atual poderá reduzir a cobertura.

Artefato privado mínimo: 19.258 IDs EA, nascimentos e códigos (1.144.197 bytes), SHA-256 `52513106ac52a5c5c0fde2f0bd682b3fcbd70eb51e7edc9f148d6dae9f8975c7`. Não contém salários, preços, fotos ou credenciais e não foi incluído no código versionado. Hash do arquivo de classificação usado está no recibo privado.

## Integração preparada

- `lib/fcIq.ts`: tabela parcial e decoder conservador; nenhum nome para ambíguos ou contrapartes não observadas.
- `services/fcIqRead.server.ts`: leitura local imutável, hash obrigatório, limite de 8 MiB, FC27/1199/19.258 registros, EA ID e nascimento exatos. Retorna antes de abrir arquivo em REAL ou com flags desligadas. Cache é vinculado ao caminho e hash; falha de integridade não produz um resultado aparentemente válido.
- Perfis, seleção/comparação e filtro Game exibem somente projeção vinculada; origem transcrita e cobertura parcial explícitas. Função não é confundida com posição primária. Filtros não removem filtros existentes; paginação por potencial/valor recebe restrição independente, sem alterar valores. Filtro verifica identidade em transação somente leitura.
- Nomes e dados não são gravados em Player; não há migration nem writer novo. A aba Vida Real não recebe a projeção.

Ativação permanece **desligada**. Variáveis somente de um processo/configuração isolada: `FUTSCOUT_FCIQ_ENABLED=1`, `FUTSCOUT_FCIQ_EVIDENCE_CONTEXT_CONFIRMED=1`, `FUTSCOUT_FCIQ_FILE` com caminho absoluto e `FUTSCOUT_FCIQ_SHA256` com o hash acima. Nenhuma dessas variáveis foi definida no `.env` ou na Vercel. Confirmar contexto e revisar o pacote privado antes de ativar/publicar. Os testes habilitam a flag apenas em mocks, não no ambiente real.

## Conferência mínima restante

Primeiro confirmar nome do save, build/elenco e data interna das telas; a moeda é necessária apenas para comparar preços. Não repetir os sete jogadores nem as três avaliações anteriormente confirmadas. Para discriminar os candidatos restantes, a seleção por contraste dos vetores existentes aponta três jogadores (não garante que três telas bastem):

| Jogador | EA ID | Clube no catálogo | Códigos brutos a confrontar com a lista completa de funções/posições e +/++ |
| --- | --- | --- | --- |
| Sergi Darder | 202648 | RCD Mallorca | role1=18, role2=31, role3=30, role4=49, role5=39 |
| Mikkel Damsgaard | 241508 | Brentford | role1=31, role2=20, role3=29 |
| Willian Pacho | 256196 | Paris SG | role1=112, role2=11 |

Esses vetores distinguem todos os pares de candidatos atuais; a atribuição final dependerá dos nomes realmente exibidos. Anotar funções, posição e marcador +/++ completos, incluindo as funções sem marcador se a UI as exibir; “não visível” não significa familiaridade normal. Não usar somente a função ativa na formação.

## Economia separada

Registrados apenas como transcrição: Courtois 14M; Alexander-Arnold 61M; Rüdiger 9,9M; Valverde 74M; Bellingham 194M; Vinícius 146M; Mbappé 137M, com símbolo `$` e texto “Enhanced by TransferRoom”. `$` não identifica sozinho USD, e o rótulo não comprova a moeda, uma cotação ou igualdade de contexto com os exports A/B. Não foram calculadas diferenças, conversões nem substituições de preços. A confirmação anterior EUR/WEEK do Economico A é preservada, sem ser estendida automaticamente a estas telas.

Cláusula de venda (participação numa venda futura) é distinta de multa/cláusula de rescisão. Nenhum percentual de venda foi interpretado como multa e nenhum zero virou NO. Sem novas alterações econômicas.

## Evidências e reprodução

No checkout principal: `audit/output/fc27-fciq-visual-20261207/` contém `reconcile.mjs`, `reconciliation.private.json`, `prepare-artifact.mjs`, `roles1199.private.json`, `activation-and-manual.private.json`, `validate-artifact.mts` e `reader-validation.private.json`. O leitor local processou os 19.258 registros pelo mesmo decoder/reader da integração, reproduzindo as contagens e rejeitando REAL e DOB divergente, sem banco.

78 testes direcionados aprovados, incluindo decoding independente da ordem, ambiguidade, hash, identidade, flags, separação REAL, filtros e preservação dos filtros de mercado/potencial. TypeScript e build isolado Next16 aprovados. Um fixture antigo de apresentação econômica recebeu o mock explícito da leitura FC27 já existente, preservando sua verificação de HTML idêntico fora do escopo; nenhuma regra funcional foi alterada para satisfazê-lo. Resultados finais estão no relatório privado, sem repetir extrações ou auditorias anteriores.
