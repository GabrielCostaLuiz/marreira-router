'use client';
// Cartão "Vozes" do ElevenLabs na página do provedor: a conta escolhida e o modal com as vozes dela (ouvir a prévia,
// copiar o id para usar em `voice`, apagar as próprias). A lista vem do ElevenLabs ao abrir o modal, não a cada tela.
import { useState } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Osso } from '@/components/esqueleto';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { useResultado } from '@/components/resultado';
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import type { ContaDeVozes, VozesDaConta } from '@/server/painel/vozes';
import type { VozDaConta } from '@/upstream';
import { acaoApagarVoz, acaoVozes } from '../acoes';
import { SeletorDeConta } from '../buscador-de-modelos';

const TIPO_DA_VOZ: Record<string, string> = {
  premade: 'pronta do ElevenLabs',
  cloned: 'clonada',
  generated: 'criada por descrição',
  professional: 'clonagem profissional',
  famous: 'da biblioteca',
  high_quality: 'da biblioteca',
};

export function CartaoDeVozes({ provedorId, contas, podeEditar }: { provedorId: string; contas: ContaDeVozes[]; podeEditar: boolean }) {
  const [contaId, setContaId] = useState(contaPadraoDoTeste(contas)?.id ?? '');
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
          <ListaDeVozes provedorId={provedorId} contaId={contaId} podeEditar={podeEditar} />
        </div>
      </div>
    </section>
  );
}

function ListaDeVozes({ provedorId, contaId, podeEditar }: { provedorId: string; contaId: string; podeEditar: boolean }) {
  const { mostrar, confirmar } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState<VozesDaConta | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [apagando, setApagando] = useState<string | null>(null);

  async function carregar(renovar = false) {
    setCarregando(true);
    setErro(null);
    const r = await acaoVozes(provedorId, { contaId: contaId || null, renovar });
    setCarregando(false);
    if (!r.ok) return setErro(r.mensagem);
    setDados(r.dados);
  }

  function abrir() {
    setAberto(true);
    // Reaberto depois de trocar a conta no cartão: a lista segue a conta nova.
    if (!carregando && (!dados || dados.conta.id !== contaId)) void carregar();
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
