import type { Gasto } from '../types'

// US$ por milhão de tokens (tabela da API). Cache-escrita é estimado: entrada x1,25.
const PRECOS = {
  haiku: { ent: 0.1, sai: 0.5, cl: 0.01 },
  sonnet: { ent: 2, sai: 10, cl: 0.2 },
  opus: { ent: 4, sai: 20, cl: 0.2 },
} as const

export type Familia = keyof typeof PRECOS
const FAMILIAS: Familia[] = ['haiku', 'sonnet', 'opus']
const ROTULO: Record<Familia, string> = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' }

export const GASTO_VAZIO: Gasto = {
  haiku: { chamadas: 0, tokens: 0, usd: 0 },
  sonnet: { chamadas: 0, tokens: 0, usd: 0 },
  opus: { chamadas: 0, tokens: 0, usd: 0 },
}

type Uso = {
  model: string
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

function familia(modelo: string): Familia | null {
  const m = modelo.toLowerCase()
  return FAMILIAS.find(f => m.includes(f)) ?? null
}

// Soma uma chamada ao gasto da conversa; modelo desconhecido não entra.
// Quanto custa este uso se rodasse na família `f` (tabela da API).
export function custoDe(uso: Uso, f: Familia): number {
  const p = PRECOS[f]
  return (
    (uso.input_tokens * p.ent + uso.output_tokens * p.sai + uso.cache_read_input_tokens * p.cl + uso.cache_creation_input_tokens * p.ent * 1.25) /
    1_000_000
  )
}

export function familiaDe(modelo: string): Familia | null {
  return familia(modelo)
}

export function somar(gasto: Gasto, uso: Uso): Gasto {
  const f = familia(uso.model)
  if (!f) return gasto
  const usd = custoDe(uso, f)
  const tokens = uso.input_tokens + uso.output_tokens + uso.cache_read_input_tokens + uso.cache_creation_input_tokens
  const a = gasto[f]
  return { ...gasto, [f]: { chamadas: a.chamadas + 1, tokens: a.tokens + tokens, usd: a.usd + usd } }
}

export const milhares = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} mi` : n >= 1000 ? `${(n / 1000).toFixed(1)} mil` : String(n)).replace('.', ',')
export const dinheiro = (v: number) => (v > 0 && v < 0.01 ? '< US$ 0,01' : `US$ ${v.toFixed(2)}`.replace('.', ','))

// Uma linha por modelo: barra com a fatia das chamadas, e o que cada um gastou.
export function grafico(gasto: Gasto, titulo = 'esta conversa'): string {
  const total = FAMILIAS.reduce((s, f) => s + gasto[f].chamadas, 0)
  if (total === 0) return 'Uso por modelo: nenhuma chamada ainda.'

  const linhas = FAMILIAS.filter(f => gasto[f].chamadas > 0).map(f => {
    const g = gasto[f]
    const fatia = g.chamadas / total
    const cheio = Math.max(1, Math.round(fatia * 12))
    const barra = '█'.repeat(cheio) + '░'.repeat(12 - cheio)
    return `  ${ROTULO[f].padEnd(7)} ${barra} ${String(Math.round(fatia * 100)).padStart(3)}%  ${g.chamadas} ${g.chamadas === 1 ? 'chamada' : 'chamadas'} · ${milhares(g.tokens)} tokens · ${dinheiro(g.usd)}`
  })
  const tokens = FAMILIAS.reduce((s, f) => s + gasto[f].tokens, 0)
  const usd = FAMILIAS.reduce((s, f) => s + gasto[f].usd, 0)
  return [`Uso por modelo (${titulo}):`, ...linhas, `  Total: ${total} chamadas · ${milhares(tokens)} tokens · ${dinheiro(usd)} (estimado pela tabela da API)`].join('\n')
}
