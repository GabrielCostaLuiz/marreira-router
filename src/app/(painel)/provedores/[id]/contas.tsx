'use client';
// Tabela de contas do provedor e o que se faz com cada uma: editar, pausar/religar (aviso leve: é um toque), mover a
// prioridade, trocar a credencial e remover (com o apelido digitado: não tem volta).
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { MenuDeAcoes, type ItemDoMenu } from '@/components/menu-de-acoes';
import { EsperasDosModelos, EstadoDaConta, EstadoDoCircuito, Medidor } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasContas } from '@/i18n/contas';
import { rico } from '@/i18n/rico';
import type { DetalheDoProvedor } from '@/server/painel/provedores';
import type { MetodoDeConexao } from '@/upstream/catalogo';
import { acaoEditarConta, acaoMoverConta, acaoPausarConta, acaoReligarConta, acaoRemoverConta, acaoTestarConta, acaoTrocarCredencial } from '../acoes';
import { LoginDaConta } from '../login';
import { DialogoDeReset, ResetsDaConta } from './resets';
import type { TipoDeReset } from '@/lib/resets';

/** Provedor que entra pelo login da assinatura: a conta pode "entrar de novo" (sessão vencida, conta pedindo login). */
export type LoginDoProvedor = { upstreamId: string; nome: string } | null;

function DialogoDeLogin({ conta, prefixo, login, aoFechar }: { conta: Conta | null; prefixo: string; login: NonNullable<LoginDoProvedor>; aoFechar: () => void }) {
  const t = useTextos(textosDasContas);
  const comum = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar } = useResultado();
  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-relogin">
      {conta ? (
        <>
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-relogin">{rico(t.login.titulo(`${prefixo}@${conta.alias}`))}</h2>
              <p>{t.login.texto}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={comum.fechar} onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <LoginDaConta
            key={conta.id}
            upstreamId={login.upstreamId}
            nome={login.nome}
            prefixo={prefixo}
            contaId={conta.id}
            aoCancelar={aoFechar}
            aoConcluir={(r) => {
              aoFechar();
              mostrar({ ok: true, titulo: t.login.renovado, mensagem: rico(t.login.voltou(r.ref)) });
              roteador.refresh();
            }}
          />
        </>
      ) : null}
    </Dialogo>
  );
}

type Conta = DetalheDoProvedor['contas'][number];
export type Permissoes = { editar: boolean; operar: boolean };

const lista = (texto: string) =>
  texto
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function DialogoDeEdicao({ conta, prefixo, cobraPorUso, aoFechar }: { conta: Conta | null; prefixo: string; cobraPorUso: boolean; aoFechar: () => void }) {
  const t = useTextos(textosDasContas);
  const comum = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conta || !conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const teto = String(fd.get('teto') ?? '').trim().replace(',', '.');
    const r = await chamar(async () => await acaoEditarConta(conta.id, {
      rotulo: String(fd.get('rotulo') ?? '').trim(),
      etiquetas: lista(String(fd.get('etiquetas') ?? '')),
      peso: Number(fd.get('peso') ?? 100),
      maxSimultaneas: Number(String(fd.get('simultaneas') ?? '').trim() || 0),
      tetoMensalUsd: cobraPorUso ? (teto ? Number(teto) : null) : conta.tetoMensalUsd,
    }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? comum.naoFoiPossivelSalvar, mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: t.edicao.salva, mensagem: rico(t.edicao.atualizada(`${prefixo}@${conta.alias}`)) });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-editar-conta">
      {conta ? (
        <form noValidate onSubmit={salvar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-editar-conta">{rico(t.edicao.titulo(`${prefixo}@${conta.alias}`))}</h2>
              <p>{t.edicao.texto}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={comum.fechar} onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="e-rotulo">{t.edicao.nomeDeExibicao}</label>
                <input className="input" id="e-rotulo" name="rotulo" maxLength={60} defaultValue={conta.rotulo} />
              </div>
              <div className="field span-2">
                <label htmlFor="e-tags">{t.edicao.etiquetas}</label>
                <input className="input input--mono" id="e-tags" name="etiquetas" defaultValue={conta.etiquetas.join(', ')} autoComplete="off" spellCheck={false} />
                <span className="field__hint">{rico(t.edicao.etiquetasDica)}</span>
              </div>
              <div className="field">
                <label htmlFor="e-peso">
                  {t.edicao.peso} <span className="field__req">*</span>
                </label>
                <input className="input" id="e-peso" name="peso" type="number" min={0} max={100} step={1} required defaultValue={conta.peso} />
                <span className="field__hint">{t.edicao.pesoDica}</span>
              </div>
              <div className="field">
                <label htmlFor="e-simultaneas">{t.edicao.simultaneas}</label>
                <input className="input" id="e-simultaneas" name="simultaneas" type="number" min={0} max={100} step={1} inputMode="numeric" placeholder={t.edicao.semLimite} defaultValue={conta.maxSimultaneas || ''} />
                <span className="field__hint">{t.edicao.simultaneasDica}</span>
              </div>
              {cobraPorUso ? (
                <div className="field">
                  <label htmlFor="e-teto">{t.edicao.teto}</label>
                  <input className="input" id="e-teto" name="teto" type="number" min={0} step="1" inputMode="decimal" placeholder={t.edicao.semTeto} defaultValue={conta.tetoMensalUsd ?? ''} />
                </div>
              ) : null}
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar}>
              {comum.cancelar}
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              {enviando ? comum.salvando : t.edicao.salvar}
            </button>
          </footer>
        </form>
      ) : null}
    </Dialogo>
  );
}

