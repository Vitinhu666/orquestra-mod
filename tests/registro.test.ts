import { expect, mock, test } from 'claude-code/testing'

import { csv, relatorio } from '../hooks/registro'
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

test('o log guarda projeto, título, pedidos, níveis e tokens; desligada, nada entra', async ($, on) => {
  mock.clock(on)
  const guardado = preparar(on, { id: 'log-1' })
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 4, "motivo": "x"}', usage: USO('claude-sonnet-5-5', 2000, 50) } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('session.cwd', () => ({ value: 'D:\\Projetos\\Meu Site' }))

  await $.prompt.submit({ text: 'cria a landing page do produto' } as never)
  await $.prompt.submit({ text: 'agora o rodapé' } as never)
  await $.turn.complete({
    turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer',
    usage: { model: 'claude-sonnet-5-5', input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 9000, cache_creation_input_tokens: 500 },
  })
  const c = guardado.get('c:log-1') as Conversa
  expect(c.projeto).toBe('Meu Site')
  expect(c.titulo).toBe('cria a landing page do produto')
  expect(c.prompts).toBe(2)
  expect(Object.values(c.niveis ?? {}).reduce((a, b) => a + b, 0)).toBe(2)
  expect(c.tokens).toEqual({ entrada: 1000, saida: 200, cacheLido: 9000, cacheEscrito: 500 })

  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'relatorio' } as never))
  expect(r).toContain('Meu Site')
  expect(r).toContain('cria a landing page')
  expect(r).toContain('86% reaproveitado')

  // Desligada: a resposta seguinte não entra no log.
  await $.command.run({ command: 'orquestra', args: 'off' } as never)
  await $.turn.complete({ turnId: 't2', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer', usage: USO('claude-opus-5-5') })
  expect((guardado.get('c:log-1') as Conversa).gasto.opus.chamadas).toBe(0)
})

test('relatorio csv grava uma linha por conversa', async ($, on) => {
  mock.clock(on)
  preparar(on, { id: 'csv-1' })
  const escritos = new Map<string, string>()
  on('fs.write', (_$, e) => {
    escritos.set(String(e.path).split(String.fromCharCode(92)).join('/'), String(e.text))
    return { value: undefined } as never
  })
  await fim($, 1, 'claude-sonnet-5-5')
  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'relatorio csv' } as never))
  expect(r).toContain('relatorio.csv')
  const arq = [...escritos.entries()].find(([k]) => k.endsWith('.orquestra/relatorio.csv'))?.[1] ?? ''
  expect(arq.split('\n')[0]).toContain('economia_usd')
  expect(arq.trim().split('\n').length).toBe(2)
})

test('csv protege vírgulas e aspas do título', () => {
  const c: Conversa = {
    inicio: '2026-12-01T10:00:00.000Z', fim: '2026-12-01T11:00:00.000Z',
    gasto: { haiku: { chamadas: 0, tokens: 0, usd: 0 }, sonnet: { chamadas: 1, tokens: 10, usd: 1 }, opus: { chamadas: 0, tokens: 0, usd: 0 } },
    triagem: { chamadas: 0, usd: 0 }, usdOpus: 3, titulo: 'faz "isso", agora', prompts: 1,
  }
  const linha = csv([c]).split('\n')[1]!
  expect(linha).toContain('"faz ""isso"", agora"')
  expect(linha.endsWith('2.0000')).toBe(true)
})

test('respostas ao mesmo tempo (agentes em paralelo) não perdem nenhuma soma no registro', async ($, on) => {
  mock.clock(on)
  const guardado = preparar(on, { id: 'paralelo' })

  await Promise.all([1, 2, 3, 4, 5].map(n => fim($, n, 'claude-sonnet-5-5')))

  const c = guardado.get('c:paralelo') as Conversa
  expect(c.gasto.sonnet.chamadas).toBe(5)
})

test('o relatório mostra, por nível, quantos pedidos precisaram de ajuda depois', async ($, on) => {
  mock.clock(on)
  on('prompt.submit', (_$, e) => ({ text: e.text }))
  const guardado = preparar(on, { id: 'acerto' })
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 4, "motivo": "teste"}', usage: USO('claude-sonnet-5-5') } }))

  await $.prompt.submit({ text: 'faz a primeira coisa' })
  await $.prompt.submit({ text: 'não funcionou, tenta de novo' })

  const c = guardado.get('c:acerto') as Conversa
  expect(c.niveis?.['4']).toBe(1)
  expect(c.ajudas?.['4']).toBe(1)
  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'relatorio' }))
  expect(r).toContain('Acerto da triagem')
  expect(r).toContain('nível 4: 1 pedido, 1 com ajuda (100%)')
})
