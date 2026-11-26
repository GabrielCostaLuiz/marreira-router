// Rótulos de UI dos catálogos do roteamento (o `MR.reg` do protótipo). As CHAVES vêm da fonte única
// (`src/engine/esquemas.ts` e os enums do banco); aqui fica só o texto que a pessoa lê. Tela que enumera estratégia,
// portão de avanço, estado de conta ou circuito lê daqui.
import type { Estrategia, PortaoDeAvanco } from '@/engine/esquemas';

export type Lamp = 'go' | 'caution' | 'hold' | 'stop' | 'off' | 'info';

export const ESTRATEGIA: Record<Estrategia, { rotulo: string; curto: string; descricao: string }> = {
  quota: { rotulo: 'Ciente de cota', curto: 'Cota', descricao: 'Prefere a conta com mais folga na cota e a janela que renova mais cedo. Evita queimar uma conta enquanto outra sobra.' },
  priority: { rotulo: 'Prioridade', curto: 'Prioridade', descricao: 'Usa a primeira conta da lista até a cota acabar ou ela falhar, depois a próxima.' },
  'round-robin': { rotulo: 'Rodízio', curto: 'Rodízio', descricao: 'Alterna entre as contas saudáveis a cada requisição.' },
  weighted: { rotulo: 'Rodízio ponderado', curto: 'Ponderado', descricao: 'Distribui as requisições pelo peso definido em cada conta.' },
  'least-used': { rotulo: 'Menos usada', curto: 'Menos usada', descricao: 'Escolhe a conta com menos tokens consumidos nas últimas 5 horas.' },
  latency: { rotulo: 'Menor latência', curto: 'Latência', descricao: 'Sorteia duas candidatas e usa a de menor latência recente.' },
  cost: { rotulo: 'Menor custo', curto: 'Custo', descricao: 'Ordena pelo custo estimado da requisição; assinatura conta como custo zero.' },
  random: { rotulo: 'Aleatória', curto: 'Aleatória', descricao: 'Sorteia entre as contas saudáveis, sem memória.' },
};

export const PORTAO: Record<PortaoDeAvanco, { rotulo: string; curto: string }> = {
  quota: { rotulo: 'Cota esgotada (429)', curto: '429' },
  '5xx': { rotulo: 'Erro do provedor (5xx)', curto: '5xx' },
  timeout: { rotulo: 'Tempo esgotado', curto: 'timeout' },
  context: { rotulo: 'Contexto acima do limite', curto: 'contexto' },
  budget: { rotulo: 'Orçamento da chave atingido', curto: 'orçamento' },
  auth: { rotulo: 'Credencial inválida (401/403)', curto: '401' },
};

export const ESTADO_DA_CONTA: Record<'ok' | 'warn' | 'cooldown' | 'error' | 'paused', { rotulo: string; lamp: Lamp }> = {
  ok: { rotulo: 'Ativa', lamp: 'go' },
  warn: { rotulo: 'Cota alta', lamp: 'caution' },
  cooldown: { rotulo: 'Em espera', lamp: 'hold' },
  error: { rotulo: 'Com erro', lamp: 'stop' },
  paused: { rotulo: 'Pausada', lamp: 'off' },
};

export const CIRCUITO: Record<'closed' | 'half' | 'open', { rotulo: string; lamp: Lamp; descricao: string }> = {
  closed: { rotulo: 'Fechado', lamp: 'go', descricao: 'Tráfego normal' },
  half: { rotulo: 'Meio-aberto', lamp: 'caution', descricao: 'Testando com uma requisição de sondagem' },
  open: { rotulo: 'Aberto', lamp: 'stop', descricao: 'Fora do roteamento até a próxima sondagem' },
};

export const TIPO_DE_PROVEDOR: Record<string, { rotulo: string; descricao: string }> = {
  oauth: { rotulo: 'Assinatura', descricao: 'Login OAuth de uma assinatura (cota por janela)' },
  apikey: { rotulo: 'Chave de API', descricao: 'Cobrança por uso ou plano pré-pago' },
  free: { rotulo: 'Grátis', descricao: 'Cota gratuita, com limites próprios' },
  local: { rotulo: 'Local', descricao: 'Modelo rodando na sua máquina ou rede' },
  webCookie: { rotulo: 'Sessão web', descricao: 'Cookie de uma sessão do site do provedor' },
};

/** Estado de uma requisição pelo código HTTP final. */
export function estadoDaRequisicao(status: number): { rotulo: string; lamp: Lamp } {
  if (status < 400) return { rotulo: String(status), lamp: 'go' };
  if (status === 429) return { rotulo: '429', lamp: 'hold' };
  if (status === 499) return { rotulo: '499', lamp: 'off' };
  if (status < 500) return { rotulo: String(status), lamp: 'caution' };
  return { rotulo: String(status), lamp: 'stop' };
}

/**
 * O proxy grava um código para todo pedido não servido (`RequestLog.blockReason`): bloqueio da política (chave,
 * escopo, orçamento, IP, modelo) ou falha de entrega (`falha_<classe>` quando as tentativas falharam, `sem_rota` quando
 * nenhuma conta podia atender). Só o bloqueio sai da taxa de sucesso; a falha conta contra.
 */
export function ehBloqueioDaPolitica(codigo: string | null | undefined): boolean {
  return Boolean(codigo) && !codigo!.startsWith('falha_') && codigo !== 'sem_rota';
}

const MOTIVOS: Record<string, string> = {
  chave_invalida: 'chave inválida',
  chave_expirada: 'chave expirada',
  chave_revogada: 'chave revogada',
  ip_recusado: 'IP fora da lista da chave',
  orcamento_esgotado: 'orçamento da chave esgotado',
  modelo_fora_da_chave: 'modelo não liberado na chave',
  seletor_recusado: 'a chave não permite escolher conta',
  modelo_ausente: 'pedido sem modelo',
  modelo_desconhecido: 'nenhum provedor serve o modelo',
  provedor_desconhecido: 'prefixo de provedor desconhecido',
  combo_desconhecido: 'combo inexistente',
  combo_inativo: 'combo desligado',
  virtual_sem_modelo: 'modelo virtual sem modelo definido',
  sem_rota: 'nenhuma conta disponível',
};

/** O código gravado pelo proxy em português (`falha_quota` → "todas as tentativas falharam: cota esgotada (429)"). */
export function motivoLegivel(codigo: string | null | undefined): string {
  if (!codigo) return 'sem rota';
  if (codigo.startsWith('falha_')) {
    const classe = codigo.slice(6) as keyof typeof PORTAO;
    return `as tentativas falharam: ${PORTAO[classe]?.rotulo.toLowerCase() ?? classe}`;
  }
  return MOTIVOS[codigo] ?? codigo.replaceAll('_', ' ');
}
