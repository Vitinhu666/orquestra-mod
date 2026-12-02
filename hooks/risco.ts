// Piso de risco: assuntos em que um erro custa caro nunca descem abaixo do Sonnet em high.
// É regra de código, não de modelo: o classificador não consegue baixar esse piso.
export const PISO_RISCO = 6

const REGRAS: [string, RegExp][] = [
  ['credenciais', /(senha|password|credencia|api[ _-]?key|\bsecrets?\b|token de acesso|chave (privada|secreta))/i],
  ['autenticação', /(autentica[çc][ãa]o|authenticat|\bjwt\b|oauth|\bsso\b|autoriza[çc][ãa]o|permiss[õo]es|privil[ée]gio)/i],
  ['pagamento', /(pagamento|payment|cobran[çc]a|estorno|refund|\bstripe\b|\bpix\b|boleto|cart[ãa]o de cr[ée]dito|fatura[çc][ãa]o|billing)/i],
  ['migração', /(migra[çc][ãa]o|migrar\s+(o\s+)?(banco|dados|schema)|migration|alter\s+table|\bschema\b.*(banco|database))/i],
  ['apagar dados', /(apag(ar|a)\s+(tudo|o banco|os dados|a produ[çc][ãa]o)|drop\s+(table|database)|truncate\s+table|rm\s+-rf|force[- ]push|reset\s+--hard|delete\s+from)/i],
  ['concorrência', /(race condition|condi[çc][ãa]o de corrida|deadlock|concorr[êe]ncia|thread[- ]?safe)/i],
  ['criptografia', /(criptograf|encrypt|cifr(a|ar)\b|hash de senha)/i],
  ['dados sensíveis', /(\blgpd\b|\bgdpr\b|dados pessoais|\bpii\b|dados sens[íi]veis)/i],
]

// O assunto de risco que o pedido toca, ou null.
export function pisoRisco(texto: string): string | null {
  for (const [nome, regra] of REGRAS) if (regra.test(texto)) return nome
  return null
}
