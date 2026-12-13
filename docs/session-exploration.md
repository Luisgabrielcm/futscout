# Exploração por sessão

Atalhos reutilizam o catálogo e seus filtros editáveis. A seção de descoberta
explicita posição, liga, idade, função verificada e limites econômicos. Salário
Game em EUR/semana e valor de mercado Vida Real em EUR usam caminhos separados.
Dados insuficientes omitem o caminho econômico. O próprio perfil é excluído.

Anterior/próximo procura o slug dentro da página original de 24 resultados.
Somente nas bordas lê uma página vizinha. Resultado removido ou fora da página
interrompe essa navegação. Cada consulta reutiliza visibilidade e ordenação
estável do catálogo. Os filtros econômicos herdam a projeção existente, cujo
custo deve ser medido em homologação.

Os 24 resultados descrevem a página devolvida, não o total processado pelo
leitor econômico: suas projeções podem examinar até 50.001 candidatas antes da
paginação. O [ensaio com PostgreSQL sintético](session-app-rehearsal.md)
permite medir latência e consultas sem conexões de Production; seus resultados
não demonstram capacidade de tráfego.
Exclusões por slug são aplicadas também no SQL de potencial/valor, antes do
LIMIT/OFFSET, mantendo a regra usada na contagem.

A rolagem e o último perfil consultado ficam em sessionStorage por até
30 minutos. A leitura valida tamanho, slug, consulta e limites de rolagem.
Armazenamento bloqueado usa memória. O navegador continua gerenciando seu
histórico. A seleção comparativa existente permanece limitada a duas pessoas.

Quando o catálogo chega por streaming, a restauração aguarda o card aparecer,
com observação limitada a 30 segundos e cancelada ao sair da rota. A comparação
preserva filtros canônicos tanto ao entrar pelo catálogo quanto pelos perfis,
inclusive nos links internos e após remover uma seleção. A navegação entre a
segunda e a primeira página mantém o contexto explícito `page=1`.

Os eventos adicionais pertencem à allowlist de growthAnalytics e respeitam o
consentimento. Eles levam somente a categoria da ação. Nenhum ID de medição
é configurado por esta entrega. Não contar ações como page_view.

Avaliar perfis únicos por aba, abertura de categorias, conclusão de comparação
com dois jogadores e retorno à busca. A memória local de perfis distingue
revisitas para experiência. Para medir perfis únicos no servidor de Analytics,
definir uma política de agregação compatível com privacidade antes da ativação.
Doze a treze páginas por sessão permanece uma hipótese.

As jornadas Chromium usam componentes reais com navegação adaptada, dados
sintéticos e rede externa interceptada. Elas são testes de componentes em
navegador. O ensaio adicional executa a aplicação Next completa com PostgreSQL
descartável e dados sintéticos, sem adaptações do Next no navegador. A
homologação equivalente ao deployment exige também o pacote privado
autorizado de runtime e dados representativos em banco separado.
