// A parte pura do construtor de combo: que contas servem um modelo, para onde o alvo vai quando o modelo muda e como
// nasce o estágio seguinte. Sem React, para ser testada sozinha. O critério é o do servidor, que recusa estágio sem
// conta válida (`contasQueServem`, em `src/server/painel/combos.ts`).
import type { DadosDoConstrutor, EstagioDoCombo } from '@/server/painel/combos';

export type Alvo = EstagioDoCombo['alvo'];

/** O alvo mudou sozinho, porque o anterior não tinha conta para o modelo escolhido. */
export type Ajuste = { de: Alvo; para: Alvo };

export function leitorDoConstrutor(dados: DadosDoConstrutor) {
  const contas = new Map(dados.provedores.flatMap((p) => p.contas.map((c) => [c.id, { ...c, provedorId: p.id, provedorNome: p.nome }] as const)));
  const provedor = (id: string) => dados.provedores.find((p) => p.id === id);
  const pool = (id: string) => dados.pools.find((p) => p.id === id);

  /** O provedor lista o modelo (ou serve qualquer um, com `*`). Sem modelo escolhido, ninguém serve. */
  const serve = (provedorId: string, modelo: string): boolean => {
    const p = provedor(provedorId);
    return Boolean(modelo) && Boolean(p) && (p!.modelos.includes(modelo) || p!.modelos.includes('*'));
  };
  const servem = (modelo: string) => dados.provedores.filter((p) => serve(p.id, modelo));
  /** Provedores que servem o modelo E têm conta conectada: os únicos que dão um estágio válido. */
  const servemComConta = (modelo: string) => servem(modelo).filter((p) => p.contas.length > 0);

  const contasDoAlvo = (a: Alvo): string[] => (a.type === 'pool' ? (pool(a.id)?.membros ?? []) : a.type === 'provider' ? (provedor(a.id)?.contas.map((c) => c.id) ?? []) : a.ids);
  /** As contas do alvo que existem e cujo provedor serve o modelo. */
  const validas = (alvo: Alvo, modelo: string): string[] => contasDoAlvo(alvo).filter((id) => contas.has(id) && serve(contas.get(id)!.provedorId, modelo));

  /** O primeiro pool com conta que sirva o modelo. */
  const poolQueServe = (modelo: string) => dados.pools.find((p) => validas({ type: 'pool', id: p.id }, modelo).length > 0);

  /**
   * O alvo do estágio depois de trocar o modelo. Enquanto o alvo tiver UMA conta que sirva, ele fica; sem nenhuma,
   * passa ao primeiro que serve, do mesmo tipo quando dá (outro pool, outro provedor, as contas de quem serve), e
   * devolve o ajuste para a tela avisar. "Contas escolhidas" sem nada marcado fica como está: a pessoa ainda está
   * escolhendo. Se ninguém serve o modelo, nada muda (a prévia do estágio já diz que não há conta válida).
   */
  function alvoParaOModelo(alvo: Alvo, modelo: string): { alvo: Alvo; ajuste: Ajuste | null } {
    const fica = { alvo, ajuste: null };
    if (!modelo || validas(alvo, modelo).length > 0) return fica;
    if (alvo.type === 'accounts' && alvo.ids.length === 0) return fica;
    const outroPool = alvo.type === 'pool' ? poolQueServe(modelo) : undefined;
    const quemServe = servemComConta(modelo)[0];
    const para: Alvo | null = outroPool
      ? { type: 'pool', id: outroPool.id }
      : !quemServe
        ? null
        : alvo.type === 'accounts'
          ? { type: 'accounts', ids: quemServe.contas.map((c) => c.id) }
          : { type: 'provider', id: quemServe.id };
    return para ? { alvo: para, ajuste: { de: alvo, para } } : fica;
  }

  /** O alvo com que um tipo começa, para o modelo do estágio: o primeiro pool ou provedor que serve; nas contas escolhidas, as que o alvo atual já alcançava. */
  function alvoDoTipo(tipo: Alvo['type'], atual: Alvo, modelo: string): Alvo {
    if (tipo === atual.type) return atual;
    if (tipo === 'pool') return { type: 'pool', id: (poolQueServe(modelo) ?? dados.pools[0])?.id ?? '' };
    if (tipo === 'provider') return { type: 'provider', id: (servemComConta(modelo)[0] ?? servem(modelo)[0] ?? dados.provedores[0])?.id ?? '' };
    return { type: 'accounts', ids: validas(atual, modelo) };
  }

  /**
   * O modelo e o alvo com que o próximo estágio nasce. O caso comum é a reserva do mesmo modelo: vem o modelo do
   * último estágio e o próximo provedor que o serve e que os estágios anteriores (com esse modelo) ainda não usam.
   * Se todos já estão na linha, repetir o modelo não acrescenta nada: o estágio nasce sem modelo, para outro ser
   * escolhido.
   */
  function proximoEstagio(estagios: ReadonlyArray<Pick<EstagioDoCombo, 'modelo' | 'alvo'>>): { modelo: string; alvo: Alvo } {
    const modelo = estagios.at(-1)?.modelo ?? '';
    const usados = new Set(estagios.filter((e) => e.modelo === modelo).flatMap((e) => validas(e.alvo, e.modelo).map((id) => contas.get(id)!.provedorId)));
    const livre = servemComConta(modelo).find((p) => !usados.has(p.id));
    if (livre) return { modelo, alvo: { type: 'provider', id: livre.id } };
    return { modelo: '', alvo: { type: 'provider', id: dados.provedores[0]?.id ?? '' } };
  }

  return { contas, provedor, pool, serve, servem, contasDoAlvo, validas, alvoParaOModelo, alvoDoTipo, proximoEstagio };
}

export type LeitorDoConstrutor = ReturnType<typeof leitorDoConstrutor>;
