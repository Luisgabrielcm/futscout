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

## Paleta oficial e papéis (revisão de 30/12/2026)

A solicitação global de 30/12 substitui a paleta de apresentação anterior e o dourado dos links de ligas. O registro esportivo histórico não é reescrito. Tokens legados continuam inalterados.

| Papel | Token | Cor |
|---|---|---|
| Fundo | --ds-background | #080C0A |
| Card | --ds-card | #101714 |
| Superfície secundária | --ds-surface | #142019 |
| H1/H2 | --ds-heading / --ds-section | #E5C58A |
| Subtítulos, texto e números | --ds-subtitle / --ds-text | #F1F5F3 |
| Rótulos e metadados | --ds-muted | #A3AEAC |
| Navegação comum | --ds-link | #83D6AE |
| Ação primária / texto | --ds-action / --ds-action-ink | #176B43 / #F1F5F3 |
| Hover primário acessível | --ds-action-hover | #1B7549 |
| Positivo / negativo / atenção de interface | --ds-success / --ds-error / --ds-warning | #22C55E / #EF6464 / #EABF65 |
| Separador | --ds-border | #293A31 |
| Contorno identificador de controles | --ds-control-border | #698579 |

Contraste calculado em sRGB: texto do primário 5,93:1; hover 5,18:1. O hover originalmente proposto #208454 atingia 4,25:1 e foi escurecido. O contorno proposto #365448 atingia somente 2,01:1 contra #142019; #698579 atinge 4,18:1. Separadores decorativos não identificam controles. A borda clara dos campos de busca de diretórios permanece como exceção explicitamente solicitada na entrega anterior.

Títulos usam 28–34 px responsivos (30–34 desktop), seções 22–26, subtítulos 17–20. Valores principais dos cards usam 20 px e branco; os quatro rótulos usam o mesmo cinza e 13 px. Nenhum campo ou valor é removido. A disposição dos grids e a estrutura dos cards permanecem nos componentes existentes.

## Controles compartilhados

UiButton é um botão nativo com ref, type, eventos e atributos repassados. Variantes: primary, secondary (padrão), selection, danger e ghost. Tamanhos normal 44, compact 36 e emphasis 48 px; compact retorna a 44 no toque. Links continuam links: buttonClass permite a mesma apresentação sem trocar rotas ou eventos. Loading mantém o conteúdo invisível ocupando sua largura, bloqueia dupla submissão e informa aria-busy; não cria JavaScript de animação.

Exemplo: UiButton variant="primary" type="submit". Para um link, className={buttonClass('secondary')}. Para integração legada que preserva seu markup, data-ui-variant="danger" identifica remoção. Cancelar e limpar filtros continuam secundários. Remover favorito ou associação à lista é destrutivo; seleção de comparação permanece seleção.

Os 96 controles nativos legados inventariados recebem o padrão secundário central, com primários e destrutivos identificados explicitamente nos fluxos compartilhados. Não se reescrevem handlers para mudar aparência. A lista de exceções em tests/fixtures/interface-role-exceptions.json impede a inclusão silenciosa de novos controles sem papel semântico. Cores inline e novas cores CSS fora da camada central exigem revisão; cores esportivas e assets não são descartados automaticamente.

A camada de interação continua exclusivamente em app/interactions.css: foco visível, toque, desabilitados, seleção, hover sob ponteiro preciso, movimento reduzido e cores forçadas. Não há click-through para controles desabilitados ou eventos no contêiner do card.

## Fronteiras esportivas protegidas

O registro tests/fixtures/design-system-colors.json e o teste de cascata mantêm posições, atributos, PlayStyles/+, FC IQ/+/++, campo tático, radares, zonas e resultados. Escudos, fotos, bandeiras e SVGs não recebem filtros de cor. A mudança expressamente aprovada dos quatro números informativos do card para branco é distinta da nota no campo tático. Estados dos controles não são classificações esportivas.

Links de entidade usam verde independentemente do contexto. Posições clicáveis, funções, PlayStyles, campos táticos e zonas mantêm suas cores. CompetitionIdentity mantém identidade/asset/rota; apenas seu texto de navegação acompanha o verde. Uma competição sem link é informação, não navegação.

## Auditoria e abrangência

scripts/interfaceRoleAudit.mjs descobre rotas e componentes a partir do AST. A primeira captura desta revisão encontrou 22 rotas públicas de página e 106 componentes compartilhados; isso é inventário de código, não uma declaração de teste visual de todos os jogadores/clubes. Estados de erro e carregamento são também revisados pelos estilos compartilhados. Recursos não implementados não são inventados para completar uma lista.

scripts/designSystemAudit.mjs mantém o inventário cromático; scripts/interactionAudit.mjs verifica semântica/teclado/hover. O teste officialInterface verifica loading, atributos nativos, variantes e crescimento de exceções. A verificação de contraste cobre texto, ações e bordas contra as três superfícies oficiais. O inventário CSS usa LF como representação de diagnóstico para comparar Windows e Linux; essa normalização nunca é aplicada aos bytes, SHA-1, SHA-256 ou índices usados na admissão do deployment.

A homologação deve registrar as URLs, contextos, idiomas e larguras realmente examinados, junto com capturas antes/depois. Testes não substituem navegador. Não afirmar conformidade WCAG integral por um teste de contraste: leitor de tela e combinações não examinadas permanecem limites explícitos.

Publicação somente pelo promotor exclusivo, com candidato exato, CI, Preview isolado protegido, admissão, REGISTERED/PUBLISHED, journal reconciliado e rollback. Nenhuma consulta ou escrita esportiva é criada pelo Design System.

As duas declarações legadas de borda dos novos menus de listas publicadas em 841031ed foram revisadas e registradas como exceções de origem; os tokens semânticos centrais continuam determinando o resultado visual. A reconciliação preserva a geometria responsiva e o comportamento desses menus.
