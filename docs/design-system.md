# Design oficial do FutScout — identidade e interações

> Todo elemento clicável, existente ou futuro, deverá utilizar o sistema visual compartilhado de interações. Alterações de padronização deverão ser aplicadas globalmente, salvo quando o proprietário solicitar expressamente uma alteração pontual.

`app/interactions.css`, importado antes das demais camadas em `app/globals.css`, é a fonte única dos estados de interação. A camada CSS protege cursor, foco e ausência de sublinhados contra estilos de rota, componentes e utilitários carregados durante a navegação. Não há listeners globais, consultas adicionais ou JavaScript de hidratação para aplicar o padrão.

- Normal: preservar a tipografia, as dimensões, o fundo e as cores funcionais aprovados. A paleta compartilhada utiliza verde, dourado e os neutros existentes; não substituir cores semânticas de posições, avaliações ou alertas.
- Hover: superfícies independentes elevam visualmente 2 px, com sombra preta suave e transição de 180 ms, somente com hover real e ponteiro preciso. Usar `translate`, sem alterar o fluxo, dimensões ou espaçamentos. Links pequenos podem receber luminosidade discreta, preservando a cor semântica. Não adicionar bordas fortes, neon ou escala.
- Toque/active: realce dourado. Selecionado: borda verde persistente e o estado semântico correspondente, sem romper os pares de cor/fundo já aprovados.
- Foco de teclado: contorno dourado visível, sem sublinhado e sem mudança de geometria. O foco de um link estendido destaca seu card inteiro; ações internas mantêm seu próprio foco.
- Desabilitado: usar `disabled` nativo quando aplicável ou a semântica apropriada do componente, mantendo legibilidade e o cursor de indisponibilidade. Nunca utilizar `pointer-events:none` para desabilitar ações sobre um card: isso pode ativar o perfil abaixo.
- Usar elementos HTML nativos ou papéis acessíveis com suporte ao teclado. Campos de edição mantêm cursor de texto; regiões apenas roláveis/focáveis não recebem indicação de clique. Labels que acionam controles, imagens e ícones dentro de links acompanham a ação de seu proprietário.
- Manter os alvos principais de toque existentes com pelo menos 44 px. Opções e disclosures recebem esse mínimo em dispositivos de toque; links inline conservam sua função e o espaçamento aprovado. Não expandir caixas de clique sobre ações vizinhas.
- Respeitar redução de movimento e alto contraste do sistema. Desabilitar elevação e transições com movimento reduzido. O campo tático não recebe elevação nem filtros; preservar o movimento manual dos jogadores. Não introduzir bibliotecas, JavaScript ou consultas para animação.
- Os cards oficiais utilizam os links estendidos e suas camadas atuais. Favoritar, Comparar, listas, posições, clube, liga, país e seleção continuam independentes. Não adicionar `onClick` ao contêiner nem aninhar botões em links para simular um card clicável.
- Um bloco sem ação não recebe efeitos de hover nem cursor de mão apenas por compartilhar classes de apresentação.
- O hover do card cede às ações internas, evitando animação concorrente. O link estendido cobre espaços vazios e bordas; wrappers de ações não interceptam cliques nas lacunas. Botões desabilitados absorvem o clique sem acionar o perfil.
- Não adicionar sublinhados, setas, textos decorativos ou tooltips repetitivos. Preservar rótulos, legendas, atribuições obrigatórias e tooltips essenciais de ícones.

As regras valem para todas as áreas, PT/EN, Game/Vida Real, desktop e celular. A [apresentação pública](public-catalog-presentation.md) e a identidade das fontes de dados permanecem independentes deste sistema visual.

## Verificação permanente

`scripts/interactionAudit.mjs` inventaria os componentes e estilos, identifica handlers sem semântica e sinaliza regras de hover fora da camada central. As jornadas de navegador devem verificar foco, toque, seleção, desabilitados, navegação e independência das ações dos cards, incluindo navegação entre áreas. Publicação somente pelo promotor exclusivo, com journal e rollback.

## Hierarquia cromática

