# Verificação semanal do catálogo EA FC

Preparado em 16/12/2026 sobre Production0465254. Não ativado em Production. O job de clubes, as variáveis e os dados existentes não são modificados por este worker.

## Operação

```powershell
node --import tsx scripts/runEaWeeklyCatalog.mts C:\caminho\weekly.config.private.json --manual
node --import tsx scripts/runEaWeeklyCatalog.mts C:\caminho\weekly.config.private.json --scheduled
```

O modo agendado só consulta a fonte após604.800.000ms desde o último sucesso. O manual ignora somente o intervalo, mantendo os controles de integridade e identidade. Agendamento preparado: quarta-feira09h, America/Cuiaba, semanal, PAUSADO até aprovação de ativação. O agendamento quinzenal antigo e todos os demais jobs permanecem pausados/intocados.

Configuração privada: schemaVersion1, autoWrite=false, storageDir, manifestUrl, assetBaseUrl, baselineFile, catalogueFile, expectedSchemaHash, readerModule, readerModuleSha256, metadataFile, metadataSha256 e playerNamesFile. Caminhos relativos são resolvidos pelo arquivo de configuração. Não incluir configuração privada, dados, URLs de banco ou credenciais em commits.

## Fluxo existente reutilizado

1. Manifesto EA oficial PC64/main, TLS normal, sem credenciais, redirects ou endpoints inventados.
2. Referência exata do pacote, revisão numérica e schema registrados pelo próprio manifesto. Campos FUT são ignorados.
3. Cache de bytes originais imutáveis por versão, SHA256, limite16MiB. Metadados limitados a512KiB e descompressão a32MiB.
4. Rotina RefPack1199 existente com I/O separado e parser eafc-db-kit já instalado. Não há novo parser, instalação ou reextração do1199. Fingerprints vinculam leitor e descritor existentes. Qualquer warning, schema diferente ou contagem divergente bloqueia a fonte.
5. Adaptador `trackCareerReaderPlayers`, snapshots e comparação por ID existentes. Inclui sete posições, nove slots FC IQ, flags originais de PlayStyles, todas as associações de equipe e diferenças nos demais campos nativos. Nunca escolher a primeira equipe como clube.
6. Preparação local do plano, nomes, biografia nativa, corpo, cálculo FutScout AcceleRATE e filas de enriquecimento. Planos de dados Real e recursos visuais permanecem independentes; reutilizar associações validadas, sem buscar em massa fotografias antigas. Ausências não são preenchidas por suposição.

## Proteções

- Fonte incompleta não gera remoções. População feminina é arquivada, sem inclusão na fila masculina.
- IDs duplicados, divergências de nascimento/gênero e regressão de versão ficam retidos; não substituir identidade por nome ou slug.
- `ADDED` significa adicionado desde o baseline. Retorno exige histórico oficial compatível ou seleção previamente indisponível comprovada. Cadastro já existente sozinho não prova retorno aoFC27.
- Plano de remoção preserva perfil, URL, fotografia, favoritos, histórico, economia e últimos dados Game. Textos preparados: “Não está mais no EA FC 27.” / “No longer available in EA FC 27.” Real permanece independente.
- Sem novo pacote: uma leitura de manifesto, nenhum parse ou escrita de catálogo. Fora do intervalo: zero chamadas.
- HTTP403/429, schema diferente, alteração de arquivo em cache ou revisão repetida com URL diferente interrompem a aquisição sem retries automáticos.
- Lock exclusivo e recibo PENDING/CONFIRMED. Nunca remover lock abandonado ou repetir operação indeterminada sem reconciliação. Conflitos individuais não bloqueiam os demais candidatos.
- Nenhum cliente de banco, writer, migration, variável ou comando de deploy faz parte do worker. Apenas o preflight separado faz leitura READ ONLY.

## Limite atual e ativação

Este candidato automatiza **aquisição, comparação e staging**, não publica automaticamente no catálogo. A publicação ainda deve integrar o plano ao writer/seleção Game existente, confirmar escopo de atletas reais, resolver os seis conflitos e preservar exceções de identidade previamente aprovadas quando aplicáveis. Não acionar a sincronização ampla legada para contornar esse gate. Inclusões reais, projeção Game, ativos e economia têm controles e unidades próprios.

