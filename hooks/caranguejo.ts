// Os caranguejos do painel: pixel art em SVG, uma fantasia por nível de esforço.
// Adaptado do mod savvy-progress (JohnnyVizz/claude-kit, licença MIT): o "Clawd" do DockCrab.

export const CORES_NIVEL: Record<string, string> = {
  heavy: '#D85A30',
  careful: '#BA7517',
  medium: '#378ADD',
  light: '#1D9E75',
  other: '#888780',
}
export const corDe = (nivel: string): string => CORES_NIVEL[nivel] ?? '#888780'

const CLAY = '#D97757'
const INK = '#1F1E1D'
export const CRAB_BOX = 30
export const CRAB_SCALE = 1.1

// `cls` põe o pixel num grupo: `bd` (padrão) é o corpo e a fantasia, `la`/`lb` os pares de pernas,
// qualquer outro é um adereço com movimento próprio.
type Fill = (x: number, y: number, w: number, h: number, c: string, cls?: string) => void

const stamp = (f: Fill, x: number, y: number, rows: string[], map: Record<string, string>, cls?: string): void =>
  rows.forEach((row, dy) => [...row].forEach((ch, dx) => map[ch] && f(x + dx, y + dy, 1, 1, map[ch] ?? '', cls)))

// `armCls` faz uma garra levantada acompanhar o adereço que ela segura.
const crabBody = (f: Fill, armFront = 0, armCls?: string): void => {
  f(7, 10, 16, 12, CLAY)
  f(3, 14, 4, 4, CLAY)
  f(23, 14 + armFront, 4, 4, CLAY, armCls)
  f(9, 12, 2, 2, INK)
  f(19, 12, 2, 2, INK)
  f(7, 22, 2, 4, CLAY, 'la')
  f(17, 22, 2, 4, CLAY, 'la')
  f(11, 22, 2, 4, CLAY, 'lb')
  f(21, 22, 2, 4, CLAY, 'lb')
}

// CSS puro, rodado pelo compositor: sem redesenho. Cada fantasia anda e ainda move o seu adereço.
export const CRAB_CSS = `<style>
.run .la{animation:st .5s steps(1) infinite}.run .lb{animation:st .5s steps(1) infinite -.25s}
.run .bd{animation:bob .5s steps(1) infinite -.125s}
.run g{transform-box:fill-box}
@keyframes st{50%{transform:translateY(-1px)}}@keyframes bob{50%{transform:translateY(1px)}}
@keyframes blink{50%{opacity:.15}}
.c-heavy.run .it{animation:scan 1s steps(1) infinite}
.c-heavy.run .gl{animation:blink 1s steps(1) infinite -.5s}
@keyframes scan{25%{transform:translate(-1px,1px)}50%{transform:translate(-2px,2px)}75%{transform:translate(-1px,1px)}}
.c-careful.run .it{transform-origin:100% 100%;animation:twist .5s ease-in-out infinite}
@keyframes twist{50%{transform:rotate(-35deg)}}
.c-medium.run .pan{transform-origin:0 50%;animation:tilt 1s ease-in-out infinite}
.c-medium.run .egg{animation:flip 1s ease-in-out infinite}
@keyframes tilt{20%,40%{transform:rotate(-12deg)}}@keyframes flip{30%{transform:translateY(-5px) scaleY(-1)}60%{transform:translateY(0)}}
.c-light.run .la{animation-duration:.25s}.c-light.run .lb{animation-duration:.25s;animation-delay:-.125s}
.c-light.run .flag{transform-origin:0 50%;animation:wave .25s steps(1) infinite}
@keyframes wave{50%{transform:skewY(-12deg) scaleX(.85)}}
.c-explore.run .it{transform-origin:50% 100%;animation:fence .5s ease-in-out infinite}
.c-copy.run .it{transform-origin:100% 100%;animation:twist .5s ease-in-out infinite}
.c-photoshop.run .it{transform-origin:50% 100%;animation:fence .5s ease-in-out infinite}
.c-geral.run .it{animation:bob .5s steps(1) infinite}
.c-plano.run .it{transform-origin:50% 50%;animation:tilt 1s ease-in-out infinite}
@keyframes fence{50%{transform:rotate(25deg)}}
@media (prefers-reduced-motion: reduce){.run,.run g{animation:none!important}}
</style>`