function DialogoDeCredencial({ conta, prefixo, metodo, aoFechar }: { conta: Conta | null; prefixo: string; metodo: MetodoDeConexao | null; aoFechar: () => void }) {
  const t = useTextos(textosDasContas);
  const comum = useTextos(textosComuns);
  const { identificacao } = useRotulos();
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const local = metodo === 'servidor-local';

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conta || !conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const r = await chamar(async () => await acaoTrocarCredencial(conta.id, local ? { tipo: 'servidor-local', url: String(fd.get('url') ?? '').trim() } : { tipo: 'chave', valor: String(fd.get('chave') ?? '').trim() }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.credencial.falhou, mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: local ? t.credencial.enderecoTrocado : t.credencial.chaveTrocada, mensagem: rico(t.credencial.voltou(`${prefixo}@${conta.alias}`)) });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-credencial">
      {conta ? (
        <form noValidate onSubmit={salvar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-credencial">{rico(local ? t.credencial.tituloEndereco(`${prefixo}@${conta.alias}`) : t.credencial.tituloChave(`${prefixo}@${conta.alias}`))}</h2>
              <p>{local ? t.credencial.textoEndereco : t.credencial.textoChave}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={comum.fechar} onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            {local ? (
              <div className="field">
                <label htmlFor="t-url">
                  {t.credencial.enderecoDoServidor} <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id="t-url" name="url" type="url" required defaultValue={conta.identificacao ?? ''} spellCheck={false} />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="t-chave">
                  {t.credencial.chaveNova} <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id="t-chave" name="chave" type="password" required minLength={8} autoComplete="off" spellCheck={false} placeholder={t.credencial.chaveExemplo} />
                <span className="field__hint">{t.credencial.atual(conta.identificacao && identificacao(conta.identificacao))}</span>
              </div>
            )}
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar}>
              {comum.cancelar}
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="refresh" />
              {enviando ? t.credencial.trocando : local ? t.credencial.trocarEndereco : t.credencial.trocarChave}
            </button>
          </footer>
        </form>
      ) : null}
    </Dialogo>
  );
}

