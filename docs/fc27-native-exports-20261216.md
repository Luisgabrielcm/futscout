# FC27 — recursos exportados manualmente — 16/12/2026

## Escopo e base reconciliada

Os sete arquivos foram copiados byte a byte de Downloads para originals, com SHA-256 e verificação de preservação dos originais. Declaração de procedência: exportação manual do proprietário via FET2.3.0 do FC27. Os XMLs comprovam tipos e conteúdos; não codificam a revisão numérica do elenco ou a edição em todos os campos. Não se afirma que os exports sejam um snapshot1199. As associações publicáveis são vinculadas às identidades já validadas desse baseline.

Production atual identificada em a34d8371db282176d482279d8b6325b0b9d254cb, deployment dpl_Hu8RRBy1pbUHGhEMLKFm8dBxr5jy. Esse merge incorpora d9825c2 e a frente de clubes/competições. O checkout foi avançado somente por fast-forward. A receita da publicação concorrente e a receita DPAPI local têm o mesmo digest2952e9809e82058e822c8a587c1b0736c79e32ddc554ba8338fc09795f0ce348,48 valores de aplicação,93 nomes no deployment e job0. Não se executou migration nem alteração de configuração.

## Arquivos e formatos reais

|Arquivo original|Bytes|Formato identificado pelo conteúdo|SHA-256|
|---|---:|---|---|
|gp_locomotion_runstyle_runtime.xml|7179|FET_EBX_XML|7e190b163a979b42cc20911e2b0625fd51761fe6c07ebd37e1733c088398879a|
|gameplay_bodytype_data_asset.xml|386692|FET_EBX_XML|a13f1a01f883ae193253c6f2d48ef2ea8733b0c86b30da6b24d72e56e8285031|
|pm_playerattribute_accelcurvetype_runtime.xml|1409|FET_EBX_XML|fe6f8fcba84a835ebee940e854b7b9eb801cbfaa763f6142f4404fb544ead3b3|
|ReleaseClause.ini|10361|INI|a9e84b9d43a49a477c9d4f924388301b9f6dfb62ec53db8bf0971929aa3890b5|
|TransfersPlayerContract.ini|276|INI|9daa86f3c41957c8d14308df4bdf47982d516cac2dec677761d8105cb23ee3ab|
|playercontract.ini|3199|INI|500c2cb43975e8070936b32dd5c6cfc68d034779357f34a2dd52b8945ce8ad04|
|TransferClausesConfigData.ini|4695|CSV_COMMA_DELIMITED|6ce0807985e96f4ff0246551f89fd5f6f6ada7e5ab4624e738793dd69bc0bfeb|

O nome literal TransferClause.ini não foi localizado em Downloads. O arquivo recém-exportado encontrado é TransferClausesConfigData.ini, com172 registros de9 colunas, delimitador vírgula, cabeçalhos de blocos e comentários //: é conteúdo CSV, não INI. Não foi renomeado ou alterado. Sua natureza corresponde à configuração de negociação de cláusulas de transferência; não é uma lista de multas rescisórias individuais. Não contém identidade de jogador ou uma avaliação monetária por EAID.

## Running Style — fatos nativos publicáveis

Recurso Fifa/Attribulator/Gameplay/groups/gp_locomotion/gp_locomotion_runstyle_runtime; tipo AttribSchema_gp_locomotion_runstyle; partition/instance daece244-a034-0a3c-a113-f54e5e885af3. As23 listas explicitamente PlayersWith...RunStyle possuem177 IDs únicos, sem um mesmo ID em duas listas.125 pertencem aos19258 prioritários; os52 restantes ficam fora desta publicação (51 ausentes do baseline analisado e Marcelo176676 classificado Classic). Não se associa um índice de animação aos números: os valores125 recuperados coincidem com IDs EA já validados, incluindo controles Koundé241486, Rüdiger205452, Casemiro200145 e Mendy228618.

A publicação identifica ASSOCIAÇÃO EXPLÍCITA À LISTA NATIVA, não garante qual animação prevalece em cada estado do motor. Isso aparece no campo e na procedência pública. Não são corridas de comemoração, nem interpretação de runningcode1/2, nem cálculo por atributos.

