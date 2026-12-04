import { expect, mock, test } from 'claude-code/testing'

import { limitarMemoria, montarMapa, simbolos, temaDe } from '../hooks/projeto'

const USO = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const COMPOSE = { model: 'claude-sonnet-5-5', promptModel: 'claude-sonnet-5-5', surfaces: [], tools: [], outputStyle: null, traits: [] } as const

test('simbolos acha declarações de topo em várias linguagens e ignora o recuado', () => {
  const texto = [
    'export async function soma() {}',
    'export default class Foo {}',
    'const um = 1',
    '  const dentro = 2',
    'def py_func():',
    'func (r *Repo) Salvar() {}',
    'pub fn rust_fn() {}',
    'export interface Dados {}',
  ].join('\n')
  expect(simbolos(texto)).toEqual(['soma', 'Foo', 'um', 'py_func', 'Salvar', 'rust_fn', 'Dados'])
  expect(simbolos(texto, 2)).toEqual(['soma', 'Foo'])
})

test('montarMapa lista arquivo e símbolos, e corta no limite avisando', () => {
  const mapa = montarMapa([
    { caminho: 'src/a.ts', texto: 'export function soma() {}\nexport class Foo {}' },
    { caminho: 'src/vazio.ts', texto: '' },
  ])
  expect(mapa).toBe('src/a.ts: soma, Foo\nsrc/vazio.ts')

  const grande = montarMapa(Array.from({ length: 2000 }, (_, i) => ({ caminho: `src/arquivo-${i}.ts`, texto: 'export const x = 1' })))
  expect(grande.length).toBeLessThan(6100)
  expect(grande).toContain('(mapa cortado)')
})

test('limitarMemoria mantém o fim, que é o mais recente', () => {
  const curta = '- um\n- dois'
  expect(limitarMemoria(curta)).toBe(curta)
  const longa = Array.from({ length: 1000 }, (_, i) => `- nota ${i}`).join('\n')
  const cortada = limitarMemoria(longa)
  expect(cortada.length).toBeLessThan(4100)
  expect(cortada).toContain('nota 999')
  expect(cortada).not.toContain('nota 0\n')
})

test('prompt de sistema leva memória, mapa e equipe, e cada um some com o seu comando', async ($, on) => {
  mock.clock(on)
  on('prompt.compose', () => ({ sections: [{ id: 'base', text: 'base', scope: 'shared' as const }] }))
  on('fs.read', (_$, e) => {
    const p = e.path.split('\\').join('/')
    if (p.endsWith('.orquestra/memoria.md')) return { value: '- 2026-10-24 usar Postgres' }
    if (p.endsWith('src/a.ts')) return { value: 'export function soma() {}\nexport class Foo {}' }
    throw new Error('não existe')
  })
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'src/a.ts\nREADME.md\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))

  const compor = async () => (await $.prompt.compose(COMPOSE)).sections
  await $.command.run({ command: 'orquestra', args: 'mapa atualizar' })

  const ligadas = await compor()
  expect(ligadas.map(s => s.id)).toEqual(['base', 'orquestra:curto', 'orquestra:memoria', 'orquestra:mapa', 'orquestra:time'])
  expect(ligadas.find(s => s.id === 'orquestra:memoria')!.text).toContain('usar Postgres')
  expect(ligadas.find(s => s.id === 'orquestra:mapa')!.text).toContain('src/a.ts: soma, Foo')
  expect(ligadas.find(s => s.id === 'orquestra:mapa')!.text).not.toContain('README.md')

  for (const recurso of ['curto', 'memoria', 'mapa', 'time']) {
    await $.command.run({ command: 'orquestra', args: `${recurso} off` })
  }
  expect((await compor()).map(s => s.id)).toEqual(['base'])

  const status = JSON.stringify(await $.command.run({ command: 'orquestra', args: '' }))
  expect(status).toContain('Memória do projeto: OFF')
  expect(status).toContain('Mapa do código: OFF')
})

