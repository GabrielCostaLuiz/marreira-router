// Tipos do motor de roteamento. O motor é PURO: recebe uma foto da configuração e do estado das contas (`Foto`) e um
// pedido (`Pedido`), e devolve um plano (`Plano`) com o rastro da decisão. Quem lê o banco, chama o provedor e grava
// o estado é o servidor (`src/server/`). Por isso aqui não entra `node:*`, Prisma, Next nem `fetch` (há um guard).
import type {
  Alvo,
  AlvoDoModeloVirtual,
  EscopoDaChave,
  Estrategia,
  LimitesDaChave,
  ModelosDaChave,
  PortaoDeAvanco,
  SegurancaDaChave,
} from './esquemas';
import type { Idioma } from '@/i18n/idioma';
import type { Regra } from './regras';

/** Instante em milissegundos desde a época (o motor não lê o relógio: recebe `agora`). */
export type Instante = number;

export type Provedor = {
  /** Prefixo que o cliente digita (`cc`), igual ao alias do 9router. */
  id: string;
  /** Id do provedor no motor do 9router (`claude`). */
  upstreamId: string;
  nome: string;
  /** oauth | apikey | free | local | webCookie. Só `apikey` tem custo por uso. */
  tipo: string;
  estrategia: Estrategia;
  sticky: boolean;
  /** Entra no roteamento automático (modelo pedido sem prefixo, pools e provedores como alvo de estágio). */
  autoRoute: boolean;
  /** Modelos canônicos servidos. `*` = qualquer um (compatível com OpenAI, servidor local). */
  modelos: string[];
  timeoutS: number;
  retries: number;
};

export type JanelaDeCota = { rotulo: string; usadoPct: number; renovaEm: Instante | null };

/** Espera de UM modelo numa conta (cota do modelo, modelo fora do plano): a conta segue servindo os outros. */
export type EsperaDoModelo = { ate: Instante; erro: string };

export type Conta = {
  id: string;
  provedorId: string;
  alias: string;
  rotulo: string;
  tags: string[];
  prioridade: number;
  peso: number;
  status: 'ok' | 'warn' | 'cooldown' | 'error' | 'paused';
  cooldownAte: Instante | null;
  ultimoErro: string | null;
  circuito: 'closed' | 'half' | 'open';
  cotas: JanelaDeCota[];
  /** Modelo → espera. A espera da conta inteira (401, circuito, 9router importado) fica em `status`/`cooldownAte`. */
  esperasPorModelo: Record<string, EsperaDoModelo>;
  /** Pedidos ao mesmo tempo que a conta aceita (config). 0 = sem limite. */
  maxSimultaneas: number;
  /** Pedidos em andamento agora (vivo, em memória: vem do estado, não do banco). */
  emCurso: number;
};

export type Pool = { id: string; nome: string; estrategia: Estrategia; sticky: boolean; membros: string[] };

export type Modelo = {
  id: string;
  nome: string;
  contexto: number;
  capacidades: string[];
  /** US$ por milhão de tokens. */
  precoEntrada: number;
  precoSaida: number;
};

export type ModeloVirtual = { id: string; modelo: string | null; alvos: AlvoDoModeloVirtual[] };

export type EstagioDoCombo = {
  modelo: string;
  alvo: Alvo;
  estrategia: Estrategia;
  avancaEm: PortaoDeAvanco[];
  timeoutS: number;
  tentativas: number;
  sticky: boolean;
};

export type Combo = { id: string; ativo: boolean; estagios: EstagioDoCombo[] };

export type Chave = {
  id: string;
  nome: string;
  status: 'active' | 'revoked';
  expiraEm: Instante | null;
  escopo: EscopoDaChave;
  modelos: ModelosDaChave;
  limites: LimitesDaChave;
  seguranca: SegurancaDaChave;
};

export type Padroes = {
  estrategia: Estrategia;
  timeoutS: number;
  retries: number;
  /** Fuso da instância (regras de horário e horas no rastro). */
  fuso: string;
  /** O idioma em que o motor escreve (rastro, motivos, recusas): o da instância; no Simulador, o de quem olha. */
  idioma: Idioma;
};

/** Estatística viva de uma conta (o servidor mantém em memória). */
export type Estatistica = { p95Ms: number | null; tokens5h: number };

/** Tudo o que o motor precisa saber da instância para decidir. */
export type Foto = {
  provedores: Provedor[];
  contas: Conta[];
  pools: Pool[];
  modelos: Modelo[];
  modelosVirtuais: ModeloVirtual[];
  combos: Combo[];
  regras: Regra[];
  padroes: Padroes;
  estatisticas: Record<string, Estatistica>;
};

export type TipoDeAnexo = 'imagem' | 'pdf' | 'audio';
/** `modelo`: o modelo não lê o anexo; `conversao`: lê, mas a tradução para o formato do provedor não leva o arquivo. */
export type ChegadaDoAnexo = 'chega' | 'modelo' | 'conversao';

