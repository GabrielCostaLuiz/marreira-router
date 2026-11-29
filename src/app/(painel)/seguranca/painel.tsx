'use client';
// Segurança da conta: verificação em duas etapas (ligar com QR + primeiro código, desligar, novos códigos de
// recuperação) e chaves de acesso (cadastrar, remover). Toda ação que grava responde num modal.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { CodigosDeRecuperacao, ConfirmarAutenticador } from '@/components/autenticador';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina } from '@/components/pecas';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { authCliente } from '@/lib/auth-cliente';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { useTextos } from '@/i18n/cliente';

/** `criadaEm` já vem escrita no fuso da instância. */
type Chave = { id: string; nome: string | null; criadaEm: string | null; sincronizada: boolean; tipo: string };

type Fluxo =
  | { tipo: 'senha'; para: 'ligar' | 'desligar' | 'codigos' }
  | { tipo: 'codigos'; codigos: string[]; totpURI?: string }
  | { tipo: 'qr'; totpURI: string }
  | { tipo: 'remover'; chave: Chave }
  | null;


function Cartao({ titulo, descricao, children }: { titulo: string; descricao: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <header className="card__head">
        <div className="card__title">
          <h2>{titulo}</h2>
          <p>{descricao}</p>
        </div>
      </header>
      <div className="card__body">{children}</div>
    </section>
  );
}

