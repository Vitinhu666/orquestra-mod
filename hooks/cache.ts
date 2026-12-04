import { custoDe, familiaDe } from './gasto'

// O cache do prompt dura poucos minutos sem uso; depois dele, o próximo envio paga a conversa inteira de novo.
export const MIN_CACHE_PADRAO = 5
// Abaixo disto o cache frio nem vale um aviso.
export const LIMITE_CACHE_FRIO = 50_000

// Quanto falta para o cache esfriar, em ms; null se ainda não houve resposta.
export function restante(fim: number | null, agora: number, minutos: number): number | null {
  if (fim === null) return null
  return Math.max(0, fim + minutos * 60_000 - agora)
}

export function formatarTempo(ms: number | null): string {
  if (ms === null) return '—'
  if (ms <= 0) return 'frio'
  const s = Math.ceil(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.ceil(s / 60)}min`
}

// Custo estimado de reescrever `tokens` no cache do modelo (tabela da API).
export function custoRecache(tokens: number, modelo: string): number {
  const f = familiaDe(modelo) ?? 'sonnet'
  return custoDe({ model: modelo, input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: tokens }, f)
}

// A faixa de aviso de um limite de uso: 0 (sem aviso), 80 ou 95.
export function faixaDeLimite(percent: number): 0 | 80 | 95 {
  return percent >= 95 ? 95 : percent >= 80 ? 80 : 0
}

// Quando o limite reinicia, em hora local: "14:30", ou "05/12 14:30" quando falta mais de um dia. '' sem data válida.
export function horaDoReset(iso: string | undefined, agora: number): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const dois = (n: number) => String(n).padStart(2, '0')
  const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`
  return d.getTime() - agora > 20 * 3600_000 ? `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${hora}` : hora
}
