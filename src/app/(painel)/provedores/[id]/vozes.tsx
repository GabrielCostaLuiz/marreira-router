'use client';
// Cartão "Vozes" do ElevenLabs na página do provedor: a conta escolhida e o modal com as vozes dela (ouvir a prévia,
// copiar o id para usar em `voice`, apagar as próprias). A lista vem do ElevenLabs ao abrir o modal, não a cada tela.
import { useState, type FormEvent } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Osso } from '@/components/esqueleto';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { rico } from '@/i18n/rico';
import { textosDasVozes } from '@/i18n/vozes';
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import type { Formato } from '@/lib/formato';
import { LIMITE_DA_CLONAGEM, LIMITES_DA_VOZ, LIMITES_DO_DESENHO } from '@/lib/vozes';
import type { ContaDeVozes, DesenhoDeVoz, VozesDaConta } from '@/server/painel/vozes';
import type { VozDaConta } from '@/upstream';
import { acaoApagarVoz, acaoDesenharVoz, acaoSalvarVozDesenhada, acaoVozes } from '../acoes';
import { SeletorDeConta } from '../buscador-de-modelos';

type Desfecho<T> = { ok: true; dados: T } | { ok: false; titulo?: string; mensagem: string };
type VozClonada = { vozId: string; nome: string; precisaVerificar: boolean };

/** "50 MB", "3,4 MB" / "3.4 MB" (sem o ",0" ou ".0" de número redondo), com o `dec` do idioma da tela. */
const megas = (dec: Formato['dec'], bytes: number) => `${dec(bytes / 1024 / 1024).replace(/[,.]0$/, '')} MB`;

/** As amostras vão pela rota de envio (passam de 1 MB, o teto das server actions). */
async function enviarClonagem(fd: FormData, semResposta: { titulo: string; mensagem: string }): Promise<Desfecho<VozClonada>> {
  try {
    const r = await fetch('/api/painel/elevenlabs/clonar', { method: 'POST', body: fd, headers: { 'x-mr-painel': '1' } });
    return (await r.json()) as Desfecho<VozClonada>;
  } catch {
    return { ok: false, ...semResposta };
  }
}

