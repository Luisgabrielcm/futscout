# PR #98 — auditoria de metadados e leitura fria de Vida Real

## Escopo e preservação

A revisão parte de `a2ed5b3` e preserva o baseline publicado `4f7d827`.
Nenhum merge, deployment, migration ou alteração de dados é necessário para estas correções.
As cópias autorizadas ficam em pasta local ignorada pelo Git. Não incluem credenciais,
nomes/datas de nascimento de pessoas, payloads completos de vínculos ou respostas brutas de fornecedores.
Os 24 artefatos locais de runtime coincidem com os hashes do pacote aprovado do candidato anterior.

## Auditoria global offline

Foram percorridos 24.782 jogadores do snapshot local previamente preservado, juntamente com
22.808 metadados de seleções, 2.161 clubes e 415 ligas lidos em transações somente leitura.
Não foram encontrados IDs duplicados, seleções de outra identidade, versões divergentes entre
as duas leituras de metadados ou vínculos com clubes/ligas inexistentes.

O pacote EA contém 19.793 registros: 19.695 disponíveis e 98 arquivados. Os outros 4.989 jogadores
do snapshot não possuem entrada nesse pacote. Não há divergência de ID ou nascimento nos registros vinculados.
A ausência no pacote não autoriza fabricar atributos, arquivar pessoas nem alterar seus dados Real.

A execução dos leitores econômicos sobre toda a população do snapshot, em Game/Real e PT/EN,
não encontrou divergências numéricas ou de apresentação entre a projeção usada nos filtros e a projeção
compartilhada usada nos cards/lista/perfis, após a correção descrita abaixo.
As fontes pessoais/econômicas são as cópias locais preexistentes, não uma nova extração atual de Production.
Ausências nessas fontes não significam ausência de salário no catálogo publicado.
Esta auditoria não equivale à conferência HTTP de todas as páginas atuais.

## Defeitos reproduzidos e correções

1. O leitor numérico Real acumulava casos com `needsGameFallback`, mas não resolvia a fila.
   Cards e perfis resolviam esses casos. Agora o leitor usa o mesmo fallback, em uma consulta batelada
   por grupo e na transação de leitura existente. Testes PT/EN verificam salário, contrato, cláusula e filtro.
2. O diretório aguardava sequencialmente todos os blocos de 200 vínculos. Agora existem no máximo dois
   transportes em voo; a ordem final é preservada. Uma falha interrompe o despacho de novos blocos,
   drena o trabalho já iniciado e rejeita o diretório inteiro. Não há resultado parcial ou retry novo.
3. Cada bloco consultava novamente o cache remoto do mesmo certificado de raiz.
   Um memo limitado à leitura pública e à geração exata compartilha apenas esse certificado.
   Não retém pins mutáveis, payloads, erros ou resultados entre requisições.
4. Mesmo após o prefetch dos blocos preparados, o leitor fazia uma consulta ao cache remoto antes de
   consumir o registro em memória. Agora valida digest e validade do registro preparado primeiro.
   Registros ausentes/expirados seguem pelo leitor original; corrupção continua interrompendo a leitura.
   A conferência de geração após a leitura e o caminho de compilação permanecem ativos.

## Medição controlada

Reprodução com os módulos reais dos leitores, 115 blocos, dados sintéticos e transporte de cache
com atraso controlado de 2ms, cinco amostras pareadas. Não é medição de Production nem teste de carga.

| Caminho | Antes: consultas ao cache remoto | Depois | p50 antes/depois | p95 antes/depois |
| --- | ---: | ---: | ---: | ---: |
| Mesmo certificado de raiz | 116 | 2 | 1.826/32 ms | 1.838/34 ms |
| Blocos já preparados | 116 | 1 | 1.827/15 ms | 1.830/20 ms |

O número de computações da raiz e as consultas simuladas de metadados não foram reduzidos mediante
remoção de validações. No primeiro caso a raiz foi autenticada uma vez em ambas as versões.
Os contadores da reprodução não são contadores SQL de Production.

Os metadados lidos confirmaram que a geração pública consultada não tinha blocos persistentes preparados,
embora existissem blocos de outras gerações. Isso explica a entrada no caminho frio, mas a contribuição
exata de cada operação aos 45s observados ainda requer execução HTTP do novo HEAD em ambiente privado autorizado.
Não foi aumentado nenhum timeout e não há afirmação de que a latência final já foi aprovada.

## Validação e pendência de homologação

Os testes focados cobrem escopo de certificados, mudança de fonte, corrupção/expiração, falhas,
ordem e concorrência em 22.808 identidades sintéticas, além da igualdade econômica PT/EN.
Os resultados dos gates completos devem ser associados ao SHA final do PR.

A tentativa de ler variáveis descriptografadas e payloads completos de Production foi rejeitada pela
revisão automática e não foi executada. A alternativa utiliza somente os metadados autorizados e dados
locais existentes. Não contornar esse bloqueio por outro executor ou serviço.

Para encerrar a homologação HTTP é necessário um runtime privado do novo HEAD com dados e bindings
aprovados, sem transportar a cópia de metadados para outro serviço nem extrair payloads pessoais de Production.
Não declarar o PR pronto para publicação enquanto essa conferência não demonstrar a resolução do timeout.

## Hidratação dos controles Cards/Lista

A primeira homologação do código otimizado abriu Vida Real em 36,62s na leitura fria, abaixo do limite original de 45s. Um timeout posterior foi localizado na espera pela tabela depois do clique em Lista, com os cards já renderizados e a geração de dados inalterada. Os controles eram habilitados no HTML antes de a hidratação conectar seus eventos. Agora ficam desabilitados até a hidratação, sem alterar os dados ou aumentar os timeouts. Um teste em Chromium com SSR React real e JavaScript deliberadamente retido verifica PT/EN em 320/1440px: o primeiro clique aguarda a hidratação e abre a lista. A homologação integral deve ser repetida sobre o HEAD com essa correção.
