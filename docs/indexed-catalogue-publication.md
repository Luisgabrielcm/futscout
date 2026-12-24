# Projeções indexadas do catálogo

As consultas públicas podem ler os escalares do elenco em `futscout_read`, compartilhado pelas instâncias da aplicação. A versão do elenco é o SHA-256 do arquivo selecionado e verificado pelo deployment. As referências estáticas de potencial e de mercado têm chaves próprias, derivadas do conteúdo. As consultas mantêm o cruzamento por ID EA, ID interno e data de nascimento. Os dados econômicos correntes e as regras de elegibilidade continuam sendo lidos das suas fontes vigentes.

A migração cria estruturas aditivas. Seu processo de ativação exige que o backup, o destino e as permissões sejam comprovados pelo operador de migração. O aplicativo usa a conexão pooled. A partir da revisão que introduz o índice, os deployments de Production e seus sucessores usam a projeção por padrão. Os ensaios locais podem usar `FUTSCOUT_INDEXED_CATALOGUE_READS=1`. Uma geração ausente interrompe a consulta que depende dela. O pacote de migração e os scripts administrativos ficam fora do artefato de código homologado pelo promotor. Aplique a migração e prepare a seleção ativa antes de validar o candidato protegido.

## Geração e publicação

1. O promotor verifica o deployment e o arquivo do elenco. Sua chamada autenticada `runtimeProof` chega ao hostname exclusivo do candidato. O backend confere o ID do próprio deployment e o hostname, verifica o elenco vinculado e prepara as projeções na mesma transação da atestação. Essa operação usa o writer existente e o journal de requisições. Nenhum acesso direto do promotor ao PostgreSQL é necessário.
2. A admissão e a promoção continuam passando pelos controles do promotor. Confira o recibo da geração e execute as jornadas públicas do candidato protegido depois da atestação. Nenhuma publicação de jogadores é feita pela preparação.
3. Para preparar uma geração anterior ou executar um ensaio isolado, o operador do banco pode rodar `node --import tsx scripts/prepareIndexedCatalogue.ts <arquivo> <sha256> <cluster> <oid>`. A rotina exige `DIRECT_URL` e compara as duas identidades do banco antes de escrever. A operação tem checkpoint transacional e a repetição produz o recibo da mesma geração.
4. Os escritores de competições e temporadas persistem o resultado validado antes de atualizar os ponteiros na transação existente. A regressão para um ponteiro anterior reutiliza sua projeção. Publicações antigas podem ser lidas pelo caminho anterior quando ainda carecem de projeção. A identidade e a data de validade continuam sendo conferidas no runtime.

## Reversão

Reverter um deployment seleciona o SHA anterior. Reverter uma competição ou temporada seleciona o ID anterior e atualiza a revisão pelo procedimento existente. O cache local de competições permanece vinculado a esse ponteiro e a sua revisão. As tabelas de projeção são append-only e retêm as versões necessárias para reversão.

Use uma nova versão de relação ou de projeção sempre que mudar a serialização ou as regras de compilação. Compare os resultados dos dois leitores e repita as rodadas de capacidade antes de habilitar a opção no domínio público.