|Lista|IDs nativos totais|Prioritários|
|---|---:|---:|
|PlayersWithHeadDownRunStyle|5|2|
|PlayersWithTheNorseRunStyle|4|4|
|PlayersWithElbowsOutRunStyle|3|1|
|PlayersWithTRexRunStyle|2|2|
|PlayersWithTheGeneralRunStyle|15|10|
|PlayersWithTheBuzzRunStyle|19|15|
|PlayersWithGotGameRunStyle|9|8|
|PlayersWithArchedBackRunStyle|9|5|
|PlayersWithTheRisingStarRunStyle|4|4|
|PlayersWithTheDasherRunStyle|18|12|
|PlayersWithTheTankRunStyle|4|3|
|PlayersWithMorningSunshineRunStyle|2|2|
|PlayersWithTheCaptainRunStyle|11|8|
|PlayersWithTheElPatoRunStyle|24|15|
|PlayersWithTheTurtleRunStyle|0|0|
|PlayersWithTheMatildaRunStyle|0|0|
|PlayersWithTheLionessRunStyle|0|0|
|PlayersWithThePhonzRunStyle|0|0|
|PlayersWithPeacockRunStyle|15|10|
|PlayersWithStraightArmRunStyle|0|0|
|PlayersWithDartingStrikerRunStyle|19|14|
|PlayersWithFreightTrainRunStyle|14|10|
|PlayersWithTheOlympianRunStyle|0|0|

Cobertura de associações nomeadas:0→125/19258 (0,65%). Os19133 restantes continuam sem estilo individual confirmado, não classificados como Default ou sem animação. Seis listas vazias são preservadas como configuração vazia deste recurso, não uma conclusão universal sobre o jogo. Nomenclatura inglesa original preservada; traduções PT do FutScout registradas separadamente. Lista nominal completa: running-players.csv.

### Cadência e parâmetros gerais

StarPlayerSlowCadence contém262330,246272,239085 e231747; escala0.9. Na prioridade: Haaland239085 e Mbappé231747. StarPlayerFastCadence contém243404 e232656; escala1.1. Na prioridade: Theo Hernández232656. São três correspondências adicionais, sem um estilo nomeado nas listas, totalizando128 jogadores com alguma associação nativa. A UI mostra escala de configuração, não uma medição de passos por segundo.

Parâmetros integrais:

- MidSkinnyMaleWeight = 75
- ShortSkinnyFemaleWeight = 57
- TallSkinnyFemaleWeight = 66
- FemalePlayerHeightShort = 1.66
- SlowJockeyWeight = -0.15
- MalePlayerHeightShort = 1.78
- StarPlayerFastCadenceScale = 1.1
- MalePlayerHeightTall = 1.84
- ShortSkinnyMaleWeight = 70
- DribbleLimitedLayersMultiplier = 0.5
- StarPlayerSlowCadenceScale = 0.9
- TallSkinnyMaleWeight = 80
- MidSkinnyFemaleWeight = 62
- FemalePlayerHeightTall = 1.72

DribbleLimitedLayersIndicies contém16,18,19: esses são índices de camadas, não IDs EA. DribbleLimitedLayersMultiplier=0.5 e SlowJockeyWeight=-0.15 não foram interpretados como estilo de jogador. Os limiares1.78/1.84 e pesos70/75/80 são compatíveis com altura em metros/peso corporal usual, mas o XML não documenta consumidor, unidades ou comparadores. Não foram inventados estilos genéricos a partir deles. As listas de cadência e as demais condições podem coexistir com seleção por corpo/estado; faltam o grafo e a precedência.

## Body Type —330 registros processados

245 registros com Gender0 e85 com Gender1. O único campo de unidade explícita é _HeightInCm. O recurso é BodyTypeDataAsset, contém uma lista BodyType de estruturas numéricas, não um dicionário de nomes Lean/Average/Unique. Name está vazio; a procedência da exportação é registrada sem inventar caminho interno.