export function TabelaDeContas({
  contas,
  prefixo,
  ponderada,
  cobraPorUso,
  metodo,
  login,
  reset,
  permissoes,
  agora,
}: {
  contas: Conta[];
  prefixo: string;
  ponderada: boolean;
  cobraPorUso: boolean;
  /** Troca de chave ou de endereço (null = o provedor não usa nenhum dos dois; o login da assinatura vai em `login`). */
  metodo: MetodoDeConexao | null;
  login: LoginDoProvedor;
  /** Provedor que informa resets de limite (null = não informa). */
  reset: TipoDeReset | null;
  permissoes: Permissoes;
  agora: number;
}) {
  const t = useTextos(textosDasContas);
  const comum = useTextos(textosComuns);
  const { daqui, ha, ms, num, pct, plural, tokens } = useFormato();
  const { identificacao, janelaDeCota } = useRotulos();
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState<Conta | null>(null);
  const [trocando, setTrocando] = useState<Conta | null>(null);
  const [entrando, setEntrando] = useState<Conta | null>(null);
  const [resetando, setResetando] = useState<Conta | null>(null);
  const ref = (c: Conta) => `${prefixo}@${c.alias}`;

  function rotuloDeReligar(c: Conta): string | null {
    if (c.status === 'paused') return t.acoes.retomar;
    if (c.status === 'cooldown') return t.acoes.tirarDaEspera;
    if (c.status === 'error') return comum.tentarDeNovo;
    if (c.circuito !== 'closed') return t.acoes.fecharCircuito;
    return null;
  }

  async function umToque(acao: Promise<{ ok: boolean; mensagem?: string }>, sucesso: string) {
    const r = await acao;
    if (!r.ok) return avisar(r.mensagem ?? t.acoes.naoDeuCerto, 'stop');
    avisar(sucesso);
    roteador.refresh();
  }

  /** Testar conta: chama o provedor de verdade (até 30 s), aplica o resultado à rota e lê a cota. */
  async function testar(c: Conta) {
    avisar(t.testar.testando(ref(c)));
    const r = await tentar(() => acaoTestarConta(c.id));
    roteador.refresh();
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.testar.naoFoiPossivel, mensagem: r.mensagem });
    const teste = r.dados;
    if (teste.ok && teste.vozes) {
      // Provedor de fala (ElevenLabs): o teste é a lista de vozes, sem gastar crédito; o id vai em `voice`.
      const vozes = teste.vozes;
      return mostrar({
        ok: true,
        titulo: t.testar.respondeu(teste.ref),
        mensagem: (
          <div className="stack-3">
            <p>{t.testar.vozes.aceita(ms(teste.latenciaMs), teste.semVozes ? null : plural(vozes.length, ...t.testar.vozes.disponiveis))}</p>
            {teste.semVozes ? (
              <p className="t-muted">
                {t.testar.vozes.semListaAntes}
                {teste.semVozes}
                {rico(t.testar.vozes.semListaDepois)}
              </p>
            ) : null}
            {vozes.length ? (
              <>
                <p className="t-muted">{rico(t.testar.vozes.usoDoId(`${teste.ref.split('@')[0]}/eleven_v4`))}</p>
                <dl className="kv">
                  {vozes.slice(0, 8).map((v) => (
                    <div key={v.id} className="kv-par">
                      <dt>{v.nome}</dt>
                      <dd>
                        <code>{v.id}</code>
                        {v.idioma ? ` · ${v.idioma}` : ''}
                      </dd>
                    </div>
                  ))}
                </dl>
                {vozes.length > 8 ? <p className="t-muted">{t.testar.vozes.maisVozes(num(vozes.length - 8))}</p> : null}
              </>
            ) : null}
          </div>
        ),
      });
    }
    if (teste.ok) {
      return mostrar({
        ok: true,
        titulo: t.testar.respondeu(teste.ref),
        mensagem: (
          <div className="stack-3">
            <p>{rico(t.testar.respondeuCom(ms(teste.latenciaMs), teste.modelo))}</p>
            {teste.cota?.length ? (
              <ul className="stack-2">
                {teste.cota.map((q) => (
                  <li key={q.rotulo}>
                    <strong>{janelaDeCota(q.rotulo)}</strong>: {t.cota.usado(pct(q.usadoPct))}
                    {q.usado !== null && q.total !== null ? ` (${t.cota.detalhe(num(q.usado), num(q.total))})` : ''}
                    {q.renovaEm ? `, ${t.cota.renova(daqui(q.renovaEm, teste.em))}` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-muted">{teste.semCota ?? t.testar.semJanelaDeCota}</p>
            )}
          </div>
        ),
      });
    }
    mostrar({
      ok: false,
      titulo: t.testar.naoRespondeu(teste.ref),
      mensagem: (
        <div className="stack-3">
          <p>
            <code>{teste.modelo}</code> · {teste.status || t.testar.falha.semResposta} · {teste.mensagem}
          </p>
          <p>{teste.pedeLogin ? t.testar.falha.pedeLogin : teste.esperaAte ? (teste.soOModelo ? t.testar.falha.soOModelo(teste.modelo, daqui(teste.esperaAte, teste.em)) : t.testar.falha.contaEmEspera(daqui(teste.esperaAte, teste.em))) : t.testar.falha.registrada}</p>
        </div>
      ),
    });
  }

  async function remover(c: Conta) {
    const sim = await confirmar({
      titulo: t.remocao.titulo(ref(c)),
      mensagem: t.remocao.mensagem,
      rotulo: t.acoes.remover,
      perigo: true,
      digitar: c.alias,
    });
    if (!sim) return;
    const r = await tentar(() => acaoRemoverConta(c.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? comum.naoFoiPossivelRemover, mensagem: r.mensagem });
    const onde = [
      r.dados.chaves ? plural(r.dados.chaves, ...comum.plural.chave) : null,
      r.dados.pools ? plural(r.dados.pools, ...t.remocao.pools) : null,
      r.dados.combos ? plural(r.dados.combos, ...t.remocao.combosOuVirtuais) : null,
    ].filter((x): x is string => x !== null);
    mostrar({
      ok: true,
      titulo: t.remocao.removida,
      mensagem: rico(t.remocao.resultado(r.dados.ref, onde.length ? t.remocao.lista(onde) : null)),
    });
    roteador.refresh();
  }

  function itens(c: Conta): ItemDoMenu[] {
    const religar = rotuloDeReligar(c);
    const operar: ItemDoMenu[] = permissoes.operar
      ? [
          ...(religar ? [{ rotulo: religar, icone: 'play' as const, aoEscolher: () => void umToque(tentar(() => acaoReligarConta(c.id)), t.acoes.deVoltaARota(ref(c))) }] : []),
          { rotulo: t.acoes.testar, icone: 'flask' as const, aoEscolher: () => void testar(c) },
          ...(c.status !== 'paused' ? [{ rotulo: t.acoes.pausar, icone: 'pause' as const, aoEscolher: () => void umToque(tentar(() => acaoPausarConta(c.id)), t.acoes.pausada(ref(c))) }] : []),
        ]
      : [];
    const editar: ItemDoMenu[] = permissoes.editar
      ? [
          { rotulo: comum.editar, icone: 'pencil', aoEscolher: () => setEditando(c) },
          ...(login ? [{ rotulo: t.acoes.entrarDeNovo, icone: 'refresh' as const, aoEscolher: () => setEntrando(c) }] : []),
          ...(metodo === 'chave' || metodo === 'servidor-local' ? [{ rotulo: metodo === 'chave' ? t.credencial.trocarChave : t.credencial.trocarEndereco, icone: 'key' as const, aoEscolher: () => setTrocando(c) }] : []),
          '-',
          { rotulo: t.acoes.remover, icone: 'trash', perigo: true, aoEscolher: () => void remover(c) },
        ]
      : [];
    return [...operar, ...(operar.length && editar.length ? (['-'] as ItemDoMenu[]) : []), ...editar];
  }

  return (
    <>
      <table className="table table--accounts">
        <thead>
          <tr>
            <th>{t.tabela.conta}</th>
            <th>{t.tabela.planoEEstado}</th>
            <th>{t.tabela.cotas}</th>
            <th>{t.tabela.prioridade}</th>
            <th className="num">{t.tabela.latencia}</th>
            <th className="num">{t.tabela.ultimas24h}</th>
            <th>{t.tabela.ultimoUso}</th>
            <th>
              <span className="sr-only">{comum.acoes}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {contas.map((c, i) => {
            const menu = itens(c);
            return (
              <tr key={c.id}>
                <td>
                  <div className="cell-main">
                    <strong className="t-mono">{c.alias}</strong>
                    <span>{[c.rotulo !== c.alias ? c.rotulo : null, c.identificacao && identificacao(c.identificacao)].filter(Boolean).join(' · ') || '—'}</span>
                  </div>
                  {c.ultimoErro && c.status !== 'ok' ? (
                    <p className="t-xs t-stop acc-err" title={c.ultimoErro}>
                      {c.ultimoErro}
                    </p>
                  ) : null}
                  {c.etiquetas.length ? (
                    <div className="chip-list acc-tags">
                      {c.etiquetas.map((etiqueta) => (
                        <span key={etiqueta} className="chip">
                          <Icone nome="tag" />
                          {etiqueta}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </td>
                <td>
                  <div className="stack-2">
                    <span>{c.plano ?? '—'}</span>
                    <EstadoDaConta status={c.status} volta={c.cooldownAte ? daqui(c.cooldownAte, agora) : null} />
                    <EsperasDosModelos esperas={c.esperasPorModelo} agora={agora} />
                    {c.circuito !== 'closed' ? <EstadoDoCircuito circuito={c.circuito} comNome /> : null}
                    {c.tokenExpiraEm ? <span className="t-xs t-faint">{t.tabela.tokenRenova(daqui(c.tokenExpiraEm, agora))}</span> : null}
                  </div>
                </td>
                <td className="td-quota">
                  {c.cotas.length ? (
                    <div className="stack-2">
                      {c.cotas.map((q) => (
                        <Medidor
                          key={q.rotulo}
                          rotulo={janelaDeCota(q.rotulo)}
                          usado={q.usadoPct}
                          direita={q.renovaEm ? t.cota.renova(daqui(q.renovaEm, agora)) : undefined}
                          detalhe={q.usado !== null && q.total !== null ? t.cota.detalhe(num(q.usado), num(q.total)) : undefined}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="t-faint t-sm">{t.tabela.semJanela}</span>
                  )}
                  {reset ? <ResetsDaConta conta={c} refDaConta={ref(c)} tipo={reset} podeUsar={permissoes.editar} agora={agora} aoUsar={() => setResetando(c)} /> : null}
                </td>
                <td className="min">
                  <div className="prio">
                    {permissoes.operar ? (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.tabela.subirPrioridade(ref(c))} disabled={i === 0} onClick={() => void umToque(tentar(() => acaoMoverConta(c.id, 'subir')), t.acoes.subiu(ref(c)))}>
                        <Icone nome="chevron-up" />
                      </button>
                    ) : null}
                    <span className="t-mono">{i + 1}</span>
                    {permissoes.operar ? (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.tabela.descerPrioridade(ref(c))} disabled={i === contas.length - 1} onClick={() => void umToque(tentar(() => acaoMoverConta(c.id, 'descer')), t.acoes.desceu(ref(c)))}>
                        <Icone nome="chevron-down" />
                      </button>
                    ) : null}
                  </div>
                  {ponderada ? <span className="t-xs t-faint">{t.tabela.peso(c.peso)}</span> : null}
                </td>
                <td className="num">
                  {c.p50 !== null ? (
                    <span className="cell-main">
                      <strong>{ms(c.p50)}</strong>
                      <span>{t.tabela.p95(ms(c.p95 ?? c.p50))}</span>
                    </span>
                  ) : (
                    <span className="t-faint">—</span>
                  )}
                </td>
                <td className="num">
                  <span className="cell-main">
                    <strong>{num(c.requisicoes)}</strong>
                    <span>{t.tabela.tokens(tokens(c.tokens))}</span>
                  </span>
                </td>
                <td className="t-sm t-nowrap">{ha(c.ultimoUso, agora)}</td>
                <td className="min">{menu.length ? <MenuDeAcoes rotulo={t.tabela.acoesDaConta(ref(c))} itens={menu} /> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <DialogoDeEdicao conta={editando} prefixo={prefixo} cobraPorUso={cobraPorUso} aoFechar={() => setEditando(null)} />
      <DialogoDeCredencial conta={trocando} prefixo={prefixo} metodo={metodo} aoFechar={() => setTrocando(null)} />
      {login ? <DialogoDeLogin conta={entrando} prefixo={prefixo} login={login} aoFechar={() => setEntrando(null)} /> : null}
      {reset === 'codex' ? <DialogoDeReset conta={resetando} prefixo={prefixo} agora={agora} aoFechar={() => setResetando(null)} /> : null}
    </>
  );
}
