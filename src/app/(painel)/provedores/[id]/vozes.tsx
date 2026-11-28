'use client';
// Cartão "Vozes" do ElevenLabs na página do provedor: a conta escolhida e o modal com as vozes dela (ouvir a prévia,
// copiar o id para usar em `voice`, apagar as próprias). A lista vem do ElevenLabs ao abrir o modal, não a cada tela.
import { useState, type FormEvent } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Osso } from '@/components/esqueleto';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { useResultado } from '@/components/resultado';
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import { dec, plural } from '@/lib/formato';
import { LIMITE_DA_CLONAGEM, LIMITES_DA_VOZ, LIMITES_DO_DESENHO } from '@/lib/vozes';
import type { ContaDeVozes, DesenhoDeVoz, VozesDaConta } from '@/server/painel/vozes';
import type { VozDaConta } from '@/upstream';
import { acaoApagarVoz, acaoDesenharVoz, acaoSalvarVozDesenhada, acaoVozes } from '../acoes';
import { SeletorDeConta } from '../buscador-de-modelos';

type Desfecho<T> = { ok: true; dados: T } | { ok: false; titulo?: string; mensagem: string };
type VozClonada = { vozId: string; nome: string; precisaVerificar: boolean };

/** "50 MB", "3,4 MB" (sem o ",0" de número redondo). */
const megas = (bytes: number) => `${dec(bytes / 1024 / 1024).replace(/,0$/, '')} MB`;

/** As amostras vão pela rota de envio (passam de 1 MB, o teto das server actions). */
async function enviarClonagem(fd: FormData): Promise<Desfecho<VozClonada>> {
  try {
    const r = await fetch('/api/painel/elevenlabs/clonar', { method: 'POST', body: fd, headers: { 'x-mr-painel': '1' } });
    return (await r.json()) as Desfecho<VozClonada>;
  } catch {
    return { ok: false, titulo: 'Sem resposta do servidor', mensagem: 'Confira a conexão e tente de novo.' };
  }
}

const TIPO_DA_VOZ: Record<string, string> = {
  premade: 'pronta do ElevenLabs',
  cloned: 'clonada',
  generated: 'criada por descrição',
  professional: 'clonagem profissional',
  library: 'da biblioteca',
  famous: 'da biblioteca',
  high_quality: 'da biblioteca',
};

