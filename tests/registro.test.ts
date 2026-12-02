import { expect, mock, test } from 'claude-code/testing'

import { relatorio } from '../hooks/registro'
import type { Conversa } from '../hooks/registro'

const USO = (model: string, ent = 1_000_000, sai = 100_000) => ({
  model,
  input_tokens: ent,
  output_tokens: sai,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
})

// Armazenamento falso: uma chave por conversa, como o plugin grava.
function preparar(on: Parameters<Parameters<typeof test>[1]>[1], sessao: { id: string }) {
  const guardado = new Map<string, unknown>()
  on('session.id', () => ({ value: sessao.id }))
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
  on('turn.complete', ($, e) => ({ text: e.answer }))
  return guardado
}

const fim = ($: Parameters<Parameters<typeof test>[1]>[0], n: number, model: string) =>
  $.turn.complete({ turnId: `t${n}`, answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer', usage: USO(model) })

test('cada resposta é gravada no registro da conversa, com o equivalente em Opus', async ($, on) => {
  mock.clock(on)
  const guardado = preparar(on, { id: 'conversa-a' })

  await fim($, 1, 'claude-sonnet-5-5')
  await fim($, 2, 'claude-haiku-5-5')

  const c = guardado.get('c:conversa-a') as Conversa
  expect(c.gasto.sonnet.chamadas).toBe(1)
  expect(c.gasto.haiku.chamadas).toBe(1)
  // Dois usos iguais de 1 mi de entrada e 100 mil de saída no Opus: 2 x (4 + 2) = 12.
  expect(Math.abs(c.usdOpus - 12)).toBeLessThan(1e-9)
  expect(c.fim >= c.inicio).toBe(true)
})

test('conversas diferentes ficam em chaves diferentes, e o relatório soma todas', async ($, on) => {
  mock.clock(on)
  const sessao = { id: 'a' }
  const guardado = preparar(on, sessao)

  await fim($, 1, 'claude-sonnet-5-5')
  sessao.id = 'b'
  await fim($, 2, 'claude-opus-5-5')
  expect([...guardado.keys()].sort()).toEqual(['c:a', 'c:b'])

  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'relatorio' }))
  expect(r).toContain('2 conversas')
  expect(r).toContain('todas as conversas')
  expect(r).toContain('Sonnet')
  expect(r).toContain('Opus')
  expect(r).toContain('Últimos 7 dias')
})

test('a chamada da triagem entra no custo do registro', async ($, on) => {
  mock.clock(on)
  const guardado = preparar(on, { id: 'conversa-a' })
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 1, "motivo": "x"}', usage: USO('claude-haiku-5-5', 2000, 50) } }))
  on('ui.status', () => ({ value: undefined }))
  on('prompt.submit', ($, e) => ({ text: e.text }))

  await $.prompt.submit({ text: 'oi' })
  const c = guardado.get('c:conversa-a') as Conversa
  expect(c.triagem.chamadas).toBe(1)
  expect(c.triagem.usd).toBeGreaterThan(0)
})

test('relatorio calcula economia contra o Opus e separa os últimos 7 dias', () => {
  const dia = 86_400_000
  const agora = Date.UTC(2026, 10, 10)
  const mk = (diasAtras: number, real: number, opus: number): Conversa => ({
    inicio: new Date(agora - diasAtras * dia).toISOString(),
    fim: new Date(agora - diasAtras * dia).toISOString(),
    gasto: { haiku: { chamadas: 0, tokens: 0, usd: 0 }, sonnet: { chamadas: 1, tokens: 1000, usd: real }, opus: { chamadas: 0, tokens: 0, usd: 0 } },
    triagem: { chamadas: 0, usd: 0 },
    usdOpus: opus,
  })
  const texto = relatorio([mk(30, 10, 20), mk(1, 5, 20)], agora)
  expect(texto).toContain('Total: 2 conversas · custo real US$ 15,00 · se tudo fosse Opus US$ 40,00 · economia US$ 25,00 (63%)')
  expect(texto).toContain('Últimos 7 dias: 1 conversa · custo real US$ 5,00 · se tudo fosse Opus US$ 20,00 · economia US$ 15,00 (75%)')
  expect(relatorio([], agora)).toContain('Ainda não há conversas')
})
