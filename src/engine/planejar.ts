// O planejador: de um pedido e de uma foto da instância, monta o plano de roteamento — estágios com as candidatas em
// ordem (e as excluídas com o motivo) — e o rastro de cada decisão. Não chama provedor: é o mesmo plano que o
// Simulador mostra, o `X-MR-Dry-Run` devolve e o executor percorre. Versão real do `simulate()` do protótipo.
import type { Alvo, Estrategia, PortaoDeAvanco } from './esquemas';
import { alcanceDoEscopo } from './escopo';
import { ordenar, type Entrada } from './estrategias';
import { casaCuringa, interpretarModelo, refDaConta, seletorAceita } from './pedido';
import { ipPermitido } from './rede';
import { regrasQueCasam } from './regras';
import type { Bloqueio, Candidata, Chave, EstagioPlanejado, Foto, Modelo, PassoDoRastro, Pedido, PedidoInterpretado, Plano } from './tipos';

const AVANCO_PADRAO: PortaoDeAvanco[] = ['quota', '5xx', 'timeout'];
/** Limite de tentativas de um estágio implícito (modelo ou provedor pedido direto): evita cadeias longas. */
const MAX_TENTATIVAS_IMPLICITAS = 6;

type EstagioBruto = {
  rotulo: string;
  modelo: string;
  alvo: Alvo;
  estrategia: Estrategia;
  avancaEm: PortaoDeAvanco[];
  tentativas: number | null;
  timeoutS: number;
  sticky: boolean;
  explicito: boolean;
  /** Pedido sem prefixo (roteamento automático): só aqui vale o `autoRoute` do provedor. */
  automatico: boolean;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function hora(instante: number, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' }).format(new Date(instante));
}

function formatarTokens(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} milhão` : `${Math.round(n / 1e3)} mil`;
}

/** Contas que a chave alcança: por provedor (todas, escolhidas, por etiqueta) e pools inteiros. */
export function contasNoEscopo(chave: Chave, foto: Pick<Foto, 'contas' | 'pools'>): Set<string> {
  return alcanceDoEscopo(chave.escopo, foto.contas, foto.pools);
}

/** O pedido do cliente cabe no que a chave libera? */
function liberadoPelaChave(chave: Chave, pedido: PedidoInterpretado): boolean {
  const { mode, list, combos } = chave.modelos;
  if (mode === 'all') return true;
  if (pedido.tipo === 'combo') return combos.includes(pedido.modelo);
  const candidatos = pedido.provedorId ? [pedido.modelo, `${pedido.provedorId}/${pedido.modelo}`] : [pedido.modelo];
  return list.some((item) => candidatos.some((c) => (mode === 'pattern' ? casaCuringa(item, c) : item === c)));
}

/** Contas que um alvo de estágio alcança (pool, contas escolhidas ou o provedor inteiro). O mapa de rotas também usa. */
export function contasDoAlvo(alvo: Alvo, foto: Pick<Foto, 'contas' | 'pools'>): string[] {
  if (alvo.type === 'pool') return foto.pools.find((p) => p.id === alvo.id)?.membros ?? [];
  if (alvo.type === 'accounts') return alvo.ids;
  return foto.contas.filter((c) => c.provedorId === alvo.id).map((c) => c.id);
}

function chaveDoAlvo(alvo: Alvo, modelo: string): string {
  const alvoTexto = alvo.type === 'accounts' ? `accounts:${[...alvo.ids].sort().join(',')}` : `${alvo.type}:${alvo.id}`;
  return `${alvoTexto}|${modelo}`;
}

function rotuloDoAlvo(alvo: Alvo, foto: Foto): string {
  if (alvo.type === 'pool') return `pool ${foto.pools.find((p) => p.id === alvo.id)?.nome ?? alvo.id}`;
  if (alvo.type === 'provider') return `${foto.provedores.find((p) => p.id === alvo.id)?.nome ?? alvo.id} (todas as contas)`;
  return plural(alvo.ids.length, 'conta escolhida', 'contas escolhidas');
}

/** Estágios brutos do pedido interpretado. */
function estagiosDoPedido(pedido: PedidoInterpretado, foto: Foto): EstagioBruto[] | Bloqueio {
  if (pedido.tipo === 'combo') {
    const combo = foto.combos.find((c) => c.id === pedido.modelo);
    if (!combo) return { http: 404, codigo: 'combo_desconhecido', mensagem: `Combo "${pedido.modelo}" não existe.` };
    if (!combo.ativo) return { http: 503, codigo: 'combo_inativo', mensagem: `O combo "${combo.id}" está desativado.` };
    return combo.estagios.map((e, i) => ({
      rotulo: `Combo ${combo.id} · estágio ${i + 1}`,
      modelo: e.modelo,
      alvo: e.alvo,
      estrategia: e.estrategia,
      avancaEm: e.avancaEm,
      tentativas: e.tentativas,
      timeoutS: e.timeoutS,
      sticky: e.sticky,
      explicito: false,
      automatico: false,
    }));
  }

  if (pedido.tipo === 'virtual') {
    const virtual = foto.modelosVirtuais.find((v) => v.id === pedido.modelo);
    if (!virtual) return { http: 404, codigo: 'modelo_desconhecido', mensagem: `Modelo virtual "${pedido.modelo}" não existe.` };
    const estagios: EstagioBruto[] = [];
    for (const [i, alvo] of virtual.alvos.entries()) {
      if (alvo.type === 'combo') {
        const doCombo = estagiosDoPedido({ ...pedido, tipo: 'combo', modelo: alvo.id }, foto);
        if (!Array.isArray(doCombo)) return doCombo;
        estagios.push(...doCombo);
        continue;
      }
      if (!virtual.modelo) return { http: 500, codigo: 'virtual_sem_modelo', mensagem: `O modelo virtual "${virtual.id}" não define o modelo para o alvo ${i + 1}.` };
      estagios.push({
        rotulo: `Modelo virtual ${virtual.id} · alvo ${i + 1}`,
        modelo: virtual.modelo,
        alvo,
        estrategia: alvo.type === 'pool' ? (foto.pools.find((p) => p.id === alvo.id)?.estrategia ?? foto.padroes.estrategia) : foto.padroes.estrategia,
        avancaEm: AVANCO_PADRAO,
        tentativas: null,
        timeoutS: foto.padroes.timeoutS,
        sticky: alvo.type === 'pool' ? (foto.pools.find((p) => p.id === alvo.id)?.sticky ?? false) : false,
        explicito: false,
        automatico: false,
      });
    }
    return estagios;
  }

  if (pedido.tipo === 'provedor') {
    const provedor = foto.provedores.find((p) => p.id === pedido.provedorId);
    if (!provedor) return { http: 404, codigo: 'provedor_desconhecido', mensagem: `Provedor "${pedido.provedorId}" não está conectado.` };
    return [
      {
        rotulo: `Provedor ${provedor.nome}`,
        modelo: pedido.modelo,
        alvo: { type: 'provider', id: provedor.id },
        estrategia: provedor.estrategia,
        avancaEm: AVANCO_PADRAO,
        tentativas: null,
        timeoutS: provedor.timeoutS,
        sticky: provedor.sticky,
        explicito: true,
        automatico: false,
      },
    ];
  }

  // Todos os que servem o modelo entram; quem está fora do roteamento automático sai depois, conta a conta, com o
  // motivo, a menos que o seletor a nomeie (Kiro pedido por `@gratis`).
  const servem = foto.provedores.filter((p) => p.modelos.includes(pedido.modelo) || p.modelos.includes('*'));
  if (!servem.length) {
    const parecidos = foto.modelos
      .map((m) => m.id)
      .filter((id) => id.includes(pedido.modelo.split(/[-/:]/)[0] ?? '') && id !== pedido.modelo)
      .slice(0, 5);
    const dica = parecidos.length ? ` Parecidos: ${parecidos.join(', ')}.` : '';
    return { http: 404, codigo: 'modelo_desconhecido', mensagem: `Nenhum provedor conectado serve "${pedido.modelo}".${dica}` };
  }
  const ids = foto.contas.filter((c) => servem.some((p) => p.id === c.provedorId)).map((c) => c.id);
  return [
    {
      rotulo: `Qualquer provedor que sirva ${pedido.modelo}`,
      modelo: pedido.modelo,
      alvo: { type: 'accounts', ids },
      estrategia: foto.padroes.estrategia,
      avancaEm: AVANCO_PADRAO,
      tentativas: null,
      timeoutS: foto.padroes.timeoutS,
      sticky: servem.some((p) => p.sticky),
      explicito: false,
      automatico: true,
    },
  ];
}

const MENSAGEM_SEM_SCHEMA =
  'O pedido traz um JSON schema e nenhuma conta desta rota o garante (o formato do provedor não tem saída estruturada). Use um modelo da família Claude, Codex ou OpenAI, ou tire o schema do pedido.';

type Filtros = { capacidades: string[]; contextoMinimo: number | null };

/** Motivo de exclusão de conta que a chave não alcança: o cliente nunca vê o nome dela (`planoParaOCliente`). */
export const MOTIVO_FORA_DO_ESCOPO = 'fora do escopo da chave';

/**
 * O plano como sai para o CLIENTE (`X-MR-Dry-Run`): sem as contas fora do escopo da chave. O Simulador do painel
 * (quem administra) vê o plano inteiro.
 */
export function planoParaOCliente(plano: Plano): Plano {
  return { ...plano, estagios: plano.estagios.map((e) => ({ ...e, excluidas: e.excluidas.filter((x) => x.motivo !== MOTIVO_FORA_DO_ESCOPO) })) };
}

export function planejar(foto: Foto, req: Pedido): Plano {
  const passos: PassoDoRastro[] = [];
  const plano = (extra: Partial<Plano>): Plano => ({ pedido: null, comboId: null, regras: [], estagios: [], bloqueio: null, passos, ...extra });
  const bloquear = (bloqueio: Bloqueio, extra: Partial<Plano> = {}): Plano => {
    passos.push({ tipo: 'bloqueio', estado: 'fail', titulo: bloqueio.codigo === 'sem_rota' ? 'Sem rota disponível' : 'Pedido recusado', detalhe: `${bloqueio.mensagem} Resposta ${bloqueio.http}.` });
    return plano({ ...extra, bloqueio });
  };
  const { chave } = req;
  const fuso = foto.padroes.fuso;

  // 1. Chave
  if (chave.status === 'revoked') return bloquear({ http: 401, codigo: 'chave_revogada', mensagem: `A chave "${chave.nome}" foi revogada.` });
  if (chave.expiraEm !== null && chave.expiraEm <= req.agora) return bloquear({ http: 401, codigo: 'chave_expirada', mensagem: `A chave "${chave.nome}" expirou.` });
  if (!ipPermitido(req.ip, chave.seguranca.ips)) {
    const mensagem = req.ip
      ? `O IP ${req.ip} está fora da lista da chave "${chave.nome}".`
      : `A chave "${chave.nome}" só aceita os IPs da lista dela, e o IP do cliente é desconhecido: a lista só vale com o Marreira Router atrás de um proxy confiável (MR_PROXIES_CONFIAVEIS).`;
    return bloquear({ http: 403, codigo: 'ip_recusado', mensagem });
  }
  const escopo = contasNoEscopo(chave, foto);
  passos.push({ tipo: 'chave', estado: 'ok', titulo: `Chave “${chave.nome}”`, detalhe: `Válida · ${plural(escopo.size, 'conta no escopo', 'contas no escopo')}` });

  // 2. Modelo pedido + seletor (no modelo e nos cabeçalhos)
  if (!req.modelo.trim()) return bloquear({ http: 400, codigo: 'modelo_ausente', mensagem: 'O pedido não informou o campo "model".' });
  let pedido = interpretarModelo(req.modelo, foto);
  const seletor = [...pedido.seletor, ...req.contasDoCabecalho, ...req.excluirDoCabecalho.map((x) => `!${x}`)];
  pedido = { ...pedido, seletor };
  if (seletor.length && !chave.escopo.clientSelect) {
    return bloquear({ http: 403, codigo: 'seletor_recusado', mensagem: `Esta chave não permite escolher contas (${seletor.join(', ')}).` }, { pedido });
  }
  const estrategiaDoCliente = req.estrategiaDoCabecalho && chave.escopo.clientSelect ? req.estrategiaDoCabecalho : null;

  // 3. Modelo fixo da chave
  let origem: 'cliente' | 'fixo' | 'regra' = 'cliente';
  if (chave.modelos.forced) {
    passos.push({ tipo: 'regra', estado: 'info', titulo: 'Modelo fixo da chave', detalhe: `Pedido “${pedido.bruto}” trocado por ${chave.modelos.forced}.` });
    pedido = { ...interpretarModelo(chave.modelos.forced, foto), seletor, marcadorDeContexto: pedido.marcadorDeContexto };
    origem = 'fixo';
  }

  // 4. Regras
  const casaram = regrasQueCasam(foto.regras, {
    userAgent: req.userAgent,
    modelo: pedido.modelo,
    endpoint: req.endpoint,
    tokensDeEntrada: req.tokensDeEntrada,
    temImagem: req.temImagem,
    chaveId: chave.id,
    orcamentoGastoPct: chave.limites.budgetMonthUsd ? (req.gasto.mesUsd / chave.limites.budgetMonthUsd) * 100 : null,
    agora: req.agora,
    fuso,
  });
  const filtros: Filtros = { capacidades: [], contextoMinimo: null };
  // Alguma conta da rota passou pelos filtros de rota e garante o JSON schema? Sem nenhuma, a resposta é 400 (o pedido não
  // tem como ser atendido como veio), não 503 (esperar não resolve).
  let algumGaranteOSchema = false;
  let algumFazOServico = false;
  const preferir: string[][] = [];
  let rotaTrocada = false;
  for (const regra of casaram) {
    const acao = regra.acao;
    if (acao.tipo === 'route') {
      if (rotaTrocada) {
        passos.push({ tipo: 'regra', estado: 'skip', titulo: `Regra: ${regra.nome}`, detalhe: 'Ignorada: outra regra de rota já valeu.' });
        continue;
      }
      pedido = { ...interpretarModelo(acao.para, foto), seletor, marcadorDeContexto: pedido.marcadorDeContexto };
      rotaTrocada = true;
      origem = 'regra';
      passos.push({ tipo: 'regra', estado: 'info', titulo: `Regra: ${regra.nome}`, detalhe: `Rota trocada para ${acao.para}.` });
    } else if (acao.tipo === 'filter') {
      filtros.capacidades.push(...acao.capacidades);
      const minimo = acao.contextoMinimo === 'pedido' ? req.tokensDeEntrada : acao.contextoMinimo;
      if (minimo !== null) filtros.contextoMinimo = Math.max(filtros.contextoMinimo ?? 0, minimo);
      const partes = [acao.capacidades.length ? `capacidades: ${acao.capacidades.join(', ')}` : '', minimo !== null ? `contexto ≥ ${formatarTokens(minimo)} tokens` : ''].filter(Boolean);
      passos.push({ tipo: 'regra', estado: 'info', titulo: `Regra: ${regra.nome}`, detalhe: `Só modelos com ${partes.join(' e ')}.` });
    } else {
      preferir.push(acao.seletor);
      passos.push({ tipo: 'regra', estado: 'info', titulo: `Regra: ${regra.nome}`, detalhe: `Contas ${acao.seletor.join(', ')} vão para a frente.` });
    }
  }
  if (!casaram.length) {
    const ativas = foto.regras.filter((r) => r.ativa).length;
    passos.push({ tipo: 'regra', estado: 'skip', titulo: 'Regras', detalhe: `${plural(ativas, 'regra ativa avaliada', 'regras ativas avaliadas')}; nenhuma se aplicou.` });
  }

  // 5. O que o CLIENTE pediu precisa estar liberado na chave (troca por modelo fixo ou regra é decisão do admin)
  if (origem === 'cliente' && !liberadoPelaChave(chave, pedido)) {
    const oQue = pedido.tipo === 'combo' ? `o combo ${pedido.modelo}` : `o modelo ${pedido.modelo}`;
    return bloquear({ http: 403, codigo: 'modelo_fora_da_chave', mensagem: `A chave não libera ${oQue}.` }, { pedido });
  }

  // 6. Estágios
  const brutos = estagiosDoPedido(pedido, foto);
  if (!Array.isArray(brutos)) return bloquear(brutos, { pedido });
  const comboId = pedido.tipo === 'combo' ? pedido.modelo : null;

  // 7. Orçamento da chave
  const { budgetDayUsd, budgetMonthUsd, onBudget } = chave.limites;
  const estourou = (budgetDayUsd !== null && budgetDayUsd > 0 && req.gasto.diaUsd >= budgetDayUsd) || (budgetMonthUsd !== null && budgetMonthUsd > 0 && req.gasto.mesUsd >= budgetMonthUsd);
  if (estourou && onBudget === 'block') return bloquear({ http: 402, codigo: 'orcamento_esgotado', mensagem: `A chave "${chave.nome}" atingiu o orçamento.` }, { pedido, comboId });
  const soSemCusto = estourou || budgetDayUsd === 0 || budgetMonthUsd === 0;
  if (estourou) passos.push({ tipo: 'regra', estado: 'info', titulo: 'Orçamento da chave atingido', detalhe: 'Só rotas sem custo por uso (assinatura, grátis ou local).' });

  // 8. Candidatas de cada estágio
  const estagios: EstagioPlanejado[] = [];
  for (const bruto of brutos) {
    const modelo: Modelo | undefined = foto.modelos.find((m) => m.id === bruto.modelo);
    const entradas: Entrada[] = [];
    const excluidas: EstagioPlanejado['excluidas'] = [];
    const vistas = new Set<string>();
    for (const id of contasDoAlvo(bruto.alvo, foto)) {
      if (vistas.has(id)) continue;
      vistas.add(id);
      const conta = foto.contas.find((c) => c.id === id);
      const provedor = conta && foto.provedores.find((p) => p.id === conta.provedorId);
      if (!conta || !provedor) continue;
      const ref = refDaConta(conta);
      const fora = (motivo: string) => excluidas.push({ ref, motivo });
      if (!escopo.has(id)) {
        fora(MOTIVO_FORA_DO_ESCOPO);
        continue;
      }
      if (!seletorAceita(conta, seletor)) {
        fora(`não bate com o seletor ${seletor.join(', ')}`);
        continue;
      }
      if (!bruto.explicito && !provedor.modelos.includes(bruto.modelo) && !provedor.modelos.includes('*')) {
        fora(`o provedor não serve ${bruto.modelo}`);
        continue;
      }
      const nomeadaNoSeletor = seletor.some((p) => !p.startsWith('!') && seletorAceita(conta, [p]));
      if (!provedor.autoRoute && bruto.automatico && !nomeadaNoSeletor) {
        fora('fora do roteamento automático (só atende quando pedida pelo nome)');
        continue;
      }
      if (modelo && req.temImagem && !modelo.capacidades.includes('vision')) {
        fora(`${modelo.nome} não tem visão e o pedido traz imagem`);
        continue;
      }
      if (req.servico) {
        if (!req.servico.serve(provedor)) {
          fora(`${provedor.nome} não faz ${req.servico.nome}`);
          continue;
        }
        algumFazOServico = true;
      }
      if (req.garanteSchema) {
        if (!req.garanteSchema(provedor)) {
          fora(`${provedor.nome} não garante o JSON schema pedido`);
          continue;
        }
        algumGaranteOSchema = true;
      }
      const faltando = modelo ? filtros.capacidades.filter((c) => !modelo.capacidades.includes(c)) : [];
      if (faltando.length) {
        fora(`modelo sem ${faltando.join(', ')}`);
        continue;
      }
      const contextoExigido = Math.max(filtros.contextoMinimo ?? 0, req.tokensDeEntrada);
      if (modelo && contextoExigido > modelo.contexto) {
        fora(`contexto de ${formatarTokens(modelo.contexto)} tokens, menor que o pedido (${formatarTokens(contextoExigido)})`);
        continue;
      }
      if (conta.status === 'paused') {
        fora('pausada');
        continue;
      }
      if (conta.status === 'cooldown' && conta.cooldownAte !== null && conta.cooldownAte > req.agora) {
        fora(`em espera até ${hora(conta.cooldownAte, fuso)}${conta.ultimoErro ? ` (${conta.ultimoErro})` : ''}`);
        continue;
      }
      const esperaDoModelo = conta.esperasPorModelo[bruto.modelo];
      if (esperaDoModelo && esperaDoModelo.ate > req.agora) {
        fora(`${bruto.modelo} em espera nesta conta até ${hora(esperaDoModelo.ate, fuso)} (${esperaDoModelo.erro})`);
        continue;
      }
      if (conta.status === 'error') {
        fora(`com erro${conta.ultimoErro ? ` (${conta.ultimoErro})` : ''}`);
        continue;
      }
      if (conta.circuito === 'open') {
        fora('circuito aberto: fora até a próxima sondagem');
        continue;
      }
      const custoZero = provedor.tipo !== 'apikey';
      if (soSemCusto && !custoZero) {
        fora('cobrada por uso, e o orçamento da chave só permite rotas sem custo');
        continue;
      }
      entradas.push({ conta, provedor, estatistica: foto.estatisticas[id], custoZero });
    }

    const estrategia = estrategiaDoCliente ?? bruto.estrategia;
    const idDoAlvo = chaveDoAlvo(bruto.alvo, bruto.modelo);
    let ordenadas = ordenar(entradas, estrategia, { aleatorio: req.aleatorio, vezDoRodizio: req.rodizio(idDoAlvo), modelo, agora: req.agora });
    // Circuito meio-aberto: ainda serve, mas vai para o fim (sondagem).
    ordenadas = [...ordenadas.filter((o) => o.conta.circuito !== 'half'), ...ordenadas.filter((o) => o.conta.circuito === 'half').map((o) => ({ ...o, motivo: `${o.motivo}; circuito em sondagem` }))];
    for (const preferido of [...preferir].reverse()) {
      const antes = ordenadas.filter((o) => seletorAceita(o.conta, preferido));
      ordenadas = [...antes.map((o) => ({ ...o, motivo: `${o.motivo}; preferida por regra` })), ...ordenadas.filter((o) => !antes.includes(o))];
    }
    if (bruto.sticky && req.sessao) {
      const lembrada = req.afinidade(idDoAlvo);
      const indice = ordenadas.findIndex((o) => o.conta.id === lembrada);
      if (indice > 0) {
        const [fixa] = ordenadas.splice(indice, 1);
        if (fixa) ordenadas.unshift({ ...fixa, motivo: 'afinidade de sessão (reaproveita o cache de prompt)' });
      } else if (indice === 0 && ordenadas[0]) ordenadas[0] = { ...ordenadas[0], motivo: 'afinidade de sessão (reaproveita o cache de prompt)' };
    }

    const candidatas: Candidata[] = ordenadas.map((o) => ({
      contaId: o.conta.id,
      ref: refDaConta(o.conta),
      provedorId: o.provedor.id,
      upstreamId: o.provedor.upstreamId,
      motivo: o.motivo,
      custoZero: o.custoZero,
    }));
    const tentativas = bruto.tentativas ?? Math.min(MAX_TENTATIVAS_IMPLICITAS, Math.max(1, candidatas.length));
    estagios.push({
      rotulo: bruto.rotulo,
      modelo: bruto.modelo,
      estrategia,
      avancaEm: bruto.avancaEm,
      tentativas,
      timeoutS: bruto.timeoutS,
      sticky: bruto.sticky,
      chaveDoAlvo: idDoAlvo,
      explicito: bruto.explicito,
      candidatas,
      excluidas,
    });
    passos.push({
      tipo: 'estagio',
      estado: candidatas.length ? 'info' : 'fail',
      titulo: bruto.rotulo,
      detalhe: `${bruto.modelo} · ${rotuloDoAlvo(bruto.alvo, foto)} · ${estrategia} · ${plural(candidatas.length, 'candidata', 'candidatas')}${excluidas.length ? `, ${excluidas.length} fora` : ''}`,
    });
  }

  if (!estagios.some((e) => e.candidatas.length)) {
    if (req.servico && !algumFazOServico) {
      return bloquear(
        { http: 400, codigo: 'servico_sem_provedor', mensagem: `Nenhum provedor que esta chave alcança faz ${req.servico.nome} com o modelo pedido. Use prefixo/modelo de um provedor que faça (ex.: openai/text-embedding-3-small).` },
        { pedido, comboId, regras: casaram.map((r) => r.id), estagios },
      );
    }
    if (req.garanteSchema && !algumGaranteOSchema) {
      return bloquear({ http: 400, codigo: 'schema_sem_garantia', mensagem: MENSAGEM_SEM_SCHEMA }, { pedido, comboId, regras: casaram.map((r) => r.id), estagios });
    }
    const modelosDaRota = new Set(brutos.map((b) => b.modelo));
    const voltas = foto.contas.flatMap((c) => [
      ...(c.status === 'cooldown' && c.cooldownAte !== null && c.cooldownAte > req.agora ? [c.cooldownAte] : []),
      ...Object.entries(c.esperasPorModelo)
        .filter(([m, e]) => modelosDaRota.has(m) && e.ate > req.agora)
        .map(([, e]) => e.ate),
    ]);
    const volta = voltas.length ? ` A primeira conta volta às ${hora(Math.min(...voltas), fuso)}.` : '';
    return bloquear({ http: 503, codigo: 'sem_rota', mensagem: `Nenhuma conta disponível em nenhum estágio.${volta}` }, { pedido, comboId, regras: casaram.map((r) => r.id), estagios });
  }

  return plano({ pedido, comboId, regras: casaram.map((r) => r.id), estagios });
}
