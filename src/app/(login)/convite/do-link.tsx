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
  const [lido, setLido] = useState<{ token: string; convite: ConviteLido | null } | null>(null);

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    void acaoLerConvite(token).then((convite) => {
      if (vivo) setLido({ token, convite });
    });
    return () => {
      vivo = false;
    };
  }, [token]);

  if (token && lido?.token !== token) {
    return (
      <header className="auth__head">
        <span className="t-label">Convite</span>
        <h2>Conferindo o convite…</h2>
      </header>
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