const FANTASIAS: Record<string, (f: Fill, t: string) => void> = {
  // Heavy: detetive de chapéu; a lupa varre e brilha.
  heavy: (f, t) => {
    crabBody(f, -4, 'it')
    stamp(f, 6, 3, ['......bbbbbb......', '....bbcbbcbbbb....', '...bbbbbbbbbbbb...', '..bcbbcbbcbbcbbb..', '.bbbbbbbbbbbbbbbb.', 'dddddddddddddddddd'], { b: '#7A4A26', c: '#A0703F', d: '#5A3519' })
    f(6, 9, 18, 1, t)
    stamp(f, 23, 1, ['.kkk.', 'k...k', 'k...k', 'k...k', '.kkk.'], { k: '#3A3A3C' }, 'it')
    f(24, 2, 3, 3, 'rgba(169,214,245,.7)', 'it'); f(25, 6, 1, 4, '#7A4A26', 'it'); f(24, 2, 1, 1, '#fff', 'gl')
  },
  // Careful: engenheiro de capacete; a chave gira um parafuso.
  careful: (f, t) => {
    crabBody(f)
    stamp(f, 6, 4, ['.....yyyyyyyy.....', '...yyyyyhhyyyyy...', '..yyyyyyhhyyyyyy..', '..yyyyyyhhyyyyyy..', '.yyyyyyyhhyyyyyyy.', 'dddddddddddddddddd'], { y: '#F5C542', h: '#FBE08A', d: '#C99A1E' })
    f(13, 5, 4, 2, t)
    stamp(f, 0, 10, ['.s.s', 'sss.', '.s..', '.s..'], { s: '#8E929A' }, 'it')
  },
  // Medium: cozinheiro; vira o omelete na frigideira.
  medium: (f, t) => {
    crabBody(f, -4, 'pan')
    stamp(f, 6, 0, ['........lll.......', '.......lllll......', '.wwwwgwwwwwwgwwwww', 'wwwwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwwwww', 'wwwwwgwwwwwggwwwww', '.wwwwgwwwwwggwwwww', '.dddbbbbbbbbbbbbb.', '.dddbbbbbbbbbbbbb.', '.dddbbbbbbbbbbbbb.'], { w: '#F4F3EE', l: '#F7F6F2', g: '#D2D1C8', b: t, d: '#B45F43' })
    f(22, 8, 7, 2, '#4A4A48', 'pan'); f(26, 10, 1, 1, '#4A4A48', 'pan'); f(24, 7, 3, 1, '#F5B731', 'egg')
  },
  // Light: piloto de capacete; corre em dobro e a bandeira quadriculada balança.
  light: (f, t) => {
    crabBody(f, -4)
    stamp(f, 6, 5, ['....rrrrrrrrrr....', '..rrrrrrwwrrrrrr..', '.rrrrrrrwwrrrrrrr.', '.rrrrrrrwwrrrrrrr.', '.rrrrrrrwwrrrrrrr.', '.kkkkkkkkkkkkkkkkr'], { r: t, w: '#F8F6F1', k: INK })
    f(25, 1, 1, 9, '#8E929A')
    stamp(f, 26, 1, ['wkwk', 'kwkw', 'wkwk'], { w: '#F8F6F1', k: INK }, 'flag')
  },
  // Explore: pirata explorando o código; a espada esgrima.
  explore: f => {
    crabBody(f)
    stamp(f, 5, 3, ['.kk..............kk.', '.kkk....kkkk....kkk.', '..kkkkkkkwwkkkkkkk..', '..kkkkkkkkkkkkkkkk..', '.gggggggggggggggggg.'], { k: '#55514C', w: '#F8F6F1', g: '#F5C542' })
    f(7, 11, 11, 1, INK); f(18, 11, 4, 3, INK)
    f(27, 6, 1, 9, '#C9CCD2', 'it'); f(26, 15, 3, 1, '#7A4A26', 'it')
  },
  // Copywriter: boina roxa e lápis na garra; o lápis escreve.
  copy: f => {
    crabBody(f, 0, 'it')
    stamp(f, 6, 6, ['.pppppppppppppp.', 'pppppppppppppppp', 'dddddddddddddddd'], { p: '#8E6BBF', d: '#5E4380' })
    f(14, 4, 2, 2, '#5E4380')
    f(26, 5, 2, 10, '#F5C542', 'it'); f(26, 4, 2, 1, '#E24B4A', 'it'); f(26, 15, 2, 2, '#D9A38A', 'it')
  },
  // Photoshop: faixa azul, pincel e paleta de cores; o pincel pinta.
  photoshop: f => {
    crabBody(f)
    f(6, 9, 18, 1, '#31A8FF')
    f(24, 12, 5, 5, '#E8D3B0', 'it')
    f(25, 13, 1, 1, '#E24B4A', 'it'); f(27, 13, 1, 1, '#31A8FF', 'it'); f(26, 15, 1, 1, '#1D9E75', 'it'); f(25, 16, 1, 1, '#F5C542', 'it')
    f(22, 2, 1, 9, '#8E6B3F', 'it'); f(21, 1, 3, 2, '#31A8FF', 'it')
  },
  // Geral: boné verde e mochila; faz de tudo, então leva a mochila.
  geral: f => {
    crabBody(f)
    f(7, 6, 16, 4, '#4F6B3A'); f(4, 9, 8, 1, '#3A4F2A')
    f(25, 12, 4, 8, '#8A6A3F', 'it'); f(26, 10, 2, 2, '#8A6A3F', 'it'); f(26, 16, 2, 2, '#6B4F2A', 'it')
  },
  // Plano: óculos e prancheta na garra; a prancheta traz a lista.
  plano: f => {
    crabBody(f, 0, 'it')
    f(7, 11, 5, 1, INK); f(7, 14, 5, 1, INK); f(7, 11, 1, 4, INK); f(11, 11, 1, 4, INK)
    f(17, 11, 5, 1, INK); f(17, 14, 5, 1, INK); f(17, 11, 1, 4, INK); f(21, 11, 1, 4, INK); f(12, 12, 5, 1, INK)
    f(25, 8, 6, 10, '#C9A16B', 'it'); f(26, 9, 4, 8, '#F8F6F1', 'it'); f(27, 7, 2, 2, '#55514C', 'it')
    f(27, 11, 2, 1, '#1D9E75', 'it'); f(27, 13, 2, 1, '#8E929A', 'it'); f(27, 15, 2, 1, '#8E929A', 'it')
  },
  other: f => crabBody(f),
}

