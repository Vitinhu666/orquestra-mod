import type { Contexto } from '../types'

// Sinais de que a resposta anterior não resolveu: o usuário volta reclamando ou pedindo de novo.
const DIFICULDADE =
  /(n[ãa]o\s+(funcion|deu\s+certo|resolv|foi|ficou|adiantou|era\s+isso)|ainda\s+(n[ãa]o|est[áa]|d[áa]|tem)\s|continua\s+(com\s+)?(o\s+)?(erro|bug|problema|quebrad|errad|igual)|mesmo\s+(erro|problema|bug)|de\s+novo|outra\s+vez|tenta\s+(de\s+novo|outra)|est[áa]\s+errad|(ficou|est[áa])\s+(quebrad|pior)|piorou|quebrou|falhou|n[ãa]o\s+entendeu|n[ãa]o\s+era\s+isso|errou)/i

export function pedeAjuda(texto: string): boolean {
  return DIFICULDADE.test(texto)
}

// Soma o ajuste (sensibilidade e reforço) à nota, sem sair da escala 1–8.
export function ajustarNivel(nivel: number, extra: number): number {
  return Math.max(1, Math.min(8, nivel + extra))
}

// O que o classificador deve saber do turno anterior: curto, para não custar nem distrair.
export function descreverContexto(c: Contexto | null): string {
  if (!c) return ''
  const partes: string[] = []
  if (c.resposta) partes.push(`Resposta anterior (trecho): "${c.resposta.replace(/\s+/g, ' ').slice(0, 300)}"`)
  if (c.erros > 0) partes.push(`Erros de ferramenta no turno anterior: ${c.erros}`)
  if (c.editados > 0) partes.push(`Arquivos editados no turno anterior: ${c.editados}`)
  return partes.length ? `${partes.join('\n')}\n\n` : ''
}

// Limiar de erros de ferramenta num turno que já conta como dificuldade.
export const ERROS_DIFICULDADE = 3
// Quantos prompts o reforço dura depois do sinal.
export const TURNOS_REFORCO = 3
