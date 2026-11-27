import type { Metadata } from 'next';
import { CabecalhoDaPagina } from '@/components/pecas';
import { exigirPermissao } from '@/server/auth/sessao';
import { CABECALHOS } from '../cabecalhos';
import { ConteudoDoEndpoint } from './conteudo';

export const metadata: Metadata = { title: 'Endpoint' };

export default async function Endpoint() {
  await exigirPermissao('painel.ver');
  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...CABECALHOS.endpoint} />
      <ConteudoDoEndpoint />
    </div>
  );
}
