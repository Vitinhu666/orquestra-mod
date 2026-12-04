// Exclusão de arquivos: acha o que um comando vai apagar e analisa cada item antes de pedir a aprovação do usuário.
import type { ItemExclusao, PedidoExclusao, RiscoExclusao } from '../types'

// Quantos itens a janela guarda e quantos o levantamento percorre numa pasta.
export const MAX_ITENS = 200
export const MAX_VARRIDOS = 5000
const PROFUNDIDADE = 14

type Token = { texto: string; aspas: boolean }

// Divide um comando em trechos (; && || | e quebra de linha) e cada trecho em palavras, respeitando aspas.
export function trechos(cmd: string, bash: boolean): Token[][] {
  const saida: Token[][] = []
  let atual: Token[] = []
  let palavra = ''
  let temPalavra = false
  let aspas = false
  const fecharPalavra = () => {
    if (temPalavra) atual.push({ texto: palavra, aspas })
    palavra = ''
    temPalavra = false
    aspas = false
  }
  const fecharTrecho = () => {
    fecharPalavra()
    if (atual.length) saida.push(atual)
    atual = []
  }
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]!
    if (c === '"' || c === "'") {
      const fim = cmd.indexOf(c, i + 1)
      const ate = fim < 0 ? cmd.length : fim
      palavra += cmd.slice(i + 1, ate)
      temPalavra = true
      aspas = true
      i = ate
    } else if (bash && c === '\\' && i + 1 < cmd.length && /[\s"'\\;&|]/.test(cmd[i + 1]!)) {
      palavra += cmd[i + 1]
      temPalavra = true
      i++
    } else if (c === ';' || c === '\n' || c === '|' || c === '&') {
      fecharTrecho()
    } else if (/\s/.test(c)) {
      fecharPalavra()
    } else {
      palavra += c
      temPalavra = true
    }
  }
  fecharTrecho()
  return saida
}

const POSIX = new Set(['rm', 'rmdir', 'unlink', 'shred'])
const POWERSHELL = new Set(['remove-item', 'ri', 'rm', 'del', 'erase', 'rd', 'rmdir'])
const CMD_BARRA = new Set(['del', 'erase', 'rd', 'rmdir'])
// Parâmetros do Remove-Item que levam um valor que não é alvo.
const PS_COM_VALOR = new Set(['-include', '-exclude', '-filter', '-credential', '-stream'])
const PREFIXOS = new Set(['sudo', 'command', 'builtin', 'nohup', 'time', 'call', '&'])
// Exclusão dentro de script ou de outra linguagem: não dá para listar, mas pede aprovação.
const EM_SCRIPT =
  /\b(rmtree|os\.remove|os\.unlink|os\.rmdir|unlinkSync|rmSync|rmdirSync|fs\.rm|fs\.unlink|fs\.promises\.rm|Remove-Item|File\]::Delete|Directory\]::Delete|\.Delete\(|send2trash|shutil\.rmtree|Path\(.*\)\.unlink|FileSystem\.DeleteFile)\b/i

export type Deteccao = {
  // O que se pode listar.
  alvos: string[]
  // Coisas que apagam sem dizer o quê (git clean, find -delete, script).
  genericos: string[]
}

