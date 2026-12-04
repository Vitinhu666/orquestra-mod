// Textos puros da orquestra (prompts e listas): sem átomos nem chamadas ao motor, só dados.

export const CLASSIFICADOR = `Você faz a triagem dos pedidos de um assistente de programação. Leia o pedido e dê uma nota de 1 a 9, que decide qual modelo e qual esforço vão trabalhar nele. A escada sobe primeiro o esforço do modelo mais barato e só depois troca de modelo:

1 Haiku low: saudação, "ok", "valeu", pergunta rápida de fato, rodar um comando conhecido.
2 Haiku medium: typo, renomear algo, edição pequena e óbvia em um arquivo, explicar um trecho curto.
3 Haiku high: ajuste pequeno que pede um pouco de atenção (texto, estilo, config, um teste simples).
4 Sonnet low: feature pequena e clara, bug com causa visível, mudança em poucos arquivos.
5 Sonnet medium: feature média, bug que pede investigação, escrever vários testes.
6 Sonnet high: mudança em vários arquivos, refatoração, bug sem causa óbvia, integrar uma API nova.
7 Sonnet xhigh: INCOMUM. Raciocínio longo em que o Sonnet high costuma escapar: bug que já resistiu a uma tentativa, causa que atravessa várias camadas, lógica densa com muitos casos de borda.
8 Opus medium: RARO. Só quando o Sonnet mesmo em xhigh erraria: bug sutil que resistiu a tentativas (concorrência, memória, segurança), decisão de arquitetura com muitas partes acopladas, raciocínio específico que não admite erro.
9 Opus high: MUITO RARO: sistema novo do zero com muitas partes interligadas, decisão cara e difícil de desfazer, problema de pesquisa sem caminho conhecido.

Regras:
- Escolha o nível mais barato que resolve BEM o pedido. O Sonnet em high (6) resolve a grande maioria do trabalho difícil: feature grande, refatoração, vários arquivos, integração, depuração comum, criação de site, arte, scripts, mods. Tudo isso é 6, não 7.
- Para dar 7, 8 ou 9 você precisa dizer em uma frase concreta o que o Sonnet high erraria neste pedido ("por_que_subir"). Para dar 8 ou 9, também que o Sonnet xhigh erraria. Se não souber dizer, a nota é 6. "É difícil", "é importante", "tem várias etapas", "pede cuidado" ou "muitos arquivos" não são motivo para subir.
- Tamanho do pedido, número de etapas e importância para o usuário não são dificuldade de raciocínio.
- Pedido curto NÃO é pedido fácil: julgue pelo que ele pede dentro do contexto da conversa ("arruma isso", "agora o resto", "tenta de novo" valem o que o problema anterior valia).
- Na dúvida entre duas notas vizinhas do mesmo modelo, escolha a maior. Na dúvida entre Sonnet high (6) e acima, escolha 6: Sonnet xhigh e Opus só entram com certeza.
- Se o contexto mostra erros de ferramenta, ou o usuário diz que não funcionou, suba a nota em um nível em relação à anterior.
- Pedidos de continuação ("continua", "faz isso", "pode seguir", "sim") herdam a nota anterior, a não ser que peçam algo claramente mais leve ou mais pesado.

- "max": true só se a nota for 9 e o pedido exigir raciocínio profundo que o Opus em high provavelmente não entrega (decisão de arquitetura cara de errar, bug sutil com consequência grave). Na maioria dos pedidos, max é false.
- Se max for true, diga por que o Opus max vale a pena e qual alternativa resolve bem: "opus-high" ou "sonnet-high".

- "etapas": o modo por etapas custa token (plano, relatos, agentes que releem o contexto do zero), então só vale em trabalho grande. true só quando o pedido tem 3 ou mais partes que dão para separar (site, landing page, carrossel, campanha, app, sistema, pipeline, migração, refatoração em vários arquivos) e a nota é 5 ou mais. Na dúvida, false. false para pergunta, conversa, explicação, comando rápido, bug, ajuste ou feature que cabe em poucos arquivos, e continuação de um trabalho já planejado ("continua", "pode seguir", "sim").

Responda só com JSON, sem mais nada: {"nivel": <1-9>, "motivo": "<até 12 palavras em português>", "sonnet_basta": <true|false: o Sonnet em high resolveria bem?>, "sonnet_xhigh_basta": <true|false: o Sonnet em xhigh resolveria bem?>, "por_que_subir": "<só se nivel 7, 8 ou 9: o que concretamente o Sonnet high erraria, até 20 palavras>", "etapas": <true|false>, "max": <true|false>, "motivo_max": "<se max: por que o Opus max vale a pena, até 20 palavras>", "alternativa": "<opus-high|sonnet-high>", "motivo_alternativa": "<se max: por que a alternativa resolve bem, até 20 palavras>"}`