|EA|Código nativo do jogador|Entradas masculinas com chave numérica igual|Altura estrutural do registro|Classificação semântica|
|---|---:|---:|---:|---|
|237383|83|1|179.96 cm|Não comprovada|
|243686|81|1|183.16 cm|Não comprovada|
|239778|82|1|180.67 cm|Não comprovada|
|239015|277|1|194.69 cm|Não comprovada|
|261390|391|1|180.01 cm|Não comprovada|
|232278|81|1|183.16 cm|Não comprovada|

Encontradas entradas81,82,83 para ambos os sexos;277 e391 também possuem registros masculinos. Isso é nova evidência de parâmetros estruturais, mas o arquivo não identifica Bastoni, Chiquinho, Moder, Dennis, Webster ou Mosquera por EAID, não nomeia meshes e não contém a regra de tradução de players.bodytypecode. Igualdade numérica ou posição na lista não é suficiente para afirmar o vínculo.

Comparação com os19252 publicados:10384 têm uma chave _BodyType numericamente igual em uma entrada masculina; códigos3,4,5,6,7,8,9 não têm chave numérica igual neste recurso, embora sejam códigos de classificação já usados no catálogo. Isso demonstra por que não se deve usar um join cego por igualdade/índice para substituir as classificações. Não representa8868 erros comprovados. Nenhuma divergência semântica contra os dados publicados foi comprovada.

Resultado:19252/19258 tipos interpretados preservados; seis continuam retidos. Os330 registros e as oito entradas de controle foram preservados em body-comparison.private.json/parsed.private.json. Falta a ligação do seletor/código para essas estruturas e seus nomes/meshes; não se publicou Unique como default.

## AcceleRATE — parâmetros nativos e comparação experimental

Tipo AttribSchema_pm_playerattribute_accelcurvetype, recurso Fifa/Attribulator/PreMatch/groups/pm_playerattribute/pm_playerattribute_accelcurvetype_runtime, partition c556f541-40c2-dcdd-fd5d-4b4eb62c294e. Confirmados os oito valores masculinos:

|Parâmetro|Valor no XML|
|---|---:|
|PureExplosive_MaxHeight|6|
|PureExplosive_MinAgility|0.65|
|PureExplosive_MinAcceleration|0.8|
|PureExplosive_AgilityStrengthDiff|0.1|
|PureLengthy_MinHeight|6.06|
|PureLengthy_MinStrength|0.65|
|PureLengthy_MinAcceleration|0.4|
|PureLengthy_StrengthAgilityDiff|0.04|

O recurso também contém os parâmetros Female, preservados sem aplicar ao catálogo masculino. Não contém campo de inclusão/exclusão de goleiros, unidade da altura, normalização dos atributos ou implementação dos operadores. Não prova que6 seja pés decimais ou que6.06 seja6pés6polegadas.

### Fórmula condicional de compatibilidade — não nova fórmula nativa comprovada

Se h=alturaCm/30.48, atributos normalizados por100, fronteiras inclusivas e Controlled como ramo residual, os predicados seriam: Explosive h≤6, agility≥0.65, acceleration≥0.8, agility−strength≥0.1; Lengthy h≥6.06, strength≥0.65, acceleration≥0.4, strength−agility≥0.04. Com alturas inteiras isso equivale a hCm≤182 e hCm≥185. Esses dois predicados são mutuamente exclusivos porque exigem diferenças opostas positivas; a ordem não muda o resultado nesse cenário. O XML não comprova o ramo residual nem a ordem de execução.

Comparação completa dos17113 cálculos já publicados:

|Hipótese de altura|Escala|Operadores de mínimos|Divergências|
|---|---:|---|---:|
|decimal-feet|100|inclusive|0|
|decimal-feet|99|inclusive|0|
|decimal-feet|100|strict-minima|411|
|feet-inches|100|inclusive|4060|
|meters|100|inclusive|4258|

