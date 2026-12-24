# Correção da composição dos filtros de mercado

O filtro de valor sobrescrevia `OR` (busca textual) e `externalId` (subconjunto FC IQ) com `Object.assign`. A composição agora acrescenta exclusivamente um predicado AND, preservando os critérios anteriores e os holds de publicação mesmo quando a busca por contexto é recomposta posteriormente. Não altera preços, identidades, aprovações de fontes, ordenação ou paginação.

Cinco regressões exercitam conjuntos completos de resultados: busca+faixa, FC IQ+busca+valor, AND prévio, busca recomposta com holds e fonte dataset exata. Uma fixture reproduz o erro anterior: duas pessoas ao mesmo preço eram retornadas em vez de apenas a pessoa pesquisada.

Medição limitada e somente leitura no banco identificado: quatro consultas `count`, sequenciais, com statement_timeout de 8 segundos cada. Mesmo predicado de mercado e mesma coleção para ambas as composições; a comparação antiga possui semântica incorreta, portanto não é benchmark universal de aceleração.

| Alpha Diallo | Antes: contagem / tempo | Depois: contagem / tempo |
| --- | --- | --- |
| €24.999–€25.001 | 84 / 7.105 ms | 1 / 5.955 ms |
| Mínimo €25.001 | 19.287 / 1.678 ms | 0 / 1.621 ms |

São tempos de consulta administrativa direta e incluem custos transacionais e conexão; cache e ordem podem influenciar. Não medem HTTP, cold start ou ganho de concorrência. O caminho conjunto pode reaplicar busca adiante, por isso não se atribui todo timeout público a esta colisão. Nenhuma escrita no banco ou teste de carga foi executado.

A condição de mercado serializada continua aproximadamente 939 KB na configuração recuperada; a correção não remove aprovações para reduzir o payload. O SQL escalar transporta cerca de 1,09 MB em parâmetros no diagnóstico offline sem os metadados privados adicionais. Continuam como investigação específica: custo de planejamento das listas de hashes, repetição entre count e consulta de página e varredura de candidatos nos filtros econômicos Real. Alterações nessa camada exigem plano da consulta real e regressão de paridade reader/filtro/ordenador; não foi introduzida uma infraestrutura paralela ou um índice experimental.

Código preparado a partir de f1dc3897ecfeb1bec2baac46689b83f039882b8e, em branch isolada. Não publicado; sem alteração de dados Game ou Vida Real.
