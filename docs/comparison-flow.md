# Fluxo compartilhado de comparação

A seleção continua no store `futscout:comparison:v1`, limitada a dois slugs únicos. Favoritos, listas, elencos e reações não são modificados pelos comandos de comparação. A mesma seleção alimenta os controles dos jogadores, o contador do menu, a barra global e a página Comparar.

## Selecionar e trocar

`selectComparisonPlayer` preenche a próxima posição livre. Uma dupla completa só aceita substituição quando recebe o slug exato que o usuário escolheu trocar; uma intenção obsoleta ou um jogador duplicado não modifica a dupla. Os botões de alternativas identificam explicitamente o jogador substituído. Com apenas um jogador, escolher uma alternativa preenche a posição livre.

`ComparisonSelection` coordena o store e a URL. Uma URL compartilhada ou restaurada pelo histórico tem precedência na chegada. Alterações posteriores no store atualizam a URL canônica, preservando contexto, catálogo de retorno, alternativa e filtros estatísticos. `ComparisonResultsBoundary` oculta os números da dupla anterior enquanto a nova seleção é carregada. O componente de resultados e seus leitores de dados, estatísticas, economia, radar, atributos e funcionalidades permanecem os existentes.

## Busca e identidades

`/api/comparison/players` reutiliza `getPlayers` para pesquisa e `getContextualSelectedPlayers` para as identidades selecionadas. A busca usa os critérios centrais de elegibilidade e normalização, retorna no máximo 12 resumos por página e não expande economia durante a digitação. O resumo é uma lista explícita de campos de apresentação, sem IDs externos, hashes, contratos, atributos ou proveniência privada.

A busca aplica debounce de 250 ms e cancela a requisição anterior ao mudar consulta, página ou contexto. Resultados obsoletos não substituem a consulta atual. Jogadores já selecionados permanecem identificados e desabilitados; não são removidos dos resultados para produzir uma falsa ausência. A seleção bem-sucedida fecha e limpa a busca. As posições de seleção são controles nativos com foco de teclado devolvido ao próximo passo.

No catálogo, o campo de pesquisa acompanha o estado pendente do envio. Ele volta a aceitar a próxima consulta quando a navegação termina, impedindo que a resposta anterior recrie o campo e apague uma busca recém-digitada. A seleção do primeiro jogador continua disponível durante a navegação. A regressão usa uma resposta atrasada e completa Haaland → Mbappé → Comparar agora.

Fotos, clubes e nacionalidades usam as projeções compartilhadas do contexto. Nacionalidades adicionais exigem a mesma prova pessoal/contextual dos perfis; convocação não comprova cidadania. Apenas URLs de imagens admitidas são projetadas, sem inventar escudos ou dados ausentes.

A apresentação também preserva a identificação pública da fonte comunitária Wikidata nos países corroborados pelo leitor compartilhado. O DTO admite apenas esse rótulo de apresentação associado aos países retornados, sem hashes, declarações ou evidências pessoais do artefato privado.

## Barra e navegação

A barra é única no layout público, fica no fluxo e usa posicionamento sticky no espaço de conteúdo. Não é uma camada fixa sobre anúncios ou conteúdo. Ela não aparece dentro da página Comparar. Pode ser minimizada sem alterar a seleção; quando há dois jogadores, Comparar agora permanece disponível mesmo minimizada. O menu exibe Comparar, Comparar (1) ou Comparar (2).

O cache transitório de identidades no cliente é limitado e separado por idioma/contexto. A revisão do catálogo invalida esses resumos pelo observador compartilhado; a persistência contém referências, não cópias dos dados do catálogo.

## Verificação e publicação

Os testes cobrem comandos, identidade/contexto, DTOs e limites da API, sincronização e ocultação de resultados obsoletos, além das regressões existentes de resultados e economia. `scripts/comparisonJourney.test.mjs` executa as jornadas com componentes reais em PT/EN, Game/Vida Real e mobile/tablet/desktop. Os valores do fixture são sintéticos, não consultam Production e não são recursos de runtime.

O gate de navegador tem job próprio no CI. Os demais gates, o PR protegido e o promotor exclusivo continuam obrigatórios. Testes e fixtures permanecem no Git/CI e não entram no pacote de runtime do deployment. Nenhuma migration, sincronização ou escrita de dados de Production faz parte desta revisão.
