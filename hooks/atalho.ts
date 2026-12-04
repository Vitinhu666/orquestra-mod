import type { Esforco } from '../types'

export type Atalho = { modelo: 'haiku' | 'sonnet' | 'opus'; esforco: Esforco; resto: string }

const ESFORCO: Record<string, Esforco> = {
  baixo: 'low', low: 'low',
  medio: 'medium', médio: 'medium', medium: 'medium',
  alto: 'high', high: 'high',
  extra: 'xhigh', xhigh: 'xhigh',
  max: 'max',
}

// "@etapas cria a landing page": força o modo por etapas (análise, plano, execução) neste pedido.
// Pode vir antes de um atalho de modelo: "@etapas @opus alto ...". Precisa de texto depois.
export function lerEtapas(texto: string): string | null {
  const m = /^\s*@etapas(?=\s|$)\s*([\s\S]*)$/i.exec(texto)
  return m && m[1]!.trim() ? m[1]!.trim() : null
}

// "@opus max refatora tudo", "@sonnet alto muda a cor": escolhe modelo e esforço só para este pedido.
// Sem esforço, vale high. O atalho precisa de texto depois dele.
export function lerAtalho(texto: string): Atalho | null {
  const m = /^\s*@(haiku|sonnet|opus)(?:\s+(baixo|low|medio|médio|medium|alto|high|extra|xhigh|max))?(?=\s|$)\s*([\s\S]*)$/i.exec(texto)
  if (!m || !m[3]!.trim()) return null
  return { modelo: m[1]!.toLowerCase() as Atalho['modelo'], esforco: ESFORCO[(m[2] ?? 'high').toLowerCase()]!, resto: m[3]!.trim() }
}
