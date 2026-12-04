import { expect, mock, test } from 'claude-code/testing'

import { absoluto, avisosDe, caminhoReal, detectar, resumoPedido } from '../hooks/exclusao'
import { agruparAvisos } from '../hooks/exclusao-janela'

test('detectar acha os alvos de rm, Remove-Item, del e git rm, e ignora o que não apaga', () => {
  expect(detectar('rm -rf build dist', true)?.alvos).toEqual(['build', 'dist'])
  expect(detectar('cd x && rm -f "meu arquivo.txt"', true)?.alvos).toEqual(['meu arquivo.txt'])
  expect(detectar('rm -- -estranho', true)?.alvos).toEqual(['-estranho'])
  expect(detectar('Remove-Item -Path build,out -Recurse -Force', false)?.alvos).toEqual(['build', 'out'])
  expect(detectar('Remove-Item -Recurse -Include *.log -Path "C:\\x y"', false)?.alvos).toEqual(['C:\\x y'])
  expect(detectar('del /s /q tmp', false)?.alvos).toEqual(['tmp'])
  expect(detectar('git rm -r --cached src/velho', true)?.alvos).toEqual(['src/velho'])
  expect(detectar('bash -c "rm -rf cache"', true)?.alvos).toEqual(['cache'])
  expect(detectar('powershell -Command Remove-Item foo', true)?.alvos).toEqual(['foo'])
  expect(detectar('ls -la; echo rm; git status', true)).toBeNull()
  expect(detectar('npm run build', true)).toBeNull()
  expect(detectar('Get-ChildItem | Select-Object Name', false)).toBeNull()
})

test('detectar marca o que apaga sem dizer o quê', () => {
  expect(detectar('git clean -fd', true)?.genericos[0]).toContain('git clean')
  expect(detectar('find . -name "*.tmp" -delete', true)?.genericos[0]).toContain('find')
  expect(detectar('python -c "import shutil; shutil.rmtree(\'x\')"', true)?.genericos.length).toBe(1)
  expect(detectar('ls | xargs rm', true)?.genericos[0]).toContain('xargs')
})

test('caminhos do Git Bash, relativos e com ..', () => {
  expect(caminhoReal('/c/Users/v/x', true)).toBe('C:/Users/v/x')
  expect(caminhoReal('/c/Users/v/x', false)).toBe('/c/Users/v/x')
  expect(absoluto('a/../b', 'D:/p')).toBe('D:/p/b')
  expect(absoluto('C:\\t\\x', 'D:/p')).toBe('C:/t/x')
})

test('a análise marca credenciais, git, código, recentes e fora do projeto', () => {
  const agora = 1_000_000_000_000
  const velho = { tamanho: 10, mtimeMs: agora - 72 * 3600_000, tipo: 'arquivo' }
  expect(avisosDe('D:/p/.env', 'D:/p', velho, agora)).toContain('credencial ou chave')
  expect(avisosDe('D:/p/.git/HEAD', 'D:/p', velho, agora)).toContain('histórico do git')
  expect(avisosDe('D:/p/src/a.ts', 'D:/p', velho, agora)).toContain('código ou arte fonte')
  expect(avisosDe('D:/p/node_modules/x/a.js', 'D:/p', velho, agora)).toEqual([])
  expect(avisosDe('D:/p/a.txt', 'D:/p', { ...velho, mtimeMs: agora - 1000 }, agora)).toContain('mudou nas últimas 24 h')
  expect(avisosDe('C:/outro/a.txt', 'D:/p', velho, agora)).toContain('fora do projeto')
  const g = agruparAvisos([
    { caminho: '.env', tipo: 'arquivo', tamanho: 1, avisos: ['credencial ou chave'] },
    { caminho: 'a.ts', tipo: 'arquivo', tamanho: 1, avisos: ['código ou arte fonte'] },
    { caminho: 'b.ts', tipo: 'arquivo', tamanho: 1, avisos: ['código ou arte fonte'] },
  ])
  expect(g[0]!.aviso).toBe('credencial ou chave')
  expect(g[1]!.total).toBe(2)
  expect(resumoPedido({ arquivos: 7, pastas: 2, bytes: 250_000, genericos: [], naoResolvidos: [] })).toBe('7 arquivos e 2 pastas (cerca de 244 KB)')
})

// Um projeto falso em D:/p: build/ com dois arquivos e .env na raiz.
const ARVORE: Record<string, { kind: string; size: number; mtimeMs: number }> = {
  'D:/p': { kind: 'directory', size: 0, mtimeMs: 0 },
  'D:/p/build': { kind: 'directory', size: 0, mtimeMs: 0 },
  'D:/p/build/index.html': { kind: 'file', size: 2048, mtimeMs: 1 },
  'D:/p/build/assets': { kind: 'directory', size: 0, mtimeMs: 0 },
  'D:/p/build/assets/chunk-1.js': { kind: 'file', size: 4096, mtimeMs: 1 },
  'D:/p/.env': { kind: 'file', size: 30, mtimeMs: 1 },
}

