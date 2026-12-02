import { expect, test } from 'claude-code/testing'

import { GASTO_VAZIO, grafico, somar } from '../hooks/gasto'

const uso = (model: string, ent = 1000, sai = 500) => ({
  model,
  input_tokens: ent,
  output_tokens: sai,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
})

test('somar conta chamadas, tokens e dinheiro pela tabela de preços, e ignora modelo desconhecido', () => {
  let g = somar(GASTO_VAZIO, uso('claude-opus-5-5', 1_000_000, 100_000))
  expect(g.opus.chamadas).toBe(1)
  expect(g.opus.tokens).toBe(1_100_000)
  expect(Math.abs(g.opus.usd - 6)).toBeLessThan(1e-9)

  g = somar(g, uso('claude-haiku-5-5'))
  expect(g.haiku.chamadas).toBe(1)
  expect(Math.abs(g.haiku.usd - 0.00035)).toBeLessThan(1e-9)

  expect(somar(g, uso('modelo-desconhecido'))).toBe(g)
  expect(GASTO_VAZIO.opus.chamadas).toBe(0)
})

test('grafico mostra a fatia, as chamadas, os tokens e o dinheiro de cada modelo usado', () => {
  expect(grafico(GASTO_VAZIO)).toContain('nenhuma chamada ainda')

  let g = GASTO_VAZIO
  for (let i = 0; i < 3; i++) g = somar(g, uso('claude-haiku-5-5'))
  g = somar(g, uso('claude-opus-5-5', 200_000, 20_000))
  const texto = grafico(g)

  expect(texto).toMatch(/Haiku\s+█+░*\s+75%\s+3 chamadas · 4,5 mil tokens · < US\$ 0,01/)
  expect(texto).toMatch(/Opus\s+█+░*\s+25%\s+1 chamada · 220,0 mil tokens · US\$ 1,20/)
  expect(texto).not.toContain('Sonnet')
  expect(texto).toContain('Total: 4 chamadas')
})

test('cada resposta entra no gasto e aparece em /orquestra gasto e no status', async ($, on) => {
  on('turn.complete', ($, e) => ({ text: e.answer }))
  const fim = (model: string, n: number) =>
    $.turn.complete({ turnId: `t${n}`, answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer', usage: uso(model) })

  await fim('claude-sonnet-5-5', 1)
  await fim('claude-sonnet-5-5', 2)
  await fim('claude-haiku-5-5', 3)

  const g = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'gasto' }))
  expect(g).toContain('Sonnet')
  expect(g).toContain('2 chamadas')
  expect(g).toContain('Haiku')
  expect(g).toContain('Total: 3 chamadas')

  const status = JSON.stringify(await $.command.run({ command: 'orquestra', args: '' }))
  expect(status).toContain('Uso por modelo (esta conversa)')
})
