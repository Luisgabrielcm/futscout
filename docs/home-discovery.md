# Página inicial — descoberta integrada

O início encaminha para os leitores, perfis e filtros existentes. Preserva o card
PlayerCard, favoritos/comparação, navegação lateral, dados e contexto Game. Sem
chamadas a fornecedores ou Scout IA.

Atalhos canônicos: jovens até 23 anos, potencial mínimo 80, potencial decrescente;
agentes livres por overall decrescente; todos os potenciais em ordem decrescente;
contratações com clube, OVR mínimo 70 e valor publicado de €1 a €10 milhões, valor
crescente. Ausência de valor não vira zero. Todos reutilizam o parser do catálogo.

Os três rankings consultam o mesmo getPlayers, quatro registros por ordenação,
reutilizando o ranking Overall nos quatro cards. Não são calculados rankings do
catálogo completo em JavaScript. Apenas os doze resumos dos rankings chegam ao
cliente; perfis e atributos completos não são enviados ao componente de abas.

Clubes/competições editoriais são IDs EA, nunca dados inventados: nomes, slugs e
assets vêm dos leitores centrais. Só entram clubes presentes na seleção Game
vigente e campeonatos associados a clubes dessa seleção. As regras de publicação
e direitos dos componentes BrandAsset continuam valendo. Os desafios são objetivos
editoriais, não alegações de desempenho; acesso depende da liga efetivamente lida.

O início usa projectPublicRead e o mecanismo de projeções já vigente: namespace,
eventos transacionais de origem, código/deployment, contexto, idioma e mês. Uma
publicação, enriquecimento ou rollback seleciona sua geração, sem TTL paralelo
ignorando mudanças no banco. A etapa existente de compilação featured/Game prepara
também home:discovery e exige seu recibo junto ao de players:featured. Falhas não
são armazenadas como sucesso. Nenhuma configuração global Next ou serviço novo.

O preflight reaproveita tarefas já compiladas somente quando o lote canônico,
a versão e todos os registros raiz ainda coincidem. Verifica os bytes, hashes,
validade e cobertura das raízes antes de reutilizar o recibo. Uma mudança de
origem durante a leitura interrompe a preparação; marcadores antigos ou raízes
ausentes não dispensam a compilação. O prazo do marcador nunca excede a validade
de suas dependências. Nenhum timeout ou requisito de publicação foi ampliado.

Apenas o seletor de ranking adiciona estado local. Dados econômicos permanecem nos
formatadores compartilhados e a origem permanece nas áreas de proveniência. A
curadoria pode ser alterada no único registro homeDiscovery, com reavaliação de
elegibilidade por seleção/mês, sem dependência de inferência.
