import { expect, mock, test } from 'claude-code/testing'
import type { TurnStepInput } from 'claude-code'

import { NOVO, recalcular, registrarPrompt } from '../hooks/aprendizado'
import { lerAtalho } from '../hooks/atalho'
import { custoRecache, formatarTempo, restante } from '../hooks/cache'
import { mensagemRevisao, modeloRevisor, promptRevisao } from '../hooks/revisao'
import { PISO_RISCO, pisoRisco } from '../hooks/risco'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

// ---------- partes puras ----------

test('pisoRisco acha assuntos caros de errar e deixa passar o resto', () => {
  expect(pisoRisco('troca a senha do banco')).toBe('credenciais')
  expect(pisoRisco('integra o stripe para cobrar')).toBe('pagamento')
  expect(pisoRisco('faz a migração do schema do banco')).toBe('migração')
  expect(pisoRisco('corrige essa race condition')).toBe('concorrência')
  expect(pisoRisco('adiciona OAuth no login')).toBe('autenticação')
  expect(pisoRisco('troca a cor do botão de login')).toBeNull()
  expect(pisoRisco('adiciona uma seção de depoimentos')).toBeNull()
  expect(PISO_RISCO).toBe(6)
})

test('lerAtalho lê modelo e esforço no começo do pedido, e só com texto depois', () => {
  expect(lerAtalho('@opus max refatora tudo')).toEqual({ modelo: 'opus', esforco: 'max', resto: 'refatora tudo' })
  expect(lerAtalho('@sonnet alto muda a cor')).toEqual({ modelo: 'sonnet', esforco: 'high', resto: 'muda a cor' })
  expect(lerAtalho('@haiku baixo oi')).toEqual({ modelo: 'haiku', esforco: 'low', resto: 'oi' })
  expect(lerAtalho('@opus extra cria o site')).toEqual({ modelo: 'opus', esforco: 'xhigh', resto: 'cria o site' })
  expect(lerAtalho('@sonnet faz isso')).toEqual({ modelo: 'sonnet', esforco: 'high', resto: 'faz isso' })
  expect(lerAtalho('@opus')).toBeNull()
  expect(lerAtalho('use @opus depois')).toBeNull()
  expect(lerAtalho('@gpt faz isso')).toBeNull()
})

test('aprendizado: muita ajuda sobe o viés, muito tempo sem ajuda desce, e a janela zera a cada mudança', () => {
  let p = NOVO
  for (let i = 0; i < 9; i++) p = registrarPrompt(p, i % 3 === 2)
  expect(p.vies).toBe(0)
  p = registrarPrompt(p, true)
  expect(p.vies).toBe(1)
  expect(p.janela).toEqual([])

  let q = NOVO
  for (let i = 0; i < 29; i++) q = registrarPrompt(q, false)
  expect(q.vies).toBe(0)
  q = registrarPrompt(q, false)
  expect(q.vies).toBe(-1)

  // Voltou a precisar de ajuda: o início mais barato é desfeito.
  const r = recalcular({ janela: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1], vies: -1 })
  expect(r.vies).toBe(0)
})

test('cache: tempo restante, formato e custo de reescrever', () => {
  expect(restante(null, 1000, 5)).toBeNull()
  expect(restante(0, 60_000, 5)).toBe(240_000)
  expect(restante(0, 400_000, 5)).toBe(0)
  expect(formatarTempo(null)).toBe('—')
  expect(formatarTempo(0)).toBe('frio')
  expect(formatarTempo(45_000)).toBe('45s')
  expect(formatarTempo(240_000)).toBe('4min')
  // 1 mi de tokens no Sonnet: 2 x 1,25 = US$ 2,50.
  expect(Math.abs(custoRecache(1_000_000, 'claude-sonnet-5-5') - 2.5)).toBeLessThan(1e-9)
})

test('revisão: Opus nos assuntos graves, Sonnet nos outros, e a mensagem de volta', () => {
  expect(modeloRevisor('pagamento')).toBe('opus')
  expect(modeloRevisor('concorrência')).toBe('sonnet')
  const p = promptRevisao('ajusta o pagamento', 'pagamento', 'diff --git a/x b/x')
  expect(p).toContain('revisor independente')
  expect(p).toContain('diff --git a/x b/x')
  expect(mensagemRevisao('opus', 'pagamento', 'Sem problemas encontrados.')).toContain('sem problemas encontrados')
  expect(mensagemRevisao('opus', 'pagamento', 'x.ts: falta validar o valor')).toContain('falta validar o valor')
})

