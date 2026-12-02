import type { EngineInterface } from 'claude-code'

type Ctx = EngineInterface

export const ARQUIVO_MEMORIA = '.orquestra/memoria.md'
const MAX_MEMORIA = 4000
const MAX_ARQUIVOS = 300
const MAX_MAPA = 6000
const MAX_TAMANHO_ARQUIVO = 100_000
const CODIGO = /\.(?:tsx?|jsx?|mjs|cjs|py|go|rs|java|kt|cs|rb|php|swift|c|cc|cpp|h|hpp)$/i
const IGNORAR = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'target', '.next', '.venv', 'venv', '__pycache__', '.orquestra', 'coverage'])

// Declaração no começo da linha (sem recuo): função, classe, tipo, def, fn, const...
const DECLARACAO =
  /^(?:export\s+)?(?:default\s+)?(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:function\*?|class|interface|type|enum|struct|trait|fn|def|func|const)\s+(?:\([^)]*\)\s*)?([A-Za-z_$][\w$]*)/

export function simbolos(texto: string, max = 8): string[] {
  const achados: string[] = []
  for (const linha of texto.split('\n')) {
    const m = DECLARACAO.exec(linha)
    if (m && !achados.includes(m[1]!)) achados.push(m[1]!)
    if (achados.length >= max) break
  }
  return achados
}

// "caminho: nome1, nome2" por arquivo de código; corta no limite e avisa.
export function montarMapa(arquivos: { caminho: string; texto: string }[]): string {
  const linhas = arquivos.map(a => {
    const s = simbolos(a.texto)
    return s.length ? `${a.caminho}: ${s.join(', ')}` : a.caminho
  })
  let mapa = linhas.join('\n')
  if (mapa.length > MAX_MAPA) mapa = `${mapa.slice(0, MAX_MAPA).replace(/\n[^\n]*$/, '')}\n… (mapa cortado)`
  return mapa
}

// A memória mais recente cabe no limite; o que passa disso fica de fora, do começo.
export function limitarMemoria(texto: string): string {
  if (texto.length <= MAX_MEMORIA) return texto
  return `…\n${texto.slice(-MAX_MEMORIA).replace(/^[^\n]*\n/, '')}`
}

export async function lerMemoria($: Ctx): Promise<string> {
  try {
    return limitarMemoria((await $.fs.read(ARQUIVO_MEMORIA)).trim())
  } catch {
    return ''
  }
}

export async function anotarMemoria($: Ctx, nota: string): Promise<void> {
  let atual = ''
  try {
    atual = await $.fs.read(ARQUIVO_MEMORIA)
  } catch {
    atual = '# Memória do projeto\n'
  }
  const dia = new Date(await $.clock.now()).toISOString().slice(0, 10)
  await $.fs.write(ARQUIVO_MEMORIA, `${atual.replace(/\n*$/, '\n')}- ${dia} ${nota.trim()}\n`)
}

async function listarArquivos($: Ctx): Promise<string[]> {
  try {
    const r = await $.process.run(['git', 'ls-files'], { timeoutMs: 10_000 })
    if (r.exitCode === 0 && r.stdout.trim()) return r.stdout.split('\n').filter(Boolean)
  } catch {
    // sem git: percorre as pastas
  }
  // Só arquivos de código contam no limite: pasta cheia de imagens não esconde o resto.
  const achados: string[] = []
  const fila: { pasta: string; fundo: number }[] = [{ pasta: '', fundo: 0 }]
  let pastas = 0
  while (fila.length && achados.length < MAX_ARQUIVOS * 2 && pastas++ < 500) {
    const { pasta, fundo } = fila.shift()!
    let entradas
    try {
      entradas = await $.fs.list(pasta || undefined)
    } catch {
      continue
    }
    for (const e of entradas) {
      const caminho = pasta ? `${pasta}/${e.name}` : e.name
      if (e.kind === 'dir' && fundo < 4 && !IGNORAR.has(e.name) && !e.name.startsWith('.')) fila.push({ pasta: caminho, fundo: fundo + 1 })
      else if (e.kind === 'file' && CODIGO.test(e.name)) achados.push(caminho)
    }
  }
  return achados
}

export async function gerarMapa($: Ctx): Promise<string> {
  const codigo = (await listarArquivos($))
    .filter(c => CODIGO.test(c) && !c.split('/').some(p => IGNORAR.has(p)))
    .sort()
    .slice(0, MAX_ARQUIVOS)
  const arquivos: { caminho: string; texto: string }[] = []
  for (const caminho of codigo) {
    try {
      const texto = await $.fs.read(caminho)
      arquivos.push({ caminho, texto: texto.length > MAX_TAMANHO_ARQUIVO ? '' : texto })
    } catch {
      arquivos.push({ caminho, texto: '' })
    }
  }
  return montarMapa(arquivos)
}
