# Focos FC IQ — corroboração nominal nativa

As quatro listas restantes foram integradas ao candidato em 14/12/2026. Nenhum código de função, posição, familiaridade ou associação de jogador foi renomeado. O mapeamento das funções permanece `USER_TRANSCRIBED_VISUAL`; a procedência específica destas quatro listas é `NATIVE_ENUM_LOCALIZATION_CORROBORATED`.

| Código visual validado | Função/posição | Símbolos exatos do SDK FC27 | Focos PT / EN |
|---|---|---|---|
|38|Ala+, PE|WG_Winger_Balanced / Attack / Versatile|Equilibrado, Ataque, Versátil / Balanced, Attack, Versatile|
|101|Goleiro++, GOL|GK_Goalkeeper_Defend / Balanced|Defesa, Equilibrado / Defend, Balanced|
|132|Atacante sombra++, MEI|AM_ShadowStriker_Attack|Ataque / Attack|
|141|Centroavante++, ATA|ST_AdvancedForward_Attack / Support / Versatile|Ataque, Apoio, Versátil / Attack, Support, Versatile|

A ponte usa a posição/função previamente validada, os nomes completos dos membros do enum `TacticalRoleType`, a tradução inglesa já existente no FutScout e a localização FC27 decodificada. Não usa a posição de um slot, o ordinal do enum, números de stringIDs como códigos de jogador ou simplesmente uma cópia da contraparte +/++. Os 39 pares com listas já disponíveis coincidem, mas essa coincidência é apenas controle adicional.

O parser existente `FifaDatabaseService` leu o template local `eafc-db-kit 1.1.0/templates/FC 27/loc/eng_us.db` com seu XML. Foram preservados 115.843 registros de localização com `table`, `stringid`, `sourcetext` e `hashid`. `IQ_ROLE_1` identifica Goalkeeper, `_16` Winger, `_20` Shadow Striker e `_24` Advanced Forward; as descrições `_VARIATION_n_DESC` nomeiam explicitamente os mesmos focos do SDK.

O SDK utilizado é a cópia local gerada por `FMT.PRE_RELEASE.27.0.9818.36374/PRE_RELEASE/SdkGen/BuildSource/TacticalRoleType.cs`. A versão de gameplay específica do template de localização não é atestada. O baseline1199 identifica o elenco de jogadores, não uma versão de texto. Não foi alegada uma fotografia nova das quatro listas nem comprovação de foco escolhido pelo treinador: `assignedFocus` continua `null`.

Provas e hashes completos permanecem em `audit/output/fc27-profile-enrichment-20261213/semantics/recovery-20261214/fciq-native-focus-delta.private.json` e `localization-receipt.private.json`. Não houve FMT/editor, mod, instalação, reextração de save, rede de fornecedor ou escrita em banco.

Resultado: 92/92 códigos com listas de focos; 1.544 jogadores antes parcialmente atendidos passam a ter todas as listas conhecidas; 19.258/19.258 possuem ao menos uma lista de função. Os demais88 registros permanecem equivalentes byte a byte na serialização do dicionário. As listas descrevem opções da função e não prometem que todas estejam selecionadas ou desbloqueadas em qualquer modo/contexto do jogo.
