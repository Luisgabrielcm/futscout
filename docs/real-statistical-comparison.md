# Comparação estatística profissional — Vida Real

## Leitor e categorias compartilhados

`services/realStatisticsRead.server.ts` fornece observações por ID interno; verifica o digest do registro persistido e reutiliza somente caches API-Football com ID e nascimento correspondentes. Perfis e comparação consomem a mesma projeção. Clubes, ligas, buscas e Scout IA devem reutilizar esse leitor em lotes, sem leituras paralelas de campos brutos nem conversão do overall em nota real.

A comparação carrega estatísticas somente no contexto REAL. Os demais leitores de cards não recebem payloads estatísticos adicionais. Os pares clube/temporada do cache usam o índice composto existente; nenhuma consulta ao fornecedor ocorre durante a navegação. Novas observações persistidas entram automaticamente na próxima leitura; não há cache global independente da publicação ou do rollback.

Categorias: utilização, nota média, gols, assistências, finalizações, passes, defesa, duelos, dribles, faltas, cartões e pênaltis. Defesas, gols sofridos e pênaltis defendidos são recuperados quando a fonte armazenada realmente os contém. O campo bruto `passAccuracy` mantém a restrição anterior de unidade não comprovada; não é apresentado como percentual ou passe completo por inferência.

## Escopo, transferências e notas

A [documentação do fornecedor](https://www.api-football.com/documentation_v3) define estatísticas por jogador, equipe, competição e temporada, incluindo equipes diferentes após transferências. A seleção utiliza IDs do fornecedor, não nomes semelhantes ou IDs EA.

Observações repetidas do mesmo escopo não são somadas. Snapshots conflitantes sem precedência comprovada ficam indisponíveis. Os períodos por equipe permanecem selecionáveis. Totais combinados só existem para equipes distintas da mesma competição/temporada e da mesma coleta verificada. Qualquer componente desconhecido permanece desconhecido no total. Sem essa prova, não é apresentado um total entre clubes.

A nota é exclusivamente o rating fornecido. Não se calcula média entre equipes sem a quantidade de partidas efetivamente avaliadas. Rating zero associado a zero partidas não vira uma avaliação. Os eventos iguais a zero continuam zero; ausência continua `null`. Taxas por 90 minutos exigem minutos positivos. Nota, partidas, titularidades e minutos não são divididos por 90. Não se usa overall, atributos ou notas simuladas do Game.

Temporada, competição/equipe e modo são preservados na URL e na memória de navegação já existente. As temporadas cruzadas e de calendário mantêm as regras compartilhadas de apresentação; nenhuma temporada é renomeada pelo ano da consulta.

## Auditoria inicial somente leitura

Em 24/12/2026 UTC: 378 registros em PlayerRealLifeStat, 133 jogadores, 332 ratings brutos, 332 registros com passes, 279 com desarmes, 249 com interceptações e 324 com duelos. Há 23 caches de elencos armazenados, com 1.156 entradas. Esses números descrevem o armazenamento, não cobertura completa nem validação de cada valor. Os recibos privados de auditoria mantêm contagens por campo e temporada, zeros, proveniência e conflitos. Nenhuma nova consulta paga foi executada.

A comparação traz a relação estatística na leitura de jogadores já necessária para o par. A projeção utiliza os metadados de identidade dessa mesma consulta; não repete a busca de Player para obter estatísticas. Esse carregamento é opt-in exclusivamente para a comparação REAL, mantendo cards, favoritos e comparação Game sem a relação estatística adicional.
