// Estado VIVO das contas, em memória: espera, circuito, falhas seguidas, rodízio, afinidade de sessão e estatística
// (latência e tokens recentes). É o que muda a cada requisição; o banco recebe as mudanças de status de forma
// assíncrona (o painel e um reinício leem de lá), sem segurar a resposta ao cliente.
import { COTA_ALTA_PCT, pressao } from '@/engine/estrategias';
import type { EfeitoNaConta } from '@/engine/falhas';
import type { Conta, EsperaDoModelo, Estatistica, Foto } from '@/engine/tipos';
import { logDaArea } from '@/lib/log';
import { aceitoPeloBanco, db } from '@/server/db';
import { pedidosEmCurso } from '@/server/ocupacao';

const log = logDaArea('estado');

const AMOSTRAS_DE_LATENCIA = 50;
const JANELA_DE_TOKENS_MS = 5 * 3_600_000;
const VALIDADE_DA_AFINIDADE_MS = 3_600_000;

/** Conta que a sondagem confirma quando a espera acaba: 429 com renovação anunciada longe, ou circuito aberto. */
export type Sondar = { modelo: string; motivo: 'renovacao' | 'circuito' };

type Viva = {
  status?: Conta['status'];
  cooldownAte?: number | null;
  circuito?: Conta['circuito'];
  ultimoErro?: string | null;
  falhasSeguidas: number;
  sondar?: Sondar;
  /** Espera por modelo vinda daqui (por cima da do banco): `null` = o sucesso desmentiu a espera gravada. */
  esperas: Record<string, EsperaDoModelo | null>;
  latencias: number[];
  tokens: Array<{ em: number; n: number }>;
};

type Esperas = Record<string, EsperaDoModelo>;

/** A espera por modelo valendo: a do banco com a viva por cima, sem as desmentidas e sem as vencidas. */
function juntarEsperas(doBanco: Esperas, vivas: Record<string, EsperaDoModelo | null> | undefined, agora: number): Esperas {
  const r: Esperas = {};
  for (const [modelo, e] of Object.entries({ ...doBanco, ...vivas })) if (e && e.ate > agora) r[modelo] = e;
  return r;
}

