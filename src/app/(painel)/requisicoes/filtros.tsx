'use client';
// Filtros da tela de Requisições: mudam a URL (o servidor filtra), para o link ser compartilhável e o "voltar" do
// navegador funcionar. A busca espera a pessoa parar de digitar. "Ao vivo" recarrega a lista a cada 5 s.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icone } from '@/components/icone';
import { Seletor } from '@/components/seletor';
import { useTextos } from '@/i18n/cliente';
import { textosDasRequisicoes } from '@/i18n/requisicoes';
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
  const t = useTextos(textosDasRequisicoes).filtros;
  const roteador = useRouter();
  const [busca, setBusca] = useState(filtros.q);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelarEspera = () => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = null;
  };
  // Sair da tela com a busca ainda esperando: sem cancelar, 350 ms depois o temporizador trazia a pessoa DE VOLTA para
  // Requisições (o `replace` roda de qualquer tela).
  useEffect(
    () => () => {
      if (espera.current) clearTimeout(espera.current);
    },
    [],
  );
  // Todo filtro leva a busca como está digitada e cancela a espera: clicar num status antes de ela vencer não perde o
  // que foi digitado, nem é desfeito pelo temporizador (que guardava os filtros de antes do clique).
  const ir = (mudanca: Partial<FiltrosNaUrl>) => {
    cancelarEspera();
    roteador.replace(urlDasRequisicoes({ ...filtros, q: busca.trim(), ...mudanca }), { scroll: false });
  };

  return (
    <div className="filters">
      <label className="input-affix grow">
        <Icone nome="search" />
        <span className="sr-only">{t.buscar}</span>
        <input
          className="input"
          value={busca}
          onChange={(e) => {
            const q = e.currentTarget.value;
            setBusca(q);
            cancelarEspera();
            espera.current = setTimeout(() => ir({ q: q.trim() }), 350);
          }}
          placeholder={t.placeholder}
          spellCheck={false}
        />
      </label>
      <div className="seg" role="radiogroup" aria-label={t.rotuloDoStatus}>
        {Object.entries(status).map(([k, rotulo]) => (
          <label key={k}>
            <input type="radio" name="status" checked={filtros.status === k} onChange={() => ir({ status: k })} />
            {rotulo}
          </label>
        ))}
      </div>
      <Seletor rotulo={t.chave} valor={filtros.chave} aoMudar={(chave) => ir({ chave })} opcoes={[{ valor: '', rotulo: t.todasAsChaves }, ...chaves.map((k) => ({ valor: k.id, rotulo: k.nome }))]} />
      <Seletor rotulo={t.provedor} valor={filtros.provedor} aoMudar={(provedor) => ir({ provedor })} opcoes={[{ valor: '', rotulo: t.todosOsProvedores }, ...provedores.map((p) => ({ valor: p.id, rotulo: p.nome }))]} />
    </div>
  );
}

/** "Ao vivo": recarrega a lista a cada 5 s enquanto ligado e com o detalhe fechado. */
export function AoVivo({ pausado }: { pausado: boolean }) {
  const t = useTextos(textosDasRequisicoes).filtros;
  const roteador = useRouter();
  const [ligado, setLigado] = useState(true);
  useEffect(() => {
    if (!ligado || pausado) return;
    const intervalo = setInterval(() => roteador.refresh(), 5000);
    return () => clearInterval(intervalo);
  }, [ligado, pausado, roteador]);
  return (
    <label className="switch live-toggle">
      <input type="checkbox" checked={ligado} onChange={(e) => setLigado(e.currentTarget.checked)} />
      <span className="switch__track" />
      <span className="switch__text">{t.aoVivo}</span>
    </label>
  );
}
