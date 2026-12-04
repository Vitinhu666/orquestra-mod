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

// O assunto de uma linha da memória: o que vem antes do primeiro ":" ("- 2026-12-04 Limites da barra: ..."), ou "geral".
export function temaDe(linha: string): string {
  const m = /^-\s+(?:\d{4}-\d{2}-\d{2}\s+)?([^:\n]{2,40}):/.exec(linha)
  return (m?.[1] ?? 'geral').trim().toLowerCase()
}

const POR_TEMA = 3

// A memória cabe no limite sem perder um assunto inteiro: passando do limite, cada assunto fica com as 3 linhas mais
// recentes (as antigas do mesmo assunto saem primeiro); se ainda passar, o que sobra é cortado do começo.
export function limitarMemoria(texto: string): string {
  if (texto.length <= MAX_MEMORIA) return texto
  const linhas = texto.split('\n')
  const manter = linhas.map(() => true)
  const vistos = new Map<string, number>()
  for (let i = linhas.length - 1; i >= 0; i--) {
    if (!linhas[i]!.startsWith('- ')) continue
    const tema = temaDe(linhas[i]!)
    const n = (vistos.get(tema) ?? 0) + 1
    vistos.set(tema, n)
    if (n > POR_TEMA) manter[i] = false
  }
  const enxuto = linhas.filter((_, i) => manter[i]).join('\n')
  if (enxuto.length <= MAX_MEMORIA) return enxuto
  return `…\n${enxuto.slice(-MAX_MEMORIA).replace(/^[^\n]*\n/, '')}`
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
  const linha = `- ${dia} ${nota.trim()}`
  // A mesma nota no mesmo dia não entra duas vezes.
  if (atual.split('\n').includes(linha)) return
  await $.fs.write(ARQUIVO_MEMORIA, `${atual.replace(/\n*$/, '\n')}${linha}\n`)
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
  // Leituras em lotes de 16: o mapa é refeito dentro do prompt.compose, então ler um a um atrasava o pedido.
  const arquivos: { caminho: string; texto: string }[] = []
  for (let i = 0; i < codigo.length; i += 16) {
    const lote = codigo.slice(i, i + 16)
    arquivos.push(
      ...(await Promise.all(
        lote.map(async caminho => {
          try {
            const texto = await $.fs.read(caminho)
            return { caminho, texto: texto.length > MAX_TAMANHO_ARQUIVO ? '' : texto }
          } catch {
            return { caminho, texto: '' }
          }
        }),
      )),
    )
  }
  return montarMapa(arquivos)
}