A hipótese compatível apresenta zero divergências, mas concordância não estabelece unidades/operadores nativos. A alternativa estrita demonstra sensibilidade das fronteiras. Todos os casos divergentes por hipótese estão em accelerate-divergences-experimental.csv. Não foram substituídas as17113 classificações já publicadas. A aplicabilidade aos2145 goleiros permanece UNKNOWN; ausência de parâmetro GK não é N/A nem autorização para Controlled padrão. Para uma fórmula nativa definitiva faltam a conversão da altura, os operadores e a regra de elegibilidade do consumidor pré-partida.

## Cláusulas — interpretação completa do conteúdo disponível

### ReleaseClause.ini

A seção RELEASE_CLAUSE_CHANCE fornece componentes de chance, não uma chance final já calculada. Idade:16→30,20→100,28→80,32→33 (%). A ordenação ascendente está expressa; o comportamento entre idades/fora da tabela não está implementado no arquivo.

Diferença potencial−overall:30→15%,20→33%,13→100%,6→80%,1→60%,0→20%. Comentário explícito: diferenças20..24 usam a entrada20. Clube por estrelas1..5:80,90,85,75,50%. Existem38 entradas por liga; Espanha53→90%, segunda Espanha54→75%, México341→80%, MLS39→70%, Arábia350→10%; default da componente de liga=0. Não se converte esse default em ausência comprovada de cláusula. A forma de combinar os componentes não é fornecida.

A seção RELEASE_CLAUSE_VALUE fornece modificadores percentuais: diferença potencial−overall30→400,20→200,13→125,6→40,1→15,0→0. Clube1..5estrelas→30,30,40,20,10. Mais38 modificadores de liga; default100. AI_MAX_PERCENTAGE_ON_ACTIVATION=130 é descrito como limiar relativo ao máximo permitido para o jogador na ativação pela IA; não é um teto global emEUR.

Não há nesses campos a definição do valor monetário base, a equação que combina os modificadores, a precisão monetária, o arredondamento ou a semente aleatória. Não se assume que400 signifique valor final4×, nem5× por acréscimo de400%. O arquivo evidencia parametrização probabilística e modificadores, mas não comprova a fase de inicialização em que o consumidor roda ou que toda cláusula original é regenerada.

### TransfersPlayerContract.ini

Contém calendário de renegociação/comunicação: email inicial90dias; fase30; frequência de lembrete14; lembrete inicial7; janela de contrato aceito180. SALARY_INITIAL_DEMAND_MAX_ACCEPTABLE_DECREASE=10 define um limite configurado para redução da demanda inicial, sem unidade declarada nessa linha. Não é uma tabela de multas.

### playercontract.ini

Renegociação14dias; aviso de expiração60dias; tamanho mínimo para renovação23 e máximo percentual de liberados15. Duas tabelas de pesos (overall e idade) contêm sentinelas1000 e ajustes percentuais; não se interpretam como overall/idade reais. WPA_TOP/AREA/EXCESS: modificadores de renovação masculinos45,−5,−20; o comentário explicita pares masculino,feminino. Durações acima/desejada/abaixo: Top35/55/10; Area20/65/15; Excess5/60/35.

MIN_PERCENTAGE_TO_EXTEND_EXPIRING_CONTRACTS70; contratos com menos de2anos classificados como expirando; cobertura de extensão90%. VPro: inicial2anos, renovação1, transferência2; lendas3anos; juvenis mínimo3 e máximo7. Não se aplicou isso para alterar contratos de jogadores.

Minutos por função:90/70/50/30/10%; energia baixa50; janela8partidas. Taxas de agente por tier:1=3..10%,2=2..8%,3=1..6%,4=1..4%,5=1..6%. As tabelas definem parâmetros, sem fórmula completa de seleção/negociação.

### TransferClausesConfigData.ini — CSV real

172 registros, todos com9 colunas. Blocos de negociação/aceitação e limites para bônus por temporada/Ballon dOr/artilharia/assistências, parcelas, desempenho, gatilhos, data de transferência, empréstimo de volta, recompra e preferência. Isso é distinto da multa rescisória unilateral do contrato do atleta.

Bônus Achievement: aceitação por diferença deOVRdo clube10/5/−4/−20→60/40/20/0%; Ballon dOr limitesOVR/POT85/80/75/0→50/30/10/0%. Posição/role são enums próprios documentados na tabela (oito combinações), separados de FCEI::PitchArea (Defender0,Midfielder1,Striker2,Goalkeeper3).

