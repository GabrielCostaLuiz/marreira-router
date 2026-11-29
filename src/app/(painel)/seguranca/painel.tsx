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
import { textosComuns } from '@/i18n/comum';
import { textosDaSeguranca } from '@/i18n/seguranca';

/** `criadaEm` já vem escrita no fuso da instância. */
type Chave = { id: string; nome: string | null; criadaEm: string | null; sincronizada: boolean; tipo: string };

type Fluxo =
  | { tipo: 'senha'; para: 'ligar' | 'desligar' | 'codigos' }
  | { tipo: 'codigos'; codigos: string[]; totpURI?: string }
  | { tipo: 'qr'; totpURI: string }
  | { tipo: 'remover'; chave: Chave }
  | null;

// O que a tela reconhece do better-auth é o `code` do erro: o `message` dele vem em inglês e pode mudar de versão.
/** `BASE_ERROR_CODES.INVALID_PASSWORD`, de `@better-auth/core`. */
const SENHA_INCORRETA = 'INVALID_PASSWORD';
/** `PASSKEY_ERROR_CODES.PASSKEY_NOT_FOUND`, de `@better-auth/passkey`. */
const CHAVE_NAO_ENCONTRADA = 'PASSKEY_NOT_FOUND';
/**
 * A pessoa fechou a janela da chave, o tempo acabou ou o navegador abortou a cerimônia: não é falha e nada aparece. São os
 * dois códigos que o `@simplewebauthn/browser` dá para `AbortError` e `NotAllowedError` ao cadastrar.
 */
