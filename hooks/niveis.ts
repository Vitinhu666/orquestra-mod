import type { Esforco } from '../types'

// Os oito níveis: edite aqui para mudar quem atende cada um.
export const NIVEIS: Record<number, { nome: string; modelo: string; rotulo: string; esforco: Esforco }> = {
  1: { nome: 'Trivial', modelo: 'claude-haiku-5-5', rotulo: 'Haiku', esforco: 'low' },
  2: { nome: 'Simples', modelo: 'claude-haiku-5-5', rotulo: 'Haiku', esforco: 'medium' },
  3: { nome: 'Simples+', modelo: 'claude-haiku-5-5', rotulo: 'Haiku', esforco: 'high' },
  4: { nome: 'Normal leve', modelo: 'claude-sonnet-5-5', rotulo: 'Sonnet', esforco: 'low' },
  5: { nome: 'Normal', modelo: 'claude-sonnet-5-5', rotulo: 'Sonnet', esforco: 'medium' },
  6: { nome: 'Difícil', modelo: 'claude-sonnet-5-5', rotulo: 'Sonnet', esforco: 'high' },
  7: { nome: 'Difícil+', modelo: 'claude-sonnet-5-5', rotulo: 'Sonnet', esforco: 'xhigh' },
  8: { nome: 'Muito difícil', modelo: 'claude-opus-5-5', rotulo: 'Opus', esforco: 'medium' },
  9: { nome: 'Crítico', modelo: 'claude-opus-5-5', rotulo: 'Opus', esforco: 'high' },
}
export const NIVEL_PADRAO = 5

// Modelos que dá para fixar à mão (/orquestra fixar <modelo> <esforço>), inclusive em xhigh e max.
export const MODELOS_FIXAVEIS: Record<string, { modelo: string; rotulo: string }> = {
  haiku: { modelo: 'claude-haiku-5-5', rotulo: 'Haiku' },
  sonnet: { modelo: 'claude-sonnet-5-5', rotulo: 'Sonnet' },
  opus: { modelo: 'claude-opus-5-5', rotulo: 'Opus' },
}
export const ESFORCOS: Esforco[] = ['low', 'medium', 'high', 'xhigh', 'max']

// O modelo principal planeja: no modo por etapas ele trabalha pelo menos em Sonnet high (o Opus só pela triagem).
export const PISO_ETAPAS = 6
