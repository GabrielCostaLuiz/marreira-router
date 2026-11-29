import { headers } from 'next/headers';
import { CabecalhoDaPagina } from '@/components/pecas';
import type { Sistema } from '@/lib/perfis';
import { urlPublica } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasIntegracoes } from '@/i18n/integracoes';
import { textosDe } from '@/i18n/servidor';
import { GruposDeFerramentas, LinkDaSkill } from './moldura';
import { CartaoDaFerramenta } from './perfil';
import { tituloDaTela } from '../titulo';
import type { FontesDeModelo } from '@/components/seletor-lista';

export const generateMetadata = tituloDaTela('integrations');

export default async function Integracoes() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasIntegracoes)]);
  await exigirPermissao('painel.ver');
  const [{ foto }, linhas, doPedido] = await Promise.all([
    obterFoto(),
    db().apiKey.findMany({ where: { status: 'active' }, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, prefix: true, last4: true } }),
    headers(),
  ]);
  const chaves = linhas.map((k) => ({ id: k.id, nome: k.name, mascara: `${k.prefix}…${k.last4}` }));
  // Combos ativos primeiro (o jeito de chamar com desvio), depois modelos virtuais e o catálogo.
  const modelos: FontesDeModelo = {
    combos: foto.combos.filter((c) => c.ativo).map((c) => c.id),
    virtuais: foto.modelosVirtuais.map((v) => v.id),
    modelos: foto.modelos.map((m) => ({ id: m.id, nome: m.nome })),
  };
  // O terminal padrão segue o sistema de quem abriu o painel; a gaveta deixa trocar.
  const sistema: Sistema = /windows/i.test(doPedido.get('user-agent') ?? '') ? 'powershell' : 'bash';
  const origem = urlPublica();

  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.integracoes} acoes={<LinkDaSkill texto={t.skill} />} />
      <GruposDeFerramentas titulos={t.grupos} cartao={(f) => <CartaoDaFerramenta key={f.id} ferramenta={f} chaves={chaves} modelos={modelos} origem={origem} sistemaPadrao={sistema} />} />
    </div>
  );
}
