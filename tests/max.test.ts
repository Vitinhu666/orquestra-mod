import { expect, mock, test } from 'claude-code/testing'
import type { TurnStepInput } from 'claude-code'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const PEDIDO_MAX =
  '{"nivel": 9, "sonnet_basta": false, "sonnet_xhigh_basta": false, "por_que_subir": "o Sonnet high erraria o raciocínio sutil", "motivo": "crítico", "max": true, "motivo_max": "raciocínio de segurança profundo", "alternativa": "sonnet-high", "motivo_alternativa": "resolve bem com boa qualidade"}'

function preparar(on: Parameters<Parameters<typeof test>[1]>[1]) {
  const vistos: TurnStepInput[] = []
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: PEDIDO_MAX, usage: USO } }))
  on('ui.status', () => ({ value: undefined }))
  on('turn.step', async function* ($, e) {
    vistos.push(e)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  return vistos
}

async function passo($: Parameters<Parameters<typeof test>[1]>[0], vistos: TurnStepInput[]): Promise<TurnStepInput> {
  const s = $.turn.step({ turnId: 't', index: 0, model: 'claude-sonnet-5-5', messageCount: 1 })
  for await (const _ of s) void _
  await s.result
  return vistos[vistos.length - 1]!
}

test('triagem pede Opus max: o pedido espera, e /orquestra max envia com Opus max', async ($, on) => {
  const relogio = mock.clock(on)
  const vistos = preparar(on)

  const r = await $.prompt.submit({ text: 'modela o sistema de pagamentos' })
  expect(JSON.stringify(r)).toContain('Escolha acima do prompt')

  const env = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'max' }))
  expect(env).toContain('Opus · max')
  await relogio.advance(200)

  const v = await passo($, vistos)
  expect(v.model).toBe('claude-opus-5-5')
  expect(v.effort).toBe('max')
})

test('/orquestra alt envia com a alternativa (Sonnet high) e não deixa Opus max valer para o pedido seguinte', async ($, on) => {
  const relogio = mock.clock(on)
  const vistos = preparar(on)

  await $.prompt.submit({ text: 'modela o sistema de pagamentos' })
  await $.command.run({ command: 'orquestra', args: 'alt' })
  await relogio.advance(200)

  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
})

test('sem pedido pendente, /orquestra max só avisa', async ($, on) => {
  preparar(on)
  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'max' }))
  expect(r).toContain('Nenhum pedido aguardando escolha')
})

test('depois de liberar o Opus max, o pedido seguinte volta à triagem e não herda o max', async ($, on) => {
  const relogio = mock.clock(on)
  const vistos: TurnStepInput[] = []
  const respostas = [PEDIDO_MAX, '{"nivel": 8, "sonnet_xhigh_basta": false, "sonnet_basta": false, "por_que_subir": "o Sonnet high erraria o raciocínio sutil", "motivo": "refatoração", "max": false}']
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: respostas.shift()!, usage: USO } }))
  on('ui.status', () => ({ value: undefined }))
  on('turn.step', async function* ($, e) {
    vistos.push(e)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })

  await $.prompt.submit({ text: 'modela o sistema de pagamentos' })
  await $.command.run({ command: 'orquestra', args: 'max' })
  await relogio.advance(200)
  expect((await passo($, vistos)).effort).toBe('max')

  await $.prompt.submit({ text: 'agora refatora esse módulo' })
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-opus-5-5')
  expect(v.effort).toBe('medium')
})

test('um pedido novo apaga a confirmação que ficou esperando', async ($, on) => {
  const respostas = [PEDIDO_MAX, '{"nivel": 3, "motivo": "ajuste", "max": false}']
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: respostas.shift()!, usage: USO } }))
  on('ui.status', () => ({ value: undefined }))

  await $.prompt.submit({ text: 'modela o sistema de pagamentos' })
  await $.prompt.submit({ text: 'troca a cor do botão' })
  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'max' }))
  expect(r).toContain('Nenhum pedido aguardando escolha')
})

test('o eco do Opus max liberado não desliga a orquestra', async ($, on) => {
  const relogio = mock.clock(on)
  const vistos = preparar(on)

  await $.prompt.submit({ text: 'modela o sistema de pagamentos' })
  await $.command.run({ command: 'orquestra', args: 'max' })
  await relogio.advance(200)

  // O motor devolve ao passo seguinte o que a orquestra mandou: Opus max.
  const s = $.turn.step({ turnId: 't', index: 1, model: 'claude-opus-5-5', effort: 'max', messageCount: 3 } as Parameters<typeof $.turn.step>[0])
  for await (const _ of s) void _
  await s.result
  expect(vistos[vistos.length - 1]!.effort).toBe('max')

  const status = JSON.stringify(await $.command.run({ command: 'orquestra', args: '' }))
  expect(status).toContain('Orquestra ligada')
})
