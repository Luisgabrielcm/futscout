# Design oficial do FutScout — interações

> Todo elemento clicável, existente ou futuro, deverá utilizar o sistema visual compartilhado de interações. Alterações de padronização deverão ser aplicadas globalmente, salvo quando o proprietário solicitar expressamente uma alteração pontual.

`app/interactions.css`, importado antes das demais camadas em `app/globals.css`, é a fonte única dos estados de interação. A camada CSS protege cursor, foco e ausência de sublinhados contra estilos de rota, componentes e utilitários carregados durante a navegação. Não há listeners globais, consultas adicionais ou JavaScript de hidratação para aplicar o padrão.

- Normal: preservar a tipografia, as dimensões, o fundo e as cores funcionais aprovados. A paleta compartilhada utiliza verde, dourado e os neutros existentes; não substituir cores semânticas de posições, avaliações ou alertas.
- Hover: borda e contorno interno verdes, somente em dispositivos com hover real e ponteiro preciso. Não deslocar, ampliar ou elevar os elementos.
- Toque/active: realce dourado. Selecionado: borda verde persistente e o estado semântico correspondente, sem romper os pares de cor/fundo já aprovados.
- Foco de teclado: contorno dourado visível, sem sublinhado e sem mudança de geometria. O foco de um link estendido destaca seu card inteiro; ações internas mantêm seu próprio foco.
- Desabilitado: usar `disabled` nativo quando aplicável ou a semântica apropriada do componente, mantendo legibilidade e o cursor de indisponibilidade. Nunca utilizar `pointer-events:none` para desabilitar ações sobre um card: isso pode ativar o perfil abaixo.
- Usar elementos HTML nativos ou papéis acessíveis com suporte ao teclado. Campos de edição mantêm cursor de texto; regiões apenas roláveis/focáveis não recebem indicação de clique. Labels que acionam controles, imagens e ícones dentro de links acompanham a ação de seu proprietário.
- Manter os alvos principais de toque existentes com pelo menos 44 px. Opções e disclosures recebem esse mínimo em dispositivos de toque; links inline conservam sua função e o espaçamento aprovado. Não expandir caixas de clique sobre ações vizinhas.
- Respeitar redução de movimento e alto contraste do sistema. As transições são limitadas à borda e ao contorno interno, sem efeitos sobre layout ou movimentação tática.
- Os cards oficiais utilizam os links estendidos e suas camadas atuais. Favoritar, Comparar, listas, posições, clube, liga, país e seleção continuam independentes. Não adicionar `onClick` ao contêiner nem aninhar botões em links para simular um card clicável.
- Um bloco sem ação não recebe efeitos de hover nem cursor de mão apenas por compartilhar classes de apresentação.

As regras valem para todas as áreas, PT/EN, Game/Vida Real, desktop e celular. A [apresentação pública](public-catalog-presentation.md) e a identidade das fontes de dados permanecem independentes deste sistema visual.

## Verificação permanente

`scripts/interactionAudit.mjs` inventaria os componentes e estilos, identifica handlers sem semântica e sinaliza regras de hover fora da camada central. As jornadas de navegador devem verificar foco, toque, seleção, desabilitados, navegação e independência das ações dos cards, incluindo navegação entre áreas. Publicação somente pelo promotor exclusivo, com journal e rollback.
