import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { CabecalhoDaPagina } from '@/components/pecas';
import type { Sistema } from '@/lib/perfis';
import { urlPublica } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import { CABECALHOS } from '../cabecalhos';
import { GruposDeFerramentas, LinkDaSkill } from './moldura';
import { CartaoDaFerramenta } from './perfil';

export const metadata: Metadata = { title: 'Integrações' };

export default async function Integracoes() {
  await exigirPermissao('painel.ver');
  const [{ foto }, linhas, cabecalhos] = await Promise.all([
    obterFoto(),
    db().apiKey.findMany({ where: { status: 'active' }, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, prefix: true, last4: true } }),
    headers(),
  ]);
  const chaves = linhas.map((k) => ({ id: k.id, nome: k.name, mascara: `${k.prefix}…${k.last4}` }));
  // Combos ativos primeiro (o jeito de chamar com desvio), depois modelos virtuais e o catálogo.
  const modelos = [...new Set([...foto.combos.filter((c) => c.ativo).map((c) => c.id), ...foto.modelosVirtuais.map((v) => v.id), ...foto.modelos.map((m) => m.id)])];
  // O terminal padrão segue o sistema de quem abriu o painel; a gaveta deixa trocar.
  const sistema: Sistema = /windows/i.test(cabecalhos.get('user-agent') ?? '') ? 'powershell' : 'bash';
  const origem = urlPublica();

  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...CABECALHOS.integracoes} acoes={<LinkDaSkill />} />
      <GruposDeFerramentas cartao={(f) => <CartaoDaFerramenta key={f.id} ferramenta={f} chaves={chaves} modelos={modelos} origem={origem} sistemaPadrao={sistema} />} />
    </div>
  );
}
