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
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { opcoesDoMapa } from '@/components/seletor-lista';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDosModelos } from '@/i18n/modelos';
import type { TextosDosModelos } from '@/i18n/pt/modelos';
import { rico } from '@/i18n/rico';
import type { AlvoDoModeloVirtual } from '@/engine/esquemas';
import type { DadosDosModelosVirtuais } from '@/server/painel/modelos';
import { acaoCriarModeloVirtual, acaoEditarModeloVirtual, acaoExcluirModeloVirtual } from './acoes';

type Virtual = DadosDosModelosVirtuais['virtuais'][number];
type Opcoes = DadosDosModelosVirtuais['opcoes'];

const ICONE: Record<AlvoDoModeloVirtual['type'], NomeDoIcone> = { combo: 'workflow', pool: 'layers', provider: 'plug', accounts: 'user' };

/** Chave estável de um alvo (para lista e para não repetir). */
const chaveDoAlvo = (a: AlvoDoModeloVirtual) => (a.type === 'accounts' ? `accounts:${a.ids.join(',')}` : `${a.type}:${a.id}`);

function rotuloDoAlvo(a: AlvoDoModeloVirtual, o: Opcoes, t: TextosDosModelos['virtuais']['alvo']): string {
  if (a.type === 'combo') return a.id;
  if (a.type === 'pool') return o.pools.find((p) => p.id === a.id)?.nome ?? t.poolRemovido;
  if (a.type === 'provider') return t.provedorTodas(o.provedores.find((p) => p.id === a.id)?.nome ?? a.id);
  return a.ids.map((id) => o.contas.find((c) => c.id === id)?.ref ?? t.contaRemovida).join(', ');
}

