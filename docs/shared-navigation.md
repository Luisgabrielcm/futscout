# Navegação interna compartilhada

`PageNavigationScope`, no layout localizado, fornece automaticamente Voltar e Início a todas as páginas internas atuais e futuras. A página inicial não exibe o bloco. Ambos reutilizam o botão secundário oficial; Início é um link semântico para a home do idioma atual. Os estados interativos permanecem em `app/interactions.css`.

## Histórico e retorno

O histórico da área de trabalho representa visitas e preferências, não a pilha do navegador. Para não perder parâmetros, a navegação de retorno usa uma chave própria por aba em sessionStorage, limitada a 80 entradas. Armazena URL completa, posição da janela/contêineres e visualização Cards/Lista. Não altera favoritos, listas, elencos ou preferências globais.

O adaptador preserva todos os metadados de History do Next.js e as funções originais. Push cria uma entrada; replace conserva a entrada; pop reconhece seu marcador. Uma função antiga que permaneça encapsulada por outro adaptador fica inativa após sua limpeza, evitando dupla gravação em remontagens. Não usa `history.length` nem apenas o referrer como autoridade. Links em nova aba, cliques modificados, downloads, formulários POST e destinos externos não autorizam retorno interno.

Back só usa a pilha nativa quando o marcador e seu predecessor interno foram reconhecidos. Em acesso direto, marcador desconhecido, histórico descartado ou armazenamento indisponível após recarga, usa o fallback da seção, por replace, para não criar um ciclo artificial. Nunca envia uma URL externa ao router. Recarregar preserva entradas comprovadas; copiar sessionStorage para uma nova aba sem marcador não comprova uma origem.

A rolagem é restaurada sem animação e reaplicada enquanto o conteúdo termina de dimensionar, por no máximo cinco segundos após cada renderização de retorno. Qualquer interação manual interrompe a restauração. Scrolls são agregados; não causam renderizações React por pixel.

Cards/Lista e colunas são referências da entrada visitada. Uma alteração em outro catálogo não muda retroativamente a visualização de origem; as preferências globais continuam sendo o padrão para novas entradas. Os dados do catálogo continuam vindo dos mesmos leitores.

`NavigationDisclosure` conserva a expansão dos resultados do Calendário na mesma entrada, inclusive em voltar/avançar e recarga. Novas visitas começam recolhidas. Somente a ativação síncrona do summary salva o estado; eventos toggle assíncronos de hidratação/desmontagem não podem sobrescrever outra entrada. O formato aceita registros antigos sem esse campo e não escreve preferências globais nem dados pessoais.

## Breadcrumbs e futuras páginas

Páginas com identidades dinâmicas fornecem `<PageTrail items={...} fallbackHref={...} />` com nomes e URLs dos leitores já verificados. O componente registra metadados; não cria um segundo bloco de navegação. Níveis anteriores são links internos e o último recebe aria-current. Não deduzir nome de entidade a partir do slug.

Exemplo: Clubes → liga comprovada → clube → aba atual. O contexto Real não recebe uma liga Game apenas para completar o caminho. Favoritos e Elencos resolvem o nome selecionado pelo estado compartilhado, nunca pelo ID exibido como nome.

Rotas novas já recebem os controles e o breadcrumb básico da seção/título renderizado. Fornecer PageTrail quando houver ancestrais com identidade própria. Não criar páginas ou nomes de competições para preencher caminhos inexistentes.

## Validação e operação

Testes puros cobrem URLs, limites e fallbacks; testes do adaptador exercitam History real com um ambiente isolado; testes de leitores verificam os metadados fornecidos pelas páginas. A homologação hospedada deve cobrir navegação, voltar/avançar, filtros/página/ordem, Cards/Lista/colunas, rolagem, abas, lista e elenco selecionados, reload, nova aba, acesso direto e idioma/contexto.

Não há migração, consulta adicional de dados esportivos, API externa ou writer. Publicação exclusivamente pelo promotor, com candidato atestado, admissão, REGISTERED/PUBLISHED, journal e rollback.