export function CartaoDeVozes({ provedorId, contas, podeEditar }: { provedorId: string; contas: ContaDeVozes[]; podeEditar: boolean }) {
  const t = useTextos(textosDasVozes);
  const [contaId, setContaId] = useState(contaPadraoDoTeste(contas)?.id ?? '');
  // Sobe a cada voz criada ou clonada: a lista do modal é perguntada de novo ao reabrir.
  const [versao, setVersao] = useState(0);
  const mudou = () => setVersao((v) => v + 1);
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{t.cartao.titulo}</h2>
          <p>{rico(t.cartao.descricao)}</p>
        </div>
      </div>
      <div className="card__body">
        {contas.length > 1 ? <SeletorDeConta id="vozes-conta" rotulo={t.cartao.conta} contas={contas} valor={contaId} aoMudar={setContaId} /> : null}
        <div className="row row-wrap">
          <ListaDeVozes provedorId={provedorId} contaId={contaId} podeEditar={podeEditar} versao={versao} />
          {podeEditar ? (
            <>
              <CriarPorDescricao provedorId={provedorId} contaId={contaId} aoCriar={mudou} />
              <ClonarVoz provedorId={provedorId} contaId={contaId} aoCriar={mudou} />
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function ListaDeVozes({ provedorId, contaId, podeEditar, versao }: { provedorId: string; contaId: string; podeEditar: boolean; versao: number }) {
  const t = useTextos(textosDasVozes);
  const c = useTextos(textosComuns);
  const { plural } = useFormato();
  const { mostrar, confirmar } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState<VozesDaConta | null>(null);
  const [lidaNaVersao, setLidaNaVersao] = useState(versao);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [apagando, setApagando] = useState<string | null>(null);

  async function carregar(renovar = false) {
    setCarregando(true);
    setErro(null);
    setLidaNaVersao(versao);
    const r = await tentar(() => acaoVozes(provedorId, { contaId: contaId || null, renovar }));
    setCarregando(false);
    if (!r.ok) return setErro(r.mensagem);
    setDados(r.dados);
  }

  function abrir() {
    setAberto(true);
    // Reaberto depois de trocar a conta no cartão, ou de criar uma voz: a lista segue a conta e o que mudou.
    if (!carregando && (!dados || dados.conta.id !== contaId || lidaNaVersao !== versao)) void carregar();
  }

  async function apagar(v: VozDaConta) {
    if (!dados) return;
    const sim = await confirmar({
      titulo: t.apagar.pergunta(v.nome),
      mensagem: t.apagar.consequencia(dados.conta.ref, v.id),
      rotulo: t.apagar.confirmar,
      perigo: true,
      digitar: v.nome,
    });
    if (!sim) return;
    setApagando(v.id);
    const r = await tentar(() => acaoApagarVoz(provedorId, { contaId: dados.conta.id, vozId: v.id }));
    setApagando(null);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.apagar.falhou, mensagem: r.mensagem });
    setDados((d) => (d ? { ...d, vozes: d.vozes.filter((x) => x.id !== v.id) } : d));
    mostrar({ ok: true, titulo: t.apagar.apagada, mensagem: t.apagar.saiu(r.dados.nome, dados.conta.ref) });
  }

  /** Como o tipo da voz se lê; um tipo que o painel não conhece aparece como veio. */
  const tipoDaVoz = (tipo: string) => (t.tipo as Record<string, string | undefined>)[tipo] ?? tipo;
  const termo = busca.trim().toLowerCase();
  const vozes = (dados?.vozes ?? []).filter((v) => !termo || `${v.nome} ${v.id} ${v.idioma ?? ''} ${tipoDaVoz(v.tipo)}`.toLowerCase().includes(termo));
  const proprias = (dados?.vozes ?? []).filter((v) => v.propria).length;

  return (
    <>
      <button type="button" className="btn" onClick={abrir} disabled={!contaId}>
        <Icone nome="search" />
        {t.lista.ver}
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} classe="dlg dlg--wide" rotuloId="dlg-vozes">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-vozes">{t.lista.titulo(dados ? dados.conta.ref : null)}</h2>
            <p>{t.lista.texto}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={() => setAberto(false)}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="filters">
            <div className="busca-modelos__campo">
              <label className="input-affix grow">
                <Icone nome="search" />
                <span className="sr-only">{t.lista.buscar}</span>
                <input className="input" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} placeholder={t.lista.exemploDeBusca} autoComplete="off" spellCheck={false} />
              </label>
              <button type="button" className="btn btn--ghost btn--icon" aria-label={t.lista.renovar} title={t.lista.renovar} onClick={() => void carregar(true)} disabled={carregando}>
                <Icone nome="refresh" />
              </button>
            </div>
          </div>

          {carregando && !dados ? (
            <div aria-busy="true">
              <span className="sr-only" role="status">
                {t.lista.carregando}
              </span>
              <ul className="busca-modelos">
                {[0, 1, 2, 3, 4].map((i) => (
                  <li key={i} className="busca-modelo">
                    <div className="busca-modelo__info grow">
                      <Osso largura="22ch" />
                      <Osso largura="34ch" />
                    </div>
                    <Osso largura={220} altura={36} redondo />
                  </li>
                ))}
              </ul>
            </div>
          ) : erro && !dados ? (
            <Vazio icone="alert" titulo={t.lista.falhou} texto={erro}>
              <button type="button" className="btn" onClick={() => void carregar()}>
                <Icone nome="refresh" />
                {c.tentarDeNovo}
              </button>
            </Vazio>
          ) : (
            <div className={`stack-3${carregando ? ' is-atualizando' : ''}`} aria-busy={carregando || undefined}>
              {erro ? <p className="t-sm t-stop">{erro}</p> : null}
              {dados ? <p className="t-xs t-muted">{t.lista.resumo(plural(dados.vozes.length, ...t.plural.voz), proprias)}</p> : null}
              {vozes.length ? (
                <ul className="busca-modelos">
                  {vozes.map((v) => (
                    <li key={v.id} className="busca-modelo voz">
                      <div className="busca-modelo__info">
                        <strong>{v.nome}</strong>
                        <span className="t-xs t-muted">{[tipoDaVoz(v.tipo), v.idioma].filter(Boolean).join(' · ')}</span>
                        <span className="t-xs t-mono">
                          <CopiaEmLinha texto={v.id} rotulo={t.lista.copiarId(v.nome)} />
                        </span>
                      </div>
                      <div className="busca-modelo__acoes">
                        {v.previa ? (
                          <audio className="voz__previa" controls preload="none" src={v.previa} aria-label={t.lista.previaDe(v.nome)} />
                        ) : (
                          <span className="t-xs t-faint">{t.lista.semPrevia}</span>
                        )}
                        {podeEditar && v.propria ? (
                          <button
                            type="button"
                            className="btn btn--ghost btn--icon btn--sm"
                            aria-label={t.apagar.botao(v.nome)}
                            title={t.apagar.dica}
                            disabled={apagando === v.id}
                            onClick={() => void apagar(v)}
                          >
                            <Icone nome="trash" />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : dados ? (
                <Vazio icone="search" titulo={t.lista.nenhuma} texto={termo ? t.lista.nenhumaComBusca : t.lista.nenhumaNaConta} />
              ) : null}
            </div>
          )}
        </div>
        <footer className="dlg__foot">
          <span className="t-xs t-muted push">{podeEditar ? t.lista.rodapeDeQuemEdita : t.lista.rodapeDeQuemLe}</span>
          <button type="button" className="btn" onClick={() => setAberto(false)}>
            {c.fechar}
          </button>
        </footer>
      </Dialogo>
    </>
  );
}

/** Criar por descrição: o ElevenLabs gera até 3 prévias da voz descrita; a escolhida, com um nome, vira voz da conta. */
function CriarPorDescricao({ provedorId, contaId, aoCriar }: { provedorId: string; contaId: string; aoCriar: () => void }) {
  const t = useTextos(textosDasVozes);
  const c = useTextos(textosComuns);
  const { dec } = useFormato();
  const { mostrar, conferir } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [texto, setTexto] = useState('');
  // As prévias ficam presas à conta que as gerou: trocar a conta no cartão não salva a voz em outra.
  const [desenho, setDesenho] = useState<(DesenhoDeVoz & { contaId: string; descricao: string }) | null>(null);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [enviando, chamar] = useEnvio();

  async function gerar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const r = await chamar(async () => await acaoDesenharVoz(provedorId, { contaId, descricao, texto: texto.trim() || null }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.criar.falhou, mensagem: r.mensagem });
    setDesenho({ ...r.dados, contaId, descricao: descricao.trim() });
    setEscolhida(null);
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!desenho || !conferir(e.currentTarget) || !escolhida) return;
    const r = await chamar(async () => await acaoSalvarVozDesenhada(provedorId, { contaId: desenho.contaId, idGerado: escolhida, nome, descricao: desenho.descricao }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    setAberto(false);
    setDesenho(null);
    setEscolhida(null);
    setNome('');
    setDescricao('');
    setTexto('');
    aoCriar();
    mostrar({
      ok: true,
      titulo: t.criar.criada,
      mensagem: (
        <>
          <strong>{r.dados.nome}</strong> {t.criar.entrou(desenho.conta)} {rico(t.idVaiEm)} <CopiaEmLinha texto={r.dados.vozId} rotulo={t.copiarIdDaVoz} />
        </>
      ),
    });
  }

  const fechar = () => setAberto(false);
  const cabecalho = (titulo: string, explicacao: string) => (
    <header className="dlg__head">
      <div className="grow">
        <h2 id="dlg-criar-voz">{titulo}</h2>
        <p>{explicacao}</p>
      </div>
      <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={fechar}>
        <Icone nome="x" />
      </button>
    </header>
  );

  return (
    <>
      <button type="button" className="btn" onClick={() => setAberto(true)} disabled={!contaId}>
        <Icone nome="sparkles" />
        {t.criar.botao}
      </button>
      <Dialogo aberto={aberto} aoFechar={fechar} rotuloId="dlg-criar-voz">
        {desenho ? (
          <form noValidate onSubmit={salvar} className="dlg__form">
            {cabecalho(t.criar.escolher.titulo, t.criar.escolher.texto)}
            <div className="dlg__body">
              <ul className="busca-modelos" role="radiogroup" aria-label={t.criar.escolher.previas} aria-required="true" data-valid={escolhida ? '1' : '0'} data-label={t.criar.escolher.previaEscolhida} tabIndex={-1}>
                {desenho.previas.map((p, i) => (
                  <li key={p.idGerado} className="busca-modelo voz">
                    <div className="busca-modelo__info">
                      <label className="check">
                        <input type="radio" name="previa" value={p.idGerado} checked={escolhida === p.idGerado} onChange={() => setEscolhida(p.idGerado)} />
                        <strong>{t.criar.escolher.previa(i + 1)}</strong>
                      </label>
                      {p.duracaoS ? <span className="t-xs t-muted">{t.criar.escolher.duracao(dec(p.duracaoS))}</span> : null}
                    </div>
                    <div className="busca-modelo__acoes">
                      <audio className="voz__previa" controls preload="metadata" src={`data:${p.tipo};base64,${p.audioBase64}`} aria-label={t.criar.escolher.previa(i + 1)} />
                    </div>
                  </li>
                ))}
              </ul>
              {desenho.texto ? <p className="t-xs t-muted">{t.criar.escolher.textoUsado(desenho.texto)}</p> : null}
              <div className="field">
                <label htmlFor="cv-nome">
                  {t.nomeDaVoz} <span className="field__req">*</span>
                </label>
                <input className="input" id="cv-nome" required maxLength={LIMITES_DA_VOZ.nome} value={nome} onChange={(e) => setNome(e.currentTarget.value)} autoComplete="off" />
              </div>
            </div>
            <footer className="dlg__foot">
              <button type="button" className="btn" onClick={() => setDesenho(null)} disabled={enviando}>
                <Icone nome="chevron-left" />
                {t.criar.escolher.mudar}
              </button>
              <button type="submit" className="btn btn--primary" disabled={enviando}>
                <Icone nome="check" />
                {enviando ? c.salvando : t.criar.escolher.salvar}
              </button>
            </footer>
          </form>
        ) : (
          <form noValidate onSubmit={gerar} className="dlg__form">
            {cabecalho(t.criar.descrever.titulo, t.criar.descrever.texto)}
            <div className="dlg__body">
              <div className="field">
                <label htmlFor="cv-descricao">
                  {t.criar.descrever.descricao} <span className="field__req">*</span>
                </label>
                <textarea
                  className="textarea"
                  id="cv-descricao"
                  rows={3}
                  required
                  minLength={LIMITES_DO_DESENHO.descricao.min}
                  maxLength={LIMITES_DO_DESENHO.descricao.max}
                  value={descricao}
                  onChange={(e) => setDescricao(e.currentTarget.value)}
                  placeholder={t.criar.descrever.exemploDeDescricao}
                />
                <span className="field__hint">{t.criar.descrever.dicaDaDescricao(LIMITES_DO_DESENHO.descricao.min, LIMITES_DO_DESENHO.descricao.max)}</span>
              </div>
              <div className="field">
                <label htmlFor="cv-texto">{t.criar.descrever.textoDasPrevias}</label>
                <textarea
                  className="textarea"
                  id="cv-texto"
                  rows={3}
                  minLength={LIMITES_DO_DESENHO.texto.min}
                  maxLength={LIMITES_DO_DESENHO.texto.max}
                  value={texto}
                  onChange={(e) => setTexto(e.currentTarget.value)}
                />
                <span className="field__hint">{t.criar.descrever.dicaDoTexto(LIMITES_DO_DESENHO.texto.min, LIMITES_DO_DESENHO.texto.max)}</span>
              </div>
            </div>
            <footer className="dlg__foot">
              <button type="button" className="btn" onClick={fechar}>
                {c.cancelar}
              </button>
              <button type="submit" className="btn btn--primary" disabled={enviando}>
                <Icone nome="sparkles" />
                {enviando ? t.criar.descrever.gerando : t.criar.descrever.gerar}
              </button>
            </footer>
          </form>
        )}
      </Dialogo>
    </>
  );
}

/** Clonagem instantânea: amostras de áudio de quem autorizou viram uma voz da conta. O áudio só passa pelo roteador. */
function ClonarVoz({ provedorId, contaId, aoCriar }: { provedorId: string; contaId: string; aoCriar: () => void }) {
  const t = useTextos(textosDasVozes);
  const c = useTextos(textosComuns);
  const { dec, plural } = useFormato();
  const megasDe = (bytes: number) => megas(dec, bytes);
  const { mostrar, conferir } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [enviando, chamar] = useEnvio();
  const [arquivos, setArquivos] = useState<File[]>([]);
  // Muda a cada clonagem: o formulário nasce limpo de novo (campo de arquivo não se limpa pelo React).
  const [vez, setVez] = useState(0);
  const total = arquivos.reduce((t, a) => t + a.size, 0);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!conferir(form)) return;
    if (arquivos.length > LIMITE_DA_CLONAGEM.arquivos || total > LIMITE_DA_CLONAGEM.bytes) {
      return mostrar({
        ok: false,
        tipo: 'caution',
        titulo: t.clonar.demais,
        mensagem: t.clonar.limite(LIMITE_DA_CLONAGEM.arquivos, megasDe(LIMITE_DA_CLONAGEM.bytes), plural(arquivos.length, ...t.plural.audio), megasDe(total)),
      });
    }
    const fd = new FormData(form);
    fd.set('provedor', provedorId);
    fd.set('conta', contaId);
    const r = await chamar(async () => await enviarClonagem(fd, t.clonar.semResposta));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.clonar.falhou, mensagem: r.mensagem });
    setAberto(false);
    setArquivos([]);
    setVez((v) => v + 1);
    aoCriar();
    mostrar({
      ok: true,
      titulo: t.clonar.clonada,
      mensagem: (
        <>
          <strong>{r.dados.nome}</strong> {t.clonar.entrou} {rico(t.idVaiEm)} <CopiaEmLinha texto={r.dados.vozId} rotulo={t.copiarIdDaVoz} />
          {r.dados.precisaVerificar ? ` ${t.clonar.verificar}` : null}
        </>
      ),
    });
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => setAberto(true)} disabled={!contaId}>
        <Icone nome="upload" />
        {t.clonar.botao}
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} rotuloId="dlg-clonar-voz">
        <form key={vez} noValidate onSubmit={enviar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-clonar-voz">{t.clonar.titulo}</h2>
              <p>{t.clonar.texto}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={() => setAberto(false)}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="field">
              <label htmlFor="cl-nome">
                {t.nomeDaVoz} <span className="field__req">*</span>
              </label>
              <input className="input" id="cl-nome" name="nome" required maxLength={LIMITES_DA_VOZ.nome} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="cl-arquivos">
                {t.clonar.amostras} <span className="field__req">*</span>
              </label>
              <input
                className="input"
                id="cl-arquivos"
                name="arquivos"
                type="file"
                multiple
                required
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.opus,.flac,.webm,.aac"
                onChange={(e) => setArquivos(Array.from(e.currentTarget.files ?? []))}
              />
              <span className="field__hint">
                {arquivos.length ? `${t.clonar.escolhidas(plural(arquivos.length, ...t.plural.audio), megasDe(total))} ` : ''}
                {t.clonar.dica(LIMITE_DA_CLONAGEM.arquivos, megasDe(LIMITE_DA_CLONAGEM.bytes))}
              </span>
            </div>
            <div className="field">
              <label htmlFor="cl-descricao">{c.descricao}</label>
              <textarea className="textarea" id="cl-descricao" name="descricao" rows={2} maxLength={LIMITES_DA_VOZ.descricaoDaClonagem} placeholder={t.clonar.exemploDeDescricao} />
            </div>
            <div className="stack-2">
              <label className="check">
                <input type="checkbox" name="removerRuido" value="1" />
                {t.clonar.removerRuido}
              </label>
              <label className="check">
                <input type="checkbox" name="autorizado" value="1" required data-label={t.clonar.autorizacao} />
                {t.clonar.autorizado}
              </label>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={() => setAberto(false)}>
              {c.cancelar}
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="upload" />
              {enviando ? t.clonar.clonando : t.clonar.botao}
            </button>
          </footer>
        </form>
      </Dialogo>
    </>
  );
}
