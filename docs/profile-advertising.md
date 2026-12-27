# Publicidade no perfil Vida Real

O perfil Vida Real termina com as transferências e o `ProfileAdSlot` horizontal. Essa rota não consulta referências ou alternativas de jogadores. Game e comparação preservam suas alternativas e o PlayerCard compartilhado.

O espaço reutiliza `FUTSCOUT_PROFILE_AD_ANALYSIS` e o leitor de anúncios já existente. Sem configuração, imagem local válida ou arquivo disponível, retorna `null`: não há placeholder ou bloco vazio. Não foram ativados serviços, scripts, contas ou identificadores de monetização.

Uma futura campanha autorizada pode fornecer uma imagem PNG, JPEG, WebP ou AVIF em `public/ads/` (até 5 MiB), configurada pelo caminho `/ads/nome-do-arquivo.ext`. O trace do Next inclui esses arquivos na função do perfil. O leitor rejeita caminhos externos, travessias, links fora do diretório e assinaturas de arquivo incompatíveis. Metadados do anúncio não se misturam aos dados dos jogadores.

O rótulo é `Publicidade` em PT e `Advertisement` em EN. A moldura tem proporção reservada desde o HTML inicial, 6:1 no desktop e 3,2:1 no celular, com imagem contida e dimensões intrínsecas. Isso evita expansão tardia durante o carregamento. Os espaços Game existentes mantêm seu comportamento.

Uma plataforma de monetização futura deverá usar essa mesma fronteira de apresentação e as políticas de consentimento existentes, com revisão própria de direitos, configuração e desempenho. Este release não faz essa ativação.