// /comandos: a lista de tudo que a orquestra aceita.
export const LISTA_COMANDOS = [
  'Comandos da orquestra',
  '',
  '/comandos                       esta lista',
  '/painel                         abre o painel lateral (agentes, custo, progresso)',
  '/bar [on|off]                   mostra ou esconde a janela acima do prompt',
  '',
  '/orquestra                      status: decisão atual, recursos ligados e últimas escolhas',
  '/orquestra on | off             liga ou desliga tudo (triagem, barra, painel, equipe)',
  '/orquestra fixar <modelo> <esforço>   fixa modelo e esforço, sem triagem',
  '/orquestra auto                 volta à triagem automática',
  '/orquestra max | alt            responde à confirmação do Opus max',
  '/orquestra painel               abre o painel lateral',
  '/orquestra limpar               limpa o plano, as tarefas e os agentes da barra',
  '/orquestra <recurso> on|off     recursos: curto, saida, memoria, mapa, time, revisao,',
  '                                aprender, barra, painel, etapas, exclusao',
  '/orquestra lembrar <texto>      anota uma linha na memória do projeto',
  '/orquestra mapa atualizar       refaz o mapa do código',
  '/orquestra gasto                uso e custo por modelo',
  '/orquestra relatorio [csv]      relatório das conversas (ou em CSV)',
  '/orquestra sensibilidade baixa|normal|alta   quão cedo a triagem sobe de modelo',
  '/orquestra cache <minutos>      duração do cache mostrada na barra',
  '/orquestra aprendido [reset]    mostra ou zera o que a triagem aprendeu',
].join('\n')

export const RESPOSTA_CURTA =
  'Responda de forma direta e curta: vá ao ponto, sem introdução, sem repetir a pergunta, sem elogio e sem resumo do que acabou de fazer. ' +
  'Mantenha exatos todo código, comando, caminho e número. Só explique mais se o usuário pedir.'

export const INSTRUCAO_MEMORIA =
  'Memória do projeto, guardada em .orquestra/memoria.md e valendo para qualquer sessão ou agente. ' +
  'Quando tomar uma decisão de arquitetura, descobrir a causa de um erro ou aprender uma regra do projeto, acrescente UMA linha curta ao fim desse arquivo (Edit ou Write). ' +
  'Não repita o que já está lá nem anote o que o código já mostra.'

export const INSTRUCAO_TIME =
  'Trabalho em equipe: você pensa e planeja; quem executa são subagentes menores. Numa tarefa grande, divida em tarefas independentes e delegue cada uma com a ferramenta Agent, ' +
  'passando só o contexto daquela tarefa (objetivo, arquivos, critério de pronto). Tarefas independentes podem rodar juntas. ' +
  'Escolha `model: "haiku"` para tarefa mecânica e `"sonnet"` para tarefa normal; deixe o Opus para você. Confira o resultado de cada agente antes de seguir. ' +
  'Tarefa pequena: faça você mesmo, sem agente. ' +
  'Para o painel lateral: antes de delegar, chame `mcp__orquestra__progress` com title, tasks (title igual ao description do Agent; tier light=Haiku, medium=Sonnet, careful=Opus medium, heavy=Opus high; after=números das tarefas de que depende) e phase "delegate". ' +
  'Cada tarefa aceita: done +1. No fim: finished true. O tier da tarefa decide o modelo do agente que tiver esse description.'

// Modo por etapas: vai junto do pedido (como contexto, sem aparecer para o usuário) quando a triagem
// vê um processo de várias etapas, ou com @etapas. O modelo principal analisa, escolhe o modelo de cada etapa,
// mostra o plano e segue o próprio plano, sem esperar aprovação.
export const INSTRUCAO_ETAPAS =
  'Modo por etapas: este pedido é um processo com várias etapas. Não execute nada antes de planejar.\n' +
  '1. Análise: entenda o objetivo, o que já existe (leia os arquivos e a memória do projeto que importam), as restrições e os riscos. Se faltar algo essencial para acertar, pergunte antes; se não, assuma o padrão sensato e diga qual.\n' +
  '2. Modelo por etapa: divida em 3 a 8 etapas. Para cada uma defina o objetivo, o critério de pronto, de quais etapas depende e o tier mais barato que a faz BEM: light=Haiku (mecânico), medium=Sonnet (trabalho normal), careful=Opus medium (decisão difícil), heavy=Opus high (crítico). Dê o motivo do tier em poucas palavras.\n' +
  '3. Plano: mostre ao usuário o plano numerado (etapa · tier · motivo · pronto quando) e registre com `mcp__orquestra__progress` (title, total, tasks com title, tier e after; phase "plan"). Depois siga direto, sem esperar aprovação.\n' +
  '4. Execução: siga o plano na ordem, respeitando as dependências; chame progress com phase "delegate" ao começar. Delegue cada etapa com a ferramenta Agent usando description igual ao title da tarefa (o tier escolhe o modelo), passando objetivo, arquivos e critério de pronto. Cada agente começa sem contexto e relê tudo, o que custa token: delegue só etapa grande e independente das outras; etapa pequena, que depende do que você acabou de ler ou que toca os mesmos arquivos você faz, sem agente. Ao fim de cada etapa confira o critério de pronto antes de marcar done +1; se falhou, corrija antes de avançar.\n' +
  '5. Desvio: não pule etapas nem faça trabalho fora do plano. Se o plano se mostrar errado, pare, replaneje com progress (tasks novas) e diga em uma linha o que mudou e por quê.\n' +
  '6. Fechamento: phase "review", confira o resultado contra o objetivo (rode testes ou o app quando houver) e chame progress com finished true.'

export const PREFIXO_FERRAMENTA = 'mcp__orquestra__'
export const TOOL_PROGRESSO = `${PREFIXO_FERRAMENTA}progress`
export const TOOL_PASSO = `${PREFIXO_FERRAMENTA}step`
// Vai no fim do pedido de cada agente de uma tarefa planejada: ele só pede que o agente reporte os passos.
export const BRIEF_PASSOS = `\n\nRelato de progresso: antes de tudo, chame \`${TOOL_PASSO}\` com \`total\` (seu plano em 3 a 8 passos) e \`done: 0\`; chame de novo com \`done\` e uma \`note\` de poucas palavras a cada passo concluído. Só desenha uma barra.`
