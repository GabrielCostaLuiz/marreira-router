// Como a pessoa lê os catálogos do roteamento (o `MR.reg` do protótipo): estratégia, portão de avanço, estado de conta,
// circuito, tipo de provedor e o motivo de um pedido não servido. As CHAVES vêm da fonte única
// (`src/engine/esquemas.ts` e os enums do banco); a cor de cada estado mora em `src/lib/rotulos.ts`.
import type { Estrategia, PortaoDeAvanco } from '@/engine/esquemas';

export const rotulos = {
  estrategia: {
    quota: { rotulo: 'Ciente de cota', curto: 'Cota', descricao: 'Prefere a conta com mais folga na cota e a janela que renova mais cedo. Evita queimar uma conta enquanto outra sobra.' },
    priority: { rotulo: 'Prioridade', curto: 'Prioridade', descricao: 'Usa a primeira conta da lista até a cota acabar ou ela falhar, depois a próxima.' },
    'round-robin': { rotulo: 'Rodízio', curto: 'Rodízio', descricao: 'Alterna entre as contas saudáveis a cada requisição.' },
    weighted: { rotulo: 'Rodízio ponderado', curto: 'Ponderado', descricao: 'Distribui as requisições pelo peso definido em cada conta.' },
    'least-used': { rotulo: 'Menos usada', curto: 'Menos usada', descricao: 'Escolhe a conta com menos tokens consumidos nas últimas 5 horas.' },
    latency: { rotulo: 'Menor latência', curto: 'Latência', descricao: 'Sorteia duas candidatas e usa a de menor latência recente.' },
    cost: { rotulo: 'Menor custo', curto: 'Custo', descricao: 'Ordena pelo custo estimado da requisição; assinatura conta como custo zero.' },
    random: { rotulo: 'Aleatória', curto: 'Aleatória', descricao: 'Sorteia entre as contas saudáveis, sem memória.' },
  } satisfies Record<Estrategia, { rotulo: string; curto: string; descricao: string }>,

  portao: {
    quota: { rotulo: 'Cota esgotada ou sem saldo (429, 402)', curto: '429' },
    '5xx': { rotulo: 'Erro do provedor (5xx)', curto: '5xx' },
    timeout: { rotulo: 'Tempo esgotado', curto: 'timeout' },
    context: { rotulo: 'Contexto acima do limite', curto: 'contexto' },
    budget: { rotulo: 'Orçamento da chave atingido', curto: 'orçamento' },
    auth: { rotulo: 'Credencial inválida (401/403)', curto: '401' },
  } satisfies Record<PortaoDeAvanco, { rotulo: string; curto: string }>,

  estadoDaConta: { ok: 'Ativa', warn: 'Cota alta', cooldown: 'Em espera', error: 'Com erro', paused: 'Pausada' },

  circuito: {
    closed: { rotulo: 'Fechado', descricao: 'Tráfego normal' },
    half: { rotulo: 'Meio-aberto', descricao: 'Testando com uma requisição de sondagem' },
    open: { rotulo: 'Aberto', descricao: 'Fora do roteamento até a próxima sondagem' },
  },

  tipoDeProvedor: {
    oauth: { rotulo: 'Assinatura', descricao: 'Login OAuth de uma assinatura (cota por janela)' },
    apikey: { rotulo: 'Chave de API', descricao: 'Cobrança por uso ou plano pré-pago' },
    free: { rotulo: 'Grátis', descricao: 'Cota gratuita, com limites próprios' },
    local: { rotulo: 'Local', descricao: 'Modelo rodando na sua máquina ou rede' },
    webCookie: { rotulo: 'Sessão web', descricao: 'Cookie de uma sessão do site do provedor' },
  },

  /** Janela de cota: o banco guarda o rótulo em português (`rotuloDaJanela`, em `src/upstream/cotas.ts`). */
  janela: { cincoHoras: 'Janela de 5 h', semanal: 'Semanal', creditos: 'Créditos' },
  /** Como uma chave de API se identifica na conta (o banco guarda a forma em português). */
  chaveTerminada: (final: string) => `chave …${final}`,

  // O código que o proxy grava em `RequestLog.blockReason`, do jeito que a pessoa lê.
  motivo: {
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
    conta_ocupada: 'todas as contas no teto de pedidos simultâneos',
  },
  semMotivo: 'sem rota',
  /** `falha_<classe>`: todas as tentativas falharam pela mesma classe de erro (o rótulo do portão, em minúsculas). */
  asTentativasFalharam: (classe: string) => `as tentativas falharam: ${classe}`,
};

export type TextosDosRotulos = typeof rotulos;