// ---------- com o motor ----------

function preparar(on: Parameters<Parameters<typeof test>[1]>[1], nivel: () => number) {
  const vistos: TurnStepInput[] = []
  const triagens = { n: 0 }
  const toasts: string[] = []
  const enviados: string[] = []
  const guardado = new Map<string, unknown>()
  on('prompt.submit', ($, e) => {
    enviados.push(e.text)
    return { text: e.text }
  })
  on('model.complete', () => {
    triagens.n++
    return { value: { isAnswered: true, text: `{"nivel": ${nivel()}, "motivo": "teste", "sonnet_basta": false, "sonnet_xhigh_basta": false, "por_que_subir": "o Sonnet high erraria o raciocínio sutil"}`, usage: USO } }
  })
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_$, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('turn.step', async function* ($, e) {
    vistos.push(e)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('session.cwd', () => ({ value: 'D:/projeto' }))
  on('session.id', () => ({ value: 'sessao-1' }))
  on('store.get', (_$, e) => ({ value: guardado.get(e.key) }))
  on('store.set', (_$, e) => {
    guardado.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...guardado.keys()] }))
  on('store.delete', (_$, e) => {
    guardado.delete(e.key)
    return { value: undefined }
  })
  return { vistos, triagens, toasts, enviados, guardado }
}

async function passo($: Parameters<Parameters<typeof test>[1]>[0], vistos: TurnStepInput[]) {
  const s = $.turn.step({ turnId: 't', index: 0, model: 'claude-haiku-5-5', messageCount: 1 })
  for await (const _ of s) void _
  await s.result
  return vistos[vistos.length - 1]!
}

test('piso de risco: pedido de senha ou pagamento nunca fica abaixo do Sonnet high, mesmo com nota baixa', async ($, on) => {
  mock.clock(on)
  const { vistos } = preparar(on, () => 2)

  await $.prompt.submit({ text: 'troca a cor do botão' })
  expect((await passo($, vistos)).model).toBe('claude-haiku-5-5')

  await $.prompt.submit({ text: 'ajusta a validação da senha do usuário' })
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
})

test('atalho no prompt escolhe o modelo daquele pedido, tira o atalho do texto e não chama a triagem', async ($, on) => {
  mock.clock(on)
  const { vistos, triagens, enviados } = preparar(on, () => 3)

  const r = JSON.stringify(await $.prompt.submit({ text: '@opus max cria o site do zero' }))
  expect(r).toContain('cria o site do zero')
  expect(enviados[enviados.length - 1]).toBe('cria o site do zero')
  expect(triagens.n).toBe(0)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-opus-5-5')
  expect(v.effort).toBe('max')

  // O pedido seguinte volta à triagem normal.
  await $.prompt.submit({ text: 'agora troca o título' })
  expect(triagens.n).toBe(1)
})

test('aprendizado por projeto: depois de vários pedidos que precisaram de ajuda, o projeto começa um nível acima', async ($, on) => {
  mock.clock(on)
  const { vistos, guardado } = preparar(on, () => 4)

  // Dez prompts, cinco deles reclamando que o anterior não funcionou: passa de 25% de ajuda pedida.
  for (let i = 0; i < 5; i++) {
    await $.prompt.submit({ text: `ajuste ${i}` })
    await $.prompt.submit({ text: 'não funcionou, tenta de novo' })
  }
  const proj = guardado.get('proj:D:/projeto') as { vies: number }
  expect(proj.vies).toBe(1)

  const status = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'aprendido' }))
  expect(status).toContain('começa 1 nível acima')
  // Passado o reforço por dificuldade, a nota 4 do classificador continua somando o viés do projeto (+1).
  for (let i = 0; i < 4; i++) await $.prompt.submit({ text: `ajuste simples ${i}` })
  expect(['medium', 'high']).toContain((await passo($, vistos)).effort)

  await $.command.run({ command: 'orquestra', args: 'aprendido reset' })
  expect(guardado.has('proj:D:/projeto')).toBe(false)
})

