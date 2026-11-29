'use client';
// Criar e editar chave de API. O resumo "Alcance desta chave" é calculado no navegador com o MESMO `alcanceDoEscopo`
// do motor, e os IPs são conferidos com o mesmo `cidrValido` do servidor (que confere de novo ao gravar).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { alcanceDoEscopo } from '@/engine/escopo';
import type { EscopoDaChave, LimitesDaChave, ModelosDaChave, SegurancaDaChave } from '@/engine/esquemas';
import { cidrValido } from '@/engine/rede';
import { Icone } from '@/components/icone';
import { Interruptor, Lampada, Selo } from '@/components/pecas';
import { useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { dinheiro, plural } from '@/lib/formato';
import { ESTADO_DA_CONTA } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import type { DadosDoFormulario } from '@/server/painel/chaves';
import { acaoCriarChave, acaoEditarChave } from './acoes';
import { useRevelarSegredo } from './acoes-da-chave';

export type ChaveInicial = {
  id: string;
  nome: string;
  responsavel: string | null;
  escopo: EscopoDaChave;
  modelos: ModelosDaChave;
  limites: LimitesDaChave;
  seguranca: SegurancaDaChave;
  /** Já escrita no fuso da instância pelo servidor (formatada aqui, sairia no fuso do navegador e divergiria na hidratação). */
  expiraEm: string | null;
};

type ModoNoProvedor = 'none' | 'all' | 'selected' | 'tag';
type NoProvedor = { modo: ModoNoProvedor; contas: string[]; tag: string; incluirNovas: boolean };
/**
 * O estado nasce da lista de provedores de quando a tela abriu. Um provedor conectado depois (por outra pessoa) chega
 * no próximo `refresh` da página sem entrada aqui: vale "sem acesso", em vez de a tela quebrar lendo `undefined`.
 */
const SEM_ACESSO: NoProvedor = { modo: 'none', contas: [], tag: '', incluirNovas: true };

const VALIDADES = [
  ['7', '7 dias'],
  ['30', '30 dias'],
  ['90', '90 dias'],
  ['365', '1 ano'],
  ['0', 'Nunca'],
] as const;

const NIVEIS_ELEVENLABS: Array<[SegurancaDaChave['elevenlabs'], string]> = [
  ['desligado', 'Desligada'],
  ['gerar', 'Só gerar: fala, transcrição, efeitos, música, troca de voz e leitura'],
  ['tudo', 'Tudo: também clonar e apagar vozes, dublagem e agentes'],
];

const texto = (n: number | null | undefined) => (n == null || n === 0 ? '' : String(n));
const linhas = (s: string) =>
  s
    .split(/\n|,/)
    .map((x) => x.trim())
    .filter(Boolean);

export function FormularioDaChave({ dados, inicial, enderecoDaApi, usuarioAtual }: { dados: DadosDoFormulario; inicial: ChaveInicial | null; enderecoDaApi: string; usuarioAtual: string }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const revelar = useRevelarSegredo(enderecoDaApi);
  const editando = !!inicial;

  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [responsavel, setResponsavel] = useState(inicial?.responsavel ?? usuarioAtual);
  const [porProvedor, setPorProvedor] = useState<Record<string, NoProvedor>>(() =>
    Object.fromEntries(
      dados.provedores.map((p) => {
        const e = inicial?.escopo.providers[p.id];
        return [p.id, { modo: (e?.mode ?? 'none') as ModoNoProvedor, contas: e?.mode === 'selected' ? e.accounts : [], tag: e?.mode === 'tag' ? e.tag : '', incluirNovas: true }];
      }),
    ),
  );
  const [pools, setPools] = useState<string[]>(inicial?.escopo.pools ?? []);
  const [clienteEscolhe, setClienteEscolhe] = useState(inicial?.escopo.clientSelect ?? false);
  const [modoModelos, setModoModelos] = useState<ModelosDaChave['mode']>(inicial?.modelos.mode ?? 'all');
  const [lista, setLista] = useState<string[]>(inicial?.modelos.mode === 'list' ? inicial.modelos.list : []);
  const [padrao, setPadrao] = useState(inicial?.modelos.mode === 'pattern' ? inicial.modelos.list.join(', ') : '');
  const [combos, setCombos] = useState<string[]>(inicial?.modelos.combos ?? []);
  const [forcado, setForcado] = useState(inicial?.modelos.forced ?? '');
  const [rpm, setRpm] = useState(texto(inicial?.limites.rpm ?? 60));
  const [tpm, setTpm] = useState(texto(inicial?.limites.tpm));
  const [conc, setConc] = useState(texto(inicial?.limites.conc ?? 4));
  const [tetoDia, setTetoDia] = useState(inicial?.limites.budgetDayUsd == null ? '' : String(inicial.limites.budgetDayUsd));
  const [tetoMes, setTetoMes] = useState(inicial ? (inicial.limites.budgetMonthUsd == null ? '' : String(inicial.limites.budgetMonthUsd)) : '20');
  const [noTeto, setNoTeto] = useState<LimitesDaChave['onBudget']>(inicial?.limites.onBudget ?? 'downgrade');
  const [validade, setValidade] = useState(editando ? '-1' : '90');
  const [ips, setIps] = useState((inicial?.seguranca.ips ?? []).join('\n'));
  const [diagnostico, setDiagnostico] = useState(inicial?.seguranca.diagnostico ?? false);
  const [elevenlabs, setElevenlabs] = useState<SegurancaDaChave['elevenlabs']>(inicial?.seguranca.elevenlabs ?? 'desligado');
  const [enviando, chamar] = useEnvio();

  const contas = useMemo(() => dados.provedores.flatMap((p) => p.contas), [dados]);

  /** O escopo como o servidor vai gravar ("todas" sem as futuras vira a lista de hoje). */
  const escopo = useMemo<EscopoDaChave>(() => {
    const providers: EscopoDaChave['providers'] = {};
    for (const p of dados.provedores) {
      const e = porProvedor[p.id];
      if (!e || e.modo === 'none') continue;
      if (e.modo === 'all') {
        if (e.incluirNovas) providers[p.id] = { mode: 'all' };
        else if (p.contas.length) providers[p.id] = { mode: 'selected', accounts: p.contas.map((c) => c.id) };
      } else if (e.modo === 'selected' && e.contas.length) providers[p.id] = { mode: 'selected', accounts: e.contas };
      else if (e.modo === 'tag' && e.tag) providers[p.id] = { mode: 'tag', tag: e.tag };
    }
    return { providers, pools, clientSelect: clienteEscolhe, autoNew: true };
  }, [dados, porProvedor, pools, clienteEscolhe]);

  const alcance = useMemo(() => [...alcanceDoEscopo(escopo, contas, dados.pools)].filter((id) => contas.some((c) => c.id === id)), [escopo, contas, dados.pools]);
  const ipsRuins = linhas(ips).filter((x) => !cidrValido(x));
  const numero = (s: string) => (s.trim() === '' ? null : Number(s));

  function mudarProvedor(id: string, parte: Partial<NoProvedor>) {
    setPorProvedor((atual) => ({ ...atual, [id]: { ...(atual[id] ?? SEM_ACESSO), ...parte } }));
  }
  const alternar = (lista: string[], item: string) => (lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    (form.elements.namedItem('ips') as HTMLTextAreaElement).setCustomValidity(ipsRuins.length ? `“${ipsRuins[0]}” não é um IP ou rede válida` : '');
    if (!conferir(form)) return;
    const payload = {
      nome,
      responsavel: responsavel || null,
      escopo,
      modelos: { mode: modoModelos, list: modoModelos === 'list' ? lista : modoModelos === 'pattern' ? linhas(padrao) : [], combos, forced: forcado || null },
      limites: { rpm: numero(rpm) ?? 0, tpm: numero(tpm) ?? 0, conc: numero(conc) ?? 0, budgetDayUsd: numero(tetoDia), budgetMonthUsd: numero(tetoMes), onBudget: noTeto },
      seguranca: { ...(inicial?.seguranca ?? { pii: false, guard: true, logBodies: false }), ips: linhas(ips), origins: inicial?.seguranca.origins ?? [], diagnostico, elevenlabs },
      expiraEmDias: Number(validade),
    };
    if (inicial) {
      const r = await chamar(() => acaoEditarChave(inicial.id, payload));
      if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
      mostrar({ ok: true, titulo: 'Escopo salvo', mensagem: `“${nome}” agora alcança ${plural(r.dados.contas, 'conta', 'contas')}. Vale na próxima requisição; o valor da chave não mudou.` });
      roteador.push(`/chaves/${inicial.id}`);
      return;
    }
    const r = await chamar(() => acaoCriarChave(payload));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível criar a chave', mensagem: r.mensagem });
    revelar(r.dados.valor, 'Chave criada');
    roteador.push(`/chaves/${r.dados.id}`);
  }

  const avisos: Array<[Parameters<typeof Lampada>[0]['tipo'], string]> = [];
  if (!linhas(ips).length) avisos.push(['caution', 'Sem lista de IP: qualquer máquina com a chave consegue chamar.']);
  const alcancaCobrada = alcance.some((id) => dados.provedores.find((p) => p.id === contas.find((c) => c.id === id)?.provedorId)?.tipo === 'apikey');
  if (alcancaCobrada && numero(tetoDia) == null && numero(tetoMes) == null) avisos.push(['caution', 'Alcança conta cobrada por uso e não tem teto de gasto.']);
  if (validade === '0') avisos.push(['caution', 'Não expira. Prefira 90 dias e rotação.']);
  if (clienteEscolhe) avisos.push(['info', 'O cliente pode restringir contas com @apelido ou X-MR-Accounts, sempre dentro deste alcance.']);

  return (
    <form className="key-form" noValidate onSubmit={enviar}>
      <div className="stack-6">
        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>Identificação</h2>
            </div>
          </header>
          <div className="card__body">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="k-nome">
                  Nome <span className="field__req">*</span>
                </label>
                <input className="input" id="k-nome" name="nome" required maxLength={60} value={nome} onChange={(e) => setNome(e.currentTarget.value)} placeholder="Claude Code — notebook" />
                <span className="field__hint">Diga onde ela vai morar; ajuda na hora de revogar.</span>
              </div>
              <div className="field">
                <label htmlFor="k-dono">Responsável</label>
                <select className="select" id="k-dono" value={responsavel} onChange={(e) => setResponsavel(e.currentTarget.value)}>
                  {[...new Set([...dados.equipe, responsavel].filter(Boolean))].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>
                Contas que a chave alcança <span className="field__req">*</span>
              </h2>
              <p>Por provedor: nenhuma, todas, contas escolhidas ou por etiqueta. Some pools, se quiser.</p>
            </div>
          </header>
          <div className="card__body">
            <input type="hidden" aria-required="true" data-label="Contas que a chave alcança" data-valid={alcance.length ? '1' : '0'} />
            {dados.provedores.length ? (
              <div className="scope-list">
                {dados.provedores.map((p) => {
                  const e = porProvedor[p.id] ?? SEM_ACESSO;
                  const tags = [...new Set(p.contas.flatMap((c) => c.tags))];
                  const modos: Array<[ModoNoProvedor, string]> = [
                    ['none', 'Sem acesso'],
                    ['all', 'Todas'],
                    ['selected', 'Escolher contas'],
                    ...(tags.length ? ([['tag', 'Por etiqueta']] as Array<[ModoNoProvedor, string]>) : []),
                  ];
                  return (
                    <div key={p.id} className={`scope-row${e.modo !== 'none' ? ' is-on' : ''}`}>
                      <div className="scope-row__head">
                        <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome })} />
                        <div className="grow">
                          <strong>{p.nome}</strong>
                          <span className="t-xs t-faint">
                            {plural(p.contas.length, 'conta', 'contas')} · <code>{p.id}/</code>
                            {p.autoRoute ? '' : ' · fora do automático'}
                          </span>
                        </div>
                        <div className="seg" role="radiogroup" aria-label={`Acesso a ${p.nome}`}>
                          {modos.map(([v, r]) => (
                            <label key={v}>
                              <input type="radio" name={`sc-${p.id}`} checked={e.modo === v} onChange={() => mudarProvedor(p.id, { modo: v, tag: e.tag || tags[0] || '' })} />
                              {r}
                            </label>
                          ))}
                        </div>
                      </div>
                      {e.modo === 'selected' && (
                        <div className="scope-row__body">
                          <div className="acc-grid">
                            {p.contas.map((c) => (
                              <label key={c.id} className="acc-opt">
                                <input type="checkbox" checked={e.contas.includes(c.id)} onChange={() => mudarProvedor(p.id, { contas: alternar(e.contas, c.id) })} />
                                <span className="acc-opt__box">
                                  <Lampada tipo={ESTADO_DA_CONTA[c.status as keyof typeof ESTADO_DA_CONTA]?.lamp ?? 'go'} />
                                  <span className="cell-main">
                                    <strong className="t-mono">{c.alias}</strong>
                                    <span>{[c.rotulo, c.plano].filter(Boolean).join(' · ')}</span>
                                  </span>
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                      {e.modo === 'tag' && (
                        <div className="scope-row__body">
                          <div className="row-2 row-wrap">
                            <label className="t-sm" htmlFor={`tag-${p.id}`}>
                              Contas com a etiqueta
                            </label>
                            <select className="select select--sm" id={`tag-${p.id}`} value={e.tag} onChange={(ev) => mudarProvedor(p.id, { tag: ev.currentTarget.value })}>
                              {tags.map((t) => (
                                <option key={t}>{t}</option>
                              ))}
                            </select>
                            <span className="t-xs t-faint">Conta nova com a etiqueta entra sozinha.</span>
                          </div>
                        </div>
                      )}
                      {e.modo === 'all' && (
                        <div className="scope-row__body">
                          <Interruptor
                            nome={`novas-${p.id}`}
                            ligado={e.incluirNovas}
                            rotulo="Incluir contas conectadas no futuro"
                            dica={`Desligado, a chave fica presa às ${plural(p.contas.length, 'conta', 'contas')} de hoje.`}
                            aoMudar={(v) => mudarProvedor(p.id, { incluirNovas: v })}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="t-sm t-muted">
                Nenhum provedor conectado ainda. <Link className="link" href="/provedores">Conecte um provedor</Link> antes de criar a chave.
              </p>
            )}
            {dados.pools.length > 0 && (
              <fieldset className="field">
                <legend className="field__label">Pools de contas</legend>
                <div className="chip-list">
                  {dados.pools.map((pl) => (
                    <label key={pl.id} className="check check--chip">
                      <input type="checkbox" checked={pools.includes(pl.id)} onChange={() => setPools((x) => alternar(x, pl.id))} />
                      {pl.nome} <span className="t-faint">({pl.membros.length})</span>
                    </label>
                  ))}
                </div>
                <span className="field__hint">Quem entrar ou sair do pool muda o alcance desta chave junto.</span>
              </fieldset>
            )}
            <div className="option-row">
              <div className="option-row__text">
                <strong>Deixar o cliente escolher contas</strong>
                <span>
                  Permite <code>cc/claude-opus-5-5@principal</code>, <code>@{'{a,b}'}</code>, <code>@tag:time</code> e o cabeçalho <code>X-MR-Accounts</code>. O cliente nunca sai do alcance acima.
                </span>
              </div>
              <Interruptor nome="clientSelect" ligado={clienteEscolhe} rotuloAcessivel="Deixar o cliente escolher contas" aoMudar={setClienteEscolhe} />
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>Modelos e combos</h2>
              <p>Dentro das contas alcançadas, o que pode ser pedido.</p>
            </div>
          </header>
          <div className="card__body">
            <div className="seg" role="radiogroup" aria-label="Modelos permitidos">
              {(
                [
                  ['all', 'Todos do alcance'],
                  ['list', 'Lista'],
                  ['pattern', 'Padrão'],
                ] as const
              ).map(([v, r]) => (
                <label key={v}>
                  <input type="radio" name="mmode" checked={modoModelos === v} onChange={() => setModoModelos(v)} />
                  {r}
                </label>
              ))}
            </div>
            {modoModelos === 'list' &&
              ([...dados.modelos, ...dados.virtuais].length ? (
                <div className="model-grid">
                  {[...dados.virtuais, ...dados.modelos].map((m) => (
                    <label key={m} className="check">
                      <input type="checkbox" checked={lista.includes(m)} onChange={() => setLista((x) => alternar(x, m))} />
                      <span className="t-mono">{m}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="t-sm t-muted">O catálogo de modelos está vazio. Use “Padrão” com os nomes que o cliente vai pedir.</p>
              ))}
            {modoModelos === 'pattern' && (
              <div className="field">
                <label htmlFor="k-padrao">Padrões, separados por vírgula</label>
                <input className="input input--mono" id="k-padrao" required value={padrao} onChange={(e) => setPadrao(e.currentTarget.value)} placeholder="gpt-*, claude-sonnet-*" />
                <span className="field__hint">
                  <code>*</code> vale qualquer trecho. Com prefixo também casa: <code>cc/claude-*</code>.
                </span>
              </div>
            )}
            {dados.combos.length > 0 && (
              <fieldset className="field">
                <legend className="field__label">Combos liberados</legend>
                <div className="chip-list">
                  {dados.combos.map((c) => (
                    <label key={c.id} className="check check--chip" title={c.descricao}>
                      <input type="checkbox" checked={combos.includes(c.id)} onChange={() => setCombos((x) => alternar(x, c.id))} />
                      <span className="t-mono">{c.id}</span>
                    </label>
                  ))}
                </div>
                <span className="field__hint">Em “Todos do alcance” todo combo passa; em Lista e Padrão, só os marcados.</span>
              </fieldset>
            )}
            <div className="field">
              <label htmlFor="k-fixo">Modelo fixo</label>
              <select className="select" id="k-fixo" value={forcado} onChange={(e) => setForcado(e.currentTarget.value)}>
                <option value="">Nenhum: respeitar o que o cliente pedir</option>
                {dados.combos.map((c) => (
                  <option key={`c-${c.id}`} value={c.id}>
                    Combo {c.id}
                  </option>
                ))}
                {dados.virtuais.map((v) => (
                  <option key={`v-${v}`} value={v}>
                    {v}
                  </option>
                ))}
                {dados.modelos.map((m) => (
                  <option key={`m-${m}`} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <span className="field__hint">
                Ignora o campo <code>model</code> da requisição. Bom para CI e bots.
              </span>
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>Limites</h2>
              <p>Em branco, não limita.</p>
            </div>
          </header>
          <div className="card__body">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="k-rpm">Requisições por minuto</label>
                <input className="input" id="k-rpm" type="number" min={1} inputMode="numeric" value={rpm} onChange={(e) => setRpm(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-tpm">Tokens por minuto</label>
                <input className="input" id="k-tpm" type="number" min={1000} step={1000} inputMode="numeric" value={tpm} onChange={(e) => setTpm(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-conc">Requisições simultâneas</label>
                <input className="input" id="k-conc" type="number" min={1} inputMode="numeric" value={conc} onChange={(e) => setConc(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-dia">Teto por dia (US$)</label>
                <input className="input" id="k-dia" type="number" min={0} step={0.5} inputMode="decimal" value={tetoDia} onChange={(e) => setTetoDia(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-mes">Teto por mês (US$)</label>
                <input className="input" id="k-mes" type="number" min={0} step={1} inputMode="decimal" value={tetoMes} onChange={(e) => setTetoMes(e.currentTarget.value)} />
                <span className="field__hint">Zero = só rotas sem custo por uso (assinatura, grátis, local).</span>
              </div>
              <fieldset className="field">
                <legend className="field__label">Ao atingir o teto</legend>
                <div className="seg seg--stack" role="radiogroup">
                  {(
                    [
                      ['downgrade', 'Rebaixar para rotas sem custo'],
                      ['block', 'Bloquear (402)'],
                    ] as const
                  ).map(([v, r]) => (
                    <label key={v}>
                      <input type="radio" name="onBudget" checked={noTeto === v} onChange={() => setNoTeto(v)} />
                      {r}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>Segurança</h2>
            </div>
          </header>
          <div className="card__body">
            <fieldset className="field">
              <legend className="field__label">Expira em</legend>
              <div className="seg seg--stack" role="radiogroup">
                {editando && (
                  <label>
                    <input type="radio" name="validade" checked={validade === '-1'} onChange={() => setValidade('-1')} />
                    Manter {inicial?.expiraEm ? `(${inicial.expiraEm})` : '(nunca)'}
                  </label>
                )}
                {VALIDADES.map(([v, r]) => (
                  <label key={v}>
                    <input type="radio" name="validade" checked={validade === v} onChange={() => setValidade(v)} />
                    {r}
                  </label>
                ))}
              </div>
              {editando && validade !== '-1' && <span className="field__hint">O novo prazo conta a partir de agora.</span>}
            </fieldset>
            <div className="field">
              <label htmlFor="k-ips">IPs e redes permitidos</label>
              <textarea className="textarea input--mono" id="k-ips" name="ips" rows={3} placeholder="127.0.0.1/32" value={ips} onChange={(e) => setIps(e.currentTarget.value)} />
              <span className="field__hint">Um por linha, IPv4 ou IPv6, com ou sem CIDR. Vazio = qualquer origem.</span>
            </div>
            <div className="option-row">
              <div className="option-row__text">
                <strong>Diagnóstico pela API</strong>
                <span>
                  Libera <code>X-MR-Dry-Run</code> (o plano, sem chamar provedor) e <code>X-MR-Explain</code> (o rastro da decisão). O rastro mostra nome de conta e a mensagem do provedor: deixe desligado em chave de app de terceiro.
                </span>
              </div>
              <Interruptor nome="diagnostico" ligado={diagnostico} rotuloAcessivel="Diagnóstico pela API" aoMudar={setDiagnostico} />
            </div>
            {dados.elevenlabs || elevenlabs !== 'desligado' ? (
              <fieldset className="field">
                <legend className="field__label">API nativa do ElevenLabs</legend>
                <div className="seg seg--stack" role="radiogroup">
                  {NIVEIS_ELEVENLABS.map(([v, r]) => (
                    <label key={v}>
                      <input type="radio" name="elevenlabs" checked={elevenlabs === v} onChange={() => setElevenlabs(v)} />
                      {r}
                    </label>
                  ))}
                </div>
                <span className="field__hint">
                  Em <code>/v1/elevenlabs/*</code>, com o SDK oficial apontado para o roteador. “Tudo” deixa a chave clonar e apagar vozes, criar dublagens e agentes na conta do
                  ElevenLabs.
                </span>
              </fieldset>
            ) : null}
          </div>
        </section>
      </div>

      <aside className="key-aside">
        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>Alcance desta chave</h2>
              <p>Atualiza enquanto você marca.</p>
            </div>
          </header>
          <div className="card__body">
            <div className="reach">
              <div className="reach__key">
                <Icone nome="key" />
                <strong>{nome || 'Chave sem nome'}</strong>
              </div>
              {alcance.length ? (
                <ul className="reach__list">
                  {dados.provedores
                    .map((p) => ({ p, lista: p.contas.filter((c) => alcance.includes(c.id)) }))
                    .filter((x) => x.lista.length)
                    .map(({ p, lista }) => (
                      <li key={p.id}>
                        <div className="row-2">
                          <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome })} tamanho="sm" />
                          <span>{p.nome}</span>
                          <span className="t-xs t-faint push">
                            {lista.length}/{p.contas.length}
                          </span>
                        </div>
                        <div className="chip-list">
                          {lista.map((c) => (
                            <span key={c.id} className="chip" title={`${p.nome} · ${c.rotulo}`}>
                              <Lampada tipo={ESTADO_DA_CONTA[c.status as keyof typeof ESTADO_DA_CONTA]?.lamp ?? 'go'} />
                              <span className="t-mono">
                                {p.id}@{c.alias}
                              </span>
                            </span>
                          ))}
                        </div>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="t-sm t-stop">Nenhuma conta no alcance ainda.</p>
              )}
            </div>
            <dl className="kv kv--compact">
              <dt>Contas</dt>
              <dd>{plural(alcance.length, 'conta', 'contas')}</dd>
              <dt>Modelos</dt>
              <dd>{forcado ? `fixo: ${forcado}` : modoModelos === 'all' ? 'todos do alcance' : modoModelos === 'list' ? plural(lista.length, 'modelo', 'modelos') : padrao || 'padrão vazio'}</dd>
              <dt>Limites</dt>
              <dd>
                {rpm || '∞'} req/min · {numero(tetoMes) != null ? `${dinheiro(numero(tetoMes))}/mês` : 'sem teto mensal'}
              </dd>
              <dt>Expira</dt>
              <dd>{validade === '-1' ? 'sem mudança' : validade === '0' ? 'nunca' : `em ${validade} dias`}</dd>
            </dl>
            {avisos.length > 0 && (
              <ul className="reach__warn">
                {avisos.map(([tipo, t]) => (
                  <li key={t}>
                    <Lampada tipo={tipo} />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card__foot card__foot--actions">
            <Link className="btn" href={inicial ? `/chaves/${inicial.id}` : '/chaves'}>
              Cancelar
            </Link>
            <button className="btn btn--primary" type="submit" disabled={enviando}>
              <Icone nome={inicial ? 'check' : 'key'} />
              {enviando ? 'Salvando…' : inicial ? 'Salvar escopo' : 'Criar chave'}
            </button>
          </div>
        </section>
      </aside>
    </form>
  );
}
