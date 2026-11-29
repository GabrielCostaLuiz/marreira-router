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
import { plural } from '@/lib/formato';
import { TIPO_DE_PROVEDOR } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import type { ItemParaConectar } from '@/server/painel/provedores';
import type { MetodoDeConexao, TipoDoProvedor } from '@/upstream/catalogo';
import { acaoAdicionarConta, acaoConectarConta, acaoCriarProvedorCompativel } from './acoes';
import { LoginDaConta } from './login';

const ROTULO_DO_METODO: Partial<Record<MetodoDeConexao, string>> = { oauth: 'Entrar com a conta', chave: 'Chave de API' };

/** Para quem a conta nova vai. */
export type AlvoDaConta =
  | { modo: 'catalogo'; upstreamId: string; nome: string; prefixo: string; tipo: TipoDoProvedor; metodos: MetodoDeConexao[]; aviso: string | null; cor: string | null }
  | { modo: 'provedor'; provedorId: string; upstreamId: string; nome: string; prefixo: string; tipo: TipoDoProvedor; metodos: MetodoDeConexao[]; aviso: string | null; cor: string | null }
  | { modo: 'compativel' };

const PADRAO_LOCAL = 'http://127.0.0.1:11434';

const FORMATOS = [
  { id: 'openai-chat', rotulo: 'OpenAI · chat/completions' },
  { id: 'openai-responses', rotulo: 'OpenAI · responses' },
  { id: 'anthropic', rotulo: 'Anthropic · messages' },
] as const;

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
  const prefixoMostrado = compativel ? prefixo || 'prefixo' : (alvo?.prefixo ?? '');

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
      titulo: 'Conta conectada',
      mensagem: (
        <>
          <code>{r.ref}</code> já entra na rota pela estratégia do provedor. Chaves com “todas as contas” dele passam a usá-la; as com contas escolhidas, não: para essas, edite o escopo.
        </>
      ),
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
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível conectar', mensagem: r.mensagem });
    conectada(r.dados);
  }

  const titulo = !alvo ? '' : alvo.modo === 'compativel' ? 'Provedor compatível' : `Nova conta · ${alvo.nome}`;
  const descricao = compativel
    ? 'Um endpoint próprio que fala o formato da OpenAI ou da Anthropic (vLLM, LiteLLM, um gateway da empresa).'
    : metodo === 'servidor-local'
      ? 'Aponte para o servidor local. Cada conta é uma máquina.'
      : metodo === 'sem-credencial'
        ? 'Este provedor não pede credencial.'
        : metodo === 'oauth'
          ? 'Login pela conta da assinatura: sem copiar chave nenhuma.'
        : 'A chave vai direto para o cofre cifrado. Depois, só os 4 últimos caracteres ficam visíveis.';

  return (
    <Dialogo aberto={alvo !== null} aoFechar={fechar} rotuloId="dlg-conta">
      <header className="dlg__head">
        <div className="grow stack-3">
          <div>
            <h2 id="dlg-conta">{titulo}</h2>
            <p>{descricao}</p>
          </div>
          {metodos.length > 1 ? (
            <div className="seg" role="radiogroup" aria-label="Como conectar">
              {metodos.map((m) => (
                <label key={m}>
                  <input type="radio" name="conta-metodo" checked={metodo === m} onChange={() => setEscolhido(m)} />
                  {ROTULO_DO_METODO[m] ?? m}
                </label>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={fechar}>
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
                    <span>{alvo.aviso}</span>
                  </div>
                </div>
              ) : null}
              <div className="form-grid">
                {compativel ? (
                  <>
                    <div className="field">
                      <label htmlFor="c-nome">
                        Nome do provedor <span className="field__req">*</span>
                      </label>
                      <input className="input" id="c-nome" name="nome" required maxLength={60} placeholder="vLLM da empresa" />
                    </div>
                    <div className="field">
                      <label htmlFor="c-prefixo">
                        Prefixo <span className="field__req">*</span>
                      </label>
                      <input
                        className="input input--mono"
                        id="c-prefixo"
                        name="prefixo"
                        required
                        pattern="[a-z][a-z0-9\-]{1,15}"
                        title="2 a 16 caracteres, começando por letra: letras minúsculas, números e hífen"
                        autoComplete="off"
                        spellCheck={false}
                        value={prefixo}
                        onChange={(e) => setPrefixo(e.currentTarget.value)}
                        placeholder="vllm"
                      />
                      <span className="field__hint">
                        O cliente chama <code>{prefixoMostrado}/modelo</code>.
                      </span>
                    </div>
                    <div className="field">
                      <label htmlFor="c-formato">Formato</label>
                      <select className="select" id="c-formato" name="formato" defaultValue="openai-chat">
                        {FORMATOS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.rotulo}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="c-url">
                        Endereço base <span className="field__req">*</span>
                      </label>
                      <input className="input input--mono" id="c-url" name="baseUrl" type="url" required placeholder="http://10.0.0.5:8000/v1" spellCheck={false} />
                      <span className="field__hint">Sem o caminho final: o roteador acrescenta /chat/completions, /responses ou /messages.</span>
                    </div>
                    <div className="field span-2">
                      <label htmlFor="c-modelos">
                        Modelos <span className="field__req">*</span>
                      </label>
                      <textarea className="input input--mono" id="c-modelos" name="modelos" required rows={3} placeholder={'qwen3-coder-30b\nllama-4-scout'} spellCheck={false} />
                      <span className="field__hint">Um por linha, como o endpoint os chama.</span>
                    </div>
                  </>
                ) : null}
                <div className="field">
                  <label htmlFor="a-alias">
                    Apelido da conta <span className="field__req">*</span>
                  </label>
                  <input
                    className="input input--mono"
                    id="a-alias"
                    name="alias"
                    required
                    pattern="[a-z0-9][a-z0-9\-]{1,23}"
                    title="2 a 24 caracteres: letras minúsculas, números e hífen"
                    autoComplete="off"
                    spellCheck={false}
                    value={apelido}
                    onChange={(e) => setApelido(e.currentTarget.value)}
                    placeholder="trabalho"
                  />
                  <span className="field__hint">
                    É o nome no seletor: <code>{`${prefixoMostrado}/modelo@${apelido || 'apelido'}`}</code>
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="a-rotulo">Nome de exibição</label>
                  <input className="input" id="a-rotulo" name="rotulo" maxLength={60} placeholder="Conta do trabalho" />
                </div>
                <div className="field span-2">
                  <label htmlFor="a-tags">Etiquetas</label>
                  <input className="input input--mono" id="a-tags" name="etiquetas" placeholder="time, pesado" autoComplete="off" spellCheck={false} />
                  <span className="field__hint">
                    Separadas por vírgula. Chaves e seletores escolhem por etiqueta: <code>@tag:time</code>.
                  </span>
                </div>
                {metodo === 'servidor-local' ? (
                  <div className="field span-2">
                    <label htmlFor="a-url">
                      Endereço do servidor <span className="field__req">*</span>
                    </label>
                    <input className="input input--mono" id="a-url" name="url" type="url" required defaultValue={PADRAO_LOCAL} spellCheck={false} />
                  </div>
                ) : null}
                {metodo === 'chave' ? (
                  <div className="field span-2">
                    <label htmlFor="a-chave">
                      Chave de API {compativel ? null : <span className="field__req">*</span>}
                    </label>
                    <input className="input input--mono" id="a-chave" name="chave" type="password" required={!compativel} minLength={8} autoComplete="off" spellCheck={false} placeholder="sk-…" />
                    <span className="field__hint">
                      {compativel ? 'Deixe em branco se o endpoint não pede chave. ' : ''}Guardada com AES-256-GCM; nunca volta para a tela.
                    </span>
                  </div>
                ) : null}
                {compativel || alvo?.tipo === 'apikey' ? (
                  <div className="field span-2">
                    <label htmlFor="a-teto">Teto de gasto por mês (US$)</label>
                    <input className="input" id="a-teto" name="teto" type="number" min={0} step="1" inputMode="decimal" placeholder="Sem teto" />
                    <span className="field__hint">Ao atingir, a conta sai da rota até o mês virar.</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={fechar}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="plus" />
              {enviando ? 'Conectando…' : compativel ? 'Criar provedor' : 'Conectar conta'}
            </button>
          </footer>
        </form>
      )}
    </Dialogo>
  );
}

const TIPOS: Array<[TipoDoProvedor | '', string]> = [['', 'Todos'], ...(Object.entries(TIPO_DE_PROVEDOR).map(([k, v]) => [k, v.rotulo]) as Array<[TipoDoProvedor, string]>)];

function Catalogo({ itens, aberto, aoFechar, aoEscolher }: { itens: ItemParaConectar[]; aberto: boolean; aoFechar: () => void; aoEscolher: (alvo: AlvoDaConta) => void }) {
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<TipoDoProvedor | ''>('');
  const termo = busca.trim().toLowerCase();
  const visiveis = itens.filter((i) => (!tipo || i.tipo === tipo) && (!termo || `${i.nome} ${i.prefixo} ${i.upstreamId}`.toLowerCase().includes(termo)));
  // Quem conecta pelo painel vem primeiro; o que ainda não conecta fica no fim, com o motivo.
  const ordenados = [...visiveis.filter((i) => !i.pendente), ...visiveis.filter((i) => i.pendente)];

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--xl" rotuloId="dlg-catalogo">
      <header className="dlg__head">
        <div className="grow">
          <h2 id="dlg-catalogo">Conectar provedor</h2>
          <p>Escolha de onde vêm os modelos. Depois dá para conectar várias contas do mesmo provedor.</p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
          <Icone nome="x" />
        </button>
      </header>
      <div className="dlg__body">
        <div className="stack-4">
          <div className="filters">
            <label className="input-affix grow">
              <Icone nome="search" />
              <span className="sr-only">Buscar provedor</span>
              <input className="input" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} placeholder="Buscar provedor" />
            </label>
            <div className="seg" role="radiogroup" aria-label="Tipo de provedor">
              {TIPOS.map(([k, rotulo]) => (
                <label key={k || 'todos'}>
                  <input type="radio" name="cat-tipo" checked={tipo === k} onChange={() => setTipo(k)} />
                  {rotulo}
                </label>
              ))}
            </div>
          </div>
          <div className="cat-item">
            <Selo selo={{ sigla: '{ }', cor: '#a2b4b1', nome: 'Compatível' }} />
            <div className="grow">
              <strong>Compatível com OpenAI ou Anthropic</strong>
              <p>Endpoint próprio: vLLM, LiteLLM, um gateway da empresa.</p>
            </div>
            <button type="button" className="btn btn--sm" onClick={() => aoEscolher({ modo: 'compativel' })}>
              Configurar
            </button>
          </div>
          <div className="catalog">
            {ordenados.length ? (
              ordenados.map((i) => (
                <div key={i.upstreamId} className={`cat-item${i.pendente ? ' is-deprecated' : ''}`}>
                  {i.conectado?.contas ? (
                    <span className="cat-item__contas">
                      <Icone nome="check" />
                      {plural(i.conectado.contas, 'conectada', 'conectadas')}
                    </span>
                  ) : null}
                  <Selo selo={seloDoProvedor({ id: i.prefixo, nome: i.nome, cor: i.cor })} />
                  <div className="grow">
                    <strong>{i.nome}</strong>
                    <p>
                      <code>{i.prefixo}/</code> · {TIPO_DE_PROVEDOR[i.tipo]?.rotulo ?? i.tipo}
                      {i.modelos ? ` · ${plural(i.modelos, 'modelo', 'modelos')}` : i.repassaModelos ? ' · qualquer modelo pelo prefixo' : ''}
                    </p>
                    {i.pendente ? <p className="t-xs t-faint">{i.pendente}</p> : null}
                  </div>
                  <button
                    type="button"
                    className={`btn btn--sm${i.conectado ? '' : ' btn--primary'}`}
                    disabled={Boolean(i.pendente)}
                    title={i.conectado ? `Adicionar outra conta do ${i.nome}` : undefined}
                    aria-label={i.conectado ? `Adicionar outra conta do ${i.nome}` : undefined}
                    onClick={() => aoEscolher({ modo: 'catalogo', upstreamId: i.upstreamId, nome: i.nome, prefixo: i.prefixo, tipo: i.tipo, metodos: i.metodos, aviso: i.aviso, cor: i.cor })}
                  >
                    {i.conectado ? (
                      <>
                        <Icone nome="plus" />
                        Conta
                      </>
                    ) : (
                      'Conectar'
                    )}
                  </button>
                </div>
              ))
            ) : (
              <Vazio icone="search" titulo="Nenhum provedor encontrado" texto="Para um endpoint próprio, use “Compatível com OpenAI ou Anthropic”." />
            )}
          </div>
        </div>
      </div>
    </Dialogo>
  );
}

/** Botão "Conectar provedor" da lista: abre o catálogo e, escolhido o provedor, o diálogo da conta. */
export function BotaoConectar({ itens }: { itens: ItemParaConectar[] }) {
  const [catalogo, setCatalogo] = useState(false);
  const [alvo, setAlvo] = useState<AlvoDaConta | null>(null);
  return (
    <>
      <button type="button" className="btn btn--primary" onClick={() => setCatalogo(true)}>
        <Icone nome="plus" />
        Conectar provedor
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
export function BotaoAdicionarConta({ alvo, pendente }: { alvo: Extract<AlvoDaConta, { modo: 'provedor' }>; pendente: string | null }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="btn btn--primary" disabled={Boolean(pendente)} title={pendente ?? undefined} onClick={() => setAberto(true)}>
        <Icone nome="plus" />
        Adicionar conta
      </button>
      <DialogoDeConta alvo={aberto ? alvo : null} aoFechar={() => setAberto(false)} />
    </>
  );
}