function EditorDoVirtual({ virtual, opcoes, aberto, aoFechar }: { virtual: Virtual | null; opcoes: Opcoes; aberto: boolean; aoFechar: () => void }) {
  const t = useTextos(textosDosModelos).virtuais;
  const c = useTextos(textosComuns);
  const { plural } = useFormato();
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
      ? opcoes.combos.map((cb) => ({ valor: cb.id, rotulo: cb.ativo ? cb.id : t.alvo.desligado(cb.id) }))
      : tipo === 'pool'
        ? opcoes.pools.map((p) => ({ valor: p.id, rotulo: p.nome }))
        : tipo === 'provider'
          ? opcoes.provedores.map((p) => ({ valor: p.id, rotulo: p.nome }))
          : opcoes.contas.map((conta) => ({ valor: conta.id, rotulo: conta.ref }));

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
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    aoFechar();
    // Só a edição devolve quantas chaves e regras levaram o nome novo junto.
    const ref = r.dados as { chaves?: number; regras?: number };
    const propagou = ref.chaves || ref.regras ? { chaves: plural(ref.chaves ?? 0, ...c.plural.chave), regras: plural(ref.regras ?? 0, ...t.gravacao.regra) } : null;
    mostrar({
      ok: true,
      titulo: virtual ? t.gravacao.salvo : t.gravacao.criado,
      mensagem: rico(t.gravacao.mensagem(dados.id, propagou)),
    });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--wide" rotuloId={rotuloId}>
      <form noValidate onSubmit={salvar} className="dlg__form">
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{virtual ? t.editor.tituloEditar(virtual.id) : t.editor.tituloNovo}</h2>
            <p>{t.editor.texto}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={aoFechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-id`}>
                {c.nome} <span className="field__req">*</span>
              </label>
              <input className="input input--mono" id={`${rotuloId}-id`} name="id" required pattern="mr/[a-z0-9][a-z0-9.\-]{1,30}" defaultValue={virtual?.id ?? 'mr/'} autoComplete="off" spellCheck={false} />
              <span className="field__hint">{t.editor.nomeDica(Boolean(virtual))}</span>
            </div>
            <div className="field">
              <label htmlFor={`${rotuloId}-modelo`}>{t.editor.modeloEntregue}{soCombos ? '' : <span className="field__req"> *</span>}</label>
              <SeletorDeModelo
                id={`${rotuloId}-modelo`}
                name="modelo"
                obrigatorio={!soCombos}
                valorInicial={virtual?.modelo ?? ''}
                antes={soCombos ? [{ valor: '', rotulo: t.editor.modeloDeCadaEstagio }] : undefined}
                fontes={{ modelos: opcoes.modelos }}
              />
              <span className="field__hint">{t.editor.modeloDica}</span>
            </div>
            <div className="field span-2">
              <label htmlFor={`${rotuloId}-descricao`}>{c.descricao}</label>
              <input className="input" id={`${rotuloId}-descricao`} name="descricao" maxLength={200} defaultValue={virtual?.descricao ?? ''} placeholder={t.editor.descricaoExemplo} />
            </div>
          </div>
          <fieldset className="field">
            <legend className="field__label">
              {t.editor.alvosEmOrdem} <span className="field__req">*</span>
            </legend>
            <input type="hidden" aria-required="true" data-label={t.editor.alvos} data-valid={alvos.length ? '1' : '0'} />
            {alvos.length ? (
              <ol className="stack-2">
                {alvos.map((a, i) => (
                  <li key={chaveDoAlvo(a)} className="row-2 alvo-virtual">
                    <span className="t-label">{i + 1}</span>
                    <span className="chip">
                      <Icone nome={ICONE[a.type]} />
                      <span className={a.type === 'pool' || a.type === 'provider' ? undefined : 't-mono'} title={rotuloDoAlvo(a, opcoes, t.alvo)}>{rotuloDoAlvo(a, opcoes, t.alvo)}</span>
                    </span>
                    <span className="grow" />
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.editor.subir} disabled={i === 0} onClick={() => mover(i, -1)}>
                      <Icone nome="chevron-up" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.editor.descer} disabled={i === alvos.length - 1} onClick={() => mover(i, 1)}>
                      <Icone nome="chevron-down" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.editor.tirar} onClick={() => setAlvos(alvos.filter((_, j) => j !== i))}>
                      <Icone nome="x" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="t-sm t-faint">{t.editor.nenhumAlvo}</p>
            )}
            <div className="row-2 row-wrap">
              <Seletor
                rotulo={t.editor.tipoDeAlvo}
                valor={tipo}
                aoMudar={(v) => {
                  setTipo(v as AlvoDoModeloVirtual['type']);
                  setEscolha('');
                }}
                opcoes={opcoesDoMapa(t.alvo.tipo)}
              />
              <Seletor classe="grow" rotulo={t.editor.alvo} valor={escolha || itens[0]?.valor || ''} aoMudar={setEscolha} desabilitado={!itens.length} vazio={t.editor.nadaDesteTipo} opcoes={itens} />
              <button type="button" className="btn" onClick={adicionar} disabled={!itens.length}>
                <Icone nome="plus" />
                {t.editor.adicionar}
              </button>
            </div>
          </fieldset>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoFechar}>
            {c.cancelar}
          </button>
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            <Icone nome="check" />
            {enviando ? c.salvando : virtual ? t.editor.salvar : t.editor.criar}
          </button>
        </footer>
      </form>
    </Dialogo>
  );
}

export function BotaoNovoVirtual({ opcoes }: { opcoes: Opcoes }) {
  const t = useTextos(textosDosModelos);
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
        {t.virtuais.novo}
      </button>
      <EditorDoVirtual key={vez} virtual={null} opcoes={opcoes} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}

function CartaoDoVirtual({ v, opcoes, podeEditar }: { v: Virtual; opcoes: Opcoes; podeEditar: boolean }) {
  const t = useTextos(textosDosModelos).virtuais;
  const c = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState(false);
  const [vez, setVez] = useState(0);

  async function excluir() {
    const sim = await confirmar({ titulo: t.exclusao.pergunta(v.id), mensagem: t.exclusao.texto, rotulo: t.exclusao.botao, perigo: true, digitar: v.id });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirModeloVirtual(v.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelExcluir, mensagem: r.mensagem });
    avisar(t.exclusao.excluido(v.id));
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
              {c.editar}
            </button>
            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.cartao.excluir(v.id)} onClick={excluir}>
              <Icone nome="trash" />
            </button>
          </div>
        ) : null}
      </div>
      <div className="card__body">
        <dl className="kv kv--compact">
          <dt>{t.cartao.entrega}</dt>
          <dd className="t-mono">{v.modelo ?? t.cartao.entregaPadrao}</dd>
          <dt>{t.cartao.alvos}</dt>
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
  const t = useTextos(textosDosModelos).virtuais;
  if (!virtuais.length) {
    return (
      <section className="card">
        <div className="card__body">
          <Vazio icone="sparkles" titulo={t.vazio.titulo} texto={t.vazio.texto} />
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
