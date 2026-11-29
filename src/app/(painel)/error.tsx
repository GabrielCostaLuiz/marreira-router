'use client';
// Fronteira de erro do painel: um componente que quebra mostra este cartão DENTRO da casca (menu, topo e sair seguem
// funcionando), em vez de a tela inteira virar o "Application error" do Next. Antes dela, um erro no formulário de
// combo derrubava o painel todo e só recarregar resolvia.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { Icone } from '@/components/icone';
import { useTextos } from '@/i18n/cliente';
import { textosGerais } from '@/i18n/geral';
import { registrarErroDaTela } from './erro-da-tela';

export default function ErroDaTela({ error, retry }: { error: unknown; retry: () => void }) {
  const caminho = usePathname();
  const t = useTextos(textosGerais).erro;
  const erro = error instanceof Error ? error : null;
  const mensagem = erro?.message ?? String(error);
  const pilha = erro?.stack ?? null;
  // Erro que veio do servidor chega sem a mensagem, só com este código: é com ele que se acha a linha no log.
  const codigo = erro && 'digest' in erro && typeof erro.digest === 'string' ? erro.digest : null;

  useEffect(() => {
    void registrarErroDaTela({ caminho, mensagem, pilha, codigo }).catch(() => undefined);
  }, [caminho, mensagem, pilha, codigo]);

  return (
    <div className="card" role="alert">
      <div className="empty">
        <Icone nome="alert" />
        <strong>{t.naTela}</strong>
        <p>{t.naTelaTexto}</p>
        {codigo ? (
          <p className="t-xs t-faint">
            {t.codigo} <code>{codigo}</code>
          </p>
        ) : null}
        <div className="row-2 row-wrap">
          <button type="button" className="btn btn--primary" onClick={() => retry()}>
            <Icone nome="refresh" />
            {t.tentarDeNovo}
          </button>
          <Link className="btn" href="/">
            {t.irParaAVisaoGeral}
          </Link>
        </div>
      </div>
    </div>
  );
}