test('/orquestra lembrar anota uma linha datada na memória, sem mexer nas maiúsculas', async ($, on) => {
  mock.clock(on)
  const escritas: { path: string; text: string }[] = []
  on('fs.read', () => {
    throw new Error('não existe')
  })
  on('fs.write', (_$, e) => {
    escritas.push({ path: e.path, text: e.text })
    return { value: undefined }
  })

  const r = await $.command.run({ command: 'orquestra', args: 'lembrar Usar Postgres no pagamento' })
  expect(JSON.stringify(r)).toContain('Anotado')
  expect(escritas).toHaveLength(1)
  expect(escritas[0]!.path.split('\\').join('/').endsWith('.orquestra/memoria.md')).toBe(true)
  expect(escritas[0]!.text).toMatch(/^# Memória do projeto\n- \d{4}-\d{2}-\d{2} Usar Postgres no pagamento\n$/)

  const vazio = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'lembrar' }))
  expect(vazio).toContain('Uso: /orquestra lembrar')
  expect(escritas).toHaveLength(1)
})

test('subagente sem modelo recebe o da triagem; com modelo escolhido ou equipe desligada, fica como está', async ($, on) => {
  let triagens = 0
  on('model.complete', () => {
    triagens++
    return { value: { isAnswered: true, text: '{"nivel": 2, "motivo": "mecânica"}', usage: USO } }
  })
  on('agent.spawn', (_$, e) => ({ model: e.model ?? 'herdado', agentId: 'a1' }))

  const r1 = await $.agent.spawn({ prompt: 'renomeia a variável x', description: 'renomear' })
  expect(r1.model).toBe('haiku')
  expect(triagens).toBe(1)

  const r2 = await $.agent.spawn({ prompt: 'faz algo', description: 'algo', model: 'opus' })
  expect(r2.model).toBe('opus')
  expect(triagens).toBe(1)

  await $.command.run({ command: 'orquestra', args: 'time off' })
  const r3 = await $.agent.spawn({ prompt: 'renomeia y', description: 'renomear' })
  expect(r3.model).toBe('herdado')
  expect(triagens).toBe(1)
})

test('sem git, o mapa percorre as pastas e uma pasta cheia de imagens não esconde o código', async ($, on) => {
  mock.clock(on)
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: 'not a git repository', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('fs.list', (_$, e) => {
    const p = e.path.split('\\').join('/')
    if (p.endsWith('frames')) return { value: Array.from({ length: 3000 }, (_, i) => ({ name: `f${i}.png`, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })) }
    if (p.endsWith('src')) return { value: [{ name: 'a.ts', kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false }] }
    return {
      value: [
        { name: 'frames', kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false },
        { name: 'src', kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false },
        { name: 'node_modules', kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false },
      ],
    }
  })
  on('fs.read', (_$, e) => {
    if (e.path.split('\\').join('/').endsWith('src/a.ts')) return { value: 'export function soma() {}' }
    throw new Error('não existe')
  })

  const r = JSON.stringify(await $.command.run({ command: 'orquestra', args: 'mapa atualizar' }))
  expect(r).toContain('Mapa do código refeito (1 arquivos)')
})

test('limitarMemoria passando do limite guarda as 3 linhas mais recentes de cada assunto', () => {
  const limites = Array.from({ length: 200 }, (_, i) => `- 2026-12-0${(i % 9) + 1} Limites da barra: ajuste número ${i} com um texto comprido para pesar no total`)
  const outro = ['- 2026-11-01 Opus: só entra com justificativa', '- 2026-11-02 Opus: o piso por etapas é Sonnet high']
  const texto = ['# Memória do projeto', outro[0]!, ...limites.slice(0, 100), outro[1]!, ...limites.slice(100)].join('\n')
  expect(texto.length).toBeGreaterThan(4000)

  const r = limitarMemoria(texto)
  expect(r.length).toBeLessThanOrEqual(4000)
  // O assunto antigo e raro sobrevive; o que se repetia fica com as 3 últimas.
  expect(r).toContain('Opus: só entra com justificativa')
  expect(r).toContain('Opus: o piso por etapas')
  expect(r).toContain('número 199')
  expect(r).toContain('número 198')
  expect(r).toContain('número 197')
  expect(r).not.toContain('número 196 ')
  expect(r).not.toContain('número 0 ')
  expect(temaDe('- 2026-12-04 Limites da barra: x')).toBe('limites da barra')
  expect(temaDe('- sem tema aqui')).toBe('geral')
})
