# Memória do projeto

- Cada arquivo que chama read/update declara o próprio atom(...) com literais; importar atom de outro arquivo quebra o carregamento do módulo.
- Um só on('tool.call') sem matcher por plugin: lógica nova de tool.call vai no hook geral do register.ts (ex.: verificarExclusao).
- $.fs não pode ser passado como valor; embrulhe em funções. Raiz do projeto: $.session.cwd(), não $.fs.stat('.').
- Limites da barra: ler por on('session.measure') + releitura de $.session.usage() no relógio; só no turn.complete ficava foto velha (19% x 61%).
- Opus demais: PISO_ETAPAS era 7 (todo pedido por etapas ia a Opus medium); agora 6, e nota 7/8 exige sonnet_basta=false + por_que_opus.
- Escada agora 1-9: 7=Sonnet xhigh, 8=Opus medium, 9=Opus high; 7+ exige sonnet_basta=false + por_que_subir, 8+ exige sonnet_xhigh_basta=false.
- registro.anotar é ler-mudar-gravar: precisa de fila (agentes em paralelo perdiam soma). update() exige átomo literal: sem mapa dinâmico de átomos.
- Plano/agentes/gasto são por conversa: donoAtom (id da sessão) + planoEmAtom; pedido novo solta plano terminado ou parado >30 min (expirarPlano).
- Textos puros (CLASSIFICADOR, INSTRUCAO_*, LISTA_COMANDOS) ficam em hooks/textos.ts e escada/constantes em hooks/niveis.ts; átomos e update continuam em register.ts. limitarMemoria guarda 3 linhas por assunto ao estourar 4000.
- Etapas só em trabalho grande (3+ partes separáveis, nota 5+; na dúvida false): agentes releem o contexto do zero e custam token. Mapa do código refeito no máx. a cada 5 min para não quebrar o cache.
