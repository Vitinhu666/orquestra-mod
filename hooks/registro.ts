import type { EngineInterface } from 'claude-code'

import type { Gasto } from '../types'
import { GASTO_VAZIO, custoDe, dinheiro, familiaDe, grafico, milhares, somar } from './gasto'

type Ctx = EngineInterface

// Uma conversa no registro: guardado entre sessões (e entre projetos), uma chave por conversa.
// Só entra o que acontece com a orquestra ligada.
export type Conversa = {
  inicio: string
  fim: string
  gasto: Gasto
  triagem: { chamadas: number; usd: number }
  usdOpus: number
  // A partir da 0.21: de onde veio, o que foi pedido e o que a orquestra poupou.
  projeto?: string
  titulo?: string
  prompts?: number
  niveis?: Record<string, number>
  // Quantos pedidos de cada nível precisaram de ajuda (o usuário voltou dizendo que não funcionou, ou os erros se repetiram).
  ajudas?: Record<string, number>
  tokens?: { entrada: number; saida: number; cacheLido: number; cacheEscrito: number }
  // Tokens que a saída enxuta do terminal tirou do que o modelo leria (estimativa: 4 caracteres por token).
  poupadoSaida?: number
}

type Uso = {
  model?: string
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

const PREFIXO = 'c:'
export const MAX_CONVERSAS = 1000
const DIA = 86_400_000
const TOKENS_VAZIO = { entrada: 0, saida: 0, cacheLido: 0, cacheEscrito: 0 }

function nova(iso: string): Conversa {
  return { inicio: iso, fim: iso, gasto: GASTO_VAZIO, triagem: { chamadas: 0, usd: 0 }, usdOpus: 0 }
}

// Uma anotação por vez: agentes em paralelo, Bash e triagem anotam ao mesmo tempo, e ler-mudar-gravar
// sem fila perdia a soma de quem gravasse por último.
let fila: Promise<unknown> = Promise.resolve()
function anotar($: Ctx, mudar: (c: Conversa) => void): Promise<void> {
  const vez = fila.then(() => anotarAgora($, mudar))
  fila = vez.catch(() => undefined)
  return vez
}

// Lê, muda e grava a conversa atual; uma conversa nova apaga as mais velhas acima do limite.
async function anotarAgora($: Ctx, mudar: (c: Conversa) => void): Promise<void> {
  const iso = new Date(await $.clock.now()).toISOString()
  const chave = `${PREFIXO}${await $.session.id()}`
  const guardada = (await $.store.get(chave)) as Conversa | undefined
  const c: Conversa = guardada ? { ...guardada } : nova(iso)
  mudar(c)
  c.fim = iso
  await $.store.set(chave, c)
  if (!guardada) {
    const chaves = (await $.store.keys()).filter(k => k.startsWith(PREFIXO))
    for (const velha of chaves.slice(0, Math.max(0, chaves.length - MAX_CONVERSAS))) await $.store.delete(velha)
  }
}

// Soma uma resposta (ou uma chamada da triagem) ao registro desta conversa.
export async function registrar($: Ctx, uso: Uso, triagem: boolean): Promise<void> {
  const f = familiaDe(uso.model ?? '')
  if (!triagem && !f) return
  await anotar($, c => {
    if (triagem) {
      c.triagem = { chamadas: c.triagem.chamadas + 1, usd: c.triagem.usd + custoDe(uso as Required<Uso>, f ?? 'sonnet') }
      return
    }
    c.gasto = somar(c.gasto, uso as Required<Uso>)
    c.usdOpus += custoDe(uso as Required<Uso>, 'opus')
    const t = c.tokens ?? TOKENS_VAZIO
    c.tokens = {
      entrada: t.entrada + uso.input_tokens,
      saida: t.saida + uso.output_tokens,
      cacheLido: t.cacheLido + uso.cache_read_input_tokens,
      cacheEscrito: t.cacheEscrito + uso.cache_creation_input_tokens,
    }
  })
}

// Um pedido do usuário: o projeto, o título da conversa (o primeiro pedido) e o nível que a triagem deu.
export async function anotarPrompt($: Ctx, texto: string, nivel?: number): Promise<void> {
  const cwd = String(await $.session.cwd().catch(() => ''))
  const projeto = cwd.replace(/\\/g, '/').replace(/\/$/, '').split('/').pop() || cwd
  await anotar($, c => {
    c.projeto ??= projeto
    c.titulo ??= texto.replace(/\s+/g, ' ').trim().slice(0, 80)
    c.prompts = (c.prompts ?? 0) + 1
    if (nivel) c.niveis = { ...(c.niveis ?? {}), [nivel]: (c.niveis?.[nivel] ?? 0) + 1 }
  })
}

// O pedido anterior (que a triagem pôs neste nível) não resolveu: conta contra o nível dele.
export async function anotarAjuda($: Ctx, nivel: number): Promise<void> {
  await anotar($, c => {
    c.ajudas = { ...(c.ajudas ?? {}), [nivel]: (c.ajudas?.[nivel] ?? 0) + 1 }
  })
}

// Por nível: quantos pedidos a triagem mandou para ele e quantos precisaram de ajuda depois.
export function acertoPorNivel(conversas: Conversa[]): { nivel: number; pedidos: number; ajudas: number }[] {
  const pedidos: Record<string, number> = {}
  const ajudas: Record<string, number> = {}
  for (const c of conversas) {
    for (const [n, q] of Object.entries(c.niveis ?? {})) pedidos[n] = (pedidos[n] ?? 0) + q
    for (const [n, q] of Object.entries(c.ajudas ?? {})) ajudas[n] = (ajudas[n] ?? 0) + q
  }
  return Object.keys(pedidos)
    .map(Number)
    .sort((a, b) => a - b)
    .map(nivel => ({ nivel, pedidos: pedidos[nivel]!, ajudas: Math.min(pedidos[nivel]!, ajudas[nivel] ?? 0) }))
}

// A saída enxuta tirou `caracteres` do que o modelo leria.
export async function anotarSaida($: Ctx, caracteres: number): Promise<void> {
  if (caracteres <= 0) return
  await anotar($, c => {
    c.poupadoSaida = (c.poupadoSaida ?? 0) + Math.round(caracteres / 4)
  })
}

export async function lerRegistro($: Ctx): Promise<Conversa[]> {
  const chaves = (await $.store.keys()).filter(k => k.startsWith(PREFIXO))
  const lidas = await Promise.all(chaves.map(k => $.store.get(k) as Promise<Conversa | undefined>))
  const conversas = lidas.filter((c): c is Conversa => !!c)
  return conversas.sort((a, b) => a.inicio.localeCompare(b.inicio))
}

function somarConversas(conversas: Conversa[]) {
  let gasto = GASTO_VAZIO
  let triagem = 0
  let chamadasTriagem = 0
  let usdOpus = 0
  let prompts = 0
  let poupadoSaida = 0
  const tokens = { ...TOKENS_VAZIO }
  for (const c of conversas) {
    for (const f of ['haiku', 'sonnet', 'opus'] as const) {
      const a = gasto[f]
      const b = c.gasto[f]
      gasto = { ...gasto, [f]: { chamadas: a.chamadas + b.chamadas, tokens: a.tokens + b.tokens, usd: a.usd + b.usd } }
    }
    triagem += c.triagem.usd
    chamadasTriagem += c.triagem.chamadas
    usdOpus += c.usdOpus
    prompts += c.prompts ?? 0
    poupadoSaida += c.poupadoSaida ?? 0
    if (c.tokens) for (const k of Object.keys(tokens) as (keyof typeof tokens)[]) tokens[k] += c.tokens[k]
  }
  const modelos = gasto.haiku.usd + gasto.sonnet.usd + gasto.opus.usd
  return { gasto, triagem, chamadasTriagem, usdOpus, real: modelos + triagem, prompts, poupadoSaida, tokens }
}

export function economiaDe(c: Conversa): number {
  const real = c.gasto.haiku.usd + c.gasto.sonnet.usd + c.gasto.opus.usd + c.triagem.usd
  return c.usdOpus - real
}

function linhaEconomia(conversas: Conversa[], titulo: string): string {
  if (conversas.length === 0) return `${titulo}: nenhuma conversa registrada.`
  const s = somarConversas(conversas)
  const economia = s.usdOpus - s.real
  const pct = s.usdOpus > 0 ? Math.round((economia / s.usdOpus) * 100) : 0
  return `${titulo}: ${conversas.length} ${conversas.length === 1 ? 'conversa' : 'conversas'} · custo real ${dinheiro(s.real)} · se tudo fosse Opus ${dinheiro(s.usdOpus)} · economia ${dinheiro(economia)} (${pct}%)`
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

// Quanto a triagem acertou: por nível, quantos pedidos precisaram de ajuda depois (muita ajuda = nível baixo demais).
function linhasAcerto(conversas: Conversa[]): string[] {
  const niveis = acertoPorNivel(conversas)
  if (!niveis.length) return []
  return [
    'Acerto da triagem (pedidos que precisaram de ajuda depois, por nível):',
    ...niveis.map(n => `  nível ${n.nivel}: ${n.pedidos} ${n.pedidos === 1 ? 'pedido' : 'pedidos'}, ${n.ajudas} com ajuda (${pct(n.ajudas, n.pedidos)}%)`),
  ]
}

// Relatório de todas as conversas e dos últimos 7 dias, com as conversas mais recentes.
export function relatorio(conversas: Conversa[], agora: number): string {
  if (conversas.length === 0) return 'Ainda não há conversas registradas. O registro começa na próxima resposta com a orquestra ligada.'
  const todas = somarConversas(conversas)
  const desde = new Date(agora - 7 * DIA).toISOString()
  const recentes = conversas.filter(c => c.fim >= desde)
  const primeira = conversas[0]!.inicio.slice(0, 10)
  const t = todas.tokens
  const entradaTotal = t.entrada + t.cacheLido + t.cacheEscrito

  const ultimas = conversas
    .slice(-15)
    .reverse()
    .map(c => {
      const data = c.inicio.slice(0, 16).replace('T', ' ')
      const onde = c.projeto ? `[${c.projeto}] ` : ''
      const titulo = c.titulo ? `"${c.titulo.slice(0, 50)}"` : '(sem título)'
      return `  ${data}  ${onde}${titulo} · ${c.prompts ?? 0} pedidos · economia ${dinheiro(economiaDe(c))}`
    })

  return [
    `Relatório da orquestra (desde ${primeira}, ${conversas.length} ${conversas.length === 1 ? 'conversa' : 'conversas'}, ${todas.prompts} pedidos)`,
    '',
    linhaEconomia(conversas, 'Total'),
    linhaEconomia(recentes, 'Últimos 7 dias'),
    '',
    'Tokens:',
    `  Entrada ${milhares(entradaTotal)} (do cache: ${milhares(t.cacheLido)}, ${pct(t.cacheLido, entradaTotal)}% reaproveitado) · saída ${milhares(t.saida)}`,
    `  Poupados pela saída enxuta do terminal: ~${milhares(todas.poupadoSaida)}`,
    '',
    grafico(todas.gasto, 'todas as conversas'),
    `  Triagem (classificador): ${todas.chamadasTriagem} chamadas · ${dinheiro(todas.triagem)}`,
    '',
    ...linhasAcerto(conversas),
    '',
    'Conversas mais recentes:',
    ...ultimas,
    '',
    '/orquestra relatorio csv grava todas as conversas em .orquestra/relatorio.csv.',
    'A economia em dinheiro compara o custo real com rodar os mesmos tokens no Opus, pela tabela de preços da API. Os tokens poupados pela saída enxuta são estimados (4 caracteres por token). As respostas curtas, a memória e o mapa também poupam, mas não dá para medir quanto.',
  ].join('\n')
}

const celula = (v: string | number) => {
  const s = String(v)
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Uma linha por conversa, para abrir no Excel ou no Sheets.
export function csv(conversas: Conversa[]): string {
  const cab = [
    'inicio', 'fim', 'projeto', 'titulo', 'pedidos', 'niveis', 'tokens_entrada', 'tokens_cache_lido', 'tokens_cache_escrito', 'tokens_saida',
    'ajudas', 'poupado_saida_tokens', 'custo_haiku_usd', 'custo_sonnet_usd', 'custo_opus_usd', 'custo_triagem_usd', 'custo_real_usd', 'se_tudo_opus_usd', 'economia_usd',
  ]
  const linhas = conversas.map(c => {
    const t = c.tokens ?? TOKENS_VAZIO
    const real = c.gasto.haiku.usd + c.gasto.sonnet.usd + c.gasto.opus.usd + c.triagem.usd
    const niveis = Object.entries(c.niveis ?? {}).map(([n, q]) => `${n}:${q}`).join(' ')
    return [
      c.inicio, c.fim, c.projeto ?? '', c.titulo ?? '', c.prompts ?? 0, niveis, t.entrada, t.cacheLido, t.cacheEscrito, t.saida,
      Object.entries(c.ajudas ?? {}).map(([n, q]) => `${n}:${q}`).join(' '), c.poupadoSaida ?? 0, c.gasto.haiku.usd.toFixed(4), c.gasto.sonnet.usd.toFixed(4), c.gasto.opus.usd.toFixed(4), c.triagem.usd.toFixed(4),
      real.toFixed(4), c.usdOpus.toFixed(4), (c.usdOpus - real).toFixed(4),
    ].map(celula).join(',')
  })
  return [cab.join(','), ...linhas].join('\n') + '\n'
}
