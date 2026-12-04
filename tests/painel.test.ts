import { expect, mock, test } from 'claude-code/testing'

import { CORES_NIVEL, FANTASIA_DO_TIPO, crab, nivelDe } from '../hooks/caranguejo'
import {
  agentesParaMostrar, barra, duracao, fluxoEfetivo, fracaoFluxo, lerTodos, linhasPlanejadas, mesclarFluxo, progressoTarefas, resumirAcao, rotuloFluxo,
} from '../hooks/painel-dados'
import { agenteSvg, bandaSvg, compactoSvg, nomeModelo, planejadaSvg } from '../hooks/painel-svg'
import type { Agente, Fluxo } from '../types'

const USO = { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const PANE = {
  component: 'Pane',
  requestId: 'orquestra-painel',
  props: { title: 'Orquestra', isFocused: false, bodyColumns: 52, placement: 'dock', scroll: { offset: 0, bodyRows: 40 } },
} as const
const agente = (id: string, status: Agente['status'], fim?: number): Agente => ({ id, nome: id, modelo: '', status, acao: '', ferramentas: 0, tokens: 0, usd: 0, inicio: 0, fim })

test('lerTodos converte a lista do TodoWrite em tarefas, e progressoTarefas conta o que falta', () => {
  const tarefas = lerTodos([
    { content: 'Coletar dados', status: 'completed', activeForm: 'Coletando' },
    { content: 'Desenhar paleta', status: 'in_progress', activeForm: 'Desenhando' },
    { content: 'Escrever texto', status: 'pending', activeForm: 'Escrevendo' },
    { content: '', status: 'pending' },
    { status: 'pending' },
  ])
  expect(tarefas.map(t => t.status)).toEqual(['feita', 'andamento', 'pendente'])
  expect(lerTodos('lixo')).toEqual([])
  const p = progressoTarefas(tarefas)
  expect([p.feitas, p.total, p.faltam]).toEqual([1, 3, 2])
})

test('barra, duração e ação resumida', () => {
  expect(barra(0.5, 8)).toBe('████░░░░')
  expect(barra(0, 4)).toBe('░░░░')
  expect(barra(2, 4)).toBe('████')
  expect(duracao(0)).toBe('0:00')
  expect(duracao(125_000)).toBe('2:05')
  expect(duracao(3_900_000)).toBe('1h05')
  expect(resumirAcao('Edit', { file_path: 'C:\\proj\\src\\app.ts' })).toBe('Edit app.ts')
  expect(resumirAcao('Bash', { command: 'npm   test' })).toBe('Bash npm test')
})

test('agentesParaMostrar: principal primeiro, depois quem roda, depois quem terminou por último', () => {
  const ordem = agentesParaMostrar([agente('velho', 'ok', 1), agente('rodando', 'rodando'), agente('principal', 'ok', 5), agente('novo', 'erro', 9)])
  expect(ordem.map(x => x.id)).toEqual(['principal', 'rodando', 'novo', 'velho'])
})

test('o plano: um título novo começa do zero, tier inválido some, e feitas nunca passa do total', () => {
  const a = mesclarFluxo(null, { title: 'Página demo', tasks: [{ title: 'Paleta', tier: 'careful', after: [1, -2, 1.5] }, { title: 'Texto', tier: 'xyz' }, { title: '' }] })
  expect(a.total).toBe(2)
  expect(a.tarefas.map(t => t.nivel)).toEqual(['careful', ''])
  expect(a.tarefas[0]!.depois).toEqual([1])
  const b = mesclarFluxo(a, { done: 9 })
  expect(b.feitas).toBe(2)
  expect(rotuloFluxo({ ...b, fase: 'delegate' })).toBe('Tarefas 2/2')
  const c = mesclarFluxo(b, { title: 'Outro plano', done: 1 })
  expect([c.titulo, c.total, c.feitas, c.tarefas.length]).toEqual(['Outro plano', 0, 0, 0])
  const fim = mesclarFluxo(b, { finished: true })
  expect([fim.fim, fim.fase, fracaoFluxo(fim)]).toEqual([true, 'close', 1])
  expect(rotuloFluxo(fim)).toBe('Pronto')
})

test('o plano efetivo cai na lista do TodoWrite, e as linhas planejadas escondem o que já virou agente', () => {
  const tarefas = lerTodos([{ content: 'a', status: 'completed' }, { content: 'b', status: 'pending' }])
  expect(fluxoEfetivo(null, [])).toBeNull()
  const derivado = fluxoEfetivo(null, tarefas)!
  expect([derivado.titulo, derivado.feitas, derivado.total]).toEqual(['Tarefas', 1, 2])
  expect(linhasPlanejadas(null, tarefas, []).map(l => l.estado)).toEqual(['feita', 'pendente'])

  const plano = mesclarFluxo(null, { title: 'P', tasks: [{ title: 'Paleta demo', tier: 'light' }, { title: 'Texto demo', tier: 'medium', after: [1] }] })
  const comeco = { ...agente('ag', 'rodando'), nome: 'paleta DEMO!' }
  expect(linhasPlanejadas(plano, [], [comeco]).map(l => l.titulo)).toEqual(['Texto demo'])
  expect(linhasPlanejadas({ ...plano, fim: true }, [], [])).toEqual([])
})

test('caranguejos: fantasia pelo esforço ou modelo, e o SVG anda só quando está rodando', () => {
  expect(nivelDe('claude-haiku-5-5')).toBe('light')
  expect(nivelDe('claude-sonnet-5-5')).toBe('medium')
  expect(nivelDe('claude-opus-5-5')).toBe('careful')
  expect(nivelDe('claude-opus-5-5', 'low')).toBe('light')
  expect(nivelDe('', 'xhigh')).toBe('heavy')
  expect(crab(0, 0, 'light', false, true)).toContain('c-light run')
  expect(crab(0, 0, 'light')).not.toContain(' run')
  expect(crab(0, 0, 'nao-existe')).toContain('c-other')
  for (const tipo of ['copy', 'photoshop', 'geral', 'plano']) expect(crab(0, 0, tipo)).toContain(`c-${tipo}`)
  expect(FANTASIA_DO_TIPO.Plan).toBe('plano')
  expect(crab(0, 0, 'medium', true)).toContain('opacity="0.45"')
  expect(Object.keys(CORES_NIVEL)).toEqual(['heavy', 'careful', 'medium', 'light', 'other'])
})

test('os desenhos do painel: banda, agente, tarefa planejada e recolhido', () => {
  const f: Fluxo = { titulo: 'Demo Savvy', total: 5, feitas: 2, fase: 'delegate', fim: false, tarefas: [] }
  const banda = bandaSvg(f, 600, true)
  expect(banda).toContain('Tarefas 2/5')
  expect(banda).toContain('40%')
  const a: Agente = { ...agente('ag-1', 'rodando'), nome: 'Paleta <demo>', modelo: 'claude-sonnet-5-5', esforco: 'medium', usd: 0.5, tokens: 10_000, ctx: 100_000, ctxMax: 1_000_000, passosFeitos: 2, passosTotal: 4, passosNota: 'lendo' }
  const svg = agenteSvg(400, a, 60_000)
  expect(svg).toContain('Paleta &lt;demo&gt;')
  expect(svg).toContain('Sonnet 5.5')
  expect(svg).toContain('2/4 · lendo')
  expect(svg).toContain('ctx 10%')
  expect(svg).toContain('c-medium run')
  expect(planejadaSvg(400, { n: 3, titulo: 'Montar página', nivel: 'careful', depois: [1, 2], estado: 'pendente' })).toContain('depois de 1, 2')
  expect(compactoSvg(400, [a], [], 1, 2000, 5000)).toContain('c-medium run')
  expect(nomeModelo('claude-opus-5-5')).toBe('Opus 5.5')
})

function preparar(on: Parameters<Parameters<typeof test>[1]>[1]) {
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 4, "motivo": "t"}', usage: USO } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('session.id', () => ({ value: 's' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('tool.call', () => ({ result: { ok: true } }))
}

