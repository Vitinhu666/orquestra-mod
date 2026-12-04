import { expect, test } from 'claude-code/testing'
import type { TurnStepInput } from 'claude-code'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

function preparar(on: Parameters<Parameters<typeof test>[1]>[1]) {
  const respostas: string[] = []
  const vistos: TurnStepInput[] = []
  let triagens = 0
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => {
    triagens++
    return { value: { isAnswered: true, text: respostas.shift() ?? '{"nivel": 5}', usage: USO } }
  })
  on('turn.step', async function* ($, e) {
    vistos.push(e)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  return { respostas, vistos, triagens: () => triagens }
}

async function passo($: Parameters<Parameters<typeof test>[1]>[0], vistos: TurnStepInput[]): Promise<TurnStepInput> {
  const s = $.turn.step({ turnId: 't', index: 0, model: 'claude-haiku-5-5', messageCount: 1 })
  for await (const _ of s) void _
  await s.result
  return vistos[vistos.length - 1]!
}

test('a escada sobe o esforço do Haiku, depois o do Sonnet (até xhigh), e só então chama o Opus', async ($, on) => {
  const { respostas, vistos } = preparar(on)
  const esperado: [number, string, string][] = [
    [1, 'claude-haiku-5-5', 'low'],
    [2, 'claude-haiku-5-5', 'medium'],
    [3, 'claude-haiku-5-5', 'high'],
    [4, 'claude-sonnet-5-5', 'low'],
    [5, 'claude-sonnet-5-5', 'medium'],
    [6, 'claude-sonnet-5-5', 'high'],
    [7, 'claude-sonnet-5-5', 'xhigh'],
    [8, 'claude-opus-5-5', 'medium'],
    [9, 'claude-opus-5-5', 'high'],
  ]
  for (const [nivel, modelo, esforco] of esperado) {
    // Sobe um nível por vez: a regra de estabilidade só segura descidas.
    respostas.push(`{"nivel": ${nivel}, "motivo": "teste", "sonnet_basta": false, "sonnet_xhigh_basta": false, "por_que_subir": "o Sonnet high erraria o raciocínio sutil"}`)
    await $.prompt.submit({ text: `pedido nível ${nivel}` })
    const v = await passo($, vistos)
    expect(v.model).toBe(modelo)
    expect(v.effort).toBe(esforco)
  }
})

test('nota de Opus sem dizer o que o Sonnet high erraria fica no Sonnet high', async ($, on) => {
  const { respostas, vistos } = preparar(on)
  respostas.push('{"nivel": 7, "motivo": "várias etapas", "sonnet_basta": true}')
  await $.prompt.submit({ text: 'refatora o módulo de pagamentos' })
  let v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
  respostas.push('{"nivel": 8, "motivo": "importante", "sonnet_basta": false, "por_que_subir": ""}')
  await $.prompt.submit({ text: 'agora o resto' })
  v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
})

test('o automático nunca escolhe max nem passa de Opus high, mesmo com nota fora da escala', async ($, on) => {
  const { respostas, vistos } = preparar(on)
  respostas.push('{"nivel": 12, "motivo": "pede o máximo"}')
  await $.prompt.submit({ text: 'algo enorme' })
  const v = await passo($, vistos)
  expect(['xhigh', 'max']).not.toContain(v.effort)
  expect(v.model).toBe('claude-sonnet-5-5')
})

test('/orquestra fixar opus max trava sem triagem, e /orquestra auto volta ao automático', async ($, on) => {
  const { respostas, vistos, triagens } = preparar(on)

  const r = await $.command.run({ command: 'orquestra', args: 'fixar opus max' })
  expect(JSON.stringify(r)).toContain('Opus · max')

  await $.prompt.submit({ text: 'oi' })
  let v = await passo($, vistos)
  expect(v.model).toBe('claude-opus-5-5')
  expect(v.effort).toBe('max')
  expect(triagens()).toBe(0)

  const status = await $.command.run({ command: 'orquestra', args: '' })
  expect(JSON.stringify(status)).toContain('FIXADA em Opus · max')

  const ruim = await $.command.run({ command: 'orquestra', args: 'fixar gpt max' })
  expect(JSON.stringify(ruim)).toContain('Uso: /orquestra fixar')

  await $.command.run({ command: 'orquestra', args: 'auto' })
  respostas.push('{"nivel": 1, "motivo": "valeu"}')
  await $.prompt.submit({ text: 'qual o horário do deploy?' })
  v = await passo($, vistos)
  expect(triagens()).toBe(1)
  expect(v.model).toBe('claude-haiku-5-5')
  expect(v.effort).toBe('low')
})

test('/orquestra fixar sonnet sem esforço usa high', async ($, on) => {
  const { vistos } = preparar(on)
  await $.command.run({ command: 'orquestra', args: 'fixar sonnet' })
  await $.prompt.submit({ text: 'qualquer coisa' })
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
})

test('Opus só com Sonnet xhigh também insuficiente; senão fica no Sonnet xhigh', async ($, on) => {
  const { respostas, vistos } = preparar(on)
  respostas.push('{"nivel": 8, "motivo": "bug sutil", "sonnet_basta": false, "sonnet_xhigh_basta": true, "por_que_subir": "causa atravessa várias camadas"}')
  await $.prompt.submit({ text: 'o bug voltou na fila de eventos' })
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('xhigh')
})

test('"ok" e "pode seguir" herdam a decisão anterior sem chamar a triagem', async ($, on) => {
  const { respostas, vistos, triagens } = preparar(on)
  respostas.push('{"nivel": 6, "motivo": "refatoração"}')
  await $.prompt.submit({ text: 'refatora o módulo de relatórios' })
  expect(triagens()).toBe(1)
  await $.prompt.submit({ text: 'pode seguir' })
  await $.prompt.submit({ text: 'ok' })
  expect(triagens()).toBe(1)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
  // Reclamação não é continuação: passa pela triagem.
  respostas.push('{"nivel": 6, "motivo": "de novo"}')
  await $.prompt.submit({ text: 'não funcionou' })
  expect(triagens()).toBe(2)
})

test('o mesmo pedido repetido reaproveita a resposta da triagem', async ($, on) => {
  const { respostas, triagens } = preparar(on)
  respostas.push('{"nivel": 5, "motivo": "ajuste"}', '{"nivel": 5, "motivo": "ajuste"}')
  await $.prompt.submit({ text: 'muda a cor do botão para azul' })
  await $.prompt.submit({ text: 'muda a cor do botão para azul' })
  expect(triagens()).toBe(2)
  // Mesmo pedido, mesmo nível anterior: agora vem da memória.
  await $.prompt.submit({ text: 'muda a cor do botão para azul' })
  expect(triagens()).toBe(2)
})

test('"valeu" vai direto para Haiku low sem chamar a triagem, mesmo depois de um pedido pesado', async ($, on) => {
  const { respostas, vistos, triagens } = preparar(on)
  respostas.push('{"nivel": 6, "motivo": "refatoração"}')
  await $.prompt.submit({ text: 'refatora o módulo de relatórios' })
  await $.prompt.submit({ text: 'valeu!' })
  expect(triagens()).toBe(1)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-haiku-5-5')
  expect(v.effort).toBe('low')
})
