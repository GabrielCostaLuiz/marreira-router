import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { CabecalhoDaPagina } from '@/components/pecas';
import { FERRAMENTAS, type Sistema } from '@/lib/perfis';
import { urlPublica } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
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
  const perfis = FERRAMENTAS.filter((f) => f.tipo === 'perfil');
  const colar = FERRAMENTAS.filter((f) => f.tipo === 'colar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Acesso"
        titulo="Integrações"
        descricao="Aponte suas ferramentas de código para o roteador. Cada uma usa uma chave própria, com o escopo certo, e todas passam pelos mesmos combos. Nada aqui mexe na configuração global da ferramenta."
      />
      <section className="stack-3" aria-labelledby="t-perfis">
        <div className="section-head">
          <h2 id="t-perfis">Ferramentas de terminal</h2>
        </div>
        <div className="grid-auto">
          {perfis.map((f) => (
            <CartaoDaFerramenta key={f.id} ferramenta={f} chaves={chaves} modelos={modelos} origem={origem} sistemaPadrao={sistema} />
          ))}
        </div>
      </section>
      <section className="stack-3" aria-labelledby="t-colar">
        <div className="section-head">
          <h2 id="t-colar">Editores e extensões</h2>
        </div>
        <div className="grid-auto">
          {colar.map((f) => (
            <CartaoDaFerramenta key={f.id} ferramenta={f} chaves={chaves} modelos={modelos} origem={origem} sistemaPadrao={sistema} />
          ))}
        </div>
      </section>
    </div>
  );
}
