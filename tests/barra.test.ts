import { expect, mock, test } from 'claude-code/testing'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const BANDA = {
  component: 'AbovePrompt',
  requestId: 'orquestra-barra',
  props: { hasSurvey: false, isWorking: false, maxRows: 10, scroll: { offset: 0, bodyRows: 10 } },
} as const

test('a barra acima do prompt mostra modelo, contexto, tempo do cache e economia', async ($, on) => {
  const relogio = mock.clock(on)
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 6, "motivo": "refatoração"}', usage: USO } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('session.id', () => ({ value: 's' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1_000_000, percent: 42, tokens: 420_000, usd: 0 }, rateLimits: [] } }))

  await $.prompt.submit({ text: 'refatora o módulo' })
  await $.turn.complete({
    turnId: 't', answer: 'feito', durationMs: 1, isAborted: false, reason: 'answer',
    usage: { model: 'claude-sonnet-5-5', input_tokens: 1_000_000, output_tokens: 100_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  })
  await relogio.advance(60_000)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ plugin: 'orquestra', surface, ...BANDA })
    expect(await ui.find({ text: /Sonnet · high/ })).toBeDefined()
    expect(await ui.find({ text: /contexto 42%/ })).toBeDefined()
    expect(await ui.find({ text: /cache \d+(min|s)/ })).toBeDefined()
    expect(await ui.find({ text: /economia ~US\$/ })).toBeDefined()
    await ui.unmount()
  }
})