export function PainelDeSeguranca({ doisFatores, chaves }: { doisFatores: boolean; chaves: Chave[] }) {
  const cabecalhos = useTextos(textosDosCabecalhos);
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [fluxo, setFluxo] = useState<Fluxo>(null);
  const [enviando, chamar] = useEnvio();
  const fechar = () => setFluxo(null);

  async function comSenha(e: FormEvent<HTMLFormElement>, para: 'ligar' | 'desligar' | 'codigos') {
    e.preventDefault();
    const form = e.currentTarget;
    if (!conferir(form)) return;
    const password = String(new FormData(form).get('password'));
    const r = await chamar(async () => {
      if (para === 'ligar') {
        const { data: d, error } = await authCliente.twoFactor.enable({ password });
        if (error || !d || !('totpURI' in d)) return mostrar({ ok: false, titulo: 'Não foi possível ligar', mensagem: error?.message === 'Invalid password' ? 'Senha incorreta.' : 'Confira a senha e tente de novo.' });
        setFluxo({ tipo: 'codigos', codigos: d.backupCodes, totpURI: d.totpURI });
      } else if (para === 'desligar') {
        const { error } = await authCliente.twoFactor.disable({ password });
        if (error) return mostrar({ ok: false, titulo: 'Não foi possível desligar', mensagem: 'Confira a senha e tente de novo.' });
        fechar();
        mostrar({ ok: true, titulo: 'Verificação em duas etapas desligada', mensagem: 'A entrada passa a pedir só a senha (ou a chave de acesso). Ligue de novo quando puder.' });
        roteador.refresh();
      } else {
        const { data: d, error } = await authCliente.twoFactor.generateBackupCodes({ password });
        if (error || !d) return mostrar({ ok: false, titulo: 'Não foi possível gerar os códigos', mensagem: 'Confira a senha e tente de novo.' });
        setFluxo({ tipo: 'codigos', codigos: d.backupCodes });
      }
    });
    if (semResposta(r)) mostrar(r);
  }

  async function confirmarQr(codigo: string): Promise<boolean> {
    const r = await tentar(() => authCliente.twoFactor.verifyTotp({ code: codigo }));
    if (semResposta(r)) {
      mostrar(r);
      return false;
    }
    if (r.error) {
      mostrar({ ok: false, titulo: 'Código incorreto', mensagem: 'Confira o relógio do celular: o código muda a cada 30 segundos.' });
      return false;
    }
    fechar();
    mostrar({ ok: true, titulo: 'Verificação em duas etapas ligada', mensagem: 'A partir da próxima entrada, o painel pede o código do app depois da senha.' });
    roteador.refresh();
    return true;
  }

  async function cadastrarChave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Guardado ANTES do `await`: depois dele o evento acabou e `e.currentTarget` é `null` (o campo nunca era limpo).
    const form = e.currentTarget;
    const nome = String(new FormData(form).get('nome') ?? '').trim();
    const r = await tentar(() => authCliente.passkey.addPasskey({ name: nome || undefined }));
    if (semResposta(r)) return mostrar(r);
    const { error } = r;
    if (error) {
      if (/cancel|abort|not ?allowed/i.test(error.message ?? '')) return;
      return mostrar({ ok: false, titulo: 'Não foi possível cadastrar a chave', mensagem: 'O navegador não conseguiu criar a chave de acesso. Em desenvolvimento, use http://localhost (não 127.0.0.1).' });
    }
    form.reset();
    mostrar({ ok: true, titulo: 'Chave de acesso cadastrada', mensagem: 'Na próxima entrada, use “Entrar com chave de acesso”: ela pula a senha e o código.' });
    roteador.refresh();
  }

  async function remover(chave: Chave) {
    const r = await chamar(() => authCliente.passkey.deletePasskey({ id: chave.id }));
    fechar();
    if (semResposta(r)) return mostrar(r);
    const { error } = r;
    if (error) return mostrar({ ok: false, titulo: 'Não foi possível remover', mensagem: error.message ?? 'Tente de novo.' });
    mostrar({ ok: true, titulo: 'Chave de acesso removida', mensagem: `“${chave.nome ?? 'Sem nome'}” não entra mais nesta conta.` });
    roteador.refresh();
  }

  const tituloDoFluxo =
    fluxo?.tipo === 'senha' ? (fluxo.para === 'ligar' ? 'Ligar a verificação em duas etapas' : fluxo.para === 'desligar' ? 'Desligar a verificação em duas etapas' : 'Gerar novos códigos de recuperação') : fluxo?.tipo === 'codigos' ? 'Guarde os códigos de recuperação' : fluxo?.tipo === 'qr' ? 'App autenticador' : 'Remover a chave de acesso?';

  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.seguranca} />

      <Cartao
        titulo="Verificação em duas etapas"
        descricao={doisFatores ? 'Ligada: depois da senha, o painel pede o código do app autenticador ou um código de recuperação.' : 'Desligada: hoje a senha sozinha abre o painel. Ligue para pedir também o código do app.'}
      >
        <div className="row">
          <span className={`lamp ${doisFatores ? 'lamp--go' : 'lamp--caution'}`} aria-hidden="true" />
          <strong>{doisFatores ? 'Ligada' : 'Desligada'}</strong>
        </div>
        <div className="row row-wrap">
          {doisFatores ? (
            <>
              <button type="button" className="btn" onClick={() => setFluxo({ tipo: 'senha', para: 'codigos' })}>
                Gerar novos códigos de recuperação
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setFluxo({ tipo: 'senha', para: 'desligar' })}>
                Desligar
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => setFluxo({ tipo: 'senha', para: 'ligar' })}>
              <Icone nome="shield-check" />
              Ligar
            </button>
          )}
        </div>
      </Cartao>

      <Cartao titulo="Chaves de acesso" descricao="Biometria ou chave física (passkey): entra sem senha e sem código, e não pode ser roubada por um site falso.">
        {chaves.length ? (
          <ul className="stack-2">
            {chaves.map((c) => (
              <li key={c.id} className="row row-between row-wrap">
                <span className="row">
                  <Icone nome="key" />
                  <span className="stack-2">
                    <strong>{c.nome ?? 'Sem nome'}</strong>
                    <span className="t-xs t-faint">
                      {c.criadaEm ? `Cadastrada em ${c.criadaEm}` : 'Data de cadastro desconhecida'} · {c.sincronizada ? 'sincronizada na nuvem do aparelho' : 'só neste aparelho'}
                    </span>
                  </span>
                </span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFluxo({ tipo: 'remover', chave: c })}>
                  Remover
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-sm t-muted">Nenhuma chave cadastrada.</p>
        )}
        <form className="row row-wrap row-end" noValidate onSubmit={cadastrarChave}>
          <div className="field grow campo-largo">
            <label htmlFor="pk-nome">Nome da chave (opcional)</label>
            <input className="input" id="pk-nome" name="nome" placeholder="Ex.: notebook, celular" maxLength={60} />
          </div>
          <button type="submit" className="btn">
            <Icone nome="plus" />
            Cadastrar chave de acesso
          </button>
        </form>
      </Cartao>

      <Dialogo aberto={!!fluxo} aoFechar={fechar} rotuloId="dlg-seguranca">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-seguranca">{tituloDoFluxo}</h2>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={fechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          {fluxo?.tipo === 'senha' && (
            <form className="form" noValidate onSubmit={(e) => comSenha(e, fluxo.para)}>
              <div className="field">
                <label htmlFor="conf-senha">Sua senha</label>
                <input className="input" id="conf-senha" name="password" type="password" required autoComplete="current-password" autoFocus />
                <span className="field__hint">Para mexer na verificação em duas etapas, confirme que é você.</span>
              </div>
              <button type="submit" className="btn btn--primary btn--block" disabled={enviando}>
                {enviando ? 'Conferindo…' : 'Continuar'}
              </button>
            </form>
          )}
          {fluxo?.tipo === 'codigos' && (
            <CodigosDeRecuperacao
              codigos={fluxo.codigos}
              rotuloDoBotao={fluxo.totpURI ? 'Configurar o app autenticador' : 'Concluir'}
              aoContinuar={() => {
                if (fluxo.totpURI) setFluxo({ tipo: 'qr', totpURI: fluxo.totpURI });
                else {
                  fechar();
                  mostrar({ ok: true, titulo: 'Códigos novos gerados', mensagem: 'Os códigos anteriores deixaram de valer.' });
                }
              }}
            />
          )}
          {fluxo?.tipo === 'qr' && <ConfirmarAutenticador totpURI={fluxo.totpURI} aoConfirmar={confirmarQr} rotuloDoBotao="Ativar" />}
          {fluxo?.tipo === 'remover' && (
            <p>
              “{fluxo.chave.nome ?? 'Sem nome'}” deixa de entrar nesta conta. Dá para cadastrar de novo depois, no mesmo aparelho.
            </p>
          )}
        </div>
        {fluxo?.tipo === 'remover' && (
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={fechar} autoFocus>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" disabled={enviando} onClick={() => remover(fluxo.chave)}>
              Remover
            </button>
          </footer>
        )}
      </Dialogo>
    </div>
  );
}
