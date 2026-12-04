import type { TextosDosDetalhes } from '../pt/detalhes';

const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const detalhes = {
  desconhecido: 'unknown',

  acesso: {
    primeiroAcesso: 'owner created on first access',
    travou: (senhas, minutos) => `${senhas} wrong passwords in a row: account locked for ${minutos} min`,
    senhaErrada: (n, de) => `wrong password (${n} of ${de})`,
    faltaDuasEtapas: 'right password; two-step verification pending',
    metodo: { app: 'authenticator app', recuperacao: 'recovery code' },
    senhaMais: (metodo, confiavel) => `password + ${metodo}${confiavel ? '; browser trusted for 30 days' : ''}`,
    codigoRecusado: (metodo) => `right password, ${metodo} refused`,
    appConfirmado: 'authenticator app confirmed with the first code',
    codigosAnteriores: 'the 10 previous codes no longer work',
    chaveDeAcesso: 'passkey',
    aceitouConvite: (papel) => `accepted the invite as ${papel}`,
  },

  conta: {
    conectada: (provedor, login) => `Provider ${provedor}${login ? ' · account sign-in' : ''}`,
    loginPelaConta: 'account sign-in',
    semCredencial: 'no credential',
    posicao: (n, de) => `now in position ${n} of ${de}`,
    reset: {
      resetado: 'limit reset',
      'ja-aceito': 'the previous request had already been accepted',
      'nada-a-resetar': 'Codex did not use the reset: nothing to reset',
      'sem-reset': 'the account has no reset available',
      recusado: 'Codex refused the request',
      incerto: 'no answer: unknown whether the reset was spent',
    },
    saiuDe: (chaves, pools, combos) => `left ${qtd(chaves, 'key', 'keys')}, ${qtd(pools, 'pool', 'pools')}, ${qtd(combos, 'combo or virtual model', 'combos or virtual models')}`,
    respondeu: (ms, modelo, semVozes) => `responded in ${ms} ms (${modelo})${semVozes ? ` · without the voice list: ${semVozes}` : ''}`,
    falhou: (status, mensagem) => `${status} · ${mensagem}`,
    amostras: (voz, n) => `${voz}, ${qtd(n, 'sample', 'samples')}`,
  },

  provedor: {
    prefixo: (prefixo) => `prefix ${prefixo}/`,
    compativel: (formato, endereco) => `${formato} at ${endereco}`,
  },

  chave: {
    alcance: (contas) => `${qtd(contas, 'account', 'accounts')} in reach`,
    valeMais: (chave, horas) => `${chave} valid for ${horas} h more`,
    encerrada: (chave) => `${chave} ended right away`,
  },

  combo: {
    estagios: (n) => qtd(n, 'stage', 'stages'),
    renomeado: (era, citacoes) => `was ${era}; ${qtd(citacoes, 'reference updated', 'references updated')}`,
    copia: (de) => `copy of ${de}, starts turned off`,
    saiuDeChaves: (n) => `left ${qtd(n, 'key', 'keys')}`,
  },

  pool: {
    criado: (nome, contas) => `${nome}: ${qtd(contas, 'account', 'accounts')}`,
  },

  modelo: {
    completou: (modelos) => `${qtd(modelos.length, 'model', 'models')}: ${modelos.join(', ')}`,
    respondeu: (ms, conta) => `responded in ${ms} ms through account ${conta}`,
    falhou: (status, conta, mensagem) => `${status} through account ${conta} · ${mensagem}`,
    renomeado: (era, chaves, regras) => `renamed from ${era}; ${qtd(chaves, 'key', 'keys')} and ${qtd(regras, 'rule', 'rules')} updated`,
  },

  regra: {
    acima: (a, b) => `${a} above ${b}`,
    abaixo: (a, b) => `${a} below ${b}`,
  },

  importacao: {
    conta: (tipo) => `from 9router (${tipo})`,
    resumo: (contas, combos) => `${qtd(contas, 'account', 'accounts')}, ${qtd(combos, 'combo', 'combos')}`,
  },
} satisfies TextosDosDetalhes;
