import { expect, mock, test } from 'claude-code/testing'
import { faixaDeLimite, horaDoReset } from '../hooks/cache'
import { statusSvg as statusSvgCache } from '../hooks/painel-svg'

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
    if (surface === 'desktop') {
      if (!(await ui.find({ type: 'Svg' }))) throw new Error('sem SVG no desktop')
    } else {
      expect(await ui.find({ text: /Sonnet · high/ })).toBeDefined()
      expect(await ui.find({ text: /contexto 42%/ })).toBeDefined()
      expect(await ui.find({ text: /cache \d+(min|s)/ })).toBeDefined()
      expect(await ui.find({ text: /economia ~US\$/ })).toBeDefined()
    }
  }
})

test('o anel de cache mostra o tempo até esfriar e quanto foi reaproveitado', () => {
  const svg = statusSvgCache(800, { modelo: 'Sonnet · medium', contexto: 11, limites: [], cache: '4min', cacheMs: 4 * 60_000, cacheMin: 5, cacheLido: 92, economia: '', nivel: 'medium', trabalhando: false })
  expect(svg).toContain('4min')
  expect(svg).toContain('92% reaproveitado')
  expect(svg).toContain('#5fbf8f')
  const frio = statusSvgCache(800, { modelo: 'x', contexto: null, limites: [], cache: 'frio', cacheMs: 0, cacheMin: 5, cacheLido: null, economia: '', nivel: 'other', trabalhando: false })
  expect(frio).toContain('frio')
  expect(frio).toContain('#8a8f98')
})

test('faixaDeLimite e horaDoReset: 80% e 95% avisam, a hora sai local e a data só quando falta mais de um dia', () => {
  expect([0, 79.9, 80, 94.9, 95, 120].map(faixaDeLimite)).toEqual([0, 0, 80, 80, 95, 95])
  const agora = Date.UTC(2026, 11, 4, 12, 0, 0)
  expect(horaDoReset(undefined, agora)).toBe('')
  expect(horaDoReset('lixo', agora)).toBe('')
  expect(horaDoReset(new Date(agora + 3600_000).toISOString(), agora)).toMatch(/^\d\d:\d\d$/)
  expect(horaDoReset(new Date(agora + 3 * 86_400_000).toISOString(), agora)).toMatch(/^\d\d\/\d\d \d\d:\d\d$/)
})

test('o limite de 5 horas passando de 80% avisa uma vez, e de novo só em 95%', async ($, on) => {
  mock.clock(on)
  const avisos: string[] = []
  let percent = 50
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: '{"nivel": 4, "motivo": "x"}', usage: USO } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_$, e) => {
    avisos.push(String((e as { text?: string }).text ?? ''))
    return { value: undefined }
  })
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('session.id', () => ({ value: 's' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 1_000_000, percent: 10, tokens: 1000, usd: 0 }, rateLimits: [{ kind: 'five_hour', percentUsed: percent, resetsAt: '2026-12-04T17:30:00.000Z' }] },
  }))
  const fim = (n: number) =>
    $.turn.complete({ turnId: `t${n}`, answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer', usage: { model: 'claude-sonnet-5-5', ...USO } })

  await fim(1)
  expect(avisos.filter(a => a.includes('Limite'))).toHaveLength(0)
  percent = 82
  await fim(2)
  await fim(3)
  const aviso80 = avisos.filter(a => a.includes('Limite de 5 horas em 82%'))
  expect(aviso80).toHaveLength(1)
  expect(aviso80[0]).toMatch(/Reinicia às (\d\d\/\d\d )?\d\d:\d\d/)
  percent = 96
  await fim(4)
  expect(avisos.filter(a => a.includes('Limite de 5 horas em 96%'))).toHaveLength(1)
})
