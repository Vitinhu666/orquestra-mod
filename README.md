# orquestra

Plugin para o Claude Code que escolhe sozinho o modelo e o esforço de cada pedido.

Cada prompt recebe uma nota de 1 a 8 de um classificador (Haiku):

| Nota | Tipo de pedido | Modelo e esforço |
|---|---|---|
| 1 | Trivial (agradecimento, pergunta rápida) | Haiku · low |
| 2 | Simples (typo, renomear, edição óbvia) | Haiku · medium |
| 3 | Simples, com mais atenção (config, um teste simples) | Haiku · high |
| 4 | Normal leve (feature pequena, bug visível) | Sonnet · low |
| 5 | Normal (feature média, bug que pede investigação) | Sonnet · medium |
| 6 | Difícil (vários arquivos, refatoração) | Sonnet · high |
| 7 | Muito difícil (arquitetura, bug sutil, migração grande) | Opus · medium |
| 8 | Crítico (sistema novo, decisão cara de errar) | Opus · high |

`xhigh` e `max` nunca são escolhidos pela triagem.

Com a orquestra ligada, o modelo do seletor do app é ignorado. A exceção é Opus em `xhigh` ou `max`: aí a orquestra desliga sozinha e o seu modelo é usado.

## Instalar

    /plugin install orquestra --marketplace Vitinhu666/orquestra-mod

## Comandos

- `/orquestra`: status, uso por modelo, níveis e últimas decisões.
- `/orquestra on`: liga tudo de uma vez: a triagem, a barra de status, o painel lateral e a equipe de agentes. `/orquestra off` desliga a triagem e fecha o painel.
- `/orquestra fixar <haiku|sonnet|opus> <low|medium|high|xhigh|max>`: trava modelo e esforço, sem triagem.
- `/orquestra auto`: volta ao automático.
- `/orquestra etapas on|off`: liga ou desliga a detecção automática do modo por etapas. `@etapas <pedido>` força o modo naquele pedido mesmo com a detecção desligada.
- `/orquestra sensibilidade baixa|normal|alta`: ajuste fixo de força. `alta` sobe toda nota em 1 nível (mais força, mais gasto); `baixa` desce 1 nível.
- `/orquestra gasto`: só o gráfico de uso por modelo, desta conversa.
- `/orquestra relatorio`: o log de **todas as conversas com a orquestra ligada**. Mostra o total e os últimos 7 dias: custo real, quanto seria se tudo fosse Opus e a economia. Também mostra os tokens (entrada, quanto veio do cache, saída e os tokens poupados pela saída enxuta do terminal), o uso por modelo e as 15 conversas mais recentes, cada uma com a data, o projeto, o título (o primeiro pedido), o número de pedidos e a economia. O log fica entre sessões e entre projetos, guarda as 1000 conversas mais recentes e não grava nada com a orquestra desligada.
- `/orquestra relatorio csv`: grava o log em `.orquestra/relatorio.csv`, uma conversa por linha, para abrir no Excel ou no Sheets.

A economia em dinheiro compara o custo real com rodar os mesmos tokens no Opus, pela tabela de preços da API: é uma estimativa. Os tokens poupados pela saída enxuta contam 4 caracteres por token.

## Economia de tokens

Cada recurso abaixo vem ligado e tem `/orquestra <recurso> on` / `off`:

| Recurso | O que faz |
|---|---|
| `curto` | Respostas diretas, sem introdução nem resumo. |
| `saida` | Comprime a saída do Bash: tira cores e barras de progresso, junta linhas repetidas e, acima de 150 linhas ou 10 mil caracteres, guarda só o começo e o fim. |
| `memoria` | O modelo anota decisões, causas de erros e regras em `.orquestra/memoria.md`, e essa memória entra em toda sessão. `/orquestra lembrar <texto>` anota à mão. |
| `mapa` | Injeta um mapa do código (arquivo: funções e classes) para a IA não procurar arquivo às cegas. `/orquestra mapa atualizar` refaz na hora; depois de editar arquivos, ele se refaz sozinho a cada 2 minutos, no máximo. |
| `time` | O modelo principal planeja e delega a execução a subagentes. Subagente sem modelo definido recebe o da triagem. Só vale com a orquestra ligada. |