const TOOLUSE = (id: string) => ({
  component: 'ToolUse' as const,
  requestId: id,
  props: { tool: 'Bash', tool_use_id: id, input: {}, isRunning: true, isErrored: false, isInterrupted: false },
})

function preparar(on: Parameters<Parameters<typeof test>[1]>[1]) {
  mock.clock(on)
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.cwd', () => ({ value: 'D:/p' }))
  on('session.id', () => ({ value: 's' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('store.keys', () => ({ value: [] }))
  on('fs.stat', (_$, e) => {
    const p = e.path.replace(/\\/g, '/')
    const n = ARVORE[p]
    if (!n) throw new Error(`stat ${p} failed: ENOENT`)
    return { value: { ...n, isLink: false, version: 1, ...(e.resolve ? { realPath: p } : {}) } } as never
  })
  on('fs.list', (_$, e) => {
    const pai = e.path.replace(/\\/g, '/').replace(/\/$/, '')
    const filhos = Object.entries(ARVORE)
      .filter(([k]) => k.startsWith(`${pai}/`) && !k.slice(pai.length + 1).includes('/'))
      .map(([k, v]) => ({ name: k.slice(pai.length + 1), ...v, isLink: false }))
    return { value: filhos } as never
  })
  const rodou: string[] = []
  on('tool.call', (_$, e) => {
    rodou.push(String((e as { command?: string }).command))
    return { result: { stdout: '', stderr: '', interrupted: false } }
  })
  return rodou
}

async function esperarCartao(ui: { find: (q: { text: RegExp }) => Promise<unknown> }) {
  for (let i = 0; i < 200; i++) {
    if (await ui.find({ text: /Aprovar exclusão/ })) return
    await new Promise(r => setTimeout(r, 5))
  }
  throw new Error('o cartão de exclusão não apareceu')
}

test('rm -rf espera a aprovação: o cartão lista os arquivos e Aprovar deixa rodar', async ($, on) => {
  const rodou = preparar(on)
  const chamada = $.tool.call({ tool: 'Bash', command: 'rm -rf build', tool_use_id: 't1' } as never)
  const ui = await $.ui.mount({ plugin: 'orquestra', surface: 'terminal', ...TOOLUSE('t1') } as never)
  await esperarCartao(ui)
  expect(rodou).toEqual([])
  for (const t of [/Raio de exclusão/, /rm -rf build/, /2 arquivos e 2 pastas/, /build\/index\.html/, /build\/assets\/chunk-1\.js/, /Alvos: build/, /esperando sua resposta/]) {
    if (!(await ui.find({ text: t }))) throw new Error(`não achei no cartão: ${t}`)
  }
  await ui.press({ key: 'row-t1-ok' })
  const r = await chamada
  expect(JSON.stringify(r)).not.toContain('deny')
  expect(rodou).toEqual(['rm -rf build'])
  await ui.unmount()
})

test('Cancelar barra a exclusão e o modelo é avisado; .env aparece como credencial', async ($, on) => {
  const rodou = preparar(on)
  const chamada = $.tool.call({ tool: 'Bash', command: 'rm .env', tool_use_id: 't2' } as never)
  const ui = await $.ui.mount({ plugin: 'orquestra', surface: 'terminal', ...TOOLUSE('t2') } as never)
  await esperarCartao(ui)
  if (!(await ui.find({ text: /credencial ou chave/ }))) throw new Error('faltou o aviso de credencial')
  if (!(await ui.find({ text: /risco alto/ }))) throw new Error('faltou o risco alto')
  await ui.press({ key: 'row-t2-nao' })
  const r = JSON.stringify(await chamada)
  expect(r).toContain('recusou')
  expect(rodou).toEqual([])
  await ui.unmount()
})

test('/orquestra exclusao off deixa a exclusão seguir sem janela; comandos comuns nunca param', async ($, on) => {
  const rodou = preparar(on)
  await $.tool.call({ tool: 'Bash', command: 'ls -la' } as never)
  await $.tool.call({ tool: 'Bash', command: 'rm nao-existe.txt' } as never)
  expect(rodou).toEqual(['ls -la', 'rm nao-existe.txt'])
  await $.command.run({ command: 'orquestra', args: 'exclusao off' } as never)
  await $.tool.call({ tool: 'Bash', command: 'rm -rf build' } as never)
  expect(rodou).toContain('rm -rf build')
})