Antes de ativar: aprovar custos e escopo, reconfirmar HEAD/deployment e baseline selecionado, atualizar a captura de identidades, ensaiar os patches reais e rollback com o writer existente e validar a UI PT/EN de disponibilidade. A mudança de fonte deve atualizar conjuntamente o baseline das informações nativas e seus índices; não misturar um público1202 com overrides fixos1199. Não há migrations ou publicação produtiva nesta etapa.

Rollback preparado: selecionar o snapshot Game anterior com versão esperada, preservando observações e cadastros. Nenhuma exclusão ou rollback de Vida Real. O JSON do plano contém os dois snapshots e a referência de rollback.

## Custos observados e previstos

- API paga/créditos: zero nesta operação; nenhuma contratação.
- Verificação sem nova revisão: uma chamada EA e aproximadamente8KiB de manifesto por execução semanal, cerca de4–5 chamadas/mês. Execuções manuais adicionam uma chamada cada.
- Nova revisão: mais uma chamada para o pacote;1202 tem3.891.265bytes comprimidos e10.797.284bytes descomprimidos. O cache1202 desta implementação contém aproximadamente147MB em JSON/plano/binário; dimensionar retenção antes de deixar a rotina permanente.
- Inferência/execução do agente agendado usa a franquia Codex existente; preço por execução não foi informado pela plataforma e não é tratado como custo zero. Não há custo Vercel adicional enquanto não houver deployment/execução em Production.
- Enriquecimento externo não tem orçamento automático aprovado aqui. Filas não autorizam comprar créditos, planos ou contratar fontes.

## Evidência real

Pacote oficial1202 obtido do manifesto autorizado; arquivo contém20261215 no nome, sem presumir data individual/publicação. Hash970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1;22246 registros, metadados completos, nenhum warning.

Preparação real e recibos ficam em `audit/output/fc27-weekly-catalog-20261216/` do workspace principal. O primeiro worker real retornou PREPARED_NOT_PUBLISHED usando o pacote já armazenado e apenas uma leitura do manifesto. Uma repetição manual retornou UNCHANGED_NO_CATALOGUE_WRITES e o modo agendado retornou NOT_DUE com zero chamadas. Não confundir essa prova com publicação ou ativação de escrita.

## Fidelidade ao elenco oficial

O elenco oficial masculino do EA FC é a fonte de verdade de Game. A comparação verifica todas as tabelas e campos nativos decodificados, incluindo adições, remoções, zeros explícitos e novos tipos. O recibo inventaria mudanças de esquema. Um CRC desconhecido exige metadados de leitura compatíveis e o significado dos campos precisa de evidência antes de chegar à projeção pública.

O perfil Game, o catálogo e a comparação usam a mesma seleção versionada, com vínculo por ID EA, ID interno e nascimento canônico. A publicação aplica posições, atributos, familiaridades FC IQ e PlayStyles de maneira autoritativa. Códigos nativos com interpretação pendente ficam identificados no recibo. Informações derivadas são recalculadas com as regras aprovadas e continuam rotuladas como cálculos. Running Style permanece suspenso.

O processamento semanal e manual prepara a atualização sob o mesmo protocolo de publicação e recuperação. Lacunas externas e complementares seguem na fila de enriquecimento. A seleção mantém perfis históricos, URLs, favoritos e Vida Real independentes. Um retorno reutiliza o cadastro existente.

A EA confirma `icontrait2_2` como Footwork+. No Squads 1202, o único portador masculino na seleção pública é Wladimiro Falcone (EA 210676). O leitor aplica a máscara ao dado nativo do atleta e mantém `trait2_4096` sem nome até haver evidência semântica. [Catálogo oficial da EA](https://www.ea.com/games/ea-sports-fc/ratings/abilities-ratings/footwork/play-style-plus/icontrait2_2)

O ano de contrato do Squads tem precisão anual. Quando houver um ano diferente na observação Career, o perfil Game mostra também o ano do elenco e sua versão. Salários e cláusulas brutos exigem evidência de unidade monetária e de contexto. Zero nos campos brutos continua inconclusivo, e o valor de mercado observado em Career tem origem própria.

Remuneração semanal corroborada pode aparecer como referência adicional do Game quando o mesmo valor positivo é observado no Squads e em um save Career com moeda confirmada e periodicidade validada. A referência é vinculada ao hash da evidência, ao elenco e à identidade com clube e ano do contrato consistentes. O valor principal previamente publicado permanece. A preparação de outro elenco exige corroboração própria.
