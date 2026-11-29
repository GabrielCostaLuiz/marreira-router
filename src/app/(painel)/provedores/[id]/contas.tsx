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
import { daqui, ha, ms, num, pct, plural, tokens } from '@/lib/formato';
import type { DetalheDoProvedor } from '@/server/painel/provedores';
import type { MetodoDeConexao } from '@/upstream/catalogo';
import { acaoEditarConta, acaoMoverConta, acaoPausarConta, acaoReligarConta, acaoRemoverConta, acaoTestarConta, acaoTrocarCredencial } from '../acoes';
import { LoginDaConta } from '../login';

/** Provedor que entra pelo login da assinatura: a conta pode "entrar de novo" (sessão vencida, conta pedindo login). */
export type LoginDoProvedor = { upstreamId: string; nome: string } | null;

function DialogoDeLogin({ conta, prefixo, login, aoFechar }: { conta: Conta | null; prefixo: string; login: NonNullable<LoginDoProvedor>; aoFechar: () => void }) {
  const roteador = useRouter();
  const { mostrar } = useResultado();
  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-relogin">
      {conta ? (
        <>
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-relogin">
                Entrar de novo em <code>{`${prefixo}@${conta.alias}`}</code>
              </h2>
              <p>Para quando a sessão venceu ou o provedor pediu login de novo.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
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
              mostrar({ ok: true, titulo: 'Login renovado', mensagem: <><code>{r.ref}</code> volta para a rota com o token novo. O anterior saiu do cofre.</> });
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
      tetoMensalUsd: cobraPorUso ? (teto ? Number(teto) : null) : conta.tetoMensalUsd,
    }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: 'Conta salva', mensagem: <><code>{`${prefixo}@${conta.alias}`}</code> foi atualizada. Etiquetas e peso valem na próxima requisição.</> });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-editar-conta">
      {conta ? (
        <form noValidate onSubmit={salvar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-editar-conta">
                Editar <code>{`${prefixo}@${conta.alias}`}</code>
              </h2>
              <p>O apelido não muda: é o nome que chaves, pools e seletores usam.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="e-rotulo">Nome de exibição</label>
                <input className="input" id="e-rotulo" name="rotulo" maxLength={60} defaultValue={conta.rotulo} />
              </div>
              <div className="field span-2">
                <label htmlFor="e-tags">Etiquetas</label>
                <input className="input input--mono" id="e-tags" name="etiquetas" defaultValue={conta.etiquetas.join(', ')} autoComplete="off" spellCheck={false} />
                <span className="field__hint">
                  Separadas por vírgula. Chave “por etiqueta” alcança quem tiver a etiqueta: <code>@tag:time</code>.
                </span>
              </div>
              <div className="field">
                <label htmlFor="e-peso">
                  Peso (%) <span className="field__req">*</span>
                </label>
                <input className="input" id="e-peso" name="peso" type="number" min={0} max={100} step={1} required defaultValue={conta.peso} />
                <span className="field__hint">Só vale no rodízio ponderado.</span>
              </div>
              {cobraPorUso ? (
                <div className="field">
                  <label htmlFor="e-teto">Teto por mês (US$)</label>
                  <input className="input" id="e-teto" name="teto" type="number" min={0} step="1" inputMode="decimal" placeholder="Sem teto" defaultValue={conta.tetoMensalUsd ?? ''} />
                </div>
              ) : null}
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              {enviando ? 'Salvando…' : 'Salvar conta'}
            </button>
          </footer>
        </form>
      ) : null}
    </Dialogo>
  );
}