export type Pedido = {
  chave: Chave;
  /** O `model` do corpo, como veio. */
  modelo: string;
  /** `X-MR-Accounts` e `X-MR-Exclude`, já separados por vírgula. */
  contasDoCabecalho: string[];
  excluirDoCabecalho: string[];
  /** `X-MR-Strategy`. */
  estrategiaDoCabecalho: Estrategia | null;
  userAgent: string;
  endpoint: string;
  tokensDeEntrada: number;
  temImagem: boolean;
  temAudio: boolean;
  temVideo: boolean;
  /**
   * Anexos do corpo e como cada um chega a um provedor+modelo. Candidata em que algum não chega fica fora (o motor do
   * 9router apagaria o arquivo sem erro); ausente = nada a conferir. Injetado: filtro e tradutor moram no motor.
   */
  anexos?: { tipos: TipoDeAnexo[]; chega: (provedor: Provedor, modelo: string, tipo: TipoDeAnexo) => ChegadaDoAnexo } | null;
  /**
   * Pedido com JSON schema de saída: diz se o provedor o GARANTE (campo nativo de saída estruturada). Quem não garante
   * fica fora; null = o pedido não traz schema. Injetado: o formato de cada provedor mora no motor do 9router.
   */
  garanteSchema: ((provedor: Provedor) => boolean) | null;
  /**
   * Pedido de mídia (embeddings, imagem, fala, transcrição, busca, vídeo): o serviço e quem o faz. Provedor que não faz fica
   * fora; ausente = conversa. Injetado: quem faz o quê mora no motor do 9router.
   * `semModelo` (busca e vídeo): o serviço não tem modelo para o provedor LISTAR, então basta que o provedor o faça; o
   * `modelo` do pedido é só um apelido (`search`) ou o id que segue ao provedor, e prefixo e seletor valem como sempre.
   */
  servico?: { nome: string; serve: (provedor: Provedor) => boolean; semModelo?: boolean } | null;
  /** Identidade da sessão (cache de prompt): `X-MR-Session` ou a que o motor do 9router deduz. */
  sessao: string | null;
  ip: string | null;
  /** Quanto a chave já gastou (US$). */
  gasto: { diaUsd: number; mesUsd: number };
  agora: Instante;
  /** Gerador aleatório injetado (estratégias aleatória, ponderada e latência). */
  aleatorio: () => number;
  /** Conta lembrada para esta sessão neste alvo (afinidade). */
  afinidade: (chaveDoAlvo: string) => string | null;
  /** Contador do rodízio deste alvo (o servidor incrementa a cada escolha). */
  rodizio: (chaveDoAlvo: string) => number;
};

export type EstadoDoPasso = 'ok' | 'info' | 'skip' | 'fail';

export type PassoDoRastro = {
  tipo: 'chave' | 'regra' | 'estagio' | 'compressao' | 'tentativa' | 'pulo' | 'bloqueio' | 'fim';
  estado: EstadoDoPasso;
  titulo: string;
  detalhe: string;
  /** A regra do passo: é por ela que a tela de Regras conta as vezes que valeu (o título muda de idioma e de nome). */
  regraId?: string;
  ms?: number;
};

export type Candidata = {
  contaId: string;
  /** `cc@principal`, o nome que o usuário vê e digita. */
  ref: string;
  provedorId: string;
  upstreamId: string;
  /** Por que está nesta posição (ex.: "folga de 36% na cota"). */
  motivo: string;
  /** Assinatura, grátis ou local: não cobra por uso. */
  custoZero: boolean;
};

export type EstagioPlanejado = {
  rotulo: string;
  modelo: string;
  estrategia: Estrategia;
  avancaEm: PortaoDeAvanco[];
  tentativas: number;
  timeoutS: number;
  sticky: boolean;
  /** Chave da afinidade e do rodízio deste alvo. */
  chaveDoAlvo: string;
  /** Pedido explícito de provedor (`cc/modelo`): aceita modelo fora da lista do provedor. */
  explicito: boolean;
  candidatas: Candidata[];
  excluidas: Array<{ ref: string; motivo: string; /** Fora do que a chave alcança: o cliente nunca vê o nome dela. */ foraDoEscopo?: true }>;
};

export type Bloqueio = { http: number; codigo: string; mensagem: string };

export type PedidoInterpretado = {
  bruto: string;
  tipo: 'combo' | 'virtual' | 'provedor' | 'auto';
  provedorId: string | null;
  modelo: string;
  seletor: string[];
  /** Marcador de contexto do Claude Code (`[1m]`), tirado do nome antes de rotear. */
  marcadorDeContexto: string | null;
};

export type Plano = {
  pedido: PedidoInterpretado | null;
  comboId: string | null;
  regras: string[];
  estagios: EstagioPlanejado[];
  bloqueio: Bloqueio | null;
  passos: PassoDoRastro[];
};
