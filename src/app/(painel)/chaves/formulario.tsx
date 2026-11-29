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
import { PoliticaDeCompressao } from '@/components/politica-de-compressao';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { opcoesSimples } from '@/components/seletor-lista';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosDasChaves } from '@/i18n/chaves';
import { textosComuns } from '@/i18n/comum';
import { textosDaCompressao } from '@/i18n/compressao';
import { rico } from '@/i18n/rico';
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

/** Validade da chave: os dias que vão ao servidor e o id do texto no dicionário. */
const VALIDADES = [
  ['7', 'seteDias'],
  ['30', 'trintaDias'],
  ['90', 'noventaDias'],
  ['365', 'umAno'],
  ['0', 'nunca'],
] as const;

const NIVEIS_ELEVENLABS: Array<SegurancaDaChave['elevenlabs']> = ['desligado', 'gerar', 'tudo'];

const texto = (n: number | null | undefined) => (n == null || n === 0 ? '' : String(n));
const linhas = (s: string) =>
  s
    .split(/\n|,/)
    .map((x) => x.trim())
    .filter(Boolean);

export function FormularioDaChave({ dados, inicial, enderecoDaApi, usuarioAtual }: { dados: DadosDoFormulario; inicial: ChaveInicial | null; enderecoDaApi: string; usuarioAtual: string }) {
  const t = useTextos(textosDasChaves);
  const f = t.formulario;
  const comum = useTextos(textosComuns);
  const { dinheiro, plural } = useFormato();
  const { ESTADO_DA_CONTA } = useRotulos();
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
  const economia = useTextos(textosDaCompressao);
  const [compressao, setCompressao] = useState<SegurancaDaChave['compressao']>(inicial?.seguranca.compressao ?? { modo: 'herdar', perfil: 'herdar', concisa: 'herdar' });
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
    (form.elements.namedItem('ips') as HTMLTextAreaElement).setCustomValidity(ipsRuins.length ? f.seguranca.ipInvalido(ipsRuins[0] ?? '') : '');
    if (!conferir(form)) return;
    const payload = {
      nome,
      responsavel: responsavel || null,
      escopo,
      modelos: { mode: modoModelos, list: modoModelos === 'list' ? lista : modoModelos === 'pattern' ? linhas(padrao) : [], combos, forced: forcado || null },
      limites: { rpm: numero(rpm) ?? 0, tpm: numero(tpm) ?? 0, conc: numero(conc) ?? 0, budgetDayUsd: numero(tetoDia), budgetMonthUsd: numero(tetoMes), onBudget: noTeto },
      seguranca: { ips: linhas(ips), diagnostico, elevenlabs, compressao },
      expiraEmDias: Number(validade),
    };
    if (inicial) {
      const r = await chamar(() => acaoEditarChave(inicial.id, payload));
      if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? comum.naoFoiPossivelSalvar, mensagem: r.mensagem });
      mostrar({ ok: true, titulo: f.gravacao.escopoSalvo, mensagem: f.gravacao.resumo(nome, plural(r.dados.contas, ...comum.plural.conta)) });
      roteador.push(`/chaves/${inicial.id}`);
      return;
    }
    const r = await chamar(() => acaoCriarChave(payload));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? f.gravacao.naoFoiPossivelCriar, mensagem: r.mensagem });
    revelar(r.dados.valor, f.gravacao.criada);
    roteador.push(`/chaves/${r.dados.id}`);
  }

  const avisos: Array<[Parameters<typeof Lampada>[0]['tipo'], string]> = [];
  if (!linhas(ips).length) avisos.push(['caution', f.resumo.avisos.semIp]);
  const alcancaCobrada = alcance.some((id) => dados.provedores.find((p) => p.id === contas.find((c) => c.id === id)?.provedorId)?.tipo === 'apikey');
  if (alcancaCobrada && numero(tetoDia) == null && numero(tetoMes) == null) avisos.push(['caution', f.resumo.avisos.semTeto]);
  if (validade === '0') avisos.push(['caution', f.resumo.avisos.naoExpira]);
  if (clienteEscolhe) avisos.push(['info', f.resumo.avisos.clienteEscolhe]);

  return (
    <form className="key-form" noValidate onSubmit={enviar}>
      <div className="stack-6">
        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>{f.identificacao.titulo}</h2>
            </div>
          </header>
          <div className="card__body">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="k-nome">
                  {comum.nome} <span className="field__req">*</span>
                </label>
                <input className="input" id="k-nome" name="nome" required maxLength={60} value={nome} onChange={(e) => setNome(e.currentTarget.value)} placeholder={f.identificacao.nomeExemplo} />
                <span className="field__hint">{f.identificacao.nomeDica}</span>
              </div>
              <div className="field">
                <label htmlFor="k-dono">{f.identificacao.responsavel}</label>
                <Seletor id="k-dono" valor={responsavel} aoMudar={setResponsavel} opcoes={opcoesSimples([...new Set([...dados.equipe, responsavel].filter(Boolean))])} />
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>
                {f.contas.titulo} <span className="field__req">*</span>
              </h2>
              <p>{f.contas.texto}</p>
            </div>
          </header>
          <div className="card__body">
            <input type="hidden" aria-required="true" data-label={f.contas.titulo} data-valid={alcance.length ? '1' : '0'} />
            {dados.provedores.length ? (
              <div className="scope-list">
                {dados.provedores.map((p) => {
                  const e = porProvedor[p.id] ?? SEM_ACESSO;
                  const tags = [...new Set(p.contas.flatMap((c) => c.tags))];
                  const modos: Array<[ModoNoProvedor, string]> = [
                    ['none', f.contas.modos.nenhum],
                    ['all', f.contas.modos.todas],
                    ['selected', f.contas.modos.escolher],
                    ...(tags.length ? ([['tag', f.contas.modos.etiqueta]] as Array<[ModoNoProvedor, string]>) : []),
                  ];
                  return (
                    <div key={p.id} className={`scope-row${e.modo !== 'none' ? ' is-on' : ''}`}>
                      <div className="scope-row__head">
                        <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome })} />
                        <div className="grow">
                          <strong>{p.nome}</strong>
                          <span className="t-xs t-faint">
                            {plural(p.contas.length, ...comum.plural.conta)} · <code>{p.id}/</code>
                            {p.autoRoute ? '' : ` · ${f.contas.foraDoAutomatico}`}
                          </span>
                        </div>
                        <div className="seg" role="radiogroup" aria-label={f.contas.acessoA(p.nome)}>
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
                              {f.contas.comAEtiqueta}
                            </label>
                            <Seletor tamanho="sm" id={`tag-${p.id}`} valor={e.tag} aoMudar={(tag) => mudarProvedor(p.id, { tag })} opcoes={opcoesSimples(tags)} />
                            <span className="t-xs t-faint">{f.contas.etiquetaNova}</span>
                          </div>
                        </div>
                      )}
                      {e.modo === 'all' && (
                        <div className="scope-row__body">
                          <Interruptor
                            nome={`novas-${p.id}`}
                            ligado={e.incluirNovas}
                            rotulo={f.contas.incluirNovas}
                            dica={f.contas.presaAsContas(plural(p.contas.length, ...comum.plural.conta))}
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
                {f.contas.semProvedor.antes} <Link className="link" href="/provedores">{f.contas.semProvedor.link}</Link> {f.contas.semProvedor.depois}
              </p>
            )}
            {dados.pools.length > 0 && (
              <fieldset className="field">
                <legend className="field__label">{f.contas.pools}</legend>
                <div className="chip-list">
                  {dados.pools.map((pl) => (
                    <label key={pl.id} className="check check--chip">
                      <input type="checkbox" checked={pools.includes(pl.id)} onChange={() => setPools((x) => alternar(x, pl.id))} />
                      {pl.nome} <span className="t-faint">({pl.membros.length})</span>
                    </label>
                  ))}
                </div>
                <span className="field__hint">{f.contas.poolsDica}</span>
              </fieldset>
            )}
            <div className="option-row">
              <div className="option-row__text">
                <strong>{f.contas.clienteEscolhe}</strong>
                <span>{rico(f.contas.clienteEscolheTexto)}</span>
              </div>
              <Interruptor nome="clientSelect" ligado={clienteEscolhe} rotuloAcessivel={f.contas.clienteEscolhe} aoMudar={setClienteEscolhe} />
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>{f.modelos.titulo}</h2>
              <p>{f.modelos.texto}</p>
            </div>
          </header>
          <div className="card__body">
            <div className="seg" role="radiogroup" aria-label={f.modelos.permitidos}>
              {(
                [
                  ['all', t.modelos.todosDoAlcance],
                  ['list', f.modelos.modos.lista],
                  ['pattern', f.modelos.modos.padrao],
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
                <p className="t-sm t-muted">{f.modelos.catalogoVazio}</p>
              ))}
            {modoModelos === 'pattern' && (
              <div className="field">
                <label htmlFor="k-padrao">{f.modelos.padroes}</label>
                <input className="input input--mono" id="k-padrao" required value={padrao} onChange={(e) => setPadrao(e.currentTarget.value)} placeholder={f.modelos.padroesExemplo} />
                <span className="field__hint">{rico(f.modelos.padroesDica)}</span>
              </div>
            )}
            {dados.combos.length > 0 && (
              <fieldset className="field">
                <legend className="field__label">{f.modelos.combos}</legend>
                <div className="chip-list">
                  {dados.combos.map((c) => (
                    <label key={c.id} className="check check--chip" title={c.descricao}>
                      <input type="checkbox" checked={combos.includes(c.id)} onChange={() => setCombos((x) => alternar(x, c.id))} />
                      <span className="t-mono">{c.id}</span>
                    </label>
                  ))}
                </div>
                <span className="field__hint">{f.modelos.combosDica}</span>
              </fieldset>
            )}
            <div className="field">
              <label htmlFor="k-fixo">{f.modelos.fixo}</label>
              <SeletorDeModelo
                id="k-fixo"
                soDaLista
                valor={forcado}
                aoMudar={setForcado}
                antes={[{ valor: '', rotulo: f.modelos.fixoNenhum }]}
                fontes={{ combos: dados.combos.map((c) => c.id), virtuais: dados.virtuais, modelos: dados.modelos }}
              />
              <span className="field__hint">{rico(f.modelos.fixoDica)}</span>
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>{f.limites.titulo}</h2>
              <p>{f.limites.texto}</p>
            </div>
          </header>
          <div className="card__body">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="k-rpm">{f.limites.rpm}</label>
                <input className="input" id="k-rpm" type="number" min={1} inputMode="numeric" value={rpm} onChange={(e) => setRpm(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-tpm">{f.limites.tpm}</label>
                <input className="input" id="k-tpm" type="number" min={1000} step={1000} inputMode="numeric" value={tpm} onChange={(e) => setTpm(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-conc">{f.limites.simultaneas}</label>
                <input className="input" id="k-conc" type="number" min={1} inputMode="numeric" value={conc} onChange={(e) => setConc(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-dia">{f.limites.tetoDia}</label>
                <input className="input" id="k-dia" type="number" min={0} step={0.5} inputMode="decimal" value={tetoDia} onChange={(e) => setTetoDia(e.currentTarget.value)} />
              </div>
              <div className="field">
                <label htmlFor="k-mes">{f.limites.tetoMes}</label>
                <input className="input" id="k-mes" type="number" min={0} step={1} inputMode="decimal" value={tetoMes} onChange={(e) => setTetoMes(e.currentTarget.value)} />
                <span className="field__hint">{f.limites.tetoMesDica}</span>
              </div>
              <fieldset className="field">
                <legend className="field__label">{f.limites.aoAtingir}</legend>
                <div className="seg seg--stack" role="radiogroup">
                  {(
                    [
                      ['downgrade', f.limites.rebaixar],
                      ['block', f.limites.bloquear],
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
              <h2>{f.seguranca.titulo}</h2>
            </div>
          </header>
          <div className="card__body">
            <fieldset className="field">
              <legend className="field__label">{f.seguranca.expiraEm}</legend>
              <div className="seg seg--stack" role="radiogroup">
                {editando && (
                  <label>
                    <input type="radio" name="validade" checked={validade === '-1'} onChange={() => setValidade('-1')} />
                    {f.seguranca.manter(inicial?.expiraEm ?? null)}
                  </label>
                )}
                {VALIDADES.map(([v, r]) => (
                  <label key={v}>
                    <input type="radio" name="validade" checked={validade === v} onChange={() => setValidade(v)} />
                    {f.seguranca.validades[r]}
                  </label>
                ))}
              </div>
              {editando && validade !== '-1' && <span className="field__hint">{f.seguranca.novoPrazo}</span>}
            </fieldset>
            <div className="field">
              <label htmlFor="k-ips">{f.seguranca.ips}</label>
              <textarea className="textarea input--mono" id="k-ips" name="ips" rows={3} placeholder="127.0.0.1/32" value={ips} onChange={(e) => setIps(e.currentTarget.value)} />
              <span className="field__hint">{f.seguranca.ipsDica}</span>
            </div>
            <div className="option-row">
              <div className="option-row__text">
                <strong>{f.seguranca.diagnostico}</strong>
                <span>{rico(f.seguranca.diagnosticoTexto)}</span>
              </div>
              <Interruptor nome="diagnostico" ligado={diagnostico} rotuloAcessivel={f.seguranca.diagnostico} aoMudar={setDiagnostico} />
            </div>
            {dados.elevenlabs || elevenlabs !== 'desligado' ? (
              <fieldset className="field">
                <legend className="field__label">{f.seguranca.elevenlabs}</legend>
                <div className="seg seg--stack" role="radiogroup">
                  {NIVEIS_ELEVENLABS.map((v) => (
                    <label key={v}>
                      <input type="radio" name="elevenlabs" checked={elevenlabs === v} onChange={() => setElevenlabs(v)} />
                      {f.seguranca.elevenlabsNiveis[v]}
                    </label>
                  ))}
                </div>
                <span className="field__hint">{rico(f.seguranca.elevenlabsDica)}</span>
              </fieldset>
            ) : null}
          </div>
        </section>

        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>{economia.cartao.titulo}</h2>
              <p>{economia.cartao.chave}</p>
            </div>
          </header>
          <div className="card__body">
            <PoliticaDeCompressao id="k-ec" nivel="chave" valor={compressao} aoMudar={setCompressao} instancia={dados.compressao} />
          </div>
        </section>
      </div>

      <aside className="key-aside">
        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>{f.resumo.titulo}</h2>
              <p>{f.resumo.texto}</p>
            </div>
          </header>
          <div className="card__body">
            <div className="reach">
              <div className="reach__key">
                <Icone nome="key" />
                <strong>{nome || f.resumo.semNome}</strong>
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
                <p className="t-sm t-stop">{f.resumo.nenhuma}</p>
              )}
            </div>
            <dl className="kv kv--compact">
              <dt>{f.resumo.contas}</dt>
              <dd>{plural(alcance.length, ...comum.plural.conta)}</dd>
              <dt>{f.resumo.modelos}</dt>
              <dd>{forcado ? f.resumo.modeloFixo(forcado) : modoModelos === 'all' ? f.resumo.todosDoAlcance : modoModelos === 'list' ? plural(lista.length, ...comum.plural.modelo) : padrao || f.resumo.padraoVazio}</dd>
              <dt>{f.resumo.limites}</dt>
              <dd>
                {f.resumo.reqPorMinuto(rpm || '∞')} · {numero(tetoMes) != null ? f.resumo.porMes(dinheiro(numero(tetoMes))) : f.resumo.semTetoMensal}
              </dd>
              <dt>{f.resumo.expira}</dt>
              <dd>{validade === '-1' ? f.resumo.semMudanca : validade === '0' ? comum.nunca : f.resumo.emDias(validade)}</dd>
            </dl>
            {avisos.length > 0 && (
              <ul className="reach__warn">
                {avisos.map(([tipo, aviso]) => (
                  <li key={aviso}>
                    <Lampada tipo={tipo} />
                    <span>{aviso}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card__foot card__foot--actions">
            <Link className="btn" href={inicial ? `/chaves/${inicial.id}` : '/chaves'}>
              {comum.cancelar}
            </Link>
            <button className="btn btn--primary" type="submit" disabled={enviando}>
              <Icone nome={inicial ? 'check' : 'key'} />
              {enviando ? comum.salvando : inicial ? f.salvarEscopo : f.criarChave}
            </button>
          </div>
        </section>
      </aside>
    </form>
  );
}
