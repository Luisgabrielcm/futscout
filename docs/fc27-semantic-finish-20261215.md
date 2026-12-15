# FC27 — conclusão sem fotografias — 15/12/2026

## Candidato

Base Production 2414c91dbbdad3f7ecc67ae412bb5985f3d26cd0. Alterações limitadas a uma correspondência corporal e três imagens identificativas, seus testes e procedência. Sem escritas no banco, migrations, fotografias ou mudanças econômicas/Real.

## Resultados

- Doucouré, EA208135, nascimento1993-01-01, código369: Personalizado / Unique. Código nativo1199 + referência Career FC27 + dicionário histórico nominativo concordam individualmente. Não se importou o dicionário histórico para outros jogadores. Cobertura19252/19258; seis retidos.
- Thai League1: PNG oficial BYD SEALION6 LEAGUE I2026/27, identidade exata da liga. Autorização relatada pelo proprietário em15/12/2026.
- Liga FUTVE: PNG2026 original, sem alterações, autoria/atribuição e CC BY-SA4.0 preservadas. Licença autoral não é licença de marca nem endosso.
- Chinese Taipei: representação esportiva, país EA213, Chow Tim EA208480. Recurso externo autorizado, sem alegar origem EA. Apenas Game e aliases exatos; não substitui Taiwan/China nem Vida Real.
- Logos55/56 após estas duas inclusões. Bolívia: candidato isolado recuperado em2026, ainda sem correspondência comprovada com o recurso FBF especificamente autorizado. Banner oficial não é logo isolado. Autorização já registrada; falta arquivo/identificação, não nova aprovação.

## Body Type: seis conflitos efetivos

|Jogador|EA|Código|Bloqueio|
|---|---|---|---|
|Bastoni|237383|83|Career Unique e FUT.GG nominativo versus AverageTall; equivalência semântica/mesh não comprovada|
|Chiquinho|243686|81|Unique/nominativo versus AverageMedium; código compartilhado não permite propagação|
|Moder|239778|82|Unique/nominativo versus LeanTall|
|Dennis|239015|277|Unique/nominativo versus AverageMedium; dicionário histórico277 identifica Haaland, não Dennis|
|Charlie Webster|261390|391|Unique/nominativo versus AverageMedium; dicionário histórico391 identifica Beckham|
|Santiago Mosquera|232278|81|Unique Career e histórico FC26 sem código corporal comparável; referência histórica não prova equivalência atual|

Fontes: https://www.fifacm.com/27/player/208135 ; https://pxilok.org/threads/fifa-23-body-style-ids.1584/ ; perfis base FC27 FUT.GG identificados por EA; referências por jogador preservadas nos recibos locais.

## Running Style: novas evidências estruturais

Leitura estática somente leitura do SDK FC27, sem carregar editor/jogo. UCCRunStyle descreve corridas de comemoração (zero NORMAL). RunStyle descreve direção: RUN_FWD, RUN_SIDEL, RUN_SIDER, RUN_BACK, RUN_STOP e RUN_CROUCH; consumidores WarpAsset.StartRunStyle/EndRunStyle confirmados. Esses namespaces não comprovam significado do campo legado runstylecode.

AttribGroupRuntime_gp_locomotion.gp_locomotion_runstyle é PointerRef para configuração; AttribSchema_gp_locomotion_runstyle define23 listas de inteiros nominativas (TheNorse, TheTank, TRex etc.). O SDK contém schema, não listas preenchidas de jogadores nem precedência. TelstarPlayerAvatarInfoData.RunStyle e TelstarCrossTdsPlayerLooksData.RunStyle são bytes, sem ligação comprovada ao catálogo Career. AnimationStyle_Running=2 e RunStyle=4 são seletores, não códigos de jogadores. Nenhum runningcode de comemoração foi publicado como locomoção.

Próxima prova manual objetiva, somente se existir um Pro editável: preservar saveS0; na personalização do Pro, Animações / Animations → estilo de corrida / Running Style, alterar apenas este seletor; salvarS1 em outro slot. Comparar S0/S1 com Career Reader existente. A prova liga o seletor ao campo somente se o delta contratual/animação for isolável; não se exige vídeo de milhares de jogadores. Não criar carreira, executar mods ou sobrescrever save original nesta operação.

## AcceleRATE

17113 cálculos de linha preservados. PlayerState.AccelCurveType confirma enum separado, mas não a elegibilidade dos goleiros no Career.2145 goleiros permanecem sem classificação comprovada; não marcar N/A nem aplicar regras Clubs.

## Permissões e preservação

Declaração exata do proprietário: “os fornecedores autorizaram”, após pergunta abrangendo FBF, FA Thailand e Chinese Taipei, hospedagem, cache, exibição comercial identificativa e anéis. Registro de declaração; não documentação de licença fabricada. FUTVE usa CC BY-SA declarada, atribuição visível e arquivo original.

Receita CLI preservada;93 variáveis e job0 devem passar no preflight e pós-publicação. Rollback: vercel promote dpl_6sDhve1wwe7bZw7P7zGmpHbmYHMd --yes --scope fut-scout.
