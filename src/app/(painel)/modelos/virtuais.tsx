'use client';
// Aba Modelos virtuais: um nome estável (`mr/opus`) que o cliente chama, com alvos em ordem de preferência. Trocar de
// provedor amanhã muda aqui, e nenhuma ferramenta precisa ser reconfigurada. Gravar responde em modal; excluir pergunta
// com a palavra digitada (quem chama o nome passa a receber 404).
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone, type NomeDoIcone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { plural } from '@/lib/formato';
import type { AlvoDoModeloVirtual } from '@/engine/esquemas';
import type { DadosDosModelosVirtuais } from '@/server/painel/modelos';
import { acaoCriarModeloVirtual, acaoEditarModeloVirtual, acaoExcluirModeloVirtual } from './acoes';

type Virtual = DadosDosModelosVirtuais['virtuais'][number];
type Opcoes = DadosDosModelosVirtuais['opcoes'];

const ICONE: Record<AlvoDoModeloVirtual['type'], NomeDoIcone> = { combo: 'workflow', pool: 'layers', provider: 'plug', accounts: 'user' };
const TIPO: Record<AlvoDoModeloVirtual['type'], string> = { combo: 'Combo', pool: 'Pool', provider: 'Provedor', accounts: 'Conta' };

/** Chave estável de um alvo (para lista e para não repetir). */
const chaveDoAlvo = (a: AlvoDoModeloVirtual) => (a.type === 'accounts' ? `accounts:${a.ids.join(',')}` : `${a.type}:${a.id}`);

function rotuloDoAlvo(a: AlvoDoModeloVirtual, o: Opcoes): string {
  if (a.type === 'combo') return a.id;
  if (a.type === 'pool') return o.pools.find((p) => p.id === a.id)?.nome ?? 'pool removido';
  if (a.type === 'provider') return `${o.provedores.find((p) => p.id === a.id)?.nome ?? a.id} (todas as contas)`;
  return a.ids.map((id) => o.contas.find((c) => c.id === id)?.ref ?? 'conta removida').join(', ');
}