// O que um comando de terminal vai apagar. null quando não apaga nada.
export function detectar(comando: string, bash: boolean): Deteccao | null {
  const alvos: string[] = []
  const genericos: string[] = []
  const visitar = (cmd: string, ehBash: boolean, nivel: number) => {
    for (const t of trechos(cmd, ehBash)) {
      let i = 0
      while (i < t.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t[i]!.texto) || PREFIXOS.has(t[i]!.texto.toLowerCase()))) i++
      const resto = t.slice(i)
      if (!resto.length) continue
      const nome = resto[0]!.texto.replace(/^.*[\\/]/, '').replace(/\.exe$/i, '').toLowerCase()
      const args = resto.slice(1)

      // Um shell dentro do comando: lê o que ele vai rodar.
      if (nivel < 3 && (nome === 'bash' || nome === 'sh' || nome === 'zsh') && args.length >= 2 && args[0]!.texto === '-c') {
        visitar(args[1]!.texto, true, nivel + 1)
        continue
      }
      if (nivel < 3 && (nome === 'powershell' || nome === 'pwsh')) {
        const k = args.findIndex(a => /^-(c|command)$/i.test(a.texto))
        if (k >= 0) visitar(args.slice(k + 1).map(a => a.texto).join(' '), false, nivel + 1)
        else if (EM_SCRIPT.test(cmd)) genericos.push(cmd.trim())
        continue
      }
      if (nivel < 3 && nome === 'cmd' && args.length >= 2 && /^\/[ck]$/i.test(args[0]!.texto)) {
        visitar(args.slice(1).map(a => a.texto).join(' '), false, nivel + 1)
        continue
      }

      if (nome === 'git' && args[0]?.texto === 'rm') {
        alvos.push(...posix(args.slice(1)))
        continue
      }
      if (nome === 'git' && args[0]?.texto === 'clean') {
        genericos.push('git clean: apaga os arquivos não rastreados pelo git')
        continue
      }
      if (nome === 'find' && args.some(a => a.texto === '-delete' || (a.texto === '-exec' && /^(rm|rmdir|unlink)$/.test(args[args.indexOf(a) + 1]?.texto ?? '')))) {
        genericos.push(`find que apaga arquivos em ${args[0] && !args[0].texto.startsWith('-') ? args[0].texto : '.'}`)
        continue
      }
      if (nome === 'xargs' && args.some(a => POSIX.has(a.texto))) {
        genericos.push('xargs rm: os alvos vêm de outro comando')
        continue
      }

      const ehPosix = ehBash && POSIX.has(nome)
      const ehPs = !ehBash && POWERSHELL.has(nome)
      if (ehPosix) alvos.push(...posix(args))
      else if (ehPs || (ehBash && nome === 'remove-item')) alvos.push(...powershell(args, CMD_BARRA.has(nome)))
      else if (EM_SCRIPT.test(resto.map(a => a.texto).join(' '))) genericos.push(resto.map(a => a.texto).join(' ').slice(0, 160))
    }
  }
  visitar(comando, bash, 0)
  if (!alvos.length && !genericos.length) return null
  return { alvos: [...new Set(alvos)], genericos: [...new Set(genericos)] }
}

function posix(args: Token[]): string[] {
  const out: string[] = []
  let soAlvos = false
  for (const a of args) {
    if (!soAlvos && a.texto === '--') soAlvos = true
    else if (!soAlvos && a.texto.startsWith('-') && !a.aspas) continue
    else out.push(a.texto)
  }
  return out
}

function powershell(args: Token[], barra: boolean): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    const t = a.texto
    const baixo = t.toLowerCase()
    if (!a.aspas && (baixo === '-path' || baixo === '-literalpath')) continue
    if (!a.aspas && PS_COM_VALOR.has(baixo)) {
      i++
      continue
    }
    if (!a.aspas && t.startsWith('-')) continue
    if (!a.aspas && barra && /^\/[a-z]$/i.test(t)) continue
    // Lista do PowerShell: a,b,c
    out.push(...(a.aspas ? [t] : t.split(',')).map(s => s.trim()).filter(Boolean))
  }
  return out
}

