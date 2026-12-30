# Busca global determinística

O formulário da página inicial resolve a intenção no servidor. Clubes e campeonatos isolados abrem seus diretórios; consultas sobre jogadores abrem o catálogo com filtros estruturados. O formulário nativo GET continua funcional sem JavaScript. As demais abas reutilizam o leitor central respeitando suas responsabilidades.

## Regras

- Países e gentílicos são correspondências de palavras/frases completas, normalizadas em PT/EN. `frances` vira `nationality=France`, sem OR com nomes como Francesco. O dicionário cobre as 212 identidades nacionais do registro EA; seis categorias não nacionais não são cidadanias. Não há cidadania secundária preenchida no schema atual: nunca inferi-la de convocação, clube ou nascimento. O matcher puro aceita cidadanias secundárias confirmadas para integração quando houver dados autorizados.
- Nomes usam todas as palavras como prefixos de palavras, sem distância de edição. Nomes oficiais e nome persistido do mesmo ID são aliases; não há união de identidades por nome. Na ordenação por relevância: exato, palavras completas (incluindo sobrenomes), início do nome, prefixos. Outros critérios explicitamente escolhidos são preservados. Aspas permitem consultar um nome literal ambíguo; `Will French` permanece nome.
- Clubes usam nomes publicados, anteriores e aliases documentados por ID; campeonatos usam as identidades nativa e cadastrada. `United` pode oferecer vários clubes. `Jogadores do Bayern` aplica vínculos Game ou Real antes de paginar, sem tratar o país do clube como nacionalidade.
- A resolução de jogadores prioriza identidades nominais exatas. Entre registros com o mesmo nome exato, a presença comprovada no catálogo evita que uma identidade histórica ou parcial substitua a canônica. Consultas parciais mantêm as alternativas; identidades Real fora do jogo continuam pesquisáveis, sem fusão de IDs.
- Prefixos de caracteres não decidem a intenção de clube/liga: `Son` pesquisa jogadores, sem ser desviado para Sønderjyske. Sugestões continuam oferecendo clubes por prefixo; `jogadores do ...` explicita a intenção de buscar seus jogadores.
- Hifens discricionários invisíveis são ignorados na normalização compartilhada e no SQL: uma quebra tipográfica dentro de um sobrenome não cria uma nova palavra `son`.
- Abreviações de posição não consomem partes de nomes completos, como `José Sá`. Códigos isolados continuam disponíveis; quando um código curto também pode ser sobrenome, sugestões de jogadores mantêm a opção de nome e seu retorno ao catálogo.
- Posições principais e secundárias, situação, idade e potencial utilizam os leitores e filtros existentes. `jovens` utiliza o limite de 23 anos já empregado pelo atalho público. `acima de 85` significa mínimo 86; `até € 10M` significa máximo inclusivo de 10.000.000 EUR. Nenhuma conversão cambial é presumida.
- Consultas alteram apenas os filtros mencionados; preservam os demais. Um novo envio reinicia a página pelo fluxo já existente; páginas seguintes mantêm os filtros materializados e o marcador de nome literal.

## Desempenho e segurança

`search:entities` contém apenas metadados compactos de clubes e campeonatos, preparado na publicação pela revisão comum do catálogo. Não contém jogadores. Sugestões retornam no máximo 16 itens e consultam no máximo quatro jogadores, sem enriquecimento econômico. Debounce de 250 ms, AbortController, proteção a composição IME, navegação por teclado e limites de entrada evitam trabalho redundante.

As rotas GET resolvem destinos locais. Respostas usam DTOs restritos; revisões divergentes retornam 409 sem cache. Cache CDN de sugestões exige revisão explícita e verificação antes/depois da leitura. Publicação, enriquecimento ou rollback trocam a mesma revisão central e a UI abandona resultados da revisão anterior.

As projeções de páginas incluem `GLOBAL_SEARCH_VERSION` na chave. Uma alteração de interpretação deve incrementar essa versão para nunca reutilizar páginas geradas pela semântica anterior, mesmo quando o elenco não mudou. A compilação prepara os novos argumentos sem apagar caches ou dados de versões preservadas para rollback.

SQL normaliza Unicode e usa parâmetros, inclusive para curingas e palavras. Não há extensão, migração, alteração de dados ou consulta externa durante uma busca. As mesmas condições restringem total, ordenação e página. Identidades com participação visual comprovada continuam descobertas mesmo com zero jogadores.

## Referências e validação

- Terminologia PT: [FUNAG — Topônimos e gentílicos](https://www.funag.gov.br/manual/index.php?title=Top%C3%B4nimos_e_gent%C3%ADlicos). O léxico de busca não constitui evidência de cidadania.
- [PostgreSQL — funções de strings e normalização Unicode](https://www.postgresql.org/docs/current/functions-string.html).
- Testes: todas as identidades do dicionário, formas linguísticas, exemplos combinados, ambiguidades, round-trip de filtros, SQL, DTOs, troca de revisão e leitores compactos. Testes privados preservam os snapshots nativos fora do repositório público.

Homologação hospedada deve confirmar nomes acentuados, nacionalidade sem falsos positivos, clubes múltiplos, filtros combinados, agentes livres, contextos, paginação e navegação nas duas línguas e tamanhos de tela. Promoção somente pelo promotor exclusivo com journal e rollback.
