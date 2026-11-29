'use client';
// Conectar: o catálogo (busca + tipo) e o diálogo da conta. O mesmo diálogo serve para conectar um provedor do
// catálogo, adicionar conta a um provedor conectado e criar um provedor compatível com OpenAI/Anthropic. A chave vai
// direto para o cofre: a tela nunca mais a mostra.
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { Selo, Vazio } from '@/components/pecas';
import { useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDosProvedores } from '@/i18n/provedores';
import { rico } from '@/i18n/rico';
import { textosDoUpstream } from '@/i18n/upstream';
import { seloDoProvedor } from '@/lib/selos';
import type { ItemParaConectar } from '@/server/painel/provedores';
import type { AvisoDoProvedor, MetodoDeConexao, PendenciaDoProvedor, TipoDoProvedor } from '@/upstream/catalogo';
import { acaoAdicionarConta, acaoConectarConta, acaoCriarProvedorCompativel } from './acoes';
import { LoginDaConta } from './login';

/** Para quem a conta nova vai. */
export type AlvoDaConta =
  | { modo: 'catalogo'; upstreamId: string; nome: string; prefixo: string; tipo: TipoDoProvedor; metodos: MetodoDeConexao[]; aviso: AvisoDoProvedor | null; cor: string | null }
  | { modo: 'provedor'; provedorId: string; upstreamId: string; nome: string; prefixo: string; tipo: TipoDoProvedor; metodos: MetodoDeConexao[]; aviso: AvisoDoProvedor | null; cor: string | null }
  | { modo: 'compativel' };

const PADRAO_LOCAL = 'http://127.0.0.1:11434';

const FORMATOS = ['openai-chat', 'openai-responses', 'anthropic'] as const;

const lista = (texto: string, separador: RegExp) =>
  texto
    .split(separador)
    .map((x) => x.trim())
    .filter(Boolean);

function numeroOuNulo(texto: FormDataEntryValue | null): number | null {
  const t = String(texto ?? '').trim().replace(',', '.');
  return t ? Number(t) : null;
}

