// Para onde o provedor devolve o navegador depois do login da assinatura, quando o painel está aberto na própria máquina
// (o retorno é sempre http://localhost:<porta>/callback). Conclui o login começado em Provedores e diz o que aconteceu;
// o modal que esperava na outra aba fica sabendo sozinho. Num servidor esta página não abre: lá, a pessoa cola o
// endereço no modal. Exige sessão do painel (o proxy manda para /entrar sem ela).
import type { Metadata } from 'next';
import Link from 'next/link';
import { executar } from '@/server/painel/acao';
import { concluirPeloRetorno } from '@/server/painel/login-oauth';

export const metadata: Metadata = { title: 'Login da conta', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function RetornoDoLogin({ searchParams }: Props) {
  const brutos = await searchParams;
  const params = new URLSearchParams(Object.entries(brutos).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])));
  const desfecho = await executar('roteamento.editar', (ator) => concluirPeloRetorno(params, ator));
  if (!desfecho.ok) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Login da conta</span>
          <h2>{desfecho.titulo ?? 'O login não foi concluído'}</h2>
          <p>{desfecho.mensagem}</p>
        </header>
        <Link className="btn btn--block btn--lg" href="/provedores">
          Voltar para Provedores
        </Link>
      </>
    );
  }
  const { ref, provedorId, nova } = desfecho.dados;
  return (
    <>
      <header className="auth__head">
        <span className="t-label">Login da conta</span>
        <h2>{nova ? 'Conta conectada' : 'Login renovado'}</h2>
        <p>
          <code>{ref}</code> já pode atender. Pode fechar esta aba: o painel que começou o login também foi avisado.
        </p>
      </header>
      <Link className="btn btn--block btn--lg" href={`/provedores/${provedorId}`}>
        Ver o provedor
      </Link>
    </>
  );
}
