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
import type { Papel } from '@/generated/prisma/client';
import { daqui, ha } from '@/lib/formato';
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
  const roteador = useRouter();
  const { mostrar } = useResultado();
  return async (dados: { nome: string; email: string; papel: PapelDaEquipe }, papeis: RotulosDosPapeis, depois?: () => void) => {
    const r = await tentar(() => acaoConvidar(dados));
    if (!r.ok) {
      mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível convidar', mensagem: r.mensagem });
      return false;
    }
    depois?.();
    mostrar({
      ok: true,
      titulo: 'Convite criado',
      mensagem: (
        <div className="stack-3">
          <p>
            Mande este link para {dados.nome} ({papeis[dados.papel].rotulo.toLowerCase()}). Ele vale uma vez, por 3 dias, e <strong>não aparece de novo</strong>: se perder, gere outro.
          </p>
          <CopiaEmLinha texto={r.dados.link} rotulo="Copiar o link do convite" />
          <p className="t-sm t-muted">Quem abrir o link escolhe a própria senha; o e-mail e o papel já vêm do convite.</p>
        </div>
      ),
    });
    roteador.refresh();
    return true;
  };
}

export function BotaoConvidar({ papeis, podeConvidar }: { papeis: RotulosDosPapeis; podeConvidar: PapelDaEquipe[] }) {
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
        Convidar
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} rotuloId="dlg-convite">
        <form key={vez} noValidate onSubmit={enviar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-convite">Convidar para a equipe</h2>
              <p>Gera um link de uso único. Quem abrir escolhe a própria senha.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={() => setAberto(false)}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="field">
              <label htmlFor="cv-nome">
                Nome <span className="field__req">*</span>
              </label>
              <input className="input" id="cv-nome" name="nome" required minLength={2} maxLength={80} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="cv-email">
                E-mail <span className="field__req">*</span>
              </label>
              <input className="input" id="cv-email" name="email" type="email" required autoComplete="off" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="cv-papel">Papel</label>
              <select className="select" id="cv-papel" value={papel} onChange={(e) => setPapel(e.currentTarget.value as PapelDaEquipe)}>
                {podeConvidar.map((p) => (
                  <option key={p} value={p}>
                    {papeis[p].rotulo}
                  </option>
                ))}
              </select>
              <span className="field__hint">{papeis[papel].descricao}</span>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={() => setAberto(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="send" />
              {enviando ? 'Gerando…' : 'Gerar convite'}
            </button>
          </footer>
        </form>
      </Dialogo>
    </>
  );
}

export function TabelaDaEquipe({ equipe, papeis, podeConvidar, agora }: { equipe: DadosDaEquipe; papeis: RotulosDosPapeis; podeConvidar: PapelDaEquipe[]; agora: number }) {
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const convidar = useConvite();

  async function trocar(id: string, nome: string, papel: PapelDaEquipe) {
    const r = await tentar(() => acaoMudarPapel(id, papel));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível mudar o papel', mensagem: r.mensagem });
    avisar(`${nome} agora é ${papeis[papel].rotulo.toLowerCase()}`);
    roteador.refresh();
  }
  async function remover(id: string, nome: string, email: string) {
    const sim = await confirmar({ titulo: `Remover ${nome}?`, mensagem: 'A pessoa sai do painel na hora (as sessões abertas caem) e perde a verificação em duas etapas e as chaves de acesso. Para voltar, só com um convite novo.', rotulo: 'Remover da equipe', perigo: true, digitar: email });
    if (!sim) return;
    const r = await tentar(() => acaoRemoverDaEquipe(id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível remover', mensagem: r.mensagem });
    avisar(`${nome} saiu da equipe`);
    roteador.refresh();
  }
  async function revogar(id: string, nome: string) {
    const sim = await confirmar({ titulo: `Revogar o convite de ${nome}?`, mensagem: 'O link deixa de funcionar. Dá para convidar de novo quando quiser.', rotulo: 'Revogar convite', perigo: true });
    if (!sim) return;
    const r = await tentar(() => acaoRevogarConvite(id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível revogar', mensagem: r.mensagem });
    avisar('Convite revogado');
    roteador.refresh();
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Pessoa</th>
            <th>Papel</th>
            <th>Duas etapas</th>
            <th>Último acesso</th>
            <th>
              <span className="sr-only">Ações</span>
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
                      {m.voce ? <span className="t-faint"> (você)</span> : null}
                    </strong>
                    <span>{m.email}</span>
                  </span>
                </div>
              </td>
              <td>
                {m.papel === 'owner' || m.voce ? (
                  <span className={m.papel === 'owner' ? 'badge badge--lamp' : 'badge'}>{papeis[m.papel].rotulo}</span>
                ) : (
                  <select className="select select--sm" aria-label={`Papel de ${m.nome}`} value={m.papel} onChange={(e) => trocar(m.id, m.nome, e.currentTarget.value as PapelDaEquipe)}>
                    {podeConvidar.map((p) => (
                      <option key={p} value={p}>
                        {papeis[p].rotulo}
                      </option>
                    ))}
                  </select>
                )}
              </td>
              <td>
                {m.travadaAte ? (
                  <span className="badge badge--stop">
                    <Icone nome="lock" />
                    Travada, volta {daqui(m.travadaAte, agora)}
                  </span>
                ) : m.doisFatores ? (
                  <span className="badge badge--go">
                    <Icone nome="check" />
                    Ativa{m.chavesDeAcesso ? ` · ${m.chavesDeAcesso === 1 ? '1 chave de acesso' : `${m.chavesDeAcesso} chaves de acesso`}` : ''}
                  </span>
                ) : (
                  <span className="badge badge--caution">
                    <Icone nome="alert" />
                    Sem
                  </span>
                )}
              </td>
              <td className="t-sm t-nowrap">{m.ultimoAcesso ? ha(m.ultimoAcesso, agora) : '—'}</td>
              <td className="min">
                {m.papel === 'owner' || m.voce ? null : (
                  <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remover ${m.nome}`} onClick={() => remover(m.id, m.nome, m.email)}>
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
              <td>{c.vencido ? <span className="badge badge--caution">Convite vencido</span> : <span className="badge">Convite pendente</span>}</td>
              <td className="t-sm t-nowrap">{c.vencido ? 'venceu' : `vence ${daqui(c.expiraEm, agora)}`}</td>
              <td className="min">
                <div className="row-2">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => convidar({ nome: c.nome, email: c.email, papel: c.papel as PapelDaEquipe }, papeis)}>
                    <Icone nome="refresh" />
                    Novo link
                  </button>
                  <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Revogar o convite de ${c.nome}`} onClick={() => revogar(c.id, c.nome)}>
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