export class EstadoVivo {
  private readonly contas = new Map<string, Viva>();
  private readonly rodizios = new Map<string, number>();
  private readonly afinidades = new Map<string, { contaId: string; ate: number }>();
  private readonly pendentes = new Map<string, Partial<Pick<Viva, 'status' | 'cooldownAte' | 'circuito' | 'ultimoErro'>> & { usadaEm?: number; esperas?: true }>();
  /** A espera por modelo do banco, como veio na última foto: a gravação manda o mapa inteiro (banco + viva). */
  private readonly esperasDoBanco = new Map<string, Esperas>();
  private gravando: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly gravar: (contaId: string, mudanca: Record<string, unknown>) => Promise<void> = gravarNoBanco) {}

  private viva(contaId: string): Viva {
    let v = this.contas.get(contaId);
    if (!v) {
      v = { falhasSeguidas: 0, esperas: {}, latencias: [], tokens: [] };
      this.contas.set(contaId, v);
    }
    return v;
  }

  /**
   * A foto do banco com o estado vivo por cima. Circuito aberto cuja espera passou vira meio-aberto (sondagem). Conta
   * em dia com uma janela de cota a partir de 90% aparece como "Cota alta" (derivado da cota lida, nunca gravado).
   */
  sobrepor(foto: Foto, agora: number): Foto {
    const contas = foto.contas.map((c) => {
      this.esperasDoBanco.set(c.id, c.esperasPorModelo);
      const v = this.contas.get(c.id);
      const mesclada: Conta = v
        ? {
            ...c,
            status: v.status ?? c.status,
            cooldownAte: v.cooldownAte !== undefined ? v.cooldownAte : c.cooldownAte,
            circuito: v.circuito ?? c.circuito,
            ultimoErro: v.ultimoErro !== undefined ? v.ultimoErro : c.ultimoErro,
            esperasPorModelo: juntarEsperas(c.esperasPorModelo, v.esperas, agora),
            emCurso: pedidosEmCurso(c.id),
          }
        : { ...c, esperasPorModelo: juntarEsperas(c.esperasPorModelo, undefined, agora), emCurso: pedidosEmCurso(c.id) };
      const comCota: Conta = mesclada.status === 'ok' && pressao(mesclada) >= COTA_ALTA_PCT ? { ...mesclada, status: 'warn' } : mesclada;
      if (comCota.circuito === 'open' && comCota.status !== 'error' && comCota.cooldownAte !== null && comCota.cooldownAte <= agora) {
        return { ...comCota, circuito: 'half' as const };
      }
      return comCota;
    });
    const estatisticas: Record<string, Estatistica> = {};
    for (const [id, v] of this.contas) estatisticas[id] = this.estatistica(v, agora);
    return { ...foto, contas, estatisticas };
  }

  private estatistica(v: Viva, agora: number): Estatistica {
    const ordenadas = [...v.latencias].sort((a, b) => a - b);
    const p95 = ordenadas.length ? (ordenadas[Math.min(ordenadas.length - 1, Math.floor(ordenadas.length * 0.95))] ?? null) : null;
    const tokens5h = v.tokens.filter((t) => agora - t.em < JANELA_DE_TOKENS_MS).reduce((s, t) => s + t.n, 0);
    return { p95Ms: p95, tokens5h };
  }

  rodizio(chaveDoAlvo: string): number {
    return this.rodizios.get(chaveDoAlvo) ?? 0;
  }

  avancarRodizio(chaveDoAlvo: string): void {
    this.rodizios.set(chaveDoAlvo, this.rodizio(chaveDoAlvo) + 1);
  }

  afinidade(sessao: string, chaveDoAlvo: string, agora: number): string | null {
    const a = this.afinidades.get(`${sessao}|${chaveDoAlvo}`);
    return a && a.ate > agora ? a.contaId : null;
  }

  lembrar(sessao: string, chaveDoAlvo: string, contaId: string, agora: number): void {
    this.afinidades.set(`${sessao}|${chaveDoAlvo}`, { contaId, ate: agora + VALIDADE_DA_AFINIDADE_MS });
    if (this.afinidades.size > 20_000) {
      for (const [k, a] of this.afinidades) if (a.ate <= agora) this.afinidades.delete(k);
    }
  }

  falhasSeguidas(contaId: string): number {
    return this.viva(contaId).falhasSeguidas;
  }

  /**
   * Falha numa tentativa: conta a falha (5xx/tempo) e aplica o efeito que o motor decidiu. Com o modelo, marca a conta
   * para a sondagem quando o efeito pede confirmação (renovação anunciada longe, circuito aberto); a marca só sai num
   * sucesso, então um 429 seguinte sem a hora anunciada não a apaga. Efeito por modelo (cota, 403) põe em espera SÓ
   * aquele modelo: a conta segue servindo os outros.
   */
  registrarFalha(contaId: string, efeito: EfeitoNaConta | null, contaComoFalhaSeguida: boolean, modelo?: string): void {
    const v = this.viva(contaId);
    if (contaComoFalhaSeguida) v.falhasSeguidas += 1;
    if (!efeito) return;
    if (modelo && efeito.renovacaoAnunciada) v.sondar = { modelo, motivo: 'renovacao' };
    else if (modelo && efeito.circuito === 'open' && efeito.status !== 'error') v.sondar = { modelo, motivo: 'circuito' };
    if (efeito.porModelo && modelo && efeito.cooldownAte !== undefined) {
      v.esperas[modelo] = { ate: efeito.cooldownAte, erro: efeito.ultimoErro };
      v.ultimoErro = efeito.ultimoErro;
      this.agendar(contaId, { ultimoErro: efeito.ultimoErro, esperas: true });
      return;
    }
    const mudanca: Partial<Viva> = { ultimoErro: efeito.ultimoErro };
    if (efeito.status) mudanca.status = efeito.status;
    if (efeito.cooldownAte !== undefined) mudanca.cooldownAte = efeito.cooldownAte;
    if (efeito.circuito) mudanca.circuito = efeito.circuito;
    Object.assign(v, mudanca);
    this.agendar(contaId, mudanca);
  }

  /**
   * Sucesso: zera falhas e anota a latência (`null` = não mede: resposta sem stream). Limpa só o que o sucesso desmente (espera da conta, espera DO MODELO
   * servido, erro, circuito): `warn` (cota alta, da leitura de cota) e a espera dos outros modelos continuam valendo.
   */
  registrarSucesso(contaId: string, agora: number, latenciaMs: number | null, atual: Pick<Conta, 'status' | 'circuito'>, modelo?: string): void {
    const v = this.viva(contaId);
    if (latenciaMs !== null) {
      v.latencias.push(latenciaMs);
      if (v.latencias.length > AMOSTRAS_DE_LATENCIA) v.latencias.shift();
    }
    this.desmentir(contaId, v, atual, modelo);
    this.agendar(contaId, { usadaEm: agora });
  }

  /** A sondagem confirmou que a conta voltou: limpa como um sucesso, sem entrar na latência (a sonda é mínima). */
  sondagemConfirmou(contaId: string, atual: Pick<Conta, 'status' | 'circuito'>, modelo?: string): void {
    this.desmentir(contaId, this.viva(contaId), atual, modelo);
  }

  private desmentir(contaId: string, v: Viva, atual: Pick<Conta, 'status' | 'circuito'>, modelo?: string): void {
    if (modelo && (v.esperas[modelo] || this.esperasDoBanco.get(contaId)?.[modelo])) {
      v.esperas[modelo] = null;
      this.agendar(contaId, { esperas: true });
    }
    const desmentido = v.falhasSeguidas > 0 || atual.circuito !== 'closed' || atual.status === 'cooldown' || atual.status === 'error';
    v.falhasSeguidas = 0;
    delete v.sondar;
    if (!desmentido) return;
    const status = atual.status === 'cooldown' || atual.status === 'error' ? 'ok' : atual.status;
    Object.assign(v, { status, circuito: 'closed', cooldownAte: null, ultimoErro: null });
    this.agendar(contaId, { status, circuito: 'closed', cooldownAte: null, ultimoErro: null });
  }

  /**
   * Contas a sondar agora (na foto JÁ sobreposta): marcadas por uma falha, com a espera vencida e ainda sem um
   * sucesso que desmentisse. Pausada e conta pedindo login (erro) ficam de fora.
   */
  paraSondar(foto: Foto, agora: number): Array<Sondar & { contaId: string }> {
    const r: Array<Sondar & { contaId: string }> = [];
    for (const c of foto.contas) {
      const v = this.contas.get(c.id);
      const s = v?.sondar;
      if (!v || !s || c.status === 'paused' || c.status === 'error') continue;
      if (c.cooldownAte !== null && c.cooldownAte > agora) continue;
      if (s.motivo === 'circuito') {
        if (c.circuito !== 'closed') r.push({ contaId: c.id, ...s });
        continue;
      }
      // Renovação anunciada: a espera do modelo venceu e nenhum sucesso a desmentiu (ou a da conta inteira, legado).
      const doModelo = v.esperas[s.modelo];
      if (doModelo ? doModelo.ate <= agora : c.status === 'cooldown') r.push({ contaId: c.id, ...s });
    }
    return r;
  }

  registrarTokens(contaId: string, agora: number, n: number): void {
    if (n <= 0) return;
    const v = this.viva(contaId);
    v.tokens.push({ em: agora, n });
    v.tokens = v.tokens.filter((t) => agora - t.em < JANELA_DE_TOKENS_MS);
  }

  /** Esquece o estado vivo de uma conta (ex.: a conta foi removida, ou nos testes). */
  esquecer(contaId: string): void {
    this.contas.delete(contaId);
    this.pendentes.delete(contaId);
  }

  /**
   * O admin mudou o status da conta no painel (pausou, religou, trocou a credencial): vale o que está no banco. Tira
   * a sobreposição de status, espera, circuito e erro, e a gravação pendente deles (senão uma falha de segundos atrás
   * desfaria a pausa ao chegar no banco). Latência e tokens recentes ficam: continuam sendo verdade.
   */
  redefinir(contaId: string): void {
    const v = this.contas.get(contaId);
    if (v) {
      delete v.status;
      delete v.cooldownAte;
      delete v.circuito;
      delete v.ultimoErro;
      delete v.sondar;
      v.esperas = {};
      v.falhasSeguidas = 0;
    }
    const p = this.pendentes.get(contaId);
    if (p?.usadaEm !== undefined) this.pendentes.set(contaId, { usadaEm: p.usadaEm });
    else this.pendentes.delete(contaId);
  }

  /** No desligamento a mudança vai ao banco na hora (o lote de 0,5 s se perderia com a saída do processo). */
  gravarNaHora = false;

  private agendar(contaId: string, mudanca: Record<string, unknown>): void {
    this.pendentes.set(contaId, { ...this.pendentes.get(contaId), ...mudanca });
    if (this.gravarNaHora) void this.descarregar();
    else this.gravando ??= setTimeout(() => void this.descarregar(), 500);
  }

  private emSerie: Promise<void> = Promise.resolve();

  /**
   * Grava no banco as mudanças acumuladas (também chamado nos testes, para não depender do temporizador). Em série: duas
   * gravações da mesma conta ao mesmo tempo podiam chegar fora de ordem e deixar no banco o estado mais velho ("em
   * espera" por cima de "voltou"); e quem chamava não esperava a que o temporizador já tinha começado.
   */
  descarregar(): Promise<void> {
    const gravar = () => this.gravarPendentes();
    this.emSerie = this.emSerie.then(gravar, gravar);
    return this.emSerie;
  }

  private async gravarPendentes(): Promise<void> {
    if (this.gravando) clearTimeout(this.gravando);
    this.gravando = null;
    const lote = [...this.pendentes];
    this.pendentes.clear();
    const agora = Date.now();
    await Promise.all(
      lote.map(async ([contaId, m]) => {
        const dados: Record<string, unknown> = {};
        if (m.status !== undefined) dados.status = m.status;
        if (m.cooldownAte !== undefined) dados.cooldownUntil = m.cooldownAte === null ? null : new Date(m.cooldownAte);
        if (m.circuito !== undefined) dados.circuit = m.circuito;
        if (m.ultimoErro !== undefined) dados.lastError = m.ultimoErro;
        if (m.usadaEm !== undefined) dados.lastUsedAt = new Date(m.usadaEm);
        // O mapa inteiro (banco + viva), sem as vencidas: a coluna é um Json só.
        if (m.esperas) dados.modelCooldowns = juntarEsperas(this.esperasDoBanco.get(contaId) ?? {}, this.contas.get(contaId)?.esperas, agora);
        try {
          // O nome do modelo (chave das esperas) vem do cliente e o erro vem do provedor: um NUL ou meio emoji ali fazia
          // o banco recusar TODA gravação desta conta até a espera vencer (o mapa vai inteiro a cada vez).
          await this.gravar(contaId, aceitoPeloBanco(dados));
        } catch (erro) {
          log.warn({ contaId, erro: (erro as Error).message }, 'não foi possível gravar o estado da conta');
        }
      }),
    );
  }
}

async function gravarNoBanco(contaId: string, dados: Record<string, unknown>): Promise<void> {
  await db().account.updateMany({ where: { id: contaId }, data: dados });
}

const globalComEstado = globalThis as typeof globalThis & { __mrEstado?: EstadoVivo };

export function estadoVivo(): EstadoVivo {
  globalComEstado.__mrEstado ??= new EstadoVivo();
  return globalComEstado.__mrEstado;
}