O `/orquestra` mostra, por modelo, a fatia das chamadas, o número de chamadas, os tokens e o custo estimado pela tabela de preços da API.

## Como a triagem decide

Um classificador (Sonnet, esforço baixo) dá a nota de 1 a 8. Ele lê o seu pedido, a nota anterior, um trecho da última resposta, quantos erros de ferramenta houve e quantos arquivos foram editados no turno anterior; por isso um pedido curto como "arruma isso" é julgado pelo contexto.

A nota sobe sozinha quando o modelo está em dificuldade: se você escreve que não funcionou ("tenta de novo", "mesmo erro") ou se um turno teve 3 ou mais erros de ferramenta, os próximos 3 prompts sobem 1 nível. Dizer de novo, dentro desse período, sobe até 2.

## Proteções e aprendizado

| Recurso | O que faz |
|---|---|
| **Piso de risco** | Pedido que toca senha ou credencial, autenticação, pagamento, migração de banco, apagar dados, concorrência, criptografia ou dados pessoais nunca fica abaixo de Sonnet high. É regra de código, o classificador não consegue baixar. |
| **Atalho no prompt** | Comece o pedido com `@opus`, `@sonnet` ou `@haiku`, e opcionalmente o esforço: `baixo`, `medio`, `alto`, `extra` (xhigh) ou `max`. Ex.: `@opus max cria o site do zero`, `@sonnet alto muda a cor`. Vale só para aquele pedido; sem esforço, usa `alto`. |
| **Revisão independente** (`revisao`) | Quando um pedido de risco edita arquivos, ao fim do turno um subagente revisor lê o `git diff` e devolve o que achou ao modelo principal. É o Opus nos assuntos mais graves (credenciais, autenticação, pagamento, migração, apagar dados, criptografia) e o Sonnet nos demais. Uma revisão por pedido. |
| **Aprendizado por projeto** (`aprender`) | Guarda, por pasta de projeto, quantos pedidos precisaram de ajuda depois. Com 25% ou mais de ajuda em 10 prompts, o projeto passa a começar 1 nível acima; com 30 prompts sem ajuda, tenta 1 nível abaixo, e desfaz se voltar a precisar. `/orquestra aprendido` mostra, `aprendido reset` apaga. |
| **Barra acima do prompt** (`barra`) | Anéis de contexto, limites de uso (5 horas, semanal) e cache, seguidos de modelo, esforço e economia estimada. O anel do cache mostra quanto falta para ele esfriar (verde, amarelo perto do fim, cinza frio) e quanto da entrada da conversa veio do cache (`92% reaproveitado`). |
| **Aprovação de exclusões** (`exclusao`) | Todo comando do Bash ou do PowerShell que apaga arquivos (`rm`, `rmdir`, `Remove-Item`, `del`, `rd`, `git rm`, `git clean`, `find -delete`, exclusão dentro de script) para e espera você. Abaixo do comando e no alto do painel aparece a janela **Raio de exclusão**: o comando, quantos arquivos e pastas vão sumir e o tamanho, a lista dos arquivos e uma análise de cada um (credencial ou chave, histórico do git, configuração, código ou arte fonte, mudou nas últimas 24 h, fora do projeto, pasta inteira do projeto ou do sistema), com o risco (baixo, atenção, alto). **1 Aprovar exclusão** deixa rodar; **2 Cancelar** barra o comando e avisa o modelo para não apagar de outro jeito. Sem resposta em 30 min, ou com o turno interrompido, a exclusão é recusada. Vale também para subagentes. Ligada por padrão; `/orquestra exclusao off` desliga. |
| **Aviso de cache frio** | Se a conversa está grande (50 mil tokens ou mais) e o cache esfriou, avisa antes do envio quanto custa reescrevê-la. Só avisa; não bloqueia. O tempo do cache é 5 min; use `/orquestra cache 60` se a sua conta usa o cache de 1 hora. |

Os recursos `revisao`, `aprender`, `barra` e `exclusao` têm `/orquestra <recurso> on` / `off`, como os demais.

## Painel lateral

`/painel` abre um painel ao lado da conversa (o app decide onde ele cabe). Ele também abre sozinho na primeira vez que um agente ou um plano aparece; `/orquestra painel off` desliga essa abertura automática. O botão **Recolher** reduz o painel a uma fileira de caranguejos; **Concluídos** recolhe os agentes que já terminaram.

