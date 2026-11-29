'use client';
// O convite pelo link novo (`/convite#token=…`): o token mora no fragmento, que o navegador nunca manda ao servidor
// (não cai em log do proxy). Esta parte lê o fragmento, pergunta ao servidor se o convite vale e mostra o formulário.
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { tokenDoFragmento } from '@/lib/url';
import { acaoLerConvite, type ConviteLido } from './acoes';
import { FormularioDoConvite } from './formulario';

const assinarFragmento = (aviso: () => void) => {
  window.addEventListener('hashchange', aviso);
  return () => window.removeEventListener('hashchange', aviso);
};

export function ConviteDoLink() {
  const token = tokenDoFragmento(useSyncExternalStore(assinarFragmento, () => window.location.hash, () => ''));
  const [lido, setLido] = useState<{ token: string; convite: ConviteLido | null; semResposta?: boolean } | null>(null);
  const [vez, setVez] = useState(0);

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    // Sem o segundo argumento, a consulta que não chegava ao servidor deixava a tela em "Conferindo o convite…" para
    // sempre. E "não respondeu" não é "não vale mais": cada um tem a sua mensagem.
    void acaoLerConvite(token).then(
      (convite) => {
        if (vivo) setLido({ token, convite });
      },
      () => {
        if (vivo) setLido({ token, convite: null, semResposta: true });
      },
    );
    return () => {
      vivo = false;
    };
  }, [token, vez]);

  if (token && lido?.token !== token) {
    return (
      <header className="auth__head">
        <span className="t-label">Convite</span>
        <h2>Conferindo o convite…</h2>
      </header>
    );
  }
  if (token && lido?.semResposta) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Convite</span>
          <h2>Não foi possível conferir o convite</h2>
          <p>O servidor não respondeu. Confira a conexão e tente de novo.</p>
        </header>
        <button
          type="button"
          className="btn btn--primary btn--block btn--lg"
          onClick={() => {
            setLido(null);
            setVez((v) => v + 1);
          }}
        >
          Tentar de novo
        </button>
      </>
    );
  }
  if (!token || !lido?.convite) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Convite</span>
          <h2>Este convite não vale mais</h2>
          <p>{token ? 'Ele venceu, foi revogado ou já foi usado.' : 'O link chegou incompleto.'} Peça um link novo a quem convidou você.</p>
        </header>
        <Link className="btn btn--block btn--lg" href="/entrar">
          Ir para a entrada
        </Link>
      </>
    );
  }
  const c = lido.convite;
  return <FormularioDoConvite token={token} nome={c.nome} email={c.email} papel={c.papel} descricaoDoPapel={c.descricaoDoPapel} />;
}
