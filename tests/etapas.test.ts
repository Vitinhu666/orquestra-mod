import { expect, test } from 'claude-code/testing'
import type { TurnStepInput } from 'claude-code'
import { lerEtapas } from '../hooks/atalho'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

function preparar(on: Parameters<Parameters<typeof test>[1]>[1]) {
  const respostas: string[] = []
  const vistos: TurnStepInput[] = []
  const enviados: { text: string; context?: readonly string[] }[] = []
  let triagens = 0
  on('prompt.submit', ($, e) => {
    enviados.push({ text: e.text, context: e.context })
    return { text: e.text, context: e.context }
  })
  on('model.complete', () => {
    triagens++
    return { value: { isAnswered: true, text: respostas.shift() ?? '{"nivel": 5}', usage: USO } }
  })
  on('turn.step', async function* ($, e) {
    vistos.push(e)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('session.id', () => ({ value: 's' }))
  return { respostas, vistos, enviados, triagens: () => triagens }
}

async function passo($: Parameters<Parameters<typeof test>[1]>[0], vistos: TurnStepInput[]): Promise<TurnStepInput> {
  const s = $.turn.step({ turnId: 't', index: 0, model: 'claude-haiku-5-5', messageCount: 1 })
  for await (const _ of s) void _
  await s.result
  return vistos[vistos.length - 1]!
}

const temEtapas = (c?: readonly string[]) => (c ?? []).some(x => x.startsWith('Modo por etapas'))

test('lerEtapas tira o atalho e exige texto depois', () => {
  expect(lerEtapas('@etapas cria a landing page')).toBe('cria a landing page')
  expect(lerEtapas('  @ETAPAS @opus alto faz o site')).toBe('@opus alto faz o site')
  expect(lerEtapas('@etapas')).toBe(null)
  expect(lerEtapas('@etapasx algo')).toBe(null)
  expect(lerEtapas('faz @etapas depois')).toBe(null)
})

test('a triagem vê um processo: o pedido leva o modo por etapas e o principal vai a Sonnet high', async ($, on) => {
  const { respostas, vistos, enviados } = preparar(on)
  respostas.push('{"nivel": 5, "motivo": "landing page", "etapas": true}')
  await $.prompt.submit({ text: 'cria uma landing page para o produto' })
  const ultimo = enviados[enviados.length - 1]!
  expect(ultimo.text).toBe('cria uma landing page para o produto')
  expect(temEtapas(ultimo.context)).toBe(true)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
})

test('pedido comum não leva o modo por etapas nem sobe de modelo', async ($, on) => {
  const { respostas, vistos, enviados } = preparar(on)
  respostas.push('{"nivel": 4, "motivo": "ajuste", "etapas": false}')
  await $.prompt.submit({ text: 'muda a cor do botão' })
  expect(temEtapas(enviados[enviados.length - 1]!.context)).toBe(false)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
})

test('@etapas força o modo mesmo quando a triagem não vê processo, e sai do texto', async ($, on) => {
  const { respostas, enviados } = preparar(on)
  respostas.push('{"nivel": 3, "motivo": "pequeno", "etapas": false}')
  await $.prompt.submit({ text: '@etapas arruma o rodapé' })
  const ultimo = enviados[enviados.length - 1]!
  expect(ultimo.text).toBe('arruma o rodapé')
  expect(temEtapas(ultimo.context)).toBe(true)
})

test('@etapas com atalho de modelo respeita o modelo escolhido', async ($, on) => {
  const { vistos, enviados, triagens } = preparar(on)
  await $.prompt.submit({ text: '@etapas @sonnet alto cria o carrossel' })
  const ultimo = enviados[enviados.length - 1]!
  expect(ultimo.text).toBe('cria o carrossel')
  expect(temEtapas(ultimo.context)).toBe(true)
  expect(triagens()).toBe(0)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
})

test('/orquestra etapas off desliga o automático, mas @etapas continua valendo', async ($, on) => {
  const { respostas, enviados } = preparar(on)
  const r = await $.command.run({ command: 'orquestra', args: 'etapas off' })
  expect(r.text).toMatch(/Modo por etapas automático: OFF/)
  respostas.push('{"nivel": 5, "motivo": "site", "etapas": true}')
  await $.prompt.submit({ text: 'cria um site' })
  expect(temEtapas(enviados[enviados.length - 1]!.context)).toBe(false)
  respostas.push('{"nivel": 5, "motivo": "site", "etapas": false}')
  await $.prompt.submit({ text: '@etapas cria um site' })
  expect(temEtapas(enviados[enviados.length - 1]!.context)).toBe(true)
})

test('nota 6 ou mais entra no modo por etapas sozinha, sem subir o modelo da triagem', async ($, on) => {
  const { respostas, vistos, enviados } = preparar(on)
  respostas.push('{"nivel": 6, "motivo": "refatoração", "etapas": false}')
  await $.prompt.submit({ text: 'refatora o módulo de pagamento' })
  expect(temEtapas(enviados[enviados.length - 1]!.context)).toBe(true)
  const v = await passo($, vistos)
  expect(v.model).toBe('claude-sonnet-5-5')
  expect(v.effort).toBe('high')
})