Parcelas: opções0/20/40/60/80/100%; número0..7 e acréscimo0/3/6/9/12/15/18/21%. Importância financeira limites2/4/6/8/10→chance40/35/30/25/20%; oferta da IA traz limites para pagamento inicial e número de parcelas; contraproposta reduz entre1e3, sem unidade suplementar explícita.

Bônus por partidas: limites75/50/25/10/1 e probabilidades por tier, incluindo valores0..100; gols/assistências/jogos sem sofrer gols usam40/30/20/10/1 e probabilidades por posição. Limite total de bônus por tier30/40/50/60/40%; multiplicadorAchievement0.5; limiteindividual0.2; aceitaçãoAchievementdecontrato0.4. PayTrigger: WageContributionModifier0.2, MaxTotalContractValuePercentage10, percentuais5/10/15/20/25.

Data de transferência: WPA0/1/2→chance70/50/10. LoanBack: tier máximo1 e WPA0/1/2→aceitação comprador0/20/80. BuyBack: WPA0/1/2→acréscimo50/40/30%. FirstRefusal: WPA0/1/2→execução60/20/0%. Não se importou cláusula de revenda/recompra ou preferência como rescisão.

Todos os parâmetros das três INIs e as172 linhas CSV, sem perda de colunas, estão em contracts-parsed.private.json; originais preservados com hash.

### Comparação com os recibos dos saves

Reutilizados400 registros positivos: STATIC103,A96,B96,C105;122 jogadores únicos. As observações e fontes estão preservadas, sem nova extração. Valores positivos diferem por fonte/carreira; a inexistência de uma observação positiva neste inventário não foi reinterpretada como zero. O controle Ronaldo (50milhões no estático e zero emA/B/C) já está documentado nos recibos anteriores. As novas tabelas oferecem fatores/probabilidades possíveis, mas não identificam qual ramo/seed produziu aquele resultado. Não se afirma que a causa esteja resolvida.

Reprodução fiel: ainda não viável somente com estes quatro arquivos. Faltam o consumidor, o valor-base, combinação das chances/modificadores, contexto temporal/contratual, aleatoriedade e arredondamento. Nem um intervalo monetário nativo garantido pode ser calculado sem essas definições; foram entregues os parâmetros e seus limites, não uma estimativa inventada. Nenhum dado econômico foi modificado ou preparado para publicação nesta operação.

## Logo da Bolívia

Mantido55/56. Nenhum dos sete novos exports contém recurso gráfico da liga. A autorização está registrada, mas não surgiu arquivo isolado identificado que permita publicação. Preservados os candidatos/revisão já feitos; não se repetiram as consultas esgotadas nem se substituiu logo de liga por escudo de federação ou patrocínio.

## Publicação e controles

Candidato limita-se a125 associações de lista nativa e3 escalas de cadência em Game. Os outros campos continuam desconhecidos quando não comprovados. Preservação por hashes: dados econômicos, perfis nativos, BodyType, AcceleRATE, FCIQ, PlayStyles, camisas, logos/bandeiras, schema e componentes da operação concorrente. Sem banco/migration, novos créditos, fotos ou alterações da Vida Real. A publicação utiliza somente a receita CLI existente, mantendo93 variáveis e o estado dos jobs. Resultados efetivos de testes, build, deployment e rollback são acrescentados nos recibos da release.


## Comparação positiva entre fontes já extraídas

|Par|Jogadores com positivo nas duas fontes|Valores iguais|Valores diferentes|
|---|---:|---:|---:|
|STATIC/A|86|84|2|
|A/B|96|96|0|
|A/C|94|94|0|
|B/C|94|94|0|

O cruzamento usa somente observações positivas já disponíveis; células ausentes não são zeros. Lista nominal integral em clause-positive-comparison.csv. Cópia técnica do CSV com extensão adequada: interpreted/TransferClausesConfigData.csv, bytes idênticos ao original .ini.