- **Topo:** modelo e esforço atuais, contexto, limites de uso (5h, 7d), economia, e três blocos: custo, tokens e tempo.
- **Em andamento e Concluídos:** a conversa principal e cada subagente, cada um com o seu caranguejo, o nível (`light`, `medium`, `careful`, `heavy`), modelo, esforço, contexto usado, custo, tempo e a barra de progresso. Sem relato de passos, a barra mostra o contexto, em cinza.
- **Planejadas:** as tarefas do plano que ainda não viraram agente, com o nível, o modelo e "depois de 1, 2".
- **Caranguejos:** cada nível tem uma fantasia que anda e mexe no seu adereço enquanto o agente trabalha: `light` piloto, `medium` cozinheiro, `careful` engenheiro, `heavy` detetive, e o agente `Explore` é pirata. Eles são desenhados em SVG, no app desktop; no terminal o painel sai em texto.

A barra acima do prompt mostra o título do plano, a barra pontilhada com `Tarefas 2/5`, a porcentagem e um caranguejo; `×N` abre o painel e `✕` dispensa o plano. Sem plano do modelo, ela usa a lista de tarefas (TodoWrite).

### O plano do modelo

Com a equipe de agentes ligada (`/orquestra time on`), a orquestra registra duas ferramentas e pede ao modelo que as use:

- `mcp__orquestra__progress`: o modelo principal informa o título, as tarefas (`title` igual ao `description` do Agent, `tier` e `after`), a fase, quantas já foram aceitas e o fim. Só a conversa principal vale; um subagente não mexe no plano.
- `mcp__orquestra__step`: cada agente de uma tarefa planejada relata os próprios passos (`done`, `total`, `note`) e vira a barra dele.

O `tier` da tarefa escolhe o modelo do agente que tiver aquele `description`: `light` Haiku medium, `medium` Sonnet medium, `careful` Opus medium, `heavy` Opus high. Os caranguejos, o painel e as ferramentas são adaptados do mod [savvy-progress](https://github.com/JohnnyVizz/claude-kit/tree/main/plugins/savvy-progress) (licença MIT).

## Modo por etapas

Vem ligado por padrão. Qualquer pedido que demande atenção (criação ou construção, feature, bug que pede investigação, refatoração, migração, ou nota 6 ou mais da triagem) passa por análise, etapas e conclusão. Só pergunta, conversa e ajuste pequeno ficam de fora. Também dá para forçar com `@etapas` no começo do prompt, inclusive junto de um atalho de modelo: `@etapas @sonnet alto cria o carrossel`.

Nesse modo, o pedido leva uma instrução extra (como contexto, sem aparecer na conversa), e o modelo principal trabalha no mínimo em Sonnet high (o Sonnet xhigh e o Opus só entram quando a triagem justifica que o Sonnet high não daria conta), a não ser que você tenha escolhido o modelo:

1. **Análise**: entende o objetivo, o que já existe, as restrições e os riscos. Pergunta só o que for essencial.
2. **Modelo por etapa**: divide o trabalho em 3 a 8 etapas. Cada uma tem objetivo, critério de pronto, dependências e o tier mais barato que a faz bem (`light` Haiku, `medium` Sonnet, `careful` Opus medium, `heavy` Opus high), com o motivo.
3. **Plano**: mostra o plano numerado e o registra no painel. Depois segue direto, sem esperar aprovação.
4. **Execução**: segue o plano na ordem. Delega cada etapa ao modelo do seu tier e confere o critério de pronto antes de marcar a etapa como feita.
5. **Desvio**: não pula etapas. Se o plano estiver errado, replaneja no painel e explica a mudança.
6. **Fechamento**: confere o resultado contra o objetivo e encerra o plano.

## Opus max com confirmação

Quando a triagem acha que o pedido exige o Opus em `max`, o pedido não é enviado. Acima do campo de texto aparecem duas opções, cada uma com o motivo: o **Opus max** (por que vale a pena) e uma **alternativa** que resolve bem (Opus high ou Sonnet high). Você clica em uma delas, ou usa `/orquestra max` e `/orquestra alt`. A escolha vale só para este pedido; o próximo volta à triagem normal.

A tabela `NIVEIS` no topo de `hooks/register.ts` define quem atende cada nível.
