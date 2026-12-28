# Confederações e convocações Game

Navegação: `/[locale]/confederacoes` → confederação → ID EA da seleção. PT/EN compartilham as mesmas identidades e os componentes do catálogo. Esta área é exclusivamente Game; `/selecoes` continua sendo o diretório de todos os jogadores por país/nacionalidade, em seus contextos existentes.

## Evidências e limites

O inventário local de Squads FC27 1202 contém 51 seleções masculinas na competição internacional nativa, cada uma com 26 vínculos `teamplayerlinks`. Os 1.326 IDs e respectivos vínculos coincidiram exatamente com `gameNationalTeams` da seleção autenticada do catálogo. A associação geográfica de uma confederação não é evidência de convocação.

O arquivo `lib/fc27GameNationalTeams1202.json` contém somente IDs e nomes das seleções e a quantidade de vínculos nativos. Não contém jogadores, salários ou payloads privados. A utilização depende da correspondência integral de edição, versão, snapshot e origem já estabelecida em `eaLeagueDirectoryEvidence`. Outra edição ou versão não reutiliza este inventário silenciosamente: apresenta indisponibilidade até uma nova conferência.

| Confederação | Seleções comprovadas |
| --- | --- |
| UEFA | 27 |
| CONMEBOL | 8 |
| Concacaf | 2 |
| CAF | 5 |
| AFC | 8 |
| OFC | 1 |

As contagens do diretório são explicitamente **vínculos Game comprovados**, não uma promessa de disponibilidade pública de todos os jogadores. A página da convocação consulta o leitor central de jogadores, que aplica identidade pessoal, visibilidade, ordenação e paginação. Exibe separadamente disponíveis/total nativo e resultados dos filtros. Nenhuma busca de nome ou nacionalidade acrescenta membros. IDs pessoais ambíguos, vínculos múltiplos/conflitantes, nomes de seleção divergentes e registros arquivados não são aceitos.

Os estados são completo, parcial e indisponível. Filtros que eliminem resultados não transformam uma convocação completa em incompleta; a cobertura sem filtros é conferida separadamente quando necessário. Não se inferem titulares, reservas, uma convocação atual da Vida Real ou disponibilidade em um modo de jogo específico além do vínculo do elenco nativo verificado.

## Leitores, apresentação e estado

Reutiliza `selectedEaCatalog`, `getGameNationalRoster` em modo nativo somente, `getPlayers`, `getCountry`, `CountryFlag`, `SquadList`, `SquadSort` e `CatalogPagination`. A opção nativa evita consultar ou combinar vínculos legados de outra versão quando faltam evidências atuais. Não há nova API, fonte de identidade paralela, persistência de vínculos ou escrita de catálogo.

O gate legado `FUTSCOUT_NATIONAL_TEAMS_PUBLIC` permanece intacto. Esta aba não publica nem consulta os lotes antigos não aprovados de `NationalTeamRoster`; utiliza somente o snapshot atual já selecionado e autenticado pelos leitores Game.

Pesquisa e paginação das seleções operam no conjunto completo antes do recorte. A convocação usa filtros e ordenação do leitor compartilhado; o formulário não duplica parâmetros antigos de busca, ordenação ou página. Histórico e retomada preservam a rota da convocação e os filtros Game, sem substituir preferências Vida Real. A troca PT/EN preserva o caminho e a consulta. Bandeiras reutilizam exclusivamente os recursos existentes; não são baixados novos arquivos.

## Correção local bloqueada

A correção anterior de link de bandeira/indicador de hover não faz parte desta entrega e não foi copiada de outros checkouts. `CountryFlag`, `connectedNavigation`, `PlayerHeader` e os estilos de hover existentes permanecem iguais à base remota. Os novos links são próprios da nova hierarquia; links de bandeira existentes não são redirecionados. Não há dependência dessa correção para abrir a aba. Uma mudança futura desses links continua sujeita ao bloqueio e à revisão correspondentes.

## Publicação

PR revisável, CI, testes privados e jornadas reais PT/EN em desktop/mobile são necessários. Esta documentação não constitui admissão operacional nem aprovação de novos direitos. Reutilizam-se os bindings e dados previamente aprovados; não se alteram classificações de direitos. Publicação apenas pelo promotor exclusivo, com seleção e predecessor reconciliados, aprovação exata, recibos REGISTERED/PUBLISHED e journal concluído. Se um gate ou admissão falhar, manter Production intacta e relatar o impedimento. Nenhuma migration, importação, alteração de jogador ou chamada paga é necessária.
