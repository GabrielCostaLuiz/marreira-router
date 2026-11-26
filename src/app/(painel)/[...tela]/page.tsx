import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmConstrucao } from '@/components/em-construcao';
import { exigirPermissao } from '@/server/auth/sessao';
import { areaDa, telaDoCaminho } from '../navegacao';
import { O_QUE_VEM } from '../o-que-vem';

type Parametros = { params: Promise<{ tela: string[] }> };

async function telaDe(params: Parametros['params']) {
  const tela = telaDoCaminho(`/${(await params).tela.join('/')}`);
  if (!tela) notFound();
  return tela;
}

export async function generateMetadata({ params }: Parametros): Promise<Metadata> {
  return { title: (await telaDe(params)).rotulo };
}

export default async function TelaProvisoria({ params }: Parametros) {
  const tela = await telaDe(params);
  await exigirPermissao(tela.permissao);
  return <EmConstrucao area={areaDa(tela)} tela={tela} oQueVem={O_QUE_VEM[tela.id] ?? ''} />;
}