test('o plano pelo modelo: o nível da tarefa escolhe o modelo do agente, e o agente recebe o pedido de relatar passos', async ($, on) => {
  mock.clock(on)
  preparar(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const vistos: { model?: string; prompt: string }[] = []
  on('agent.spawn', (_$, e) => {
    vistos.push({ model: e.model, prompt: e.prompt })
    return { model: e.model ?? 'haiku', agentId: e.description === 'Paleta demo' ? 'ag-1' : 'ag-2' }
  })

  const r = await $.tool.call({
    tool: 'mcp__orquestra__progress',
    title: 'Página demo',
    phase: 'delegate',
    tasks: [{ title: 'Paleta demo', tier: 'careful' }, { title: 'Texto demo', tier: 'light' }, { title: 'Montar página', tier: 'medium', after: [1, 2] }],
  } as never)
  expect(JSON.stringify(r)).toContain('ok: Tarefas 0/3')

  // Um subagente não consegue mexer no plano.
  const intruso = await $.tool.call({ tool: 'mcp__orquestra__progress', title: 'Invasão', finished: true, agentId: 'ag-9' } as never)
  expect(JSON.stringify(intruso)).toContain('ignorado')

  await $.agent.spawn({ prompt: 'desenha a paleta', description: 'Paleta demo' })
  await $.agent.spawn({ prompt: 'escreve o texto', description: 'Texto demo' })
  await $.agent.spawn({ prompt: 'outra coisa', description: 'Sem plano', model: 'sonnet' })
  expect(vistos[0]!.model).toBe('opus')
  expect(vistos[1]!.model).toBe('haiku')
  expect(vistos[0]!.prompt).toContain('mcp__orquestra__step')
  expect(vistos[2]!.model).toBe('sonnet')
  expect(vistos[2]!.prompt).not.toContain('mcp__orquestra__step')

  const passo = await $.tool.call({ tool: 'mcp__orquestra__step', done: 2, total: 4, note: 'lendo os arquivos', agentId: 'ag-1' } as never)
  expect(JSON.stringify(passo)).toContain('ok')
  expect(JSON.stringify(await $.tool.call({ tool: 'mcp__orquestra__step', done: 1 } as never))).toContain('ignorado')

  await $.tool.call({ tool: 'mcp__orquestra__progress', done: 1 } as never)
  await $.turn.complete({
    turnId: 'a1', agentId: 'ag-1', answer: 'feito', durationMs: 1, isAborted: false, reason: 'answer',
    usage: { model: 'claude-opus-5-5', input_tokens: 1_000_000, output_tokens: 100_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  })

  const ui = await $.ui.mount({ plugin: 'orquestra', surface: 'terminal', ...PANE })
  await tem(ui, /Página demo/)
  await tem(ui, /Tarefas 1\/3/)
  await tem(ui, /Planejadas · 1/)
  await tem(ui, /Montar página/)
  await tem(ui, /depois de 1, 2/)
  await tem(ui, /Paleta demo/)
  await tem(ui, /careful/)
  await tem(ui, /2\/4 lendo os arquivos/)
  await tem(ui, /≈US\$ 6,00/)
  await ui.unmount()

  const desktop = await $.ui.mount({ plugin: 'orquestra', surface: 'desktop', ...PANE })
  await tem(desktop, /Em andamento/)
  await tem(desktop, /Planejadas · 1/)
  await desktop.unmount()
})

test('/painel e /orquestra painel: abrem o painel, e o aviso de que o app decide onde ele cabe', async ($, on) => {
  preparar(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const r = JSON.stringify(await $.command.run({ command: 'painel', args: '' }))
  expect(r).toContain('Painel da Orquestra aberto')

  const off = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'painel off' }))
  expect(off).toContain('OFF')
  const status = JSON.stringify(await $.command.run({ command: 'orquestra', args: '' }))
  expect(status).toContain('Painel lateral (abre sozinho): OFF')
})