export function DialogoDeConta({ alvo, aoFechar }: { alvo: AlvoDaConta | null; aoFechar: () => void }) {
  const upstream = useTextos(textosDoUpstream);
  const t = useTextos(textosDosProvedores);
  const c = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const [apelido, setApelido] = useState('');
  const [prefixo, setPrefixo] = useState('');
  const [escolhido, setEscolhido] = useState<MetodoDeConexao | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const compativel = alvo?.modo === 'compativel';
  const metodos = alvo && alvo.modo !== 'compativel' ? alvo.metodos : [];
  const metodo: MetodoDeConexao = compativel ? 'chave' : escolhido && metodos.includes(escolhido) ? escolhido : (metodos[0] ?? 'chave');
  const prefixoMostrado = compativel ? prefixo || t.conectar.campos.prefixoPadrao : (alvo?.prefixo ?? '');
  const rotuloDoMetodo: Partial<Record<MetodoDeConexao, string>> = t.conectar.metodo;

  function fechar() {
    // O diálogo fica montado depois de fechar, e os campos não controlados guardavam o que foi digitado: a próxima
    // abertura (de outra conta, de outro provedor) mostrava a CHAVE DE API anterior preenchida.
    formulario.current?.reset();
    setApelido('');
    setPrefixo('');
    setEscolhido(null);
    aoFechar();
  }

  function conectada(r: { ref: string; provedorId: string }) {
    fechar();
    mostrar({
      ok: true,
      titulo: t.conectar.conectada.titulo,
      mensagem: rico(t.conectar.conectada.mensagem(r.ref)),
    });
    roteador.push(`/provedores/${r.provedorId}`);
    roteador.refresh();
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!alvo || !conferir(form)) return;
    const fd = new FormData(form);
    const chave = String(fd.get('chave') ?? '').trim();
    const credencial =
      metodo === 'servidor-local'
        ? { tipo: 'servidor-local', url: String(fd.get('url') ?? '').trim() }
        : metodo === 'sem-credencial' || (compativel && !chave)
          ? { tipo: 'sem-credencial' }
          : { tipo: 'chave', valor: chave };
    const conta = {
      alias: String(fd.get('alias') ?? '').trim(),
      rotulo: String(fd.get('rotulo') ?? '').trim(),
      etiquetas: lista(String(fd.get('etiquetas') ?? ''), /,/),
      peso: 100,
      tetoMensalUsd: numeroOuNulo(fd.get('teto')),
      credencial,
    };
    const r = await chamar(async () =>
      alvo.modo === 'compativel'
        ? await acaoCriarProvedorCompativel({
            prefixo: String(fd.get('prefixo') ?? '').trim(),
            nome: String(fd.get('nome') ?? '').trim(),
            formato: String(fd.get('formato') ?? 'openai-chat'),
            baseUrl: String(fd.get('baseUrl') ?? '').trim(),
            modelos: lista(String(fd.get('modelos') ?? ''), /[\n,]/),
            conta,
          })
        : alvo.modo === 'catalogo'
          ? await acaoConectarConta(alvo.upstreamId, conta)
          : await acaoAdicionarConta(alvo.provedorId, conta));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.conta.naoFoiPossivelConectar, mensagem: r.mensagem });
    conectada(r.dados);
  }

  const titulo = !alvo ? '' : alvo.modo === 'compativel' ? t.conectar.titulo.compativel : `${t.conectar.titulo.novaConta} · ${alvo.nome}`;
  const descricao = compativel
    ? t.conectar.descricao.compativel
    : metodo === 'servidor-local'
      ? t.conectar.descricao.servidorLocal
      : metodo === 'sem-credencial'
        ? t.conectar.descricao.semCredencial
        : metodo === 'oauth'
          ? t.conectar.descricao.oauth
        : t.conectar.descricao.chave;

  return (
    <Dialogo aberto={alvo !== null} aoFechar={fechar} rotuloId="dlg-conta">
      <header className="dlg__head">
        <div className="grow stack-3">
          <div>
            <h2 id="dlg-conta">{titulo}</h2>
            <p>{descricao}</p>
          </div>
          {metodos.length > 1 ? (
            <div className="seg" role="radiogroup" aria-label={t.conectar.comoConectar}>
              {metodos.map((m) => (
                <label key={m}>
                  <input type="radio" name="conta-metodo" checked={metodo === m} onChange={() => setEscolhido(m)} />
                  {rotuloDoMetodo[m] ?? m}
                </label>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={fechar}>
          <Icone nome="x" />
        </button>
      </header>
      {alvo && alvo.modo !== 'compativel' && metodo === 'oauth' ? (
        <LoginDaConta key={alvo.upstreamId} upstreamId={alvo.upstreamId} nome={alvo.nome} prefixo={alvo.prefixo} aviso={alvo.aviso} aoConcluir={conectada} aoCancelar={fechar} />
      ) : (
        <form ref={formulario} noValidate onSubmit={enviar} className="dlg__form">
          <div className="dlg__body">
            <div className="stack-4">
              {alvo && alvo.modo !== 'compativel' && alvo.aviso ? (
                <div className="callout callout--caution">
                  <Icone nome="alert" />
                  <div className="callout__body">
                    <span>{upstream.avisos[alvo.aviso]}</span>
                  </div>
                </div>
              ) : null}
              <div className="form-grid">
                {compativel ? (
                  <>
                    <div className="field">
                      <label htmlFor="c-nome">
                        {t.conectar.campos.nomeDoProvedor} <span className="field__req">*</span>
                      </label>
                      <input className="input" id="c-nome" name="nome" required maxLength={60} placeholder={t.conectar.campos.nomeDoProvedorExemplo} />
                    </div>
                    <div className="field">
                      <label htmlFor="c-prefixo">
                        {t.conectar.campos.prefixo} <span className="field__req">*</span>
                      </label>
                      <input
                        className="input input--mono"
                        id="c-prefixo"
                        name="prefixo"
                        required
                        pattern="[a-z][a-z0-9\-]{1,15}"
                        title={t.conectar.campos.prefixoRegra}
                        autoComplete="off"
                        spellCheck={false}
                        value={prefixo}
                        onChange={(e) => setPrefixo(e.currentTarget.value)}
                        placeholder={t.conectar.campos.prefixoExemplo}
                      />
                      <span className="field__hint">
                        {t.conectar.campos.clienteChama} <code>{t.conectar.campos.chamada(prefixoMostrado)}</code>.
                      </span>
                    </div>
                    <div className="field">
                      <label htmlFor="c-formato">{t.conectar.campos.formato}</label>
                      <Seletor id="c-formato" name="formato" valorInicial="openai-chat" opcoes={FORMATOS.map((id) => ({ valor: id, rotulo: t.conectar.formatos[id] }))} />
                    </div>
                    <div className="field">
                      <label htmlFor="c-url">
                        {t.conectar.campos.enderecoBase} <span className="field__req">*</span>
                      </label>
                      <input className="input input--mono" id="c-url" name="baseUrl" type="url" required placeholder={t.conectar.campos.enderecoBaseExemplo} spellCheck={false} />
                      <span className="field__hint">{t.conectar.campos.enderecoBaseDica}</span>
                    </div>
                    <div className="field span-2">
                      <label htmlFor="c-modelos">
                        {t.conectar.campos.modelos} <span className="field__req">*</span>
                      </label>
                      <textarea className="input input--mono" id="c-modelos" name="modelos" required rows={3} placeholder={t.conectar.campos.modelosExemplo} spellCheck={false} />
                      <span className="field__hint">{t.conectar.campos.modelosDica}</span>
                    </div>
                  </>
                ) : null}
                <div className="field">
                  <label htmlFor="a-alias">
                    {t.conta.apelido} <span className="field__req">*</span>
                  </label>
                  <input
                    className="input input--mono"
                    id="a-alias"
                    name="alias"
                    required
                    pattern="[a-z0-9][a-z0-9\-]{1,23}"
                    title={t.conta.apelidoRegra}
                    autoComplete="off"
                    spellCheck={false}
                    value={apelido}
                    onChange={(e) => setApelido(e.currentTarget.value)}
                    placeholder={t.conectar.campos.apelidoExemplo}
                  />
                  <span className="field__hint">
                    {t.conta.nomeNoSeletor}: <code>{t.conta.seletor(prefixoMostrado, apelido || t.conta.apelidoPadrao)}</code>
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="a-rotulo">{t.conectar.campos.nomeDeExibicao}</label>
                  <input className="input" id="a-rotulo" name="rotulo" maxLength={60} placeholder={t.conectar.campos.nomeDeExibicaoExemplo} />
                </div>
                <div className="field span-2">
                  <label htmlFor="a-tags">{t.conectar.campos.etiquetas}</label>
                  <input className="input input--mono" id="a-tags" name="etiquetas" placeholder={t.conectar.campos.etiquetasExemplo} autoComplete="off" spellCheck={false} />
                  <span className="field__hint">{rico(t.conectar.campos.etiquetasDica)}</span>
                </div>
                {metodo === 'servidor-local' ? (
                  <div className="field span-2">
                    <label htmlFor="a-url">
                      {t.conectar.campos.enderecoDoServidor} <span className="field__req">*</span>
                    </label>
                    <input className="input input--mono" id="a-url" name="url" type="url" required defaultValue={PADRAO_LOCAL} spellCheck={false} />
                  </div>
                ) : null}
                {metodo === 'chave' ? (
                  <div className="field span-2">
                    <label htmlFor="a-chave">
                      {t.conectar.campos.chave} {compativel ? null : <span className="field__req">*</span>}
                    </label>
                    <input className="input input--mono" id="a-chave" name="chave" type="password" required={!compativel} minLength={8} autoComplete="off" spellCheck={false} placeholder={t.conectar.campos.chaveExemplo} />
                    <span className="field__hint">{t.conectar.campos.chaveDica(compativel)}</span>
                  </div>
                ) : null}
                {compativel || alvo?.tipo === 'apikey' ? (
                  <div className="field span-2">
                    <label htmlFor="a-teto">{t.conectar.campos.teto}</label>
                    <input className="input" id="a-teto" name="teto" type="number" min={0} step="1" inputMode="decimal" placeholder={t.conectar.campos.tetoExemplo} />
                    <span className="field__hint">{t.conectar.campos.tetoDica}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={fechar}>
              {c.cancelar}
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="plus" />
              {enviando ? t.conectar.enviar.conectando : compativel ? t.conectar.enviar.criarProvedor : t.conectar.enviar.conectarConta}
            </button>
          </footer>
        </form>
      )}
    </Dialogo>
  );
}

function Catalogo({ itens, aberto, aoFechar, aoEscolher }: { itens: ItemParaConectar[]; aberto: boolean; aoFechar: () => void; aoEscolher: (alvo: AlvoDaConta) => void }) {
  const t = useTextos(textosDosProvedores);
  const c = useTextos(textosComuns);
  const { plural } = useFormato();
  const { TIPO_DE_PROVEDOR } = useRotulos();
  const upstream = useTextos(textosDoUpstream);
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<TipoDoProvedor | ''>('');
  const TIPOS: Array<[TipoDoProvedor | '', string]> = [['', t.catalogo.todos], ...(Object.entries(TIPO_DE_PROVEDOR).map(([k, v]) => [k, v.rotulo]) as Array<[TipoDoProvedor, string]>)];
  const termo = busca.trim().toLowerCase();
  const visiveis = itens.filter((i) => (!tipo || i.tipo === tipo) && (!termo || `${i.nome} ${i.prefixo} ${i.upstreamId}`.toLowerCase().includes(termo)));
  // Quem conecta pelo painel vem primeiro; o que ainda não conecta fica no fim, com o motivo.
  const ordenados = [...visiveis.filter((i) => !i.pendente), ...visiveis.filter((i) => i.pendente)];

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--xl" rotuloId="dlg-catalogo">
      <header className="dlg__head">
        <div className="grow">
          <h2 id="dlg-catalogo">{t.catalogo.titulo}</h2>
          <p>{t.catalogo.texto}</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={aoFechar}>
          <Icone nome="x" />
        </button>
      </header>
      <div className="dlg__body">
        <div className="stack-4">
          <div className="filters">
            <label className="input-affix grow">
              <Icone nome="search" />
              <span className="sr-only">{t.catalogo.buscar}</span>
              <input className="input" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} placeholder={t.catalogo.buscar} />
            </label>
            <div className="seg" role="radiogroup" aria-label={t.catalogo.tipo}>
              {TIPOS.map(([k, rotulo]) => (
                <label key={k || 'todos'}>
                  <input type="radio" name="cat-tipo" checked={tipo === k} onChange={() => setTipo(k)} />
                  {rotulo}
                </label>
              ))}
            </div>
          </div>
          <div className="cat-item">
            <Selo selo={{ sigla: '{ }', cor: '#a2b4b1', nome: t.catalogo.compativel.selo }} />
            <div className="grow">
              <strong>{t.catalogo.compativel.titulo}</strong>
              <p>{t.catalogo.compativel.texto}</p>
            </div>
            <button type="button" className="btn btn--sm" onClick={() => aoEscolher({ modo: 'compativel' })}>
              {t.catalogo.compativel.configurar}
            </button>
          </div>
          <div className="catalog">
            {ordenados.length ? (
              ordenados.map((i) => (
                <div key={i.upstreamId} className={`cat-item${i.pendente ? ' is-deprecated' : ''}`}>
                  {i.conectado?.contas ? (
                    <span className="cat-item__contas">
                      <Icone nome="check" />
                      {plural(i.conectado.contas, ...t.plural.conectada)}
                    </span>
                  ) : null}
                  <Selo selo={seloDoProvedor({ id: i.prefixo, nome: i.nome, cor: i.cor })} />
                  <div className="grow">
                    <strong>{i.nome}</strong>
                    <p>
                      <code>{i.prefixo}/</code> · {TIPO_DE_PROVEDOR[i.tipo]?.rotulo ?? i.tipo}
                      {i.modelos ? ` · ${plural(i.modelos, ...c.plural.modelo)}` : i.repassaModelos ? ` · ${t.catalogo.qualquerModelo}` : ''}
                    </p>
                    {i.pendente ? <p className="t-xs t-faint">{upstream.pendencias[i.pendente]}</p> : null}
                  </div>
                  <button
                    type="button"
                    className={`btn btn--sm${i.conectado ? '' : ' btn--primary'}`}
                    disabled={Boolean(i.pendente)}
                    title={i.conectado ? t.catalogo.adicionarOutra(i.nome) : undefined}
                    aria-label={i.conectado ? t.catalogo.adicionarOutra(i.nome) : undefined}
                    onClick={() => aoEscolher({ modo: 'catalogo', upstreamId: i.upstreamId, nome: i.nome, prefixo: i.prefixo, tipo: i.tipo, metodos: i.metodos, aviso: i.aviso, cor: i.cor })}
                  >
                    {i.conectado ? (
                      <>
                        <Icone nome="plus" />
                        {t.catalogo.conta}
                      </>
                    ) : (
                      t.catalogo.conectar
                    )}
                  </button>
                </div>
              ))
            ) : (
              <Vazio icone="search" titulo={t.catalogo.vazio.titulo} texto={t.catalogo.vazio.texto} />
            )}
          </div>
        </div>
      </div>
    </Dialogo>
  );
}

/** Botão "Conectar provedor" da lista: abre o catálogo e, escolhido o provedor, o diálogo da conta. */
export function BotaoConectar({ itens }: { itens: ItemParaConectar[] }) {
  const t = useTextos(textosDosProvedores);
  const [catalogo, setCatalogo] = useState(false);
  const [alvo, setAlvo] = useState<AlvoDaConta | null>(null);
  return (
    <>
      <button type="button" className="btn btn--primary" onClick={() => setCatalogo(true)}>
        <Icone nome="plus" />
        {t.conectar.botao}
      </button>
      <Catalogo
        itens={itens}
        aberto={catalogo}
        aoFechar={() => setCatalogo(false)}
        aoEscolher={(a) => {
          setCatalogo(false);
          // Espera o catálogo terminar de sair antes de abrir o próximo diálogo (a animação de saída é de 120 ms).
          setTimeout(() => setAlvo(a), 140);
        }}
      />
      <DialogoDeConta alvo={alvo} aoFechar={() => setAlvo(null)} />
    </>
  );
}

/** "Adicionar conta" no detalhe de um provedor já conectado. */
export function BotaoAdicionarConta({ alvo, pendente }: { alvo: Extract<AlvoDaConta, { modo: 'provedor' }>; pendente: PendenciaDoProvedor | null }) {
  const upstream = useTextos(textosDoUpstream);
  const t = useTextos(textosDosProvedores);
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="btn btn--primary" disabled={Boolean(pendente)} title={pendente ? upstream.pendencias[pendente] : undefined} onClick={() => setAberto(true)}>
        <Icone nome="plus" />
        {t.conectar.adicionarConta}
      </button>
      <DialogoDeConta alvo={aberto ? alvo : null} aoFechar={() => setAberto(false)} />
    </>
  );
}
