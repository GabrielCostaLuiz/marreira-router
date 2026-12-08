// O planejador: de um pedido e de uma foto da instância, monta o plano de roteamento — estágios com as candidatas em
// ordem (e as excluídas com o motivo) — e o rastro de cada decisão. Não chama provedor: é o mesmo plano que o
// Simulador mostra, o `X-MR-Dry-Run` devolve e o executor percorre. Versão real do `simulate()` do protótipo.
import { LOCALE } from '@/i18n/idioma';
import { textosDoMotor } from '@/i18n/motor';
import type { TextosDoMotor } from '@/i18n/pt/motor';
import type { Alvo, Estrategia, PortaoDeAvanco } from './esquemas';
import { alcanceDoEscopo } from './escopo';
import { ordenar, type Entrada } from './estrategias';
import { casaCuringa, interpretarModelo, refDaConta, seletorAceita } from './pedido';
import { ipPermitido } from './rede';
import { regrasQueCasam } from './regras';
import type { Bloqueio, Candidata, Chave, ChegadaDoAnexo, EstagioPlanejado, Foto, Modelo, PassoDoRastro, Pedido, PedidoInterpretado, Plano, TipoDeAnexo } from './tipos';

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

function hora(instante: number, { fuso, idioma }: Foto['padroes']): string {
  return new Intl.DateTimeFormat(LOCALE[idioma], { timeZone: fuso, hour: '2-digit', minute: '2-digit' }).format(new Date(instante));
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

function rotuloDoAlvo(alvo: Alvo, foto: Foto, t: TextosDoMotor['estagio']): string {
  if (alvo.type === 'pool') return t.pool(foto.pools.find((p) => p.id === alvo.id)?.nome ?? alvo.id);
  if (alvo.type === 'provider') return t.provedorInteiro(foto.provedores.find((p) => p.id === alvo.id)?.nome ?? alvo.id);
  return t.contasEscolhidas(alvo.ids.length);
}

/**
 * Estágios brutos do pedido interpretado. `semModelo`: serviço que nenhum provedor lista por modelo (busca, vídeo): no
 * pedido sem prefixo, todo provedor entra, e quem não faz o serviço sai depois, conta a conta, com o motivo.
 */
function estagiosDoPedido(pedido: PedidoInterpretado, foto: Foto, t: TextosDoMotor, semModelo = false): EstagioBruto[] | Bloqueio {
  if (pedido.tipo === 'combo') {
    const combo = foto.combos.find((c) => c.id === pedido.modelo);
    if (!combo) return { http: 404, codigo: 'combo_desconhecido', mensagem: t.recusas.comboDesconhecido(pedido.modelo) };
    if (!combo.ativo) return { http: 503, codigo: 'combo_inativo', mensagem: t.recusas.comboInativo(combo.id) };
    return combo.estagios.map((e, i) => ({
      rotulo: t.estagio.combo(combo.id, i + 1),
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
    if (!virtual) return { http: 404, codigo: 'modelo_desconhecido', mensagem: t.recusas.virtualDesconhecido(pedido.modelo) };
    const estagios: EstagioBruto[] = [];
    for (const [i, alvo] of virtual.alvos.entries()) {
      if (alvo.type === 'combo') {
        const doCombo = estagiosDoPedido({ ...pedido, tipo: 'combo', modelo: alvo.id }, foto, t);
        if (!Array.isArray(doCombo)) return doCombo;
        estagios.push(...doCombo);
        continue;
      }
      if (!virtual.modelo) return { http: 500, codigo: 'virtual_sem_modelo', mensagem: t.recusas.virtualSemModelo(virtual.id, i + 1) };
      estagios.push({
        rotulo: t.estagio.virtual(virtual.id, i + 1),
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
    if (!provedor) return { http: 404, codigo: 'provedor_desconhecido', mensagem: t.recusas.provedorDesconhecido(pedido.provedorId ?? '') };
    return [
      {
        rotulo: t.estagio.provedor(provedor.nome),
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
  const servem = foto.provedores.filter((p) => semModelo || p.modelos.includes(pedido.modelo) || p.modelos.includes('*'));
  if (!servem.length) {
    const parecidos = foto.modelos
      .map((m) => m.id)
      .filter((id) => id.includes(pedido.modelo.split(/[-/:]/)[0] ?? '') && id !== pedido.modelo)
      .slice(0, 5);
    return { http: 404, codigo: 'modelo_desconhecido', mensagem: t.recusas.modeloDesconhecido(pedido.modelo, parecidos) };
  }
  const ids = foto.contas.filter((c) => servem.some((p) => p.id === c.provedorId)).map((c) => c.id);
  return [
    {
      rotulo: t.estagio.qualquer(pedido.modelo),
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

type Filtros = { capacidades: string[]; contextoMinimo: number | null };

/**
 * O plano como sai para o CLIENTE (`X-MR-Dry-Run`): sem as contas fora do escopo da chave. O Simulador do painel
 * (quem administra) vê o plano inteiro.
 */
export function planoParaOCliente(plano: Plano): Plano {
  return { ...plano, estagios: plano.estagios.map((e) => ({ ...e, excluidas: e.excluidas.filter((x) => !x.foraDoEscopo) })) };
}

export function planejar(foto: Foto, req: Pedido): Plano {
  const t = textosDoMotor[foto.padroes.idioma];
  const passos: PassoDoRastro[] = [];
  const plano = (extra: Partial<Plano>): Plano => ({ pedido: null, comboId: null, regras: [], estagios: [], bloqueio: null, passos, ...extra });
  const bloquear = (bloqueio: Bloqueio, extra: Partial<Plano> = {}): Plano => {
    passos.push({ tipo: 'bloqueio', estado: 'fail', titulo: bloqueio.codigo === 'sem_rota' ? t.bloqueio.semRota : t.bloqueio.recusado, detalhe: t.bloqueio.detalhe(bloqueio.mensagem, bloqueio.http) });
    return plano({ ...extra, bloqueio });
  };
  const { chave } = req;
  const fuso = foto.padroes.fuso;

  // 1. Chave
  if (chave.status === 'revoked') return bloquear({ http: 401, codigo: 'chave_revogada', mensagem: t.recusas.chaveRevogada(chave.nome) });
  if (chave.expiraEm !== null && chave.expiraEm <= req.agora) return bloquear({ http: 401, codigo: 'chave_expirada', mensagem: t.recusas.chaveExpirada(chave.nome) });
  if (!ipPermitido(req.ip, chave.seguranca.ips)) {
    const mensagem = req.ip ? t.recusas.ipFora(req.ip, chave.nome) : t.recusas.ipDesconhecido(chave.nome);
    return bloquear({ http: 403, codigo: 'ip_recusado', mensagem });
  }
  const escopo = contasNoEscopo(chave, foto);
  passos.push({ tipo: 'chave', estado: 'ok', titulo: t.chave.titulo(chave.nome), detalhe: t.chave.valida(escopo.size) });

  // 2. Modelo pedido + seletor (no modelo e nos cabeçalhos)
  if (!req.modelo.trim()) return bloquear({ http: 400, codigo: 'modelo_ausente', mensagem: t.recusas.modeloAusente });
  let pedido = interpretarModelo(req.modelo, foto);
  const seletor = [...pedido.seletor, ...req.contasDoCabecalho, ...req.excluirDoCabecalho.map((x) => `!${x}`)];
  pedido = { ...pedido, seletor };
  if (seletor.length && !chave.escopo.clientSelect) {
    return bloquear({ http: 403, codigo: 'seletor_recusado', mensagem: t.recusas.seletorRecusado(seletor.join(', ')) }, { pedido });
  }
  const estrategiaDoCliente = req.estrategiaDoCabecalho && chave.escopo.clientSelect ? req.estrategiaDoCabecalho : null;

  // 3. Modelo fixo da chave
  let origem: 'cliente' | 'fixo' | 'regra' = 'cliente';
  if (chave.modelos.forced) {
    passos.push({ tipo: 'regra', estado: 'info', titulo: t.modeloFixo.titulo, detalhe: t.modeloFixo.detalhe(pedido.bruto, chave.modelos.forced) });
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
    temAudio: req.temAudio,
    temVideo: req.temVideo,
    temArquivo: req.anexos?.tipos.includes('pdf') ?? false,
    chaveId: chave.id,
    orcamentoGastoPct: chave.limites.budgetMonthUsd ? (req.gasto.mesUsd / chave.limites.budgetMonthUsd) * 100 : null,
    agora: req.agora,
    fuso,
  });
  const filtros: Filtros = { capacidades: [], contextoMinimo: null };
  // Alguma conta da rota passou pelos filtros de rota e garante o JSON schema? Sem nenhuma, a resposta é 400 (o pedido não
  // tem como ser atendido como veio), não 503 (esperar não resolve).
  let algumGaranteOSchema = false;
  let algumaLotada = false;
  let algumFazOServico = false;
  // O mesmo vale para os anexos: alguém ficou fora por causa deles e ninguém os recebe = 400 `anexo_sem_suporte`.
  let algumSemOAnexo = false;
  let algumRecebeOsAnexos = false;
  const preferir: string[][] = [];
  let rotaTrocada = false;
  for (const regra of casaram) {
    const acao = regra.acao;
    if (acao.tipo === 'route') {
      if (rotaTrocada) {
        passos.push({ tipo: 'regra', estado: 'skip', titulo: t.regra.titulo(regra.nome), detalhe: t.regra.ignorada, regraId: regra.id });
        continue;
      }
      pedido = { ...interpretarModelo(acao.para, foto), seletor, marcadorDeContexto: pedido.marcadorDeContexto };
      rotaTrocada = true;
      origem = 'regra';
      passos.push({ tipo: 'regra', estado: 'info', titulo: t.regra.titulo(regra.nome), detalhe: t.regra.trocou(acao.para), regraId: regra.id });
    } else if (acao.tipo === 'filter') {
      filtros.capacidades.push(...acao.capacidades);
      const minimo = acao.contextoMinimo === 'pedido' ? req.tokensDeEntrada : acao.contextoMinimo;
      if (minimo !== null) filtros.contextoMinimo = Math.max(filtros.contextoMinimo ?? 0, minimo);
      const partes = [acao.capacidades.length ? t.regra.capacidades(acao.capacidades.join(', ')) : '', minimo !== null ? t.regra.contexto(t.tokens(minimo)) : ''].filter(Boolean);
      passos.push({ tipo: 'regra', estado: 'info', titulo: t.regra.titulo(regra.nome), detalhe: t.regra.exige(partes), regraId: regra.id });
    } else {
      preferir.push(acao.seletor);
      passos.push({ tipo: 'regra', estado: 'info', titulo: t.regra.titulo(regra.nome), detalhe: t.regra.prefere(acao.seletor.join(', ')), regraId: regra.id });
    }
  }
  if (!casaram.length) {
    const ativas = foto.regras.filter((r) => r.ativa).length;
    passos.push({ tipo: 'regra', estado: 'skip', titulo: t.regra.nenhuma, detalhe: t.regra.nenhumaSeAplicou(ativas) });
  }

  // 5. O que o CLIENTE pediu precisa estar liberado na chave (troca por modelo fixo ou regra é decisão do admin)
  if (origem === 'cliente' && !liberadoPelaChave(chave, pedido)) {
    const mensagem = pedido.tipo === 'combo' ? t.recusas.comboForaDaChave(pedido.modelo) : t.recusas.modeloForaDaChave(pedido.modelo);
    return bloquear({ http: 403, codigo: 'modelo_fora_da_chave', mensagem }, { pedido });
  }

  // 6. Estágios
  const brutos = estagiosDoPedido(pedido, foto, t, req.servico?.semModelo === true);
  if (!Array.isArray(brutos)) return bloquear(brutos, { pedido });
  const comboId = pedido.tipo === 'combo' ? pedido.modelo : null;

  // 7. Orçamento da chave
  const { budgetDayUsd, budgetMonthUsd, onBudget } = chave.limites;
  const estourou = (budgetDayUsd !== null && budgetDayUsd > 0 && req.gasto.diaUsd >= budgetDayUsd) || (budgetMonthUsd !== null && budgetMonthUsd > 0 && req.gasto.mesUsd >= budgetMonthUsd);
  if (estourou && onBudget === 'block') return bloquear({ http: 402, codigo: 'orcamento_esgotado', mensagem: t.recusas.orcamentoEsgotado(chave.nome) }, { pedido, comboId });
  const soSemCusto = estourou || budgetDayUsd === 0 || budgetMonthUsd === 0;
  if (estourou) passos.push({ tipo: 'regra', estado: 'info', titulo: t.orcamento.titulo, detalhe: t.orcamento.detalhe });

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
        excluidas.push({ ref, motivo: t.fora.escopo, foraDoEscopo: true });
        continue;
      }
      if (!seletorAceita(conta, seletor)) {
        fora(t.fora.seletor(seletor.join(', ')));
        continue;
      }
      if (!bruto.explicito && !req.servico?.semModelo && !provedor.modelos.includes(bruto.modelo) && !provedor.modelos.includes('*')) {
        fora(t.fora.naoServe(bruto.modelo));
        continue;
      }
      const nomeadaNoSeletor = seletor.some((p) => !p.startsWith('!') && seletorAceita(conta, [p]));
      if (!provedor.autoRoute && bruto.automatico && !nomeadaNoSeletor) {
        fora(t.fora.automatico);
        continue;
      }
      // A visão desmarcada no catálogo tira o modelo, mesmo que o motor mandasse a imagem.
      if (modelo && (req.temImagem || req.temVideo) && !modelo.capacidades.includes('vision')) {
        algumSemOAnexo = true;
        fora(t.fora.semVisao(modelo.nome));
        continue;
      }
      // Por provedor+modelo, inclusive fora do catálogo: sem isto o motor apagava o arquivo e o pedido seguia sem ele.
      let perdido: { tipo: TipoDeAnexo; como: ChegadaDoAnexo } | null = null;
      for (const tipo of req.anexos?.tipos ?? []) {
        const como = req.anexos!.chega(provedor, bruto.modelo, tipo);
        if (como !== 'chega') {
          perdido = { tipo, como };
          break;
        }
      }
      if (perdido) {
        algumSemOAnexo = true;
        const nome = t.anexo[perdido.tipo];
        fora(perdido.como === 'modelo' ? t.fora.naoLeAnexo(bruto.modelo, provedor.nome, nome) : t.fora.naoConverteAnexo(nome, provedor.nome));
        continue;
      }
      algumRecebeOsAnexos = true;
      if (req.servico) {
        if (!req.servico.serve(provedor)) {
          fora(t.fora.semServico(provedor.nome, req.servico.nome));
          continue;
        }
        algumFazOServico = true;
      }
      if (req.garanteSchema) {
        if (!req.garanteSchema(provedor)) {
          fora(t.fora.semSchema(provedor.nome));
          continue;
        }
        algumGaranteOSchema = true;
      }
      const faltando = modelo ? filtros.capacidades.filter((c) => !modelo.capacidades.includes(c)) : [];
      if (faltando.length) {
        fora(t.fora.semCapacidade(faltando.join(', ')));
        continue;
      }
      const contextoExigido = Math.max(filtros.contextoMinimo ?? 0, req.tokensDeEntrada);
      if (modelo && contextoExigido > modelo.contexto) {
        fora(t.fora.contexto(t.tokens(modelo.contexto), t.tokens(contextoExigido)));
        continue;
      }
      if (conta.status === 'paused') {
        fora(t.fora.pausada);
        continue;
      }
      if (conta.status === 'cooldown' && conta.cooldownAte !== null && conta.cooldownAte > req.agora) {
        fora(t.fora.emEspera(hora(conta.cooldownAte, foto.padroes), conta.ultimoErro));
        continue;
      }
      const esperaDoModelo = conta.esperasPorModelo[bruto.modelo];
      if (esperaDoModelo && esperaDoModelo.ate > req.agora) {
        fora(t.fora.modeloEmEspera(bruto.modelo, hora(esperaDoModelo.ate, foto.padroes), esperaDoModelo.erro));
        continue;
      }
      if (conta.status === 'error') {
        fora(t.fora.comErro(conta.ultimoErro));
        continue;
      }
      if (conta.circuito === 'open') {
        fora(t.fora.circuitoAberto);
        continue;
      }
      // Teto de simultâneas da conta: passou, o pedido vai para outra conta da rota (ou espera, se não houver outra).
      if (conta.maxSimultaneas > 0 && conta.emCurso >= conta.maxSimultaneas) {
        algumaLotada = true;
        fora(t.fora.lotada(conta.emCurso, conta.maxSimultaneas));
        continue;
      }
      const custoZero = provedor.tipo !== 'apikey';
      if (soSemCusto && !custoZero) {
        fora(t.fora.cobrada);
        continue;
      }
      entradas.push({ conta, provedor, estatistica: foto.estatisticas[id], custoZero });
    }

    const estrategia = estrategiaDoCliente ?? bruto.estrategia;
    const idDoAlvo = chaveDoAlvo(bruto.alvo, bruto.modelo);
    let ordenadas = ordenar(entradas, estrategia, { aleatorio: req.aleatorio, vezDoRodizio: req.rodizio(idDoAlvo), modelo, agora: req.agora, textos: t.posicao });
    // Circuito meio-aberto: ainda serve, mas vai para o fim (sondagem).
    ordenadas = [...ordenadas.filter((o) => o.conta.circuito !== 'half'), ...ordenadas.filter((o) => o.conta.circuito === 'half').map((o) => ({ ...o, motivo: t.posicao.emSondagem(o.motivo) }))];
    for (const preferido of [...preferir].reverse()) {
      const antes = ordenadas.filter((o) => seletorAceita(o.conta, preferido));
      ordenadas = [...antes.map((o) => ({ ...o, motivo: t.posicao.preferida(o.motivo) })), ...ordenadas.filter((o) => !antes.includes(o))];
    }
    if (bruto.sticky && req.sessao) {
      const lembrada = req.afinidade(idDoAlvo);
      const indice = ordenadas.findIndex((o) => o.conta.id === lembrada);
      if (indice > 0) {
        const [fixa] = ordenadas.splice(indice, 1);
        if (fixa) ordenadas.unshift({ ...fixa, motivo: t.posicao.afinidade });
      } else if (indice === 0 && ordenadas[0]) ordenadas[0] = { ...ordenadas[0], motivo: t.posicao.afinidade };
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
      detalhe: `${bruto.modelo} · ${rotuloDoAlvo(bruto.alvo, foto, t.estagio)} · ${estrategia} · ${t.estagio.candidatas(candidatas.length)}${excluidas.length ? `, ${t.estagio.fora(excluidas.length)}` : ''}`,
    });
  }

  if (!estagios.some((e) => e.candidatas.length)) {
    // Antes do schema: sem ninguém para o anexo, nenhuma conta chegou a ser conferida pelo schema.
    if (algumSemOAnexo && !algumRecebeOsAnexos) {
      const tipos: TipoDeAnexo[] = req.anexos?.tipos.length ? req.anexos.tipos : ['imagem'];
      return bloquear(
        { http: 400, codigo: 'anexo_sem_suporte', mensagem: t.recusas.semAnexo(tipos.map((x) => t.anexo[x]).join(', ')) },
        { pedido, comboId, regras: casaram.map((r) => r.id), estagios },
      );
    }
    if (req.servico && !algumFazOServico) {
      return bloquear(
        { http: 400, codigo: 'servico_sem_provedor', mensagem: t.recusas.semServico(req.servico.nome) },
        { pedido, comboId, regras: casaram.map((r) => r.id), estagios },
      );
    }
    if (req.garanteSchema && !algumGaranteOSchema) {
      return bloquear({ http: 400, codigo: 'schema_sem_garantia', mensagem: t.recusas.semSchema }, { pedido, comboId, regras: casaram.map((r) => r.id), estagios });
    }
    // Conta no teto de simultâneas vaga em instantes (esperar resolve); conta em espera de cota, não: essa fica no 503.
    if (algumaLotada) {
      return bloquear({ http: 429, codigo: 'conta_ocupada', mensagem: t.recusas.contasOcupadas }, { pedido, comboId, regras: casaram.map((r) => r.id), estagios });
    }
    const modelosDaRota = new Set(brutos.map((b) => b.modelo));
    const voltas = foto.contas.flatMap((c) => [
      ...(c.status === 'cooldown' && c.cooldownAte !== null && c.cooldownAte > req.agora ? [c.cooldownAte] : []),
      ...Object.entries(c.esperasPorModelo)
        .filter(([m, e]) => modelosDaRota.has(m) && e.ate > req.agora)
        .map(([, e]) => e.ate),
    ]);
    const volta = voltas.length ? hora(Math.min(...voltas), foto.padroes) : null;
    return bloquear({ http: 503, codigo: 'sem_rota', mensagem: t.recusas.semRota(volta) }, { pedido, comboId, regras: casaram.map((r) => r.id), estagios });
  }

  return plano({ pedido, comboId, regras: casaram.map((r) => r.id), estagios });
}