| Papel | Token | Cor |
|---|---|---|
| Títulos principais | `--ds-heading` | `#F5F3ED` |
| Títulos de seção | `--ds-section` | `#E2C68F` |
| Subtítulos | `--ds-subtitle` | `#B7C9BF` |
| Textos comuns e valores de apresentação | `--ds-text` | `#D3DAD5` |
| Textos secundários e legendas | `--ds-muted` | `#A0AEA5` |
| Links textuais comuns | `--ds-link` | `#86D6A4` |
| Ações principais | `--ds-action` | `#39B968` |
| Texto sobre ação preenchida | `--ds-action-ink` | `#041108` |

Os sete tons propostos atendem AA para texto normal sobre os fundos existentes `#050807`, `#0B100E` e `#111713`. A ação preenchida utiliza texto escuro, não branco. A paleta é aplicada ao papel do elemento; nomes, posições, gráficos, indicadores e estados não viram links verdes por serem clicáveis. Preservar família, tamanho, peso e hierarquia de fontes existentes.

Os tokens legados `--green`, `--green-dark`, `--beige`, `--beige-light`, `--white`, `--gray` e `--border` permanecem intactos. A nova identidade não redefine escalas esportivas. Cores herdadas de radares, funções, campo tático e escalas possuem fronteiras explícitas para não acompanhar a nova cor do texto comum.

## Registro das cores protegidas

O inventário completo de seletores, propriedades e valores anteriores está em [design-system-colors.json](../tests/fixtures/design-system-colors.json), com referência imutável ao commit `f3b1c0f17efb09ecc1d0304b128abc35188f8a9e`. As cores computadas dos componentes reais estão em [design-system-computed-colors.json](../tests/fixtures/design-system-computed-colors.json). Um título de seção chamado “Posições” pertence à hierarquia de títulos; os badges de posições permanecem protegidos.

| Significado | Cores preservadas |
|---|---|
| Ataque / meio / defesa / goleiro | `#5AAAFF` / `#68CB78` / `#F5CC52` / `#EE87A8` |
| Escala elite | `#F0FFF1` sobre `#145522` |
| Escala boa | `#142509` sobre `#8BDF56` |
| Escala limitada | `#261D00` sobre `#F3CB43` |
| Escala fraca | `#FFFFFF` sobre `#B32323` |
| Overall, potencial, melhor indicador, FC IQ +/++ | Tokens e regras originais, incluindo `#22C55E` |
| PlayStyles / Plus | Regras originais, incluindo `#D6B56D` e `#EAD7AA`; ícones inalterados |
| Radares e séries de comparação | `--green` / `--beige-light`, preenchimentos e opacidades originais |
| Champions / Europa / Conference | `#4B96FF` / `#F3A744` / `#69C884` |
| Rebaixamento / acesso / playoffs | `#ED7272` / `#53D5B2` / `#BD95EE` / `#F4D35A` |
| Libertadores / Sul-Americana / continental | `#D5B76B` / `#5DC6D3` / `#C7A6D7` |
| Seleção, favoritos, comparação, avisos, cartões e formação | Declarações funcionais originais do registro; não substituídas por tokens decorativos |

Não recolorir escudos, bandeiras, fotografias, logos, SVGs esportivos ou canvas. Instruções novas de identidade devem consultar o registro antes de mudar uma cor. Alterações de regras esportivas exigem escopo próprio e evidência; não são consequência de uma revisão de aparência.

## Abrangência e homologação

Os papéis semânticos aplicam-se aos estilos compartilhados de todas as áreas, componentes e rotas públicas: descoberta, catálogo, perfis, clubes, ligas, países, seleções, confederações, comparações, listas, elencos, histórico, rankings, desafios, transferências, estatísticas, calendários e classificações. Páginas novas reutilizam os mesmos tokens e camada de interação.

Validar PT/EN, Game/Vida Real, teclado, mouse e toque em desktop, tablet e celular, incluindo 320 px. Comparar capturas e geometrias em repouso, cores computadas protegidas, estados, acessibilidade e métricas de navegador. Preservar resultados reprovados, separar baseline de regressões novas e não desabilitar testes. Manter fonte, layout, quantidade de dados, filtros, preferências, automações, Scout IA pausada e PR #75. Toda promoção passa pelo promotor exclusivo, com integridade, journal e rollback comprovados.
