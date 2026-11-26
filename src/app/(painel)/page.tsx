import type { Metadata } from 'next';
import { EmConstrucao } from '@/components/em-construcao';
import { exigirPermissao } from '@/server/auth/sessao';
import { areaDa, TELAS } from './navegacao';
import { O_QUE_VEM } from './o-que-vem';

export const metadata: Metadata = { title: 'Visão geral' };

export default async function VisaoGeral() {
  await exigirPermissao('painel.ver');
  const tela = TELAS.find((t) => t.id === 'overview');
  if (!tela) throw new Error('tela overview fora do registro');
  return <EmConstrucao area={areaDa(tela)} tela={tela} oQueVem={O_QUE_VEM.overview ?? ''} />;
}
