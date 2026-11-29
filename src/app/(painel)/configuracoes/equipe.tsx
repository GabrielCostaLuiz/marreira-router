'use client';
// Aba Equipe: quem entra no painel e com que papel. Convidar gera um link de uso único mostrado UMA vez (o banco só
// guarda o hash); trocar o papel responde com aviso leve; remover pede o e-mail digitado (não dá para desfazer).
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { opcoesDoMapa } from '@/components/seletor-lista';
import type { Papel } from '@/generated/prisma/client';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { rico } from '@/i18n/rico';
import type { DadosDaEquipe } from '@/server/painel/equipe';
import { acaoConvidar, acaoMudarPapel, acaoRemoverDaEquipe, acaoRevogarConvite } from './acoes';

type PapelDaEquipe = Exclude<Papel, 'owner'>;
export type RotulosDosPapeis = Record<Papel, { rotulo: string; descricao: string }>;

const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function useConvite() {
  const t = useTextos(textosDasConfiguracoes).equipe.convite;
  const roteador = useRouter();
  const { mostrar } = useResultado();
  return async (dados: { nome: string; email: string; papel: PapelDaEquipe }, papeis: RotulosDosPapeis, depois?: () => void) => {
    const r = await tentar(() => acaoConvidar(dados));
    if (!r.ok) {
      mostrar({ ok: false, titulo: r.titulo ?? t.naoFoi, mensagem: r.mensagem });
      return false;
    }
    depois?.();
    mostrar({
      ok: true,
      titulo: t.criado,
      mensagem: (
        <div className="stack-3">
          <p>
            {t.mande(dados.nome, papeis[dados.papel].rotulo.toLowerCase())} {rico(t.vale)}
          </p>
          <CopiaEmLinha texto={r.dados.link} rotulo={t.copiar} />
          <p className="t-sm t-muted">{t.depois}</p>
        </div>
      ),
    });
    roteador.refresh();
    return true;
  };
}

export function BotaoConvidar({ papeis, podeConvidar }: { papeis: RotulosDosPapeis; podeConvidar: PapelDaEquipe[] }) {
  const t = useTextos(textosDasConfiguracoes).equipe;
  const c = useTextos(textosComuns);
  const { conferir } = useResultado();
  const convidar = useConvite();
  const [aberto, setAberto] = useState(false);
  const [vez, setVez] = useState(0);
  const [papel, setPapel] = useState<PapelDaEquipe>('operator');
  const [enviando, chamar] = useEnvio();

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    await chamar(() => convidar({ nome: String(fd.get('nome')).trim(), email: String(fd.get('email')).trim(), papel }, papeis, () => setAberto(false)));
  }

  return (
    <>
      <button
        type="button"
        className="btn btn--primary btn--sm"
        onClick={() => {
          setVez((v) => v + 1);
          setPapel('operator');
          setAberto(true);
        }}
      >
        <Icone nome="plus" />
        {t.convidar}
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} rotuloId="dlg-convite">
        <form key={vez} noValidate onSubmit={enviar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-convite">{t.convite.titulo}</h2>
              <p>{t.convite.texto}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={() => setAberto(false)}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="field">
              <label htmlFor="cv-nome">
                {c.nome} <span className="field__req">*</span>
              </label>
              <input className="input" id="cv-nome" name="nome" required minLength={2} maxLength={80} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="cv-email">
                {t.convite.email} <span className="field__req">*</span>
              </label>
              <input className="input" id="cv-email" name="email" type="email" required autoComplete="off" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="cv-papel">{t.convite.papel}</label>
              <Seletor id="cv-papel" valor={papel} aoMudar={(v) => setPapel(v as PapelDaEquipe)} opcoes={opcoesDoMapa(papeis, podeConvidar)} />
              <span className="field__hint">{papeis[papel].descricao}</span>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={() => setAberto(false)}>
              {c.cancelar}
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="send" />
              {enviando ? t.convite.gerando : t.convite.gerar}
            </button>
          </footer>
        </form>
      </Dialogo>
    </>
  );
}

