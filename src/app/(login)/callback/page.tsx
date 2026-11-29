// Para onde o provedor devolve o navegador depois do login da assinatura, quando o painel está aberto na própria máquina
// (o retorno é sempre http://localhost:<porta>/callback). Conclui o login começado em Provedores e diz o que aconteceu;
// o modal que esperava na outra aba fica sabendo sozinho. Num servidor esta página não abre: lá, a pessoa cola o
// endereço no modal. Exige sessão do painel (o proxy manda para /entrar sem ela).
import type { Metadata } from 'next';
import Link from 'next/link';
import { textosDoLogin } from '@/i18n/login';
import { rico } from '@/i18n/rico';
import { textosDe } from '@/i18n/servidor';
import { executar } from '@/server/painel/acao';
import { concluirPeloRetorno } from '@/server/painel/login-oauth';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosDoLogin)).retorno.aba, robots: { index: false } };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function RetornoDoLogin({ searchParams }: Props) {
  const t = (await textosDe(textosDoLogin)).retorno;
  const brutos = await searchParams;
  const params = new URLSearchParams(Object.entries(brutos).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])));
  const desfecho = await executar('roteamento.editar', (ator) => concluirPeloRetorno(params, ator));
  if (!desfecho.ok) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">{t.aba}</span>
          <h2>{desfecho.titulo ?? t.naoConcluido}</h2>
          <p>{desfecho.mensagem}</p>
        </header>
        <Link className="btn btn--block btn--lg" href="/provedores">
          {t.voltar}
        </Link>
      </>
    );
  }
  const { ref, provedorId, nova } = desfecho.dados;
  return (
    <>
      <header className="auth__head">
        <span className="t-label">{t.aba}</span>
        <h2>{nova ? t.conectada : t.renovado}</h2>
        <p>{rico(t.texto(ref))}</p>
      </header>
      <Link className="btn btn--block btn--lg" href={`/provedores/${provedorId}`}>
        {t.verProvedor}
      </Link>
    </>
  );
}