// Um alvo que não dá para resolver sem rodar o shell: variável, subcomando, til.
export function naoResolvivel(alvo: string): boolean {
  return /[$`%]|^~/.test(alvo)
}

// Caminho do Git Bash (/c/Users) para o do Windows (C:/Users).
export function caminhoReal(alvo: string, bash: boolean): string {
  const m = bash ? alvo.match(/^\/([a-zA-Z])(\/.*)?$/) : null
  const s = m ? `${m[1]!.toUpperCase()}:${m[2] ?? '/'}` : alvo
  return s.replace(/\\/g, '/')
}

export function absoluto(p: string, raiz: string): string {
  const s = p.replace(/\\/g, '/')
  if (/^[A-Za-z]:\//.test(s) || s.startsWith('/')) return normalizar(s)
  return normalizar(`${raiz.replace(/\\/g, '/').replace(/\/$/, '')}/${s}`)
}

function normalizar(p: string): string {
  const drive = p.match(/^[A-Za-z]:/)?.[0] ?? ''
  const partes: string[] = []
  for (const parte of p.slice(drive.length).split('/')) {
    if (!parte || parte === '.') continue
    if (parte === '..') partes.pop()
    else partes.push(parte)
  }
  return `${drive}/${partes.join('/')}`
}

const mesmo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
export function dentro(p: string, raiz: string): boolean {
  const r = raiz.replace(/\/$/, '').toLowerCase()
  const s = p.toLowerCase()
  return s === r || s.startsWith(`${r}/`)
}

export function relativo(p: string, raiz: string): string {
  if (mesmo(p, raiz)) return '.'
  return dentro(p, raiz) ? p.slice(raiz.replace(/\/$/, '').length + 1) : p
}

const CREDENCIAL = /(^|\/)(\.env(\..*)?|.*\.(pem|key|pfx|p12|keystore|jks)|id_(rsa|ed25519|ecdsa)(\.pub)?|credentials?(\..*)?|secrets?(\..*)?|.*\.kdbx)$/i
const CONFIG = /(^|\/)(package(-lock)?\.json|[^/]*\.lock|yarn\.lock|pnpm-lock\.yaml|tsconfig[^/]*\.json|plugin\.json|marketplace\.json|settings(\.local)?\.json|\.gitignore|\.gitattributes|dockerfile|docker-compose[^/]*\.ya?ml|makefile|cargo\.toml|pyproject\.toml|requirements[^/]*\.txt|go\.mod|claude\.md|readme(\.md)?|license(\.md)?)$/i
const CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|sql|vue|svelte|html|css|scss|sh|ps1|lua|dart|blend|psd|ai|fig|sketch)$/i
const GERADO = /(^|\/)(node_modules|dist|build|out|\.next|\.nuxt|\.cache|__pycache__|\.pytest_cache|coverage|target|\.turbo|\.parcel-cache|tmp|temp)(\/|$)|\.(log|tmp|pyc|map)$/i
const SISTEMA = /^([a-z]:\/(windows|program files( \(x86\))?|programdata|users\/?[^/]*\/?)?|\/(usr|etc|bin|sbin|var|lib|boot|system|library|applications)(\/.*)?|\/)$/i

// Os avisos de um item: o que faz dele importante.
export function avisosDe(caminho: string, raiz: string, info: { tamanho: number; mtimeMs: number; tipo: string }, agora: number): string[] {
  const a: string[] = []
  if (!dentro(caminho, raiz)) a.push('fora do projeto')
  if (/(^|\/)\.git(\/|$)/i.test(caminho)) a.push('histórico do git')
  if (/(^|\/)\.(claude|orquestra)(\/|$)/i.test(caminho)) a.push('configuração do Claude')
  if (CREDENCIAL.test(caminho)) a.push('credencial ou chave')
  else if (CONFIG.test(caminho)) a.push('configuração do projeto')
  else if (CODIGO.test(caminho) && !GERADO.test(caminho)) a.push('código ou arte fonte')
  if (info.tipo === 'arquivo' && info.mtimeMs && agora - info.mtimeMs < 24 * 3600 * 1000) a.push('mudou nas últimas 24 h')
  if (info.tamanho > 50 * 1024 * 1024) a.push(`grande (${tamanhoLegivel(info.tamanho)})`)
  return a
}

const GRAVE = ['fora do projeto', 'histórico do git', 'credencial ou chave', 'configuração do Claude']

export function riscoDe(p: Pick<PedidoExclusao, 'itens' | 'avisos' | 'genericos' | 'naoResolvidos' | 'arquivos' | 'parcial'>): RiscoExclusao {
  const todos = [...p.avisos, ...p.itens.flatMap(i => i.avisos)]
  if (p.genericos.length || p.naoResolvidos.length || p.parcial || p.arquivos > 500 || todos.some(a => GRAVE.some(g => a.startsWith(g)) || a.startsWith('crítico'))) return 'alto'
  if (todos.some(a => a !== 'pasta gerada')) return 'medio'
  return 'baixo'
}

export function tamanhoLegivel(b: number): string {
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
  return `${(b / 1024 / 1024 / 1024).toFixed(1).replace('.', ',')} GB`
}

// Um curinga simples (* e ?) no último pedaço do caminho.
export function curingaParaRegex(nome: string): RegExp {
  const esc = nome.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
  return new RegExp(`^${esc}$`, 'i')
}

type Fs = {
  stat: (p: string) => Promise<{ kind: string; size: number; mtimeMs: number; isLink: boolean }>
  list: (p: string) => Promise<{ name: string; kind: string; size: number; mtimeMs: number; isLink: boolean }[]>
}

const tipoDe = (kind: string): ItemExclusao['tipo'] => (kind === 'file' ? 'arquivo' : kind === 'directory' ? 'pasta' : 'outro')

// Levanta tudo o que os alvos vão apagar e analisa cada item.
export async function analisar(
  fs: Fs,
  det: Deteccao,
  opcoes: { raiz: string; bash: boolean; agora: number },
): Promise<Omit<PedidoExclusao, 'id' | 'ferramenta' | 'comando' | 'quem' | 'estado' | 'criado'>> {
  const { raiz, bash, agora } = opcoes
  const itens: ItemExclusao[] = []
  const avisos: string[] = []
  const naoResolvidos: string[] = []
  const naoExistem: string[] = []
  let arquivos = 0
  let pastas = 0
  let bytes = 0
  let varridos = 0
  let parcial = false

  const registrar = (caminho: string, tipo: ItemExclusao['tipo'], tamanho: number, mtimeMs: number) => {
    if (tipo === 'pasta') pastas++
    else {
      arquivos++
      bytes += tamanho
    }
    if (tipo !== 'pasta' && itens.length < MAX_ITENS) itens.push({ caminho: relativo(caminho, raiz), tipo, tamanho, avisos: avisosDe(caminho, raiz, { tamanho, mtimeMs, tipo }, agora) })
  }

  const varrer = async (dir: string, prof: number) => {
    let lista
    try {
      lista = await fs.list(dir)
    } catch {
      avisos.push(`não consegui ler ${relativo(dir, raiz)}`)
      parcial = true
      return
    }
    const ordenada = [...lista].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? 1 : -1))
    for (const e of ordenada) {
      if (++varridos > MAX_VARRIDOS) {
        parcial = true
        return
      }
      const c = `${dir.replace(/\/$/, '')}/${e.name}`
      const tipo = e.isLink ? 'outro' : tipoDe(e.kind)
      registrar(c, tipo, e.size, e.mtimeMs)
      if (tipo === 'pasta') {
        if (prof >= PROFUNDIDADE) parcial = true
        else await varrer(c, prof + 1)
      }
    }
  }

  const alvosAbs: string[] = []
  for (const bruto of det.alvos) {
    if (naoResolvivel(bruto)) {
      naoResolvidos.push(bruto)
      continue
    }
    const abs = absoluto(caminhoReal(bruto, bash), raiz)
    const corte = abs.lastIndexOf('/')
    const nome = abs.slice(corte + 1)
    if (/[*?]/.test(nome) && !/[*?]/.test(abs.slice(0, corte))) {
      const pai = abs.slice(0, corte) || '/'
      const re = curingaParaRegex(nome)
      try {
        const achados = (await fs.list(pai)).filter(e => re.test(e.name))
        if (!achados.length) naoExistem.push(bruto)
        for (const e of achados) alvosAbs.push(`${pai.replace(/\/$/, '')}/${e.name}`)
      } catch {
        naoExistem.push(bruto)
      }
      continue
    }
    if (/[*?[]/.test(abs)) {
      naoResolvidos.push(bruto)
      continue
    }
    alvosAbs.push(abs)
  }

  for (const abs of alvosAbs) {
    if (SISTEMA.test(abs) || mesmo(abs, raiz) || dentro(raiz, abs)) avisos.push(`crítico: ${abs} é a pasta do projeto, uma pasta acima dela ou do sistema`)
    let st
    try {
      st = await fs.stat(abs)
    } catch {
      naoExistem.push(relativo(abs, raiz))
      continue
    }
    const tipo = st.isLink ? 'outro' : tipoDe(st.kind)
    registrar(abs, tipo, st.size, st.mtimeMs)
    if (tipo === 'pasta') {
      if (GERADO.test(`${abs}/`)) avisos.push(`${relativo(abs, raiz)}: pasta gerada (pode ser refeita)`)
      if (/(^|\/)\.git$/i.test(abs)) avisos.push('crítico: apaga o histórico do git inteiro')
      await varrer(abs, 1)
    }
  }

  if (naoExistem.length) avisos.push(`não existe: ${naoExistem.join(', ')}`)
  if (parcial) avisos.push(`levantamento parcial: parei em ${MAX_VARRIDOS} itens`)

  const base = { itens, avisos, genericos: det.genericos, naoResolvidos, arquivos, pastas, bytes, parcial, alvos: det.alvos }
  return { ...base, risco: riscoDe(base) }
}

// Resumo de uma linha para o modelo ou para o toast.
export function resumoPedido(p: Pick<PedidoExclusao, 'arquivos' | 'pastas' | 'bytes' | 'genericos' | 'naoResolvidos'>): string {
  const partes: string[] = []
  if (p.arquivos) partes.push(`${p.arquivos} ${p.arquivos === 1 ? 'arquivo' : 'arquivos'}`)
  if (p.pastas) partes.push(`${p.pastas} ${p.pastas === 1 ? 'pasta' : 'pastas'}`)
  const lista = partes.join(' e ')
  const tam = p.bytes ? ` (cerca de ${tamanhoLegivel(p.bytes)})` : ''
  if (lista) return `${lista}${tam}`
  if (p.genericos.length || p.naoResolvidos.length) return 'itens que não dá para listar antes'
  return 'nada (os alvos não existem)'
}
