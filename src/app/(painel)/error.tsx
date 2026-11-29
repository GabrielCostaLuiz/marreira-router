'use client';
// Fronteira de erro do painel: um componente que quebra mostra este cartão DENTRO da casca (menu, topo e sair seguem
// funcionando), em vez de a tela inteira virar o "Application error" do Next. Antes dela, um erro no formulário de
// combo derrubava o painel todo e só recarregar resolvia.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { Icone } from '@/components/icone';
import { registrarErroDaTela } from './erro-da-tela';

export default function ErroDaTela({ error, retry }: { error: unknown; retry: () => void }) {
  const caminho = usePathname();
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
        <strong>Algo quebrou nesta tela</strong>
        <p>O erro foi registrado. O resto do painel continua funcionando: tente de novo ou abra outra tela pelo menu.</p>
        {codigo ? (
          <p className="t-xs t-faint">
            Código do erro: <code>{codigo}</code>
          </p>
        ) : null}
        <div className="row-2 row-wrap">
          <button type="button" className="btn btn--primary" onClick={() => retry()}>
            <Icone nome="refresh" />
            Tentar de novo
          </button>
          <Link className="btn" href="/">
            Ir para a Visão geral
          </Link>
        </div>
      </div>
    </div>
  );
}
