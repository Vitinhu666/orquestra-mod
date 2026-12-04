import { expect, test } from 'claude-code/testing'

const BANDA = {
  component: 'AbovePrompt',
  requestId: 'orquestra-ligar',
  props: { hasSurvey: false, isWorking: false, maxRows: 10, scroll: { offset: 0, bodyRows: 10 } },
} as const

function preparar(on: any) {
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('session.id', () => ({ value: 's' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1_000_000, percent: 13, tokens: 130_000, usd: 0 }, rateLimits: [] } }))
}

test('/orquestra on já mostra a barra de status, antes do primeiro pedido', async ($, on) => {
  preparar(on)
  const r = await $.command.run({ command: 'orquestra', args: 'on' })
  expect(r.text).toMatch(/Orquestra ligada/)

  const terminal = await $.ui.mount({ plugin: 'orquestra', surface: 'terminal', ...BANDA })
  expect(await terminal.find({ text: /aguardando o primeiro pedido/ })).toBeDefined()
  expect(await terminal.find({ text: /Painel/ })).toBeDefined()

  const desktop = await $.ui.mount({ plugin: 'orquestra', surface: 'desktop', ...BANDA })
  if (!(await desktop.find({ type: 'Svg' }))) throw new Error('sem SVG da barra no desktop')
  if (!(await desktop.find({ text: /Painel/ }))) throw new Error('sem botão Painel no desktop')
})

test('/orquestra off tira a barra', async ($, on) => {
  preparar(on)
  await $.command.run({ command: 'orquestra', args: 'on' })
  await $.command.run({ command: 'orquestra', args: 'off' })
  const terminal = await $.ui.mount({ plugin: 'orquestra', surface: 'terminal', ...BANDA })
  expect(Boolean(await terminal.find({ text: /aguardando o primeiro pedido/ }))).toBe(false)
})
