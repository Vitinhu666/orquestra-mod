// Os desenhos do painel e da barra de progresso (app desktop): cada linha é um SVG só.
// Adaptado do mod savvy-progress (JohnnyVizz/claude-kit, licença MIT).
import type { Agente, Fluxo } from '../types'
import { CORES_NIVEL, CRAB_CSS, FANTASIA_DO_TIPO, corDe, crab, nivelDe } from './caranguejo'
import { dinheiro, milhares } from './gasto'
import { type Linha, fracaoFluxo, duracao, rotuloFluxo } from './painel-dados'

export const ROTULO_NIVEL: Record<string, string> = {
  light: 'Haiku · medium',
  medium: 'Sonnet · medium',
  careful: 'Opus · medium',
  heavy: 'Opus · high',
}

const ACCENT = '#8f8cf4'
const DONE = '#5fbf8f'
const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif"
export const H_BANDA = 22
const BAR_H = 16
const CRAB_W = 26
const CELL = 3
export const ALT_AGENTE = 66
export const ALT_PLANEJADA = 46
export const ALT_LINHA = 24
const GRID_STEP = 16
const GRID_TILE = 4096

const xml = (s: string): string => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

// Largura aproximada do texto de interface, em em: serve para dimensionar o espaço do título.
const WIDE =
  /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꥠ-꥿가-힣豈-﫿︰-﹏！-｠￠-￦\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u