test('o painel abre sozinho no primeiro agente, uma vez só, e não abre com painel off', async ($, on) => {
  preparar(on)
  let aberturas = 0
  on('ui.open', () => {
    aberturas++
    return { value: { isPlaced: true } }
  })
  on('agent.spawn', (_$, e) => ({ model: e.model ?? 'haiku', agentId: `ag-${e.description}` }))

  await $.agent.spawn({ prompt: 'a', description: 'um', model: 'haiku' })
  await $.agent.spawn({ prompt: 'b', description: 'dois', model: 'haiku' })
  expect(aberturas).toBe(1)
})

test('a linha do plano acima do prompt mostra tarefas feitas, a barra e a porcentagem', async ($, on) => {
  mock.clock(on)
  preparar(on)
  await $.prompt.submit({ text: 'monta a página' })
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'a', status: 'completed' }, { content: 'b', status: 'pending' }] } as never)

  const ui = await $.ui.mount({
    plugin: 'orquestra', surface: 'terminal', component: 'AbovePrompt', requestId: 'b',
    props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
  } as never)
  await tem(ui, /Tarefas 1\/2/)
  await tem(ui, /50%/)
  await tem(ui, /█+░+/)
  await ui.unmount()
})

async function tem(ui: { find: (q: { text: RegExp }) => Promise<unknown> }, re: RegExp): Promise<void> {
  if (!(await ui.find({ text: re }))) throw new Error(`não achei na tela: ${re}`)
}

test('no desktop, a linha do plano é um SVG com os botões da equipe e de dispensar', async ($, on) => {
  mock.clock(on)
  preparar(on)
  await $.prompt.submit({ text: 'monta a página' })
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'a', status: 'completed' }, { content: 'b', status: 'pending' }] } as never)

  const ui = await $.ui.mount({
    plugin: 'orquestra', surface: 'desktop', component: 'AbovePrompt', requestId: 'b',
    props: { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
  } as never)
  const botoes = (await ui.findAll({ type: 'Button' })).map(b => b.text)
  if (!botoes.includes('×0') || !botoes.includes('✕')) throw new Error(`botões: ${JSON.stringify(botoes)}`)
  await ui.unmount()
})

test('cada agente mostra o tempo de uso: corre enquanto trabalha e para quando termina', () => {
  const rodando: Agente = { ...agente('t-1', 'rodando'), inicio: 0 }
  expect(agenteSvg(400, rodando, 65_000)).toContain('⏱ 1:05')
  expect(agenteSvg(400, rodando, 125_000)).toContain('⏱ 2:05')
  const pronto: Agente = { ...agente('t-2', 'ok'), inicio: 0, fim: 90_000 }
  expect(agenteSvg(400, pronto, 999_000)).toContain('⏱ 1:30')
  const erro: Agente = { ...agente('t-3', 'erro'), inicio: 0, fim: 30_000 }
  expect(agenteSvg(400, erro, 999_000)).toContain('⏱ 0:30')
})
