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
- `/orquestra on` / `off`: liga ou desliga a triagem.
- `/orquestra fixar <haiku|sonnet|opus> <low|medium|high|xhigh|max>`: trava modelo e esforço, sem triagem.
- `/orquestra auto`: volta ao automático.
- `/orquestra sensibilidade baixa|normal|alta`: ajuste fixo de força. `alta` sobe toda nota em 1 nível (mais força, mais gasto); `baixa` desce 1 nível.
- `/orquestra gasto`: só o gráfico de uso por modelo, desta conversa.
- `/orquestra relatorio`: uso e economia estimada somando **todas as suas conversas** (total e últimos 7 dias). Cada resposta e cada chamada da triagem é gravada num registro do plugin, que fica entre sessões; guarda as 300 conversas mais recentes. A economia compara o custo real com rodar os mesmos tokens no Opus, pela tabela de preços da API: é uma estimativa.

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
| **Barra acima do prompt** (`barra`) | Uma linha com modelo e esforço, contexto usado, tempo até o cache esfriar e economia estimada da conversa. |
| **Aviso de cache frio** | Se a conversa está grande (50 mil tokens ou mais) e o cache esfriou, avisa antes do envio quanto custa reescrevê-la. Só avisa; não bloqueia. O tempo do cache é 5 min; use `/orquestra cache 60` se a sua conta usa o cache de 1 hora. |

Os recursos `revisao`, `aprender` e `barra` têm `/orquestra <recurso> on` / `off`, como os demais.

## Opus max com confirmação

Quando a triagem acha que o pedido exige o Opus em `max`, o pedido não é enviado. Acima do campo de texto aparecem duas opções, cada uma com o motivo: o **Opus max** (por que vale a pena) e uma **alternativa** que resolve bem (Opus high ou Sonnet high). Você clica em uma delas, ou usa `/orquestra max` e `/orquestra alt`. A escolha vale só para este pedido; o próximo volta à triagem normal.

A tabela `NIVEIS` no topo de `hooks/register.ts` define quem atende cada nível.
