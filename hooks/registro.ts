import type { EngineInterface } from 'claude-code'

import type { Gasto } from '../types'
import { GASTO_VAZIO, custoDe, dinheiro, familiaDe, grafico, somar } from './gasto'

type Ctx = EngineInterface

// Uma conversa no registro: guardado entre sessões, uma chave por conversa.
export type Conversa = {
  inicio: string
  fim: string
  gasto: Gasto
  triagem: { chamadas: number; usd: number }
  usdOpus: number
}

type Uso = {
  model?: string
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

const PREFIXO = 'c:'
const MAX_CONVERSAS = 300
const DIA = 86_400_000

function nova(iso: string): Conversa {
  return { inicio: iso, fim: iso, gasto: GASTO_VAZIO, triagem: { chamadas: 0, usd: 0 }, usdOpus: 0 }
}

// Soma uma resposta (ou uma chamada da triagem) ao registro desta conversa.
export async function registrar($: Ctx, uso: Uso, triagem: boolean): Promise<void> {
  const iso = new Date(await $.clock.now()).toISOString()
  const chave = `${PREFIXO}${await $.session.id()}`
  const guardada = (await $.store.get(chave)) as Conversa | undefined
  const c: Conversa = guardada ?? nova(iso)

  if (triagem) {
    c.triagem = { chamadas: c.triagem.chamadas + 1, usd: c.triagem.usd + custoDe(uso as Required<Uso>, familiaDe(uso.model ?? '') ?? 'sonnet') }
  } else {
    const f = familiaDe(uso.model ?? '')
    if (!f) return
    c.gasto = somar(c.gasto, uso as Required<Uso>)
    c.usdOpus += custoDe(uso as Required<Uso>, 'opus')
  }
  c.fim = iso
  await $.store.set(chave, c)

  // Registro novo: guarda só as conversas mais recentes, para o arquivo não crescer sem fim.
  if (!guardada) {
    const chaves = (await $.store.keys()).filter(k => k.startsWith(PREFIXO))
    for (const velha of chaves.slice(0, Math.max(0, chaves.length - MAX_CONVERSAS))) await $.store.delete(velha)
  }
}

export async function lerRegistro($: Ctx): Promise<Conversa[]> {
  const chaves = (await $.store.keys()).filter(k => k.startsWith(PREFIXO))
  const conversas: Conversa[] = []
  for (const k of chaves) {
    const c = (await $.store.get(k)) as Conversa | undefined
    if (c) conversas.push(c)
  }
  return conversas
}

function somarConversas(conversas: Conversa[]) {
  let gasto = GASTO_VAZIO
  let triagem = 0
  let chamadasTriagem = 0
  let usdOpus = 0
  for (const c of conversas) {
    for (const f of ['haiku', 'sonnet', 'opus'] as const) {
      const a = gasto[f]
      const b = c.gasto[f]
      gasto = { ...gasto, [f]: { chamadas: a.chamadas + b.chamadas, tokens: a.tokens + b.tokens, usd: a.usd + b.usd } }
    }
    triagem += c.triagem.usd
    chamadasTriagem += c.triagem.chamadas
    usdOpus += c.usdOpus
  }
  const modelos = gasto.haiku.usd + gasto.sonnet.usd + gasto.opus.usd
  return { gasto, triagem, chamadasTriagem, usdOpus, real: modelos + triagem }
}

function linhaEconomia(conversas: Conversa[], titulo: string): string {
  if (conversas.length === 0) return `${titulo}: nenhuma conversa registrada.`
  const s = somarConversas(conversas)
  const economia = s.usdOpus - s.real
  const pct = s.usdOpus > 0 ? Math.round((economia / s.usdOpus) * 100) : 0
  return `${titulo}: ${conversas.length} ${conversas.length === 1 ? 'conversa' : 'conversas'} · custo real ${dinheiro(s.real)} · se tudo fosse Opus ${dinheiro(s.usdOpus)} · economia ${dinheiro(economia)} (${pct}%)`
}

// Relatório de todas as conversas e dos últimos 7 dias.
export function relatorio(conversas: Conversa[], agora: number): string {
  if (conversas.length === 0) return 'Ainda não há conversas registradas.'
  const todas = somarConversas(conversas)
  const desde = new Date(agora - 7 * DIA).toISOString()
  const recentes = conversas.filter(c => c.fim >= desde)
  const primeira = conversas.map(c => c.inicio).sort()[0]!.slice(0, 10)

  return [
    `Relatório de uso (desde ${primeira}, ${conversas.length} ${conversas.length === 1 ? 'conversa' : 'conversas'})`,
    '',
    grafico(todas.gasto, 'todas as conversas'),
    `  Triagem (classificador): ${todas.chamadasTriagem} chamadas · ${dinheiro(todas.triagem)}`,
    '',
    linhaEconomia(conversas, 'Total'),
    linhaEconomia(recentes, 'Últimos 7 dias'),
    '',
    'A economia compara o custo real com rodar os mesmos tokens no Opus, pela tabela de preços da API. É uma estimativa: não mede o efeito das respostas curtas, da memória, do mapa nem da compressão de saída, e o preço real da sua assinatura pode ser diferente.',
  ].join('\n')
}