// Tipos de subagente com fantasia própria; os demais seguem o nível de esforço.
export const FANTASIA_DO_TIPO: Record<string, string> = {
  Explore: 'explore',
  copywriter: 'copy',
  'photoshop-design': 'photoshop',
  'general-purpose': 'geral',
  Plan: 'plano',
}

// O caranguejo em (x, y). Corpo e aderecos ficam dentro de `bd` para o adereço seguir o balanço;
// as pernas andam por conta própria. `dim` apaga (tarefa ainda não começada); `walking` anima.
export function crab(x: number, y: number, fantasia: string, dim = false, walking = false, scale = CRAB_SCALE): string {
  const groups = new Map<string, string[]>([['bd', []]])
  const f: Fill = (cx, cy, w, h, c, cls = 'bd') => {
    if (!groups.has(cls)) groups.set(cls, [])
    groups.get(cls)?.push(`<rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="${c}"/>`)
  }
  const nome = fantasia in FANTASIAS ? fantasia : 'other'
  FANTASIAS[nome]!(f, corDe(nome))
  const grupo = (cls: string) => `<g class="${cls}">${(groups.get(cls) ?? []).join('')}</g>`
  const aderecos = [...groups.keys()].filter(k => k !== 'bd' && k !== 'la' && k !== 'lb')
  const corpo = `<g class="bd">${(groups.get('bd') ?? []).join('')}${aderecos.map(grupo).join('')}</g>`
  return `<g transform="translate(${x},${y}) scale(${scale})" opacity="${dim ? 0.45 : 1}" shape-rendering="crispEdges"><g class="c-${nome}${walking ? ' run' : ''}">${corpo}${grupo('la')}${grupo('lb')}</g></g>`
}

// A fantasia pelo esforço (light < medium < careful < heavy); sem esforço, pelo modelo.
export function nivelDe(modelo: string, esforco?: string): string {
  if (esforco === 'low') return 'light'
  if (esforco === 'medium') return 'medium'
  if (esforco === 'high') return 'careful'
  if (esforco === 'xhigh' || esforco === 'max') return 'heavy'
  const m = modelo.toLowerCase()
  if (m.includes('opus')) return 'careful'
  if (m.includes('sonnet')) return 'medium'
  return 'light'
}
