// Como uma ação do registro de auditoria se lê no painel (fonte única: tabela da aba Auditoria e o CSV). O código da
// ação (`conta.pausada`) fica no banco; ação nova sem rótulo aparece pelo código, nunca some.
const ROTULOS: Record<string, string> = {
  'instancia.criada': 'Criou a instância',
  'login.ok': 'Entrou no painel',
  'login.senha-ok': 'Acertou a senha (faltava o 2º fator)',
  'login.falhou': 'Errou a senha',
  'login.travado': 'Conta travada por tentativas',
  'login.2fa-falhou': 'Errou o código do 2º fator',
  'login.saiu': 'Saiu do painel',
  '2fa.ligado': 'Ligou a verificação em duas etapas',
  '2fa.desligado': 'Desligou a verificação em duas etapas',
  '2fa.codigos-novos': 'Gerou códigos de recuperação novos',
  'passkey.cadastrada': 'Cadastrou uma chave de acesso',
  'passkey.removida': 'Removeu uma chave de acesso',
  'equipe.convidou': 'Convidou para a equipe',
  'equipe.convite-revogado': 'Revogou um convite',
  'equipe.entrou': 'Entrou na equipe pelo convite',
  'equipe.papel': 'Mudou o papel de alguém',
  'equipe.removeu': 'Tirou alguém da equipe',
  'provedor.criado': 'Criou um provedor compatível',
  'provedor.conectado': 'Conectou um provedor',
  'provedor.ajustado': 'Ajustou um provedor',
  'provedor.modelo-acrescentado': 'Acrescentou um modelo a um provedor',
  'provedor.modelo-removido': 'Removeu um modelo de um provedor',
  'provedor.modelo-restaurado': 'Desfez a remoção de um modelo',
  'catalogo.completado': 'Completou o catálogo de modelos',
  'conta.conectada': 'Conectou uma conta',
  'conta.importada': 'Importou uma conta',
  'conta.editada': 'Editou uma conta',
  'conta.credencial-trocada': 'Trocou a credencial de uma conta',
  'conta.pausada': 'Pausou uma conta',
  'conta.retomada': 'Retomou uma conta pausada',
  'conta.liberada': 'Tirou uma conta da espera ou do erro',
  'conta.prioridade': 'Mudou a prioridade de uma conta',
  'conta.testada': 'Testou uma conta',
  'conta.removida': 'Removeu uma conta',
  'conta.voz-clonada': 'Clonou uma voz no ElevenLabs',
  'conta.voz-criada': 'Criou uma voz por descrição no ElevenLabs',
  'conta.voz-excluida': 'Apagou uma voz no ElevenLabs',
  'chave.criada': 'Criou uma chave de API',
  'chave.editada': 'Editou uma chave de API',
  'chave.rotacionada': 'Trocou o valor de uma chave de API',
  'chave.revogada': 'Revogou uma chave de API',
  'combo.criado': 'Criou um combo',
  'combo.duplicado': 'Duplicou um combo',
  'combo.editado': 'Editou um combo',
  'combo.renomeado': 'Renomeou um combo',
  'combo.ligado': 'Ligou um combo',
  'combo.desligado': 'Desligou um combo',
  'combo.excluido': 'Excluiu um combo',
  'pool.criado': 'Criou um pool',
  'pool.editado': 'Editou um pool',
  'pool.excluido': 'Excluiu um pool',
  'modelo.editado': 'Editou um modelo do catálogo',
  'modelo.testado': 'Testou um modelo por uma conta',
  'modelo-virtual.criado': 'Criou um modelo virtual',
  'modelo-virtual.editado': 'Editou um modelo virtual',
  'modelo-virtual.excluido': 'Excluiu um modelo virtual',
  'regra.criada': 'Criou uma regra',
  'regra.editada': 'Editou uma regra',
  'regra.movida': 'Mudou a ordem das regras',
  'regra.ligada': 'Ligou uma regra',
  'regra.desligada': 'Desligou uma regra',
  'regra.excluida': 'Excluiu uma regra',
  'configuracoes.gerais': 'Mudou as configurações gerais',
  'configuracoes.padroes': 'Mudou os padrões de roteamento',
  'importacao.9router': 'Importou do 9router',
};

export function rotuloDaAcao(acao: string): string {
  return ROTULOS[acao] ?? acao;
}

/** Os assuntos do filtro, pelo prefixo da ação. */
export const ASSUNTOS_DA_AUDITORIA = {
  contas: { rotulo: 'Contas e provedores', prefixos: ['conta.', 'provedor.', 'catalogo.'] },
  chaves: { rotulo: 'Chaves de API', prefixos: ['chave.'] },
  roteamento: { rotulo: 'Combos, pools, modelos e regras', prefixos: ['combo.', 'pool.', 'modelo.', 'modelo-virtual.', 'regra.'] },
  acesso: { rotulo: 'Entrada no painel', prefixos: ['login.', '2fa.', 'passkey.'] },
  equipe: { rotulo: 'Equipe', prefixos: ['equipe.'] },
  sistema: { rotulo: 'Configurações e importação', prefixos: ['configuracoes.', 'importacao.', 'instancia.'] },
} as const;
export type AssuntoDaAuditoria = keyof typeof ASSUNTOS_DA_AUDITORIA;

/** O que mudou entre o antes e o depois de uma ação: só as chaves de primeiro nível que diferem. */
export function diferencas(antes: unknown, depois: unknown): Array<{ campo: string; antes: string; depois: string }> {
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : v === null || v === undefined ? {} : { valor: v });
  const a = obj(antes);
  const d = obj(depois);
  const texto = (v: unknown) => (v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v));
  return [...new Set([...Object.keys(a), ...Object.keys(d)])]
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(d[k]))
    .map((campo) => ({ campo, antes: texto(a[campo]), depois: texto(d[campo]) }));
}