export function TabelaDaEquipe({ equipe, papeis, podeConvidar, agora }: { equipe: DadosDaEquipe; papeis: RotulosDosPapeis; podeConvidar: PapelDaEquipe[]; agora: number }) {
  const t = useTextos(textosDasConfiguracoes).equipe;
  const c = useTextos(textosComuns);
  const { daqui, ha, plural } = useFormato();
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const convidar = useConvite();

  async function trocar(id: string, nome: string, papel: PapelDaEquipe) {
    const r = await tentar(() => acaoMudarPapel(id, papel));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.mudarPapel.naoFoi, mensagem: r.mensagem });
    avisar(t.mudarPapel.mudou(nome, papeis[papel].rotulo.toLowerCase()));
    roteador.refresh();
  }
  async function remover(id: string, nome: string, email: string) {
    const sim = await confirmar({ titulo: t.remover.pergunta(nome), mensagem: t.remover.consequencia, rotulo: t.remover.confirmar, perigo: true, digitar: email });
    if (!sim) return;
    const r = await tentar(() => acaoRemoverDaEquipe(id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelRemover, mensagem: r.mensagem });
    avisar(t.remover.saiu(nome));
    roteador.refresh();
  }
  async function revogar(id: string, nome: string) {
    const sim = await confirmar({ titulo: t.revogar.pergunta(nome), mensagem: t.revogar.consequencia, rotulo: t.revogar.confirmar, perigo: true });
    if (!sim) return;
    const r = await tentar(() => acaoRevogarConvite(id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.revogar.naoFoi, mensagem: r.mensagem });
    avisar(t.revogar.revogado);
    roteador.refresh();
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>{t.colunas.pessoa}</th>
            <th>{t.colunas.papel}</th>
            <th>{t.colunas.duasEtapas}</th>
            <th>{t.colunas.ultimoAcesso}</th>
            <th>
              <span className="sr-only">{c.acoes}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {equipe.membros.map((m) => (
            <tr key={m.id}>
              <td>
                <div className="row-2">
                  <span className="avatar" aria-hidden="true">
                    {iniciais(m.nome)}
                  </span>
                  <span className="cell-main">
                    <strong>
                      {m.nome}
                      {m.voce ? <span className="t-faint"> {t.voce}</span> : null}
                    </strong>
                    <span>{m.email}</span>
                  </span>
                </div>
              </td>
              <td>
                {m.papel === 'owner' || m.voce ? (
                  <span className={m.papel === 'owner' ? 'badge badge--lamp' : 'badge'}>{papeis[m.papel].rotulo}</span>
                ) : (
                  <Seletor tamanho="sm" rotulo={t.papelDe(m.nome)} valor={m.papel} aoMudar={(v) => trocar(m.id, m.nome, v as PapelDaEquipe)} opcoes={opcoesDoMapa(papeis, podeConvidar)} />
                )}
              </td>
              <td>
                {m.travadaAte ? (
                  <span className="badge badge--stop">
                    <Icone nome="lock" />
                    {t.travada(daqui(m.travadaAte, agora))}
                  </span>
                ) : m.doisFatores ? (
                  <span className="badge badge--go">
                    <Icone nome="check" />
                    {t.ativa}
                    {m.chavesDeAcesso ? ` · ${plural(m.chavesDeAcesso, ...t.chaveDeAcesso)}` : ''}
                  </span>
                ) : (
                  <span className="badge badge--caution">
                    <Icone nome="alert" />
                    {t.sem}
                  </span>
                )}
              </td>
              <td className="t-sm t-nowrap">{m.ultimoAcesso ? ha(m.ultimoAcesso, agora) : '—'}</td>
              <td className="min">
                {m.papel === 'owner' || m.voce ? null : (
                  <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.removerAria(m.nome)} onClick={() => remover(m.id, m.nome, m.email)}>
                    <Icone nome="trash" />
                  </button>
                )}
              </td>
            </tr>
          ))}
          {equipe.convites.map((c) => (
            <tr key={c.id}>
              <td>
                <div className="row-2">
                  <span className="avatar avatar--pending" aria-hidden="true">
                    {iniciais(c.nome)}
                  </span>
                  <span className="cell-main">
                    <strong>{c.nome}</strong>
                    <span>{c.email}</span>
                  </span>
                </div>
              </td>
              <td>
                <span className="badge">{papeis[c.papel].rotulo}</span>
              </td>
              <td>{c.vencido ? <span className="badge badge--caution">{t.conviteVencido}</span> : <span className="badge">{t.convitePendente}</span>}</td>
              <td className="t-sm t-nowrap">{c.vencido ? t.venceu : t.vence(daqui(c.expiraEm, agora))}</td>
              <td className="min">
                <div className="row-2">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => convidar({ nome: c.nome, email: c.email, papel: c.papel as PapelDaEquipe }, papeis)}>
                    <Icone nome="refresh" />
                    {t.novoLink}
                  </button>
                  <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.revogarAria(c.nome)} onClick={() => revogar(c.id, c.nome)}>
                    <Icone nome="x" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