const charEm = (ch: string): number => (WIDE.test(ch) ? 1 : /[\s.,:;'|!il1()[\]]/.test(ch) ? 0.3 : /[A-ZÀ-Ý@%mwM]/.test(ch) ? 0.72 : 0.56)
export const textWidth = (s: string, size: number): number => [...s].reduce((w, ch) => w + charEm(ch) * size, 0)

export function fitText(s: string, size: number, maxW: number): string {
  if (textWidth(s, size) <= maxW) return s
  let out = ''
  for (const ch of s) {
    if (textWidth(`${out}${ch}…`, size) > maxW) break
    out += ch
  }
  return `${out}…`
}

// "claude-opus-5-5" vira "Opus 5.5".
export function nomeModelo(id: string): string {
  const m = /(opus|sonnet|haiku)-(\d+)(?:-(\d{1,2})(?!\d))?/i.exec(id)
  const [, familia = '', maior = '', menor] = m ?? []
  if (!familia) return id.replace(/^claude-/, '').replace(/\[.*\]$/, '') || '—'
  return `${familia.charAt(0).toUpperCase()}${familia.slice(1).toLowerCase()} ${maior}${menor ? `.${menor}` : ''}`
}

// Ruído determinístico: o pontilhado da barra não cintila entre redesenhos.
const noise = (x: number, y: number): number => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return s - Math.floor(s)
}

// ---------------------------------------------------------------------------
// A barra acima do prompt: título, barra pontilhada com o rótulo, porcentagem e um caranguejo.

export function bandaSvg(f: Fluxo, W: number, trabalhando: boolean): string {
  const titulo = fitText(f.titulo, 13, Math.max(60, W * 0.4))
  const barX = Math.round(16 + textWidth(titulo, 13) + 12)
  const barW = Math.max(60, W - barX - 46 - CRAB_W)
  const cor = f.fim ? DONE : ACCENT
  const y0 = (H_BANDA - BAR_H) / 2
  const frac = fracaoFluxo(f)
  const fillW = Math.round(barW * frac)
  const pontos: string[] = []
  const cols = Math.floor(fillW / CELL)
  const rows = Math.floor(BAR_H / CELL)
  for (let c = 0; c < cols; c++) {
    const densidade = 0.35 + 0.6 * Math.pow(c / Math.max(1, cols), 1.2)
    for (let r = 0; r < rows; r++) {
      if (noise(c, r) < densidade) pontos.push(`<rect class="t${Math.floor(noise(r, c) * 4)}" x="${c * CELL + 1}" y="${r * CELL + 1}" width="2" height="2"/>`)
    }
  }
  const marcas: string[] = []
  for (let i = 1; i < f.total; i++) {
    const x = Math.round((barW * i) / f.total)
    if (x > fillW + 4) marcas.push(`<rect x="${x}" y="${BAR_H / 2 - 4}" width="1.5" height="8" rx="0.75"/>`)
  }
  const texto = rotuloFluxo(f)
  const pilulaW = Math.round(18 + texto.length * 6.6)
  const pilulaX = Math.max(0, Math.min(barW - pilulaW, fillW - pilulaW))
  const pct = `${Math.round(frac * 100)}%`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H_BANDA}" viewBox="0 0 ${W} ${H_BANDA}">
<style>
.t{fill:#1f1f1f}.m{fill:#8a8a8a}.k{fill:#e4e4e2}.tk{fill:#b4b4b0}
@media (prefers-color-scheme: dark){.t{fill:#ececec}.m{fill:#9a9a9a}.k{fill:#2c2c2c}.tk{fill:#5a5a5a}}
.t0,.t1,.t2,.t3{animation:tw ${f.fim ? 3.2 : 2.2}s ease-in-out infinite}
.t1{animation-duration:${f.fim ? 3.8 : 2.8}s;animation-delay:-.7s}.t2{animation-duration:${f.fim ? 4.4 : 1.9}s;animation-delay:-1.3s}.t3{animation-duration:${f.fim ? 3.5 : 3.3}s;animation-delay:-.4s}
@keyframes tw{0%,100%{opacity:1}50%{opacity:${f.fim ? 0.8 : 0.3}}}
@media (prefers-reduced-motion: reduce){.t0,.t1,.t2,.t3{animation:none}}
</style>
<defs><clipPath id="c"><rect x="0" y="0" width="${barW}" height="${BAR_H}" rx="${BAR_H / 2}"/></clipPath></defs>
<circle cx="5" cy="${H_BANDA / 2}" r="4" fill="${cor}"/>
<text class="t" x="16" y="${H_BANDA / 2 + 4.5}" font-family="${FONT}" font-size="13" font-weight="500">${xml(titulo)}</text>
<g transform="translate(${barX},${y0})">
<rect class="k" width="${barW}" height="${BAR_H}" rx="${BAR_H / 2}"/>
<g clip-path="url(#c)"><g fill="${cor}">${pontos.join('')}</g><g class="tk">${marcas.join('')}</g></g>
<rect x="${pilulaX}" width="${pilulaW}" height="${BAR_H}" rx="${BAR_H / 2}" fill="${cor}"/>
<text x="${pilulaX + pilulaW / 2}" y="${BAR_H / 2 + 4}" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="600" fill="#ffffff">${xml(texto)}</text>
</g>
<text class="m" x="${W - CRAB_W - 6}" y="${H_BANDA / 2 + 4.5}" text-anchor="end" font-family="${FONT}" font-size="12.5" font-variant-numeric="tabular-nums">${pct}</text>
${CRAB_CSS}${crab(W - CRAB_W + 1, 0, 'other', false, trabalhando, 0.8)}
</svg>`
}

// ---------------------------------------------------------------------------
// O painel: fundo pontilhado, cabeçalho, uma linha por agente e uma por tarefa planejada.

export const gridTiles = (H: number): number[] => Array.from({ length: Math.ceil(H / GRID_TILE) }, (_, i) => Math.min(GRID_TILE, H - i * GRID_TILE))

export const gridSvg = (W: number, H: number): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>.d{fill:#d9d8d4}@media (prefers-color-scheme: dark){.d{fill:#3a3a38}}</style>
<defs><pattern id="g" width="${GRID_STEP}" height="${GRID_STEP}" patternUnits="userSpaceOnUse"><circle class="d" cx="${GRID_STEP / 2}" cy="${GRID_STEP / 2}" r="1"/></pattern></defs>
<rect width="${W}" height="${H}" fill="url(#g)"/>
</svg>`

const PANE_CSS = `<style>
.t{fill:#1f1f1f}.s{fill:#6b6b68}.m{fill:#9a9a96}.k{fill:#ecebe8}.ln{stroke:#e4e4e1}.tile{fill:#f4f3f0}
@media (prefers-color-scheme: dark){.t{fill:#ececec}.s{fill:#a8a8a4}.m{fill:#7d7d79}.k{fill:#2c2c2b}.ln{stroke:#333331}.tile{fill:#262625}}
.live{animation:p 1.6s ease-in-out infinite}@keyframes p{50%{opacity:.3}}
@media (prefers-reduced-motion: reduce){.live{animation:none}}
</style>`

const moldura = (W: number, H: number, corpo: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${PANE_CSS}${CRAB_CSS}${corpo}</svg>`

export const alturaCabecalho = (titulo: string): number => (titulo ? 72 : 44)

export function cabecalhoSvg(W: number, titulo: string, custo: number, tokens: number, tempoMs: number): string {
  const gap = 6
  const tw = (W - gap * 2) / 3
  const top = titulo ? 28 : 0
  const bloco = (i: number, k: string, v: string) =>
    `<rect class="tile" x="${i * (tw + gap)}" y="${top}" width="${tw}" height="40" rx="8"/>
<text class="s" x="${i * (tw + gap) + 9}" y="${top + 16}" font-family="${FONT}" font-size="11">${k}</text>
<text class="t" x="${i * (tw + gap) + 9}" y="${top + 33}" font-family="${FONT}" font-size="15" font-weight="600" font-variant-numeric="tabular-nums">${v}</text>`
  return moldura(
    W,
    alturaCabecalho(titulo),
    `${titulo ? `<text class="t" x="0" y="15" font-family="${FONT}" font-size="14" font-weight="600">${xml(fitText(titulo, 14, W))}</text>` : ''}
${bloco(0, 'Custo', `≈${dinheiro(custo)}`)}${bloco(1, 'Tokens', milhares(tokens))}${bloco(2, 'Tempo', duracao(tempoMs))}`,
  )
}

export function marcaEstado(x: number, y: number, estado: string, cor: string): string {
  if (estado === 'rodando') return `<circle class="live" cx="${x}" cy="${y}" r="3.5" fill="${cor}"/>`
  if (estado === 'ok') return `<path d="M${x - 5} ${y}l3.5 3.5 6.5-7" fill="none" stroke="#3B9C5F" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
  if (estado === 'erro') return `<path d="M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8" stroke="#D0453F" stroke-width="1.8" stroke-linecap="round"/>`
  return `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#9a9a96" stroke-width="1.4"/><path d="M${x} ${y - 2.5}v2.8l1.8 1.2" fill="none" stroke="#9a9a96" stroke-width="1.4" stroke-linecap="round"/>`
}

// A fantasia de um agente: Explore é o pirata; o resto vai pelo nível de esforço.
export const fantasiaDe = (a: Agente): string => FANTASIA_DO_TIPO[a.tipo ?? ''] ?? (a.nivel ?? nivelDe(a.modelo, a.esforco))

export const nivelDoAgente = (a: Agente): string => a.nivel ?? nivelDe(a.modelo, a.esforco)

export const ctxPct = (a: Agente): number => (a.ctxMax ? Math.min(100, Math.round(((a.ctx ?? 0) / a.ctxMax) * 100)) : 0)

// O progresso do agente: os passos que ele reporta; o agente que terminou está cheio; sem passos, nada (a barra cai no contexto).
export function progressoAgente(a: Agente): number | null {
  if (a.status === 'ok') return 1
  if (a.passosTotal) return Math.min(1, (a.passosFeitos ?? 0) / a.passosTotal)
  return null
}

export function agenteSvg(W: number, a: Agente, agora: number, ctxForcado?: number): string {
  const nivel = nivelDoAgente(a)
  const cor = corDe(nivel)
  const ctx = ctxForcado ?? ctxPct(a)
  const textoW = W - 42 - 22
  const nomeW = textoW - 70
  const meta = [a.modelo ? `${nomeModelo(a.modelo)}${a.esforco ? ` · ${a.esforco}` : ''}` : '']
  if (a.status === 'erro') meta.push('erro')
  const progresso = progressoAgente(a)
  const fim = a.fim ?? agora
  const stats = `ctx ${ctx}% · ${milhares(a.ctx ?? 0)}  ≈${dinheiro(a.usd)}`
  // O tempo de uso do agente: corre enquanto ele trabalha e para no valor final quando termina.
  const tempo = `⏱ ${duracao(fim - a.inicio)}`
  const corTempo = a.status === 'rodando' ? cor : a.status === 'erro' ? '#D0453F' : '#3B9C5F'
  const passos = a.passosTotal ? `${a.passosFeitos ?? 0}/${a.passosTotal}${a.passosNota ? ` · ${a.passosNota}` : ''}` : a.status === 'rodando' && a.acao ? a.acao : ''
  const passosW = Math.max(0, textoW - textWidth(stats, 11) - 12)
  const cheio = Math.round(textoW * (progresso ?? ctx / 100))
  return moldura(
    W,
    ALT_AGENTE,
    `${crab(0, 14, fantasiaDe(a), false, a.status === 'rodando')}
<text class="t" x="42" y="18" font-family="${FONT}" font-size="13" font-weight="600">${xml(fitText(a.nome || a.tipo || 'Agente', 13, nomeW))}</text>
<text x="42" y="34" font-family="${FONT}" font-size="11"><tspan fill="${cor}">${xml(nivel)}</tspan><tspan class="s">  ${xml(meta.filter(Boolean).join('  ·  '))}</tspan></text>
${passos && passosW > 30 ? `<text class="t" x="42" y="49" font-family="${FONT}" font-size="11" font-variant-numeric="tabular-nums">${xml(fitText(passos, 11, passosW))}</text>` : ''}
<text class="s" x="${42 + textoW}" y="49" text-anchor="end" font-family="${FONT}" font-size="11" font-variant-numeric="tabular-nums">${xml(stats)}</text>
<rect class="k" x="42" y="55" width="${textoW}" height="4" rx="2"/><rect${progresso === null ? ' class="m"' : ''} x="42" y="55" width="${cheio}" height="4" rx="2"${progresso === null ? '' : ` fill="${cor}"`}/>
<text x="${W - 24}" y="19" text-anchor="end" fill="${corTempo}" font-family="${FONT}" font-size="12" font-weight="600" font-variant-numeric="tabular-nums">${xml(tempo)}</text>
${marcaEstado(W - 8, 16, a.status, cor)}
<line class="ln" x1="0" y1="65.5" x2="${W}" y2="65.5"/>`,
  )
}

export function planejadaSvg(W: number, l: Linha): string {
  const nivel = l.nivel in CORES_NIVEL ? l.nivel : 'other'
  const cor = corDe(nivel)
  const textoW = W - 42 - 22
  const meta = [ROTULO_NIVEL[nivel] ?? '']
  if (l.depois.length) meta.push(`depois de ${l.depois.join(', ')}`)
  const estado = l.estado === 'feita' ? 'ok' : l.estado === 'andamento' ? 'rodando' : 'planejada'
  return moldura(
    W,
    ALT_PLANEJADA,
    `${crab(0, 6, nivel, l.estado === 'pendente', l.estado === 'andamento')}
<text class="${l.estado === 'feita' ? 'm' : 's'}" x="42" y="18" font-family="${FONT}" font-size="13" font-weight="600">${xml(fitText(`${l.n}. ${l.titulo}`, 13, textoW))}</text>
<text x="42" y="34" font-family="${FONT}" font-size="11"><tspan fill="${cor}">${xml(nivel === 'other' ? '' : nivel)}</tspan><tspan class="m">  ${xml(meta.filter(Boolean).join('  ·  '))}</tspan></text>
${marcaEstado(W - 8, 16, estado, cor)}
<line class="ln" x1="0" y1="45.5" x2="${W}" y2="45.5"/>`,
  )
}

// O painel recolhido: uma fileira de caranguejos e o total.
export function compactoSvg(W: number, agentes: Agente[], linhas: Linha[], custo: number, tokens: number, tempoMs: number): string {
  const icones = [
    ...agentes.map(a => ({ k: fantasiaDe(a), c: corDe(nivelDoAgente(a)), rodando: a.status === 'rodando', dim: false })),
    ...linhas.map(l => ({ k: l.nivel in CORES_NIVEL ? l.nivel : 'other', c: corDe(l.nivel), rodando: false, dim: l.estado === 'pendente' })),
  ]
  const cabem = Math.max(1, Math.floor((W - 150) / 36))
  const mostrados = icones.slice(0, cabem)
  const mais = icones.length - mostrados.length
  const corpo = mostrados
    .map((ic, i) => crab(i * 36, 0, ic.k, ic.dim, ic.rodando) + (ic.rodando ? `<circle class="live" cx="${i * 36 + 32}" cy="4" r="3" fill="${ic.c}"/>` : ''))
    .join('')
  const x = mostrados.length * 36 + (mais ? 4 : 0)
  return moldura(
    W,
    32,
    `${corpo}${mais ? `<text class="s" x="${x}" y="21" font-family="${FONT}" font-size="12">+${mais}</text>` : ''}
<text class="s" x="${W}" y="21" text-anchor="end" font-family="${FONT}" font-size="12" font-variant-numeric="tabular-nums">≈${dinheiro(custo)} · ${milhares(tokens)} · ${duracao(tempoMs)}</text>`,
  )
}


// ---------------------------------------------------------------------------
// A barra de status acima do prompt: anéis de contexto e de limites de uso, e à direita modelo, cache e economia.

export type DadosStatus = {
  modelo: string
  contexto: number | null
  limites: { tipo: string; percent: number }[]
  cache: string
  // Cache do prompt: quanto falta para esfriar (ms), a janela em minutos e quanto da entrada da sessão veio do cache (%).
  cacheMs?: number | null
  cacheMin?: number
  cacheLido?: number | null
  economia: string
  nivel: string
  trabalhando: boolean
}

const corAnel = (pct: number): string => (pct >= 85 ? '#E24B4A' : pct >= 60 ? '#E8A21A' : '#8f8cf4')
// O anel do cache é o contrário: cheio é bom (quente), vazio é frio.
const corCache = (pct: number): string => (pct <= 0 ? '#8a8f98' : pct < 25 ? '#E8A21A' : '#5fbf8f')

export function statusSvg(W: number, d: DadosStatus): string {
  const R = 11
  const C = 2 * Math.PI * R
  type Anel = { pct: number; cor: string; valor: string; rot: string }
  const itens: Anel[] = [
    ...(d.contexto != null ? [{ pct: d.contexto, rot: 'contexto' }] : []),
    ...d.limites.map(l => ({ pct: l.percent, rot: rotuloLimite(l.tipo) })),
  ].map(it => {
    const pct = Math.max(0, Math.min(100, Math.round(it.pct)))
    return { pct, cor: corAnel(pct), valor: `${pct}%`, rot: it.rot }
  })
  if (d.cache) {
    const janela = Math.max(1, d.cacheMin ?? 5) * 60_000
    const pct = d.cacheMs == null ? 0 : Math.max(0, Math.min(100, Math.round((d.cacheMs / janela) * 100)))
    const lido = d.cacheLido != null ? ` · ${d.cacheLido}% reaproveitado` : ''
    itens.push({ pct, cor: corCache(d.cacheMs == null ? 0 : pct), valor: d.cache, rot: `cache${lido}` })
  }
  let x = 6
  let corpo = ''
  for (const it of itens) {
    corpo += `<g transform="translate(${x},4)"><circle class="k" cx="${R + 2}" cy="${R + 2}" r="${R}" fill="none" stroke-width="3"/>
<circle cx="${R + 2}" cy="${R + 2}" r="${R}" fill="none" stroke="${it.cor}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${((C * it.pct) / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${R + 2} ${R + 2})"/></g>
<text x="${x + 2 * R + 10}" y="21" font-family="${FONT}" font-size="13"><tspan class="t" font-weight="600">${xml(it.valor)}</tspan><tspan fill="#7C8FD8"> ${xml(it.rot)}</tspan></text>`
    x += 2 * R + 10 + Math.round(textWidth(`${it.valor} ${it.rot}`, 13)) + 18
  }
  // Modelo e economia logo depois dos anéis, para não sumirem na borda direita.
  const resto = [d.modelo, d.economia ? `economia ${d.economia}` : ''].filter(Boolean)
  const texto = resto.map((s, i) => `<tspan${i === 0 ? ' class="t" font-weight="600"' : ' class="s"'}>${i ? '  ·  ' : ''}${xml(s)}</tspan>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="32" viewBox="0 0 ${W} 32">${PANE_CSS}${corpo}
<text x="${x + 4}" y="21" font-family="${FONT}" font-size="12.5">${texto}</text></svg>`
}

// Os nomes dos limites de uso como o app os informa, em português.
const LIMITES: Record<string, string> = { five_hour: '5 horas', seven_day: 'semanal', seven_day_opus: 'semanal (Opus)', seven_day_sonnet: 'semanal (Sonnet)' }
export const rotuloLimite = (tipo: string): string => LIMITES[tipo] ?? tipo.replace(/_/g, ' ')