const DESISTIU_DA_CHAVE = ['ERROR_CEREMONY_ABORTED', 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY'];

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
  const t = useTextos(textosDaSeguranca);
  const c = useTextos(textosComuns);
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
        if (error || !d || !('totpURI' in d)) return mostrar({ ok: false, titulo: t.ligar.naoFoi, mensagem: error?.code === SENHA_INCORRETA ? t.erros.senhaIncorreta : t.erros.confiraASenha });
        setFluxo({ tipo: 'codigos', codigos: d.backupCodes, totpURI: d.totpURI });
      } else if (para === 'desligar') {
        const { error } = await authCliente.twoFactor.disable({ password });
        if (error) return mostrar({ ok: false, titulo: t.desligar.naoFoi, mensagem: t.erros.confiraASenha });
        fechar();
        mostrar({ ok: true, titulo: t.desligar.desligada, mensagem: t.desligar.desligadaTexto });
        roteador.refresh();
      } else {
        const { data: d, error } = await authCliente.twoFactor.generateBackupCodes({ password });
        if (error || !d) return mostrar({ ok: false, titulo: t.novosCodigos.naoFoi, mensagem: t.erros.confiraASenha });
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
      mostrar({ ok: false, titulo: t.codigo.incorreto, mensagem: t.codigo.incorretoTexto });
      return false;
    }
    fechar();
    mostrar({ ok: true, titulo: t.codigo.ligada, mensagem: t.codigo.ligadaTexto });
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
      // O tipo do erro só traz `code` numa das duas formas (a da cerimônia do navegador): o servidor também responde com `code`.
      const codigo = 'code' in error ? error.code : undefined;
      if (codigo && DESISTIU_DA_CHAVE.includes(codigo)) return;
      return mostrar({ ok: false, titulo: t.cadastro.naoFoi, mensagem: t.cadastro.naoFoiTexto });
    }
    form.reset();
    mostrar({ ok: true, titulo: t.cadastro.cadastrada, mensagem: t.cadastro.cadastradaTexto });
    roteador.refresh();
  }

  async function remover(chave: Chave) {
    const r = await chamar(() => authCliente.passkey.deletePasskey({ id: chave.id }));
    fechar();
    if (semResposta(r)) return mostrar(r);
    const { error } = r;
    if (error) return mostrar({ ok: false, titulo: c.naoFoiPossivelRemover, mensagem: error.code === CHAVE_NAO_ENCONTRADA ? t.erros.chaveNaoEncontrada : t.erros.tenteDeNovo });
    mostrar({ ok: true, titulo: t.remocao.removida, mensagem: t.remocao.removidaTexto(chave.nome ?? t.chaves.semNome) });
    roteador.refresh();
  }

  const tituloDoFluxo =
    fluxo?.tipo === 'senha' ? (fluxo.para === 'ligar' ? t.dialogo.ligar : fluxo.para === 'desligar' ? t.dialogo.desligar : t.dialogo.novosCodigos) : fluxo?.tipo === 'codigos' ? t.dialogo.codigos : fluxo?.tipo === 'qr' ? t.dialogo.app : t.dialogo.remover;

  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.seguranca} />

      <Cartao
        titulo={t.duasEtapas.titulo}
        descricao={doisFatores ? t.duasEtapas.ligadaTexto : t.duasEtapas.desligadaTexto}
      >
        <div className="row">
          <span className={`lamp ${doisFatores ? 'lamp--go' : 'lamp--caution'}`} aria-hidden="true" />
          <strong>{doisFatores ? t.duasEtapas.ligada : t.duasEtapas.desligada}</strong>
        </div>
        <div className="row row-wrap">
          {doisFatores ? (
            <>
              <button type="button" className="btn" onClick={() => setFluxo({ tipo: 'senha', para: 'codigos' })}>
                {t.duasEtapas.novosCodigos}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setFluxo({ tipo: 'senha', para: 'desligar' })}>
                {t.duasEtapas.desligar}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => setFluxo({ tipo: 'senha', para: 'ligar' })}>
              <Icone nome="shield-check" />
              {t.duasEtapas.ligar}
            </button>
          )}
        </div>
      </Cartao>

      <Cartao titulo={t.chaves.titulo} descricao={t.chaves.texto}>
        {chaves.length ? (
          <ul className="stack-2">
            {chaves.map((k) => (
              <li key={k.id} className="row row-between row-wrap">
                <span className="row">
                  <Icone nome="key" />
                  <span className="stack-2">
                    <strong>{k.nome ?? t.chaves.semNome}</strong>
                    <span className="t-xs t-faint">
                      {k.criadaEm ? t.chaves.cadastradaEm(k.criadaEm) : t.chaves.dataDesconhecida} · {k.sincronizada ? t.chaves.sincronizada : t.chaves.soNesteAparelho}
                    </span>
                  </span>
                </span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFluxo({ tipo: 'remover', chave: k })}>
                  {c.remover}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-sm t-muted">{t.chaves.nenhuma}</p>
        )}
        <form className="row row-wrap row-end" noValidate onSubmit={cadastrarChave}>
          <div className="field grow campo-largo">
            <label htmlFor="pk-nome">{t.chaves.nomeDaChave}</label>
            <input className="input" id="pk-nome" name="nome" placeholder={t.chaves.exemplo} maxLength={60} />
          </div>
          <button type="submit" className="btn">
            <Icone nome="plus" />
            {t.chaves.cadastrar}
          </button>
        </form>
      </Cartao>

      <Dialogo aberto={!!fluxo} aoFechar={fechar} rotuloId="dlg-seguranca">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-seguranca">{tituloDoFluxo}</h2>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={fechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          {fluxo?.tipo === 'senha' && (
            <form className="form" noValidate onSubmit={(e) => comSenha(e, fluxo.para)}>
              <div className="field">
                <label htmlFor="conf-senha">{t.dialogo.suaSenha}</label>
                <input className="input" id="conf-senha" name="password" type="password" required autoComplete="current-password" autoFocus />
                <span className="field__hint">{t.dialogo.senhaDica}</span>
              </div>
              <button type="submit" className="btn btn--primary btn--block" disabled={enviando}>
                {enviando ? t.dialogo.conferindo : t.dialogo.continuar}
              </button>
            </form>
          )}
          {fluxo?.tipo === 'codigos' && (
            <CodigosDeRecuperacao
              codigos={fluxo.codigos}
              rotuloDoBotao={fluxo.totpURI ? t.dialogo.configurarApp : t.dialogo.concluir}
              aoContinuar={() => {
                if (fluxo.totpURI) setFluxo({ tipo: 'qr', totpURI: fluxo.totpURI });
                else {
                  fechar();
                  mostrar({ ok: true, titulo: t.novosCodigos.gerados, mensagem: t.novosCodigos.geradosTexto });
                }
              }}
            />
          )}
          {fluxo?.tipo === 'qr' && <ConfirmarAutenticador totpURI={fluxo.totpURI} aoConfirmar={confirmarQr} rotuloDoBotao={t.dialogo.ativar} />}
          {fluxo?.tipo === 'remover' && (
            <p>{t.dialogo.removerTexto(fluxo.chave.nome ?? t.chaves.semNome)}</p>
          )}
        </div>
        {fluxo?.tipo === 'remover' && (
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={fechar} autoFocus>
              {c.cancelar}
            </button>
            <button type="button" className="btn btn--danger" disabled={enviando} onClick={() => remover(fluxo.chave)}>
              {c.remover}
            </button>
          </footer>
        )}
      </Dialogo>
    </div>
  );
}
