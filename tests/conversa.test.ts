import { expect, mock, test } from 'claude-code/testing'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const BANDA = {
  component: 'AbovePrompt',
  requestId: 'orquestra-barra',
  props: { hasSurvey: false, isWorking: false, maxRows: 10, scroll: { offset: 0, bodyRows: 10 } },
} as const

type Ctx = Parameters<Parameters<typeof test>[1]>[0]

function preparar(on: Parameters<Parameters<typeof test>[1]>[1], sessao: { id: string }) {
  const relogio = mock.clock(on)
  on('session.id', () => ({ value: sessao.id }))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 3, "motivo": "teste"}', usage: USO } }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  return relogio
}

// O título do plano aparece na barra acima do prompt?
type Montada = Awaited<ReturnType<Ctx["ui"]["mount"]>>
async function mostra(ui: Montada, titulo: RegExp): Promise<boolean> {
  return !!(await ui.find({ text: titulo }))
}

const montar = ($: Ctx) => $.ui.mount({ plugin: "orquestra", surface: "terminal", ...BANDA })
const plano = (extra: object) => ({ tool: 'mcp__orquestra__progress', ...extra }) as never
const TAREFAS = [{ title: 'a', tier: 'light' }, { title: 'b', tier: 'light' }]

test('o plano que já terminou some quando o pedido seguinte chega', async ($, on) => {
  preparar(on, { id: 's1' })
  const ui = await montar($)
  await $.tool.call(plano({ title: 'Plano A', total: 2, tasks: TAREFAS }))
  expect(await mostra(ui, /Plano A/)).toBe(true)

  // Plano em andamento e recente: um pedido de continuação não o derruba.
  await $.prompt.submit({ text: 'continua' })
  expect(await mostra(ui, /Plano A/)).toBe(true)

  await $.tool.call(plano({ finished: true }))
  await $.prompt.submit({ text: 'outro assunto' })
  expect(await mostra(ui, /Plano A/)).toBe(false)
})

test('o plano parado há mais de 30 minutos some no pedido seguinte', async ($, on) => {
  const relogio = preparar(on, { id: 's1' })
  const ui = await montar($)
  await $.tool.call(plano({ title: 'Plano velho', total: 3, tasks: TAREFAS }))
  await relogio.advance(31 * 60_000)
  await $.prompt.submit({ text: 'algo novo' })
  expect(await mostra(ui, /Plano velho/)).toBe(false)
})

test('outra conversa (outro id de sessão) não herda o plano da anterior', async ($, on) => {
  const sessao = { id: 's1' }
  preparar(on, sessao)
  const ui = await montar($)
  await $.tool.call(plano({ title: 'Plano da conversa 1', total: 2, tasks: TAREFAS }))
  expect(await mostra(ui, /Plano da conversa 1/)).toBe(true)

  sessao.id = 's2'
  await $.prompt.submit({ text: 'oi' })
  expect(await mostra(ui, /Plano da conversa 1/)).toBe(false)
})

test('/orquestra limpar tira o plano da barra na hora', async ($, on) => {
  preparar(on, { id: 's1' })
  const ui = await montar($)
  await $.tool.call(plano({ title: 'Plano para limpar', total: 2, tasks: TAREFAS }))
  expect(await mostra(ui, /Plano para limpar/)).toBe(true)
  const r = await $.command.run({ command: 'orquestra', args: 'limpar' })
  expect(JSON.stringify(r)).toContain('limpos')
  expect(await mostra(ui, /Plano para limpar/)).toBe(false)
})