test('aviso de cache frio: conversa grande parada além do tempo avisa antes de enviar', async ($, on) => {
  const relogio = mock.clock(on)
  const { toasts } = preparar(on, () => 5)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1_000_000, percent: 40, tokens: 400_000, usd: 0 }, rateLimits: [] } }))

  await $.prompt.submit({ text: 'primeiro pedido' })
  await $.turn.complete({ turnId: 't', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })

  await relogio.advance(60_000)
  await $.prompt.submit({ text: 'segundo pedido' })
  expect(toasts.some(t => t.includes('Cache frio'))).toBe(false)

  await relogio.advance(6 * 60_000)
  await $.prompt.submit({ text: 'terceiro pedido' })
  const aviso = toasts.find(t => t.includes('Cache frio'))
  expect(aviso).toBeDefined()
  expect(aviso).toContain('400,0 mil tokens')

  await $.command.run({ command: 'orquestra', args: 'cache 60' })
  await $.turn.complete({ turnId: 't2', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })
  toasts.length = 0
  await relogio.advance(10 * 60_000)
  await $.prompt.submit({ text: 'quarto pedido' })
  expect(toasts.some(t => t.includes('Cache frio'))).toBe(false)
})

test('revisão independente: mudança arriscada gera um revisor, e o resultado volta ao principal', async ($, on) => {
  const relogio = mock.clock(on)
  const { enviados } = preparar(on, () => 6)
  const spawns: { model?: string; prompt: string }[] = []
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'diff --git a/pag.ts b/pag.ts\n+valor = 0', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('agent.spawn', (_$, e) => {
    spawns.push({ model: e.model, prompt: e.prompt })
    return { model: e.model ?? 'x', agentId: 'rev-1' }
  })
  on('tool.call', () => ({ result: { filePath: 'pag.ts' } }))

  await $.prompt.submit({ text: 'ajusta o cálculo do pagamento no stripe' })
  await $.tool.call({ tool: 'Edit', file_path: 'pag.ts', old_string: 'a', new_string: 'b' })
  await $.turn.complete({ turnId: 't', answer: 'feito', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })

  expect(spawns).toHaveLength(1)
  expect(spawns[0]!.model).toBe('opus')
  expect(spawns[0]!.prompt).toContain('diff --git a/pag.ts')

  // O revisor termina: o achado volta ao principal como mensagem.
  await $.turn.complete({ turnId: 'r', agentId: 'rev-1', answer: 'pag.ts: valor zerado sem validar', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-opus-5-5', ...USO } })
  await relogio.advance(200)
  expect(enviados[enviados.length - 1]).toContain('Revisão independente (opus, assunto pagamento)')
  expect(enviados[enviados.length - 1]).toContain('valor zerado sem validar')

  // Sem novo pedido de risco, outro turno não dispara outra revisão.
  await $.turn.complete({ turnId: 't2', answer: 'corrigi', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })
  expect(spawns).toHaveLength(1)
})

test('sem edição, ou com a revisão desligada, não há revisor', async ($, on) => {
  mock.clock(on)
  preparar(on, () => 6)
  const spawns: string[] = []
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'diff', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('agent.spawn', (_$, e) => {
    spawns.push(e.prompt)
    return { model: 'x', agentId: 'r' }
  })
  on('tool.call', () => ({ result: { filePath: 'a.ts' } }))

  await $.prompt.submit({ text: 'explica como funciona o pagamento' })
  await $.turn.complete({ turnId: 't', answer: 'explicação', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })
  expect(spawns).toHaveLength(0)

  await $.command.run({ command: 'orquestra', args: 'revisao off' })
  await $.prompt.submit({ text: 'ajusta o pagamento' })
  await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
  await $.turn.complete({ turnId: 't2', answer: 'feito', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })
  expect(spawns).toHaveLength(0)
})

test('/orquestra mostra os novos recursos ligados por padrão', async ($, on) => {
  preparar(on, () => 5)
  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: '' }))
  expect(r).toContain('Revisão independente: ON')
  expect(r).toContain('Aprendizado por projeto: ON')
  expect(r).toContain('Barra acima do prompt: ON')
})
