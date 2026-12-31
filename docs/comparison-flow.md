# Comparação compartilhada e página compacta

A seleção continua no store existente futscout:comparison:v1, limitada a dois slugs únicos. Favoritos, listas, elencos e reações são independentes. Cards, perfis, listas, alternativas, menu e barra global usam os mesmos comandos. Uma dupla completa exige substituir explicitamente a identidade escolhida.

## Dois campos e comparação automática

Cada campo corresponde a um lado. O nome escolhido permanece no campo, os resultados fecham após selecionar e a segunda escolha apresenta automaticamente a tabela. Não há botão de confirmação, seletor Vaga ou grandes cards de seleção na página.

ComparisonSearchField aplica debounce de250ms, AbortController, assinatura da consulta/contexto/idioma/página, resultados limitados a12 e rolagem. Duplicados permanecem identificados e desabilitados. Há estados de carregamento, ausência real de resultados, erro e retry. Escape fecha; ArrowDown leva ao primeiro resultado disponível; Tab/Enter funcionam nos botões nativos. X remove a referência mesmo quando os metadados não estão disponíveis. O foco retorna ao campo apropriado, sem reabrir resultados após o sucesso.

A intenção de troca guarda o slug exato que estava naquele campo. Uma intenção obsoleta não altera outro jogador. A inserção à esquerda de um jogador já escolhido à direita preserva a ordem na mesma lista central. Quando resta apenas o jogador da direita, selectionSlot=1 na URL preserva seu lado na recarga e no histórico. Não há outro store ou snapshot persistido das identidades.

ComparisonSelection continua sendo o único coordenador entre store e URL, agora dentro do picker. A URL compartilhada/restaurada tem precedência na chegada; mudanças posteriores atualizam a URL, preservando contexto, catálogo de retorno, alternativas e filtros estatísticos. ComparisonResultsBoundary oculta a tabela anterior enquanto chega a dupla atual.

## Dados, identidade e layout

ComparisonPlayerSummary recebe a projeção SelectedPlayer já carregada pela página. Não consulta banco ou provedor. Mantém fotos/assets admitidos, bandeiras e rótulos comprovados, posições, clubes, ligas e links. O resultado transitório de uma nova seleção usa o mesmo DTO público limitado. Nacionalidade adicional não é inferida de convocação; a identificação pública Wikidata permanece nos países corroborados.

As duas buscas e duas identidades usam colunas equivalentes em desktop, tablet e celular, incluindo320px. A tabela principal tem valor esquerdo, indicador central e valor direito. Mostra overall/potencial apenas Game, idade, valor, salário e atributos compatíveis com cada posição. Idade, salário e valor de mercado são neutros; os atributos mantêm as regras e cores esportivas existentes. Goleiros não recebem atributos de linha.

Radar, atributos individuais, PlayStyles/Plus, FC IQ, contratos/cláusulas, ações, alternativas e estatísticas reais usam seções nativas details inicialmente fechadas. Nada foi removido do motor ou dos leitores econômicos/estatísticos. A identidade aparece uma vez; os cabeçalhos semânticos da tabela continuam disponíveis a leitores de tela. Os controles Voltar/Início permanecem; somente o breadcrumb repetido da raiz Comparar é omitido.

## Integração e validação

A barra global permanece única, minimizável, com remover/limpar e Comparar agora fora da página. O menu conserva o contador. As identidades transitórias seguem idioma/contexto, cache limitado e invalidação pelo observador central do catálogo. Nenhum schema, provider ou pipeline foi alterado.

Os testes usam componentes reais com fixtures sintéticos apenas no ambiente offline. Verificam a tabela, neutralidade, fontes, limites, busca, teclado, estados obsoletos, lados, nomes longos, recarga, links e outras coleções. A matriz de navegador cobre PT/EN, Game/Vida Real,320/390/768/1280px e expansão/recolhimento. A verificação hospedada e pública precisa usar dados reais e evidências distintas do fixture.

A publicação continua condicionada ao PR, CI, testes privados, build e gates oficiais do promotor exclusivo. Não são necessários migrations, sincronizações ou assets novos para este redesign.
