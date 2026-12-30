# Regra oficial de apresentação pública do FutScout

A regra vale para jogadores atuais, históricos e futuros, em Game e Vida Real, nos perfis, cards, buscas, favoritos, comparações, rankings e páginas de clubes, ligas e seleções.

- As áreas principais exibem títulos, subtítulos, legendas, identificações de campos, valores, contextos e estados funcionais. Camisa, posição, nacionalidade e confederação seguem as regras de preenchimento e vínculo vigentes.
- A proveniência completa, evidências, fornecedores, versões de elenco, métodos de extração, parâmetros e metodologias proprietárias pertencem ao ambiente interno autorizado. A regra abrange HTML, payloads React, respostas de APIs, comandos de servidor, metadados, bundles e arquivos estáticos públicos.
- Perfis públicos exibem os valores e estados necessários ao uso. Usar o rótulo existente do campo para identificar estimativas quando necessário. Preservar as atribuições exigidas, com a redação e o posicionamento previstos em suas licenças.
- A rota do perfil, inclusive quando acessada pelo endereço antigo com `economy=sources`, serve a apresentação normal. A seção de proveniência e seu link de rodapé foram retirados.
- Cadência permanece disponível nos registros internos. O campo e as notas sobre ele ficam fora da interface pública.
- Preservar a formatação, as divisórias, a tipografia e a hierarquia visual aprovadas. Verificar a renderização em PT/EN, desktop e mobile, e publicar pelo promotor exclusivo.

## Cards e estados de interação

- Utilizar o [sistema visual compartilhado](design-system.md) para cursor, hover, toque, foco, seleção e indisponibilidade. Sua camada central substitui efeitos locais sem alterar a geometria, as cores funcionais ou as ações dos cards.

- O componente `PlayerCard` é o modelo principal dos cards completos: início, catálogo de jogadores, favoritos, alternativas de comparação e listas de elencos de clubes, ligas e seleções. Preservar a foto circular, nome, ações, posições, clube, camisa, idade, nacionalidade/confederação, liga, Overall EA, potencial, valor de mercado e salário semanal mediante a mesma projeção pública. Representações compactas dentro de campos táticos e tabelas mantêm sua função específica.
- Logo e nome da liga formam um único atalho independente para a lista de clubes daquela liga, no mesmo idioma e contexto de associação Game/Vida Real. Usar a identidade publicada da liga; sem vínculo confirmado, exibir somente a identificação disponível, sem link inventado.
- Toda a superfície do card de jogador, inclusive o espaço entre elementos, abre o perfil no contexto Game ou Vida Real de origem.
- Favoritos, comparação, clube, posições, nacionalidade, seleção e outros atalhos executam somente a ação do controle selecionado.
- Links e controles clicáveis mantêm a aparência aprovada em todos os estados. O foco de teclado usa contorno visível. Sublinhados ficam fora dos estados normal, hover, active, focus e visitado.

## Elencos e cobertura de clubes

- Game usa o elenco oficial selecionado, associado pelo ID EA. Vida Real usa vínculos publicados com identidade comprovada, incluindo a situação de empréstimo aplicável. Contagem, elenco, paginação e Rating FutScout usam o mesmo grupo elegível.
- Clubes sem jogadores elegíveis no contexto ficam fora dos resultados por padrão. As páginas diretas e os registros históricos continuam acessíveis.
- Escudos e logos usam o registro de recursos autorizados do contexto correspondente. Ausência de autorização ou ambiguidade de identidade preserva o recurso genérico já aprovado.
- O diretório acompanha os snapshots e as seleções de publicação existentes. A cobertura técnica do cálculo permanece nos dados internos.

## Cobertura visual do Game

A fila obrigatória acompanha a presença comprovada na edição vigente, inclusive para clubes com jogadores fictícios, elenco parcial ou sem jogadores cadastrados. A evidência de uso atual deve ligar o ID nativo ao clube ou à competição. Recursos Legacy isolados são candidatos de investigação.

A representação genérica nativa é preservada quando corresponde ao Game. Publicações exigem confirmação de identidade e direitos de uso no FutScout para o contexto correspondente. O registro central versionado alimenta as superfícies que consomem cada entidade. Vida Real mantém fontes e permissões próprias. Registros, vínculos e históricos são preservados mesmo quando a entidade sai do escopo obrigatório Game.

A verificação semanal compara presença, identidade e sinais de visual das tabelas nativas. Mudanças estruturais em recursos e competições sem identidade confirmada geram revisão.