function EditorDoVirtual({ virtual, opcoes, aberto, aoFechar }: { virtual: Virtual | null; opcoes: Opcoes; aberto: boolean; aoFechar: () => void }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const [alvos, setAlvos] = useState<AlvoDoModeloVirtual[]>(virtual?.alvos.map((a) => a.alvo) ?? []);
  const [tipo, setTipo] = useState<AlvoDoModeloVirtual['type']>(opcoes.combos.length ? 'combo' : 'provider');
  const [escolha, setEscolha] = useState('');
  const rotuloId = virtual ? `dlg-virtual-${virtual.id.replace(/\W/g, '-')}` : 'dlg-virtual-novo';
  const soCombos = alvos.length > 0 && alvos.every((a) => a.type === 'combo');
  const itens: Array<{ valor: string; rotulo: string }> =
    tipo === 'combo'
      ? opcoes.combos.map((c) => ({ valor: c.id, rotulo: c.ativo ? c.id : `${c.id} (desligado)` }))
      : tipo === 'pool'
        ? opcoes.pools.map((p) => ({ valor: p.id, rotulo: p.nome }))
        : tipo === 'provider'
          ? opcoes.provedores.map((p) => ({ valor: p.id, rotulo: p.nome }))
          : opcoes.contas.map((c) => ({ valor: c.id, rotulo: c.ref }));

  function adicionar() {
    const valor = escolha || itens[0]?.valor;
    if (!valor) return;
    const novo: AlvoDoModeloVirtual = tipo === 'accounts' ? { type: 'accounts', ids: [valor] } : { type: tipo, id: valor };
    if (alvos.some((a) => chaveDoAlvo(a) === chaveDoAlvo(novo))) return;
    setAlvos([...alvos, novo]);
  }
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= alvos.length) return;
    const nova = [...alvos];
    [nova[i], nova[j]] = [nova[j]!, nova[i]!];
    setAlvos(nova);
  };

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const modelo = String(fd.get('modelo') ?? '').trim();
    const dados = { id: String(fd.get('id') ?? '').trim(), descricao: String(fd.get('descricao') ?? '').trim(), modelo: modelo || null, alvos };
    const r = await chamar(async () => virtual ? await acaoEditarModeloVirtual(virtual.id, dados) : await acaoCriarModeloVirtual(dados));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    aoFechar();
    // Só a edição devolve quantas chaves e regras levaram o nome novo junto.
    const ref = r.dados as { chaves?: number; regras?: number };
    const propagou = ref.chaves || ref.regras ? ` O nome novo foi junto para ${plural(ref.chaves ?? 0, 'chave', 'chaves')} e ${plural(ref.regras ?? 0, 'regra', 'regras')}.` : '';
    mostrar({
      ok: true,
      titulo: virtual ? 'Modelo virtual salvo' : 'Modelo virtual criado',
      mensagem: (
        <>
          Chame <code>{dados.id}</code> no campo <code>model</code>. Ele aparece em <code>/v1/models</code> para as chaves que o liberam.{propagou}
        </>
      ),
    });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--wide" rotuloId={rotuloId}>
      <form noValidate onSubmit={salvar} className="dlg__form">
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{virtual ? `Editar ${virtual.id}` : 'Novo modelo virtual'}</h2>
            <p>Um nome estável que o cliente usa. Se amanhã você trocar de provedor, muda aqui, e nenhuma ferramenta precisa ser reconfigurada.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-id`}>
                Nome <span className="field__req">*</span>
              </label>
              <input className="input input--mono" id={`${rotuloId}-id`} name="id" required pattern="mr/[a-z0-9][a-z0-9.\-]{1,30}" defaultValue={virtual?.id ?? 'mr/'} autoComplete="off" spellCheck={false} />
              <span className="field__hint">Comece com mr/ e use letras minúsculas, números, ponto ou hífen.{virtual ? ' Renomear leva junto as chaves e regras que citam o nome.' : ''}</span>
            </div>
            <div className="field">
              <label htmlFor={`${rotuloId}-modelo`}>Modelo entregue{soCombos ? '' : <span className="field__req"> *</span>}</label>
              <input className="input input--mono" id={`${rotuloId}-modelo`} name="modelo" list={`${rotuloId}-modelos`} required={!soCombos} defaultValue={virtual?.modelo ?? ''} placeholder={soCombos ? 'o de cada estágio do combo' : 'claude-opus-5-5'} autoComplete="off" spellCheck={false} />
              <datalist id={`${rotuloId}-modelos`}>
                {opcoes.modelos.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <span className="field__hint">O modelo pedido nos alvos que não são combo.</span>
            </div>
            <div className="field span-2">
              <label htmlFor={`${rotuloId}-descricao`}>Descrição</label>
              <input className="input" id={`${rotuloId}-descricao`} name="descricao" maxLength={200} defaultValue={virtual?.descricao ?? ''} placeholder="Para que serve este nome" />
            </div>
          </div>
          <fieldset className="field">
            <legend className="field__label">
              Alvos, em ordem de preferência <span className="field__req">*</span>
            </legend>
            <input type="hidden" aria-required="true" data-label="Alvos" data-valid={alvos.length ? '1' : '0'} />
            {alvos.length ? (
              <ol className="stack-2">
                {alvos.map((a, i) => (
                  <li key={chaveDoAlvo(a)} className="row-2 alvo-virtual">
                    <span className="t-label">{i + 1}</span>
                    <span className="chip">
                      <Icone nome={ICONE[a.type]} />
                      <span className={a.type === 'pool' || a.type === 'provider' ? undefined : 't-mono'} title={rotuloDoAlvo(a, opcoes)}>{rotuloDoAlvo(a, opcoes)}</span>
                    </span>
                    <span className="grow" />
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>
                      <Icone nome="chevron-up" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label="Descer" disabled={i === alvos.length - 1} onClick={() => mover(i, 1)}>
                      <Icone nome="chevron-down" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label="Tirar alvo" onClick={() => setAlvos(alvos.filter((_, j) => j !== i))}>
                      <Icone nome="x" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="t-sm t-faint">Nenhum alvo ainda. Se o primeiro falhar, o pedido segue para o próximo.</p>
            )}
            <div className="row-2 row-wrap">
              <select
                className="select"
                aria-label="Tipo de alvo"
                value={tipo}
                onChange={(e) => {
                  setTipo(e.currentTarget.value as AlvoDoModeloVirtual['type']);
                  setEscolha('');
                }}
              >
                {(Object.keys(TIPO) as Array<AlvoDoModeloVirtual['type']>).map((t) => (
                  <option key={t} value={t}>
                    {TIPO[t]}
                  </option>
                ))}
              </select>
              <select className="select grow" aria-label="Alvo" value={escolha || itens[0]?.valor || ''} onChange={(e) => setEscolha(e.currentTarget.value)} disabled={!itens.length}>
                {itens.length ? (
                  itens.map((x) => (
                    <option key={x.valor} value={x.valor}>
                      {x.rotulo}
                    </option>
                  ))
                ) : (
                  <option value="">Nada deste tipo ainda</option>
                )}
              </select>
              <button type="button" className="btn" onClick={adicionar} disabled={!itens.length}>
                <Icone nome="plus" />
                Adicionar alvo
              </button>
            </div>
          </fieldset>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            <Icone nome="check" />
            {enviando ? 'Salvando…' : virtual ? 'Salvar' : 'Criar modelo virtual'}
          </button>
        </footer>
      </form>
    </Dialogo>
  );
}

export function BotaoNovoVirtual({ opcoes }: { opcoes: Opcoes }) {
  const [aberto, setAberto] = useState(false);
  const [vez, setVez] = useState(0);
  return (
    <>
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => {
          setVez((v) => v + 1);
          setAberto(true);
        }}
      >
        <Icone nome="plus" />
        Novo modelo virtual
      </button>
      <EditorDoVirtual key={vez} virtual={null} opcoes={opcoes} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}

function CartaoDoVirtual({ v, opcoes, podeEditar }: { v: Virtual; opcoes: Opcoes; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState(false);
  const [vez, setVez] = useState(0);

  async function excluir() {
    const sim = await confirmar({ titulo: `Excluir ${v.id}?`, mensagem: 'Quem chama este nome passa a receber 404, e ele sai da lista de modelos das chaves. Não dá para desfazer.', rotulo: 'Excluir modelo virtual', perigo: true, digitar: v.id });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirModeloVirtual(v.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível excluir', mensagem: r.mensagem });
    avisar(`${v.id} excluído`);
    roteador.refresh();
  }

  return (
    <article className="card">
      <div className="card__head">
        <div className="card__title">
          <h3 className="t-mono">{v.id}</h3>
          {v.descricao ? <p>{v.descricao}</p> : null}
        </div>
        {podeEditar ? (
          <div className="row-2">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setVez((x) => x + 1);
                setEditando(true);
              }}
            >
              <Icone nome="pencil" />
              Editar
            </button>
            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Excluir ${v.id}`} onClick={excluir}>
              <Icone nome="trash" />
            </button>
          </div>
        ) : null}
      </div>
      <div className="card__body">
        <dl className="kv kv--compact">
          <dt>Entrega</dt>
          <dd className="t-mono">{v.modelo ?? 'o modelo de cada estágio do combo'}</dd>
          <dt>Alvos</dt>
          <dd>
            <div className="chip-list">
              {v.alvos.map((a, i) => (
                <span key={i} className="chip">
                  <Icone nome={ICONE[a.alvo.type]} />
                  <span className={a.alvo.type === 'pool' || a.alvo.type === 'provider' ? undefined : 't-mono'} title={a.rotulo}>{a.rotulo}</span>
                </span>
              ))}
            </div>
          </dd>
        </dl>
      </div>
      {podeEditar ? <EditorDoVirtual key={vez} virtual={v} opcoes={opcoes} aberto={editando} aoFechar={() => setEditando(false)} /> : null}
    </article>
  );
}

export function ListaDeVirtuais({ virtuais, opcoes, podeEditar }: { virtuais: Virtual[]; opcoes: Opcoes; podeEditar: boolean }) {
  if (!virtuais.length) {
    return (
      <section className="card">
        <div className="card__body">
          <Vazio icone="sparkles" titulo="Nenhum modelo virtual ainda" texto="Crie um nome estável (mr/opus) para as suas ferramentas: trocar o que está por trás dele não exige reconfigurar nenhuma." />
        </div>
      </section>
    );
  }
  return (
    <div className="grid-2">
      {virtuais.map((v) => (
        <CartaoDoVirtual key={v.id} v={v} opcoes={opcoes} podeEditar={podeEditar} />
      ))}
    </div>
  );
}