function DialogoDeCredencial({ conta, prefixo, metodo, aoFechar }: { conta: Conta | null; prefixo: string; metodo: MetodoDeConexao | null; aoFechar: () => void }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const local = metodo === 'servidor-local';

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conta || !conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const r = await chamar(async () => await acaoTrocarCredencial(conta.id, local ? { tipo: 'servidor-local', url: String(fd.get('url') ?? '').trim() } : { tipo: 'chave', valor: String(fd.get('chave') ?? '').trim() }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível trocar', mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: local ? 'Endereço trocado' : 'Chave trocada', mensagem: <><code>{`${prefixo}@${conta.alias}`}</code> volta para a rota com a credencial nova. A anterior saiu do cofre.</> });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-credencial">
      {conta ? (
        <form noValidate onSubmit={salvar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-credencial">{local ? 'Trocar endereço' : 'Trocar chave'} de <code>{`${prefixo}@${conta.alias}`}</code></h2>
              <p>{local ? 'O roteador passa a chamar o servidor novo na próxima requisição.' : 'A chave nova substitui a atual no cofre. A tela nunca mostra nenhuma das duas.'}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            {local ? (
              <div className="field">
                <label htmlFor="t-url">
                  Endereço do servidor <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id="t-url" name="url" type="url" required defaultValue={conta.identificacao ?? ''} spellCheck={false} />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="t-chave">
                  Chave nova <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id="t-chave" name="chave" type="password" required minLength={8} autoComplete="off" spellCheck={false} placeholder="sk-…" />
                <span className="field__hint">Atual: {conta.identificacao ?? 'sem credencial'}.</span>
              </div>
            )}
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="refresh" />
              {enviando ? 'Trocando…' : local ? 'Trocar endereço' : 'Trocar chave'}
            </button>
          </footer>
        </form>
      ) : null}
    </Dialogo>
  );
}

function rotuloDeReligar(c: Conta): string | null {
  if (c.status === 'paused') return 'Retomar';
  if (c.status === 'cooldown') return 'Tirar da espera';
  if (c.status === 'error') return 'Tentar de novo';
  if (c.circuito !== 'closed') return 'Fechar circuito';
  return null;
}

export function TabelaDeContas({
  contas,
  prefixo,
  ponderada,
  cobraPorUso,
  metodo,
  login,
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
  permissoes: Permissoes;
  agora: number;
}) {
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState<Conta | null>(null);
  const [trocando, setTrocando] = useState<Conta | null>(null);
  const [entrando, setEntrando] = useState<Conta | null>(null);
  const ref = (c: Conta) => `${prefixo}@${c.alias}`;

  async function umToque(acao: Promise<{ ok: boolean; mensagem?: string }>, sucesso: string) {
    const r = await acao;
    if (!r.ok) return avisar(r.mensagem ?? 'Não deu certo', 'stop');
    avisar(sucesso);
    roteador.refresh();
  }

  /** Testar conta: chama o provedor de verdade (até 30 s), aplica o resultado à rota e lê a cota. */
  async function testar(c: Conta) {
    avisar(`Testando ${ref(c)}…`);
    const r = await tentar(() => acaoTestarConta(c.id));
    roteador.refresh();
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível testar', mensagem: r.mensagem });
    const t = r.dados;
    if (t.ok && t.vozes) {
      // Provedor de fala (ElevenLabs): o teste é a lista de vozes, sem gastar crédito; o id vai em `voice`.
      const vozes = t.vozes;
      return mostrar({
        ok: true,
        titulo: `${t.ref} respondeu`,
        mensagem: (
          <div className="stack-3">
            <p>
              A chave foi aceita em {ms(t.latenciaMs)}, sem gastar crédito
              {t.semVozes ? '' : `: ${vozes.length === 1 ? '1 voz disponível' : `${vozes.length} vozes disponíveis`}`}. Se a conta estava em espera ou com erro, voltou para a rota.
            </p>
            {t.semVozes ? (
              <p className="t-muted">
                A lista de vozes não veio: {t.semVozes}. Sem ela, o id da voz (copiado no site do ElevenLabs) vai direto em <code>voice</code>, e a fala depende só da permissão
                de fala da mesma chave.
              </p>
            ) : null}
            {vozes.length ? (
              <>
                <p className="t-muted">
                  Em <code>/v1/audio/speech</code>, o id vai em <code>voice</code> (modelo <code>{t.ref.split('@')[0]}/eleven_v4</code>).
                </p>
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
                {vozes.length > 8 ? <p className="t-muted">E mais {vozes.length - 8}.</p> : null}
              </>
            ) : null}
          </div>
        ),
      });
    }
    if (t.ok) {
      return mostrar({
        ok: true,
        titulo: `${t.ref} respondeu`,
        mensagem: (
          <div className="stack-3">
            <p>
              Respondeu em {ms(t.latenciaMs)} com <code>{t.modelo}</code>. Se estava em espera ou com erro, voltou para a rota.
            </p>
            {t.cota?.length ? (
              <ul className="stack-2">
                {t.cota.map((q) => (
                  <li key={q.rotulo}>
                    <strong>{q.rotulo}</strong>: {pct(q.usadoPct)} usado{q.usado !== null && q.total !== null ? ` (${num(q.usado)} de ${num(q.total)})` : ''}
                    {q.renovaEm ? `, renova ${daqui(q.renovaEm, t.em)}` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-muted">{t.semCota ?? 'O provedor não informou nenhuma janela de cota.'}</p>
            )}
          </div>
        ),
      });
    }
    mostrar({
      ok: false,
      titulo: `${t.ref} não respondeu`,
      mensagem: (
        <div className="stack-3">
          <p>
            <code>{t.modelo}</code> · {t.status || 'sem resposta'} · {t.mensagem}
          </p>
          <p>{t.pedeLogin ? 'O provedor recusou a credencial: a conta saiu da rota até alguém entrar de novo nela.' : t.esperaAte ? (t.soOModelo ? `O ${t.modelo} ficou em espera nesta conta e volta a ser tentado ${daqui(t.esperaAte, t.em)}; os outros modelos dela seguem servindo.` : `A conta ficou em espera e volta a ser tentada ${daqui(t.esperaAte, t.em)}.`) : 'A falha foi registrada na conta.'}</p>
        </div>
      ),
    });
  }

  async function remover(c: Conta) {
    const sim = await confirmar({
      titulo: `Remover ${ref(c)}?`,
      mensagem: 'A credencial sai do cofre e a conta deixa de atender agora. Chaves, pools e combos que a citam pelo nome deixam de citá-la. Não dá para desfazer: para voltar, conecte de novo.',
      rotulo: 'Remover conta',
      perigo: true,
      digitar: c.alias,
    });
    if (!sim) return;
    const r = await tentar(() => acaoRemoverConta(c.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível remover', mensagem: r.mensagem });
    const onde = [
      r.dados.chaves ? plural(r.dados.chaves, 'chave', 'chaves') : null,
      r.dados.pools ? plural(r.dados.pools, 'pool', 'pools') : null,
      r.dados.combos ? plural(r.dados.combos, 'combo ou modelo virtual', 'combos ou modelos virtuais') : null,
    ].filter(Boolean);
    mostrar({
      ok: true,
      titulo: 'Conta removida',
      mensagem: (
        <>
          <code>{r.dados.ref}</code> saiu do cofre e da rota. {onde.length ? `Também saiu de ${onde.join(', ').replace(/, ([^,]*)$/, ' e $1')} que a citavam.` : 'Nenhuma chave, pool ou combo a citava pelo nome.'}
        </>
      ),
    });
    roteador.refresh();
  }

  function itens(c: Conta): ItemDoMenu[] {
    const religar = rotuloDeReligar(c);
    const operar: ItemDoMenu[] = permissoes.operar
      ? [
          ...(religar ? [{ rotulo: religar, icone: 'play' as const, aoEscolher: () => void umToque(tentar(() => acaoReligarConta(c.id)), `${ref(c)} de volta à rota`) }] : []),
          { rotulo: 'Testar conta', icone: 'flask' as const, aoEscolher: () => void testar(c) },
          ...(c.status !== 'paused' ? [{ rotulo: 'Pausar', icone: 'pause' as const, aoEscolher: () => void umToque(tentar(() => acaoPausarConta(c.id)), `${ref(c)} pausada: saiu da rota agora`) }] : []),
        ]
      : [];
    const editar: ItemDoMenu[] = permissoes.editar
      ? [
          { rotulo: 'Editar', icone: 'pencil', aoEscolher: () => setEditando(c) },
          ...(login ? [{ rotulo: 'Entrar de novo', icone: 'refresh' as const, aoEscolher: () => setEntrando(c) }] : []),
          ...(metodo === 'chave' || metodo === 'servidor-local' ? [{ rotulo: metodo === 'chave' ? 'Trocar chave' : 'Trocar endereço', icone: 'key' as const, aoEscolher: () => setTrocando(c) }] : []),
          '-',
          { rotulo: 'Remover conta', icone: 'trash', perigo: true, aoEscolher: () => void remover(c) },
        ]
      : [];
    return [...operar, ...(operar.length && editar.length ? (['-'] as ItemDoMenu[]) : []), ...editar];
  }

  return (
    <>
      <table className="table table--accounts">
        <thead>
          <tr>
            <th>Conta</th>
            <th>Plano e estado</th>
            <th>Cotas</th>
            <th>Prioridade</th>
            <th className="num">Latência</th>
            <th className="num">24 h</th>
            <th>Último uso</th>
            <th>
              <span className="sr-only">Ações</span>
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
                    <span>{[c.rotulo !== c.alias ? c.rotulo : null, c.identificacao].filter(Boolean).join(' · ') || '—'}</span>
                  </div>
                  {c.ultimoErro && c.status !== 'ok' ? (
                    <p className="t-xs t-stop acc-err" title={c.ultimoErro}>
                      {c.ultimoErro}
                    </p>
                  ) : null}
                  {c.etiquetas.length ? (
                    <div className="chip-list acc-tags">
                      {c.etiquetas.map((t) => (
                        <span key={t} className="chip">
                          <Icone nome="tag" />
                          {t}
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
                    {c.tokenExpiraEm ? <span className="t-xs t-faint">token renova {daqui(c.tokenExpiraEm, agora)}</span> : null}
                  </div>
                </td>
                <td className="td-quota">
                  {c.cotas.length ? (
                    <div className="stack-2">
                      {c.cotas.map((q) => (
                        <Medidor
                          key={q.rotulo}
                          rotulo={q.rotulo}
                          usado={q.usadoPct}
                          direita={q.renovaEm ? `renova ${daqui(q.renovaEm, agora)}` : undefined}
                          detalhe={q.usado !== null && q.total !== null ? `${num(q.usado)} de ${num(q.total)}` : undefined}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="t-faint t-sm">Sem janela</span>
                  )}
                </td>
                <td className="min">
                  <div className="prio">
                    {permissoes.operar ? (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Subir a prioridade de ${ref(c)}`} disabled={i === 0} onClick={() => void umToque(tentar(() => acaoMoverConta(c.id, 'subir')), `${ref(c)} subiu na prioridade`)}>
                        <Icone nome="chevron-up" />
                      </button>
                    ) : null}
                    <span className="t-mono">{i + 1}</span>
                    {permissoes.operar ? (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Descer a prioridade de ${ref(c)}`} disabled={i === contas.length - 1} onClick={() => void umToque(tentar(() => acaoMoverConta(c.id, 'descer')), `${ref(c)} desceu na prioridade`)}>
                        <Icone nome="chevron-down" />
                      </button>
                    ) : null}
                  </div>
                  {ponderada ? <span className="t-xs t-faint">peso {c.peso}%</span> : null}
                </td>
                <td className="num">
                  {c.p50 !== null ? (
                    <span className="cell-main">
                      <strong>{ms(c.p50)}</strong>
                      <span>p95 {ms(c.p95 ?? c.p50)}</span>
                    </span>
                  ) : (
                    <span className="t-faint">—</span>
                  )}
                </td>
                <td className="num">
                  <span className="cell-main">
                    <strong>{num(c.requisicoes)}</strong>
                    <span>{tokens(c.tokens)} tokens</span>
                  </span>
                </td>
                <td className="t-sm t-nowrap">{ha(c.ultimoUso, agora)}</td>
                <td className="min">{menu.length ? <MenuDeAcoes rotulo={`Ações da conta ${ref(c)}`} itens={menu} /> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <DialogoDeEdicao conta={editando} prefixo={prefixo} cobraPorUso={cobraPorUso} aoFechar={() => setEditando(null)} />
      <DialogoDeCredencial conta={trocando} prefixo={prefixo} metodo={metodo} aoFechar={() => setTrocando(null)} />
      {login ? <DialogoDeLogin conta={entrando} prefixo={prefixo} login={login} aoFechar={() => setEntrando(null)} /> : null}
    </>
  );
}
