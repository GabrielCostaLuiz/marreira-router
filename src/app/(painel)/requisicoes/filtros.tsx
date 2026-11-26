'use client';
// Filtros da tela de Requisições: mudam a URL (o servidor filtra), para o link ser compartilhável e o "voltar" do
// navegador funcionar. A busca espera a pessoa parar de digitar. "Ao vivo" recarrega a lista a cada 5 s.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icone } from '@/components/icone';
import { urlDasRequisicoes, type FiltrosNaUrl } from '@/lib/url';

type Opcao = { id: string; nome: string };

export function FiltrosDasRequisicoes({
  filtros,
  status,
  chaves,
  provedores,
}: {
  filtros: Required<Omit<FiltrosNaUrl, 'id'>>;
  status: Record<string, string>;
  chaves: Opcao[];
  provedores: Opcao[];
}) {
  const roteador = useRouter();
  const [busca, setBusca] = useState(filtros.q);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ir = (mudanca: Partial<FiltrosNaUrl>) => roteador.replace(urlDasRequisicoes({ ...filtros, ...mudanca }), { scroll: false });

  return (
    <div className="filters">
      <label className="input-affix grow">
        <Icone nome="search" />
        <span className="sr-only">Buscar requisição</span>
        <input
          className="input"
          value={busca}
          onChange={(e) => {
            const q = e.currentTarget.value;
            setBusca(q);
            if (espera.current) clearTimeout(espera.current);
            espera.current = setTimeout(() => ir({ q: q.trim() }), 350);
          }}
          placeholder="ID, cliente, modelo ou conta (ex.: cc@principal)"
          spellCheck={false}
        />
      </label>
      <div className="seg" role="radiogroup" aria-label="Status">
        {Object.entries(status).map(([k, rotulo]) => (
          <label key={k}>
            <input type="radio" name="status" checked={filtros.status === k} onChange={() => ir({ status: k })} />
            {rotulo}
          </label>
        ))}
      </div>
      <select className="select" aria-label="Chave" value={filtros.chave} onChange={(e) => ir({ chave: e.currentTarget.value })}>
        <option value="">Todas as chaves</option>
        {chaves.map((k) => (
          <option key={k.id} value={k.id}>
            {k.nome}
          </option>
        ))}
      </select>
      <select className="select" aria-label="Provedor" value={filtros.provedor} onChange={(e) => ir({ provedor: e.currentTarget.value })}>
        <option value="">Todos os provedores</option>
        {provedores.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </select>
    </div>
  );
}

/** "Ao vivo": recarrega a lista a cada 5 s enquanto ligado e com o detalhe fechado. */
export function AoVivo({ pausado }: { pausado: boolean }) {
  const roteador = useRouter();
  const [ligado, setLigado] = useState(true);
  useEffect(() => {
    if (!ligado || pausado) return;
    const t = setInterval(() => roteador.refresh(), 5000);
    return () => clearInterval(t);
  }, [ligado, pausado, roteador]);
  return (
    <label className="switch live-toggle">
      <input type="checkbox" checked={ligado} onChange={(e) => setLigado(e.currentTarget.checked)} />
      <span className="switch__track" />
      <span className="switch__text">Ao vivo</span>
    </label>
  );
}
