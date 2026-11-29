'use client';
// O convite pelo link novo (`/convite#token=…`): o token mora no fragmento, que o navegador nunca manda ao servidor
// (não cai em log do proxy). Esta parte lê o fragmento, pergunta ao servidor se o convite vale e mostra o formulário.
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useIdioma, useTextos } from '@/i18n/cliente';
import { textosDoLogin } from '@/i18n/login';
import { tokenDoFragmento } from '@/lib/url';
import { acaoLerConvite, type ConviteLido } from './acoes';
import { FormularioDoConvite } from './formulario';

const assinarFragmento = (aviso: () => void) => {
  window.addEventListener('hashchange', aviso);
  return () => window.removeEventListener('hashchange', aviso);
};

export function ConviteDoLink() {
  const t = useTextos(textosDoLogin).convite;
  const idioma = useIdioma();
  const token = tokenDoFragmento(useSyncExternalStore(assinarFragmento, () => window.location.hash, () => ''));
  const [lido, setLido] = useState<{ token: string; convite: ConviteLido | null; semResposta?: boolean } | null>(null);
  const [vez, setVez] = useState(0);

  // `idioma` entra nas dependências: o nome do papel vem do servidor já traduzido, e trocar o idioma pede de novo.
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
  }, [token, vez, idioma]);

  if (token && lido?.token !== token) {
    return (
      <header className="auth__head">
        <span className="t-label">{t.rotulo}</span>
        <h2>{t.conferindo}</h2>
      </header>
    );
  }
  if (token && lido?.semResposta) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">{t.rotulo}</span>
          <h2>{t.naoConferiu}</h2>
          <p>{t.naoConferiuTexto}</p>
        </header>
        <button
          type="button"
          className="btn btn--primary btn--block btn--lg"
          onClick={() => {
            setLido(null);
            setVez((v) => v + 1);
          }}
        >
          {t.tentarDeNovo}
        </button>
      </>
    );
  }
  if (!token || !lido?.convite) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">{t.rotulo}</span>
          <h2>{t.naoVale}</h2>
          <p>{token ? t.venceu : t.incompleto}</p>
        </header>
        <Link className="btn btn--block btn--lg" href="/entrar">
          {t.irParaAEntrada}
        </Link>
      </>
    );
  }
  const c = lido.convite;
  return <FormularioDoConvite token={token} nome={c.nome} email={c.email} papel={c.papel} descricaoDoPapel={c.descricaoDoPapel} />;
}
