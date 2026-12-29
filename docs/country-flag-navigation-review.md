# Bandeira, nacionalidade e convocação

O destino da bandeira de nacionalidade em cards e perfis é o diretório de todos os jogadores do país, no idioma e contexto atuais. Não inclui `squad` nem `nationalTeam`. Por exemplo, França abre `/pt/selecoes/fr?economicContext=GAME&membershipContext=GAME`, e não a convocação `squad=1335`.

Esta revisão preserva esse destino e acrescenta o texto de hover e o nome acessível “Todos os jogadores · França” / “All players · France”. O cursor de link já funcionava em desktop e celular e não precisou de mudança global de CSS. As convocações e os links explicitamente rotulados como seleção permanecem separados, inclusive na aba Confederações.

## Segunda nacionalidade

`Player.nationality` e o leitor `countryService` atualmente representam uma nacionalidade documentada por registro. A lista não é limitada aos convocados, mas não comprova cobertura de segundas nacionalidades. O aviso do diretório torna essa limitação explícita.

Não se deduz cidadania por nome, nascimento, clube, seleção ou divergência entre fornecedores. A inclusão de uma segunda nacionalidade exige referência pessoal explícita, proveniência, isolamento dos contextos e integração ao mesmo leitor usado na busca, nas contagens e na paginação. Esta revisão não inventa essa evidência, não altera jogadores ou vínculos e não cria um índice paralelo.

## Bloqueio anterior e escopo de revisão

O patch e a justificativa específicos da revisão automática anterior não foram recuperados nos registros examinados. Não se atribui o bloqueio a uma causa presumida nem se afirma que foi levantado. O comportamento atual foi reproduzido no domínio público e esta proposta separada é submetida ao fluxo normal de revisão, sem reenviar a alteração anterior por API ou outro caminho.

Production e os arquivos de Confederações são preservados. Este PR não autoriza merge, admissão ou publicação. Uma recusa da revisão automática deve ser mantida e relatada, sem tentativas por canais alternativos.