export function CartaoDeVozes({ provedorId, contas, podeEditar }: { provedorId: string; contas: ContaDeVozes[]; podeEditar: boolean }) {
  const [contaId, setContaId] = useState(contaPadraoDoTeste(contas)?.id ?? '');
  // Sobe a cada voz criada ou clonada: a lista do modal é perguntada de novo ao reabrir.
  const [versao, setVersao] = useState(0);
  const mudou = () => setVersao((v) => v + 1);
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>Vozes</h2>
          <p>
            As vozes da conta no ElevenLabs. O id vai em <code>voice</code> no <code>/v1/audio/speech</code>, ou no caminho da API nativa.
          </p>
        </div>
      </div>
      <div className="card__body">
        {contas.length > 1 ? <SeletorDeConta id="vozes-conta" rotulo="Conta" contas={contas} valor={contaId} aoMudar={setContaId} /> : null}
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
    const r = await acaoVozes(provedorId, { contaId: contaId || null, renovar });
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
      titulo: `Apagar ${v.nome}?`,
      mensagem: `A voz sai da conta ${dados.conta.ref} no ElevenLabs e não tem volta: o que usa o id ${v.id} passa a falhar.`,
      rotulo: 'Apagar voz',
      perigo: true,
      digitar: v.nome,
    });
    if (!sim) return;
    setApagando(v.id);
    const r = await acaoApagarVoz(provedorId, { contaId: dados.conta.id, vozId: v.id });
    setApagando(null);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível apagar', mensagem: r.mensagem });
    setDados((d) => (d ? { ...d, vozes: d.vozes.filter((x) => x.id !== v.id) } : d));
    mostrar({ ok: true, titulo: 'Voz apagada', mensagem: `${r.dados.nome} saiu da conta ${dados.conta.ref} no ElevenLabs.` });
  }

  const termo = busca.trim().toLowerCase();
  const vozes = (dados?.vozes ?? []).filter((v) => !termo || `${v.nome} ${v.id} ${v.idioma ?? ''} ${TIPO_DA_VOZ[v.tipo] ?? v.tipo}`.toLowerCase().includes(termo));
  const proprias = (dados?.vozes ?? []).filter((v) => v.propria).length;

  return (
    <>
      <button type="button" className="btn" onClick={abrir} disabled={!contaId}>
        <Icone nome="search" />
        Ver vozes
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} classe="dlg dlg--wide" rotuloId="dlg-vozes">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-vozes">Vozes {dados ? `de ${dados.conta.ref}` : ''}</h2>
            <p>Ouça a prévia, copie o id para usar em voice e apague as que são suas. As prontas são do ElevenLabs.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={() => setAberto(false)}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="filters">
            <div className="busca-modelos__campo">
              <label className="input-affix grow">
                <Icone nome="search" />
                <span className="sr-only">Buscar voz</span>
                <input className="input" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} placeholder="nome, id ou idioma" autoComplete="off" spellCheck={false} />
              </label>
              <button type="button" className="btn btn--ghost btn--icon" aria-label="Perguntar as vozes ao ElevenLabs de novo" title="Perguntar as vozes ao ElevenLabs de novo" onClick={() => void carregar(true)} disabled={carregando}>
                <Icone nome="refresh" />
              </button>
            </div>
          </div>

          {carregando && !dados ? (
            <div aria-busy="true">
              <span className="sr-only" role="status">
                Perguntando as vozes ao ElevenLabs…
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
            <Vazio icone="alert" titulo="Não foi possível listar as vozes" texto={erro}>
              <button type="button" className="btn" onClick={() => void carregar()}>
                <Icone nome="refresh" />
                Tentar de novo
              </button>
            </Vazio>
          ) : (
            <div className={`stack-3${carregando ? ' is-atualizando' : ''}`} aria-busy={carregando || undefined}>
              {erro ? <p className="t-sm t-stop">{erro}</p> : null}
              {dados ? (
                <p className="t-xs t-muted">
                  {dados.vozes.length === 1 ? '1 voz' : `${dados.vozes.length} vozes`}
                  {proprias ? `, ${proprias === 1 ? '1 sua' : `${proprias} suas`}` : ''}.
                </p>
              ) : null}
              {vozes.length ? (
                <ul className="busca-modelos">
                  {vozes.map((v) => (
                    <li key={v.id} className="busca-modelo voz">
                      <div className="busca-modelo__info">
                        <strong>{v.nome}</strong>
                        <span className="t-xs t-muted">{[TIPO_DA_VOZ[v.tipo] ?? v.tipo, v.idioma].filter(Boolean).join(' · ')}</span>
                        <span className="t-xs t-mono">
                          <CopiaEmLinha texto={v.id} rotulo={`Copiar o id de ${v.nome}`} />
                        </span>
                      </div>
                      <div className="busca-modelo__acoes">
                        {v.previa ? (
                          <audio className="voz__previa" controls preload="none" src={v.previa} aria-label={`Prévia de ${v.nome}`} />
                        ) : (
                          <span className="t-xs t-faint">sem prévia</span>
                        )}
                        {podeEditar && v.propria ? (
                          <button
                            type="button"
                            className="btn btn--ghost btn--icon btn--sm"
                            aria-label={`Apagar ${v.nome}`}
                            title="Apagar esta voz"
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
                <Vazio icone="search" titulo="Nenhuma voz encontrada" texto={termo ? 'Nenhuma voz com esse nome, id ou idioma.' : 'Esta conta ainda não tem vozes.'} />
              ) : null}
            </div>
          )}
        </div>
        <footer className="dlg__foot">
          <span className="t-xs t-muted push">{podeEditar ? 'Apagar só vale para as vozes suas, e não tem volta.' : 'Apagar voz pede o papel de quem edita o roteamento.'}</span>
          <button type="button" className="btn" onClick={() => setAberto(false)}>
            Fechar
          </button>
        </footer>
      </Dialogo>
    </>
  );
}

/** Criar por descrição: o ElevenLabs gera até 3 prévias da voz descrita; a escolhida, com um nome, vira voz da conta. */
function CriarPorDescricao({ provedorId, contaId, aoCriar }: { provedorId: string; contaId: string; aoCriar: () => void }) {
  const { mostrar, conferir } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [texto, setTexto] = useState('');
  // As prévias ficam presas à conta que as gerou: trocar a conta no cartão não salva a voz em outra.
  const [desenho, setDesenho] = useState<(DesenhoDeVoz & { contaId: string; descricao: string }) | null>(null);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function gerar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    setEnviando(true);
    const r = await acaoDesenharVoz(provedorId, { contaId, descricao, texto: texto.trim() || null });
    setEnviando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível gerar', mensagem: r.mensagem });
    setDesenho({ ...r.dados, contaId, descricao: descricao.trim() });
    setEscolhida(null);
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!desenho || !conferir(e.currentTarget) || !escolhida) return;
    setEnviando(true);
    const r = await acaoSalvarVozDesenhada(provedorId, { contaId: desenho.contaId, idGerado: escolhida, nome, descricao: desenho.descricao });
    setEnviando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    setAberto(false);
    setDesenho(null);
    setEscolhida(null);
    setNome('');
    setDescricao('');
    setTexto('');
    aoCriar();
    mostrar({
      ok: true,
      titulo: 'Voz criada',
      mensagem: (
        <>
          <strong>{r.dados.nome}</strong> entrou na conta {desenho.conta}. O id vai em <code>voice</code>: <CopiaEmLinha texto={r.dados.vozId} rotulo="Copiar o id da voz" />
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
      <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={fechar}>
        <Icone nome="x" />
      </button>
    </header>
  );

  return (
    <>
      <button type="button" className="btn" onClick={() => setAberto(true)} disabled={!contaId}>
        <Icone nome="sparkles" />
        Criar por descrição
      </button>
      <Dialogo aberto={aberto} aoFechar={fechar} rotuloId="dlg-criar-voz">
        {desenho ? (
          <form noValidate onSubmit={salvar} className="dlg__form">
            {cabecalho('Escolha uma prévia', 'Ouça as prévias e salve a que ficou melhor. As que não forem salvas somem.')}
            <div className="dlg__body">
              <ul className="busca-modelos" role="radiogroup" aria-label="Prévias" aria-required="true" data-valid={escolhida ? '1' : '0'} data-label="Prévia escolhida" tabIndex={-1}>
                {desenho.previas.map((p, i) => (
                  <li key={p.idGerado} className="busca-modelo voz">
                    <div className="busca-modelo__info">
                      <label className="check">
                        <input type="radio" name="previa" value={p.idGerado} checked={escolhida === p.idGerado} onChange={() => setEscolhida(p.idGerado)} />
                        <strong>Prévia {i + 1}</strong>
                      </label>
                      {p.duracaoS ? <span className="t-xs t-muted">{dec(p.duracaoS)} s</span> : null}
                    </div>
                    <div className="busca-modelo__acoes">
                      <audio className="voz__previa" controls preload="metadata" src={`data:${p.tipo};base64,${p.audioBase64}`} aria-label={`Prévia ${i + 1}`} />
                    </div>
                  </li>
                ))}
              </ul>
              {desenho.texto ? <p className="t-xs t-muted">Texto das prévias: “{desenho.texto}”</p> : null}
              <div className="field">
                <label htmlFor="cv-nome">
                  Nome da voz <span className="field__req">*</span>
                </label>
                <input className="input" id="cv-nome" required maxLength={LIMITES_DA_VOZ.nome} value={nome} onChange={(e) => setNome(e.currentTarget.value)} autoComplete="off" />
              </div>
            </div>
            <footer className="dlg__foot">
              <button type="button" className="btn" onClick={() => setDesenho(null)} disabled={enviando}>
                <Icone nome="chevron-left" />
                Mudar a descrição
              </button>
              <button type="submit" className="btn btn--primary" disabled={enviando}>
                <Icone nome="check" />
                {enviando ? 'Salvando…' : 'Salvar voz'}
              </button>
            </footer>
          </form>
        ) : (
          <form noValidate onSubmit={gerar} className="dlg__form">
            {cabecalho('Criar voz por descrição', 'Descreva a voz e o ElevenLabs gera até 3 prévias para ouvir. Nada fica salvo até você escolher uma.')}
            <div className="dlg__body">
              <div className="field">
                <label htmlFor="cv-descricao">
                  Descrição da voz <span className="field__req">*</span>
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
                  placeholder="Ex.: mulher de 30 anos, voz calma e acolhedora, sotaque paulista, fala pausada"
                />
                <span className="field__hint">
                  Idade, tom, sotaque e ritmo. De {LIMITES_DO_DESENHO.descricao.min} a {LIMITES_DO_DESENHO.descricao.max} caracteres.
                </span>
              </div>
              <div className="field">
                <label htmlFor="cv-texto">Texto das prévias</label>
                <textarea
                  className="textarea"
                  id="cv-texto"
                  rows={3}
                  minLength={LIMITES_DO_DESENHO.texto.min}
                  maxLength={LIMITES_DO_DESENHO.texto.max}
                  value={texto}
                  onChange={(e) => setTexto(e.currentTarget.value)}
                />
                <span className="field__hint">
                  Em branco, o ElevenLabs escreve um. Se escrever, de {LIMITES_DO_DESENHO.texto.min} a {LIMITES_DO_DESENHO.texto.max} caracteres. Gerar gasta créditos da conta.
                </span>
              </div>
            </div>
            <footer className="dlg__foot">
              <button type="button" className="btn" onClick={fechar}>
                Cancelar
              </button>
              <button type="submit" className="btn btn--primary" disabled={enviando}>
                <Icone nome="sparkles" />
                {enviando ? 'Gerando…' : 'Gerar prévias'}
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
  const { mostrar, conferir } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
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
        titulo: 'Amostras demais',
        mensagem: `São até ${LIMITE_DA_CLONAGEM.arquivos} áudios e ${megas(LIMITE_DA_CLONAGEM.bytes)} juntos. Você escolheu ${plural(arquivos.length, 'áudio', 'áudios')}, ${megas(total)}.`,
      });
    }
    const fd = new FormData(form);
    fd.set('provedor', provedorId);
    fd.set('conta', contaId);
    setEnviando(true);
    const r = await enviarClonagem(fd);
    setEnviando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível clonar', mensagem: r.mensagem });
    setAberto(false);
    setArquivos([]);
    setVez((v) => v + 1);
    aoCriar();
    mostrar({
      ok: true,
      titulo: 'Voz clonada',
      mensagem: (
        <>
          <strong>{r.dados.nome}</strong> entrou na conta. O id vai em <code>voice</code>: <CopiaEmLinha texto={r.dados.vozId} rotulo="Copiar o id da voz" />
          {r.dados.precisaVerificar ? ' O ElevenLabs pede a verificação da voz no site dele antes do primeiro uso.' : null}
        </>
      ),
    });
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => setAberto(true)} disabled={!contaId}>
        <Icone nome="upload" />
        Clonar voz
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} rotuloId="dlg-clonar-voz">
        <form key={vez} noValidate onSubmit={enviar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-clonar-voz">Clonar voz</h2>
              <p>Amostras de áudio de uma pessoa viram uma voz da conta no ElevenLabs. O áudio vai direto para lá; o roteador não guarda nada.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={() => setAberto(false)}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="field">
              <label htmlFor="cl-nome">
                Nome da voz <span className="field__req">*</span>
              </label>
              <input className="input" id="cl-nome" name="nome" required maxLength={LIMITES_DA_VOZ.nome} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="cl-arquivos">
                Amostras de áudio <span className="field__req">*</span>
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
                {arquivos.length ? `${plural(arquivos.length, 'áudio', 'áudios')}, ${megas(total)}. ` : ''}
                De 1 a 2 minutos de fala limpa bastam: uma voz só, sem música nem eco. Até {LIMITE_DA_CLONAGEM.arquivos} arquivos e {megas(LIMITE_DA_CLONAGEM.bytes)} juntos.
              </span>
            </div>
            <div className="field">
              <label htmlFor="cl-descricao">Descrição</label>
              <textarea className="textarea" id="cl-descricao" name="descricao" rows={2} maxLength={LIMITES_DA_VOZ.descricaoDaClonagem} placeholder="Ex.: voz masculina, grave, para narração" />
            </div>
            <div className="stack-2">
              <label className="check">
                <input type="checkbox" name="removerRuido" value="1" />
                Remover o ruído de fundo das amostras
              </label>
              <label className="check">
                <input type="checkbox" name="autorizado" value="1" required data-label="Autorização do dono da voz" />
                Tenho autorização de quem é dono desta voz para cloná-la
              </label>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={() => setAberto(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="upload" />
              {enviando ? 'Clonando…' : 'Clonar voz'}
            </button>
          </footer>
        </form>
      </Dialogo>
    </>
  );
}
