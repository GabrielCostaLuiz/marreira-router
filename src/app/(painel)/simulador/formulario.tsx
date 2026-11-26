'use client';
// Formulário do Simulador: monta a requisição de teste e leva para a URL (`urlDoSimulador`); quem simula é o servidor,
// ao renderizar a página. Consulta, não escrita: o resultado fica na tela, sem modal. Os obrigatórios são cobrados
// antes de sair (`conferir`).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Icone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { urlDoSimulador, type SimulacaoNaUrl } from '@/lib/url';

type Props = {
  chaves: Array<{ id: string; name: string; status: string }>;
  sugestoes: string[];
  clientes: string[];
  exemplos: Array<{ rotulo: string; href: string }>;
  valores: Required<SimulacaoNaUrl> | null;
};

export function FormularioDoSimulador({ chaves, sugestoes, clientes, exemplos, valores }: Props) {
  const roteador = useRouter();
  const { conferir } = useResultado();
  const [simulando, iniciar] = useTransition();
  const cliente = valores?.cliente ?? clientes[0] ?? '';

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (!conferir(form)) return;
    const d = new FormData(form);
    const s = (k: string) => String(d.get(k) ?? '').trim();
    const tokens = Number(s('tokens'));
    const url = urlDoSimulador({
      chave: s('chave'),
      modelo: s('modelo'),
      cliente: s('cliente'),
      tokens: Number.isFinite(tokens) ? tokens : undefined,
      contas: s('contas'),
      sessao: s('sessao'),
      ip: s('ip'),
      imagem: d.get('imagem') === 'on',
      schema: d.get('schema') === 'on',
    });
    iniciar(() => roteador.push(url, { scroll: false }));
  };

  return (
    <form className="card" noValidate onSubmit={enviar}>
      <div className="card__head">
        <div className="card__title">
          <h2>Requisição de teste</h2>
          <p>O que o cliente mandaria.</p>
        </div>
      </div>
      <div className="card__body">
        <div className="form">
          <div className="field">
            <label htmlFor="s-chave">
              Chave de API <span className="field__req">*</span>
            </label>
            <select className="select" id="s-chave" name="chave" required defaultValue={valores?.chave ?? ''}>
              <option value="" disabled>
                Escolha uma chave
              </option>
              {chaves.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                  {k.status !== 'active' ? ' (revogada)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-modelo">
              Modelo pedido <span className="field__req">*</span>
            </label>
            <input className="input input--mono" id="s-modelo" name="modelo" list="s-modelos" required maxLength={300} defaultValue={valores?.modelo ?? ''} autoComplete="off" spellCheck={false} />
            <datalist id="s-modelos">
              {sugestoes.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            <span className="field__hint">
              Combo, modelo virtual, <code>prefixo/modelo</code> ou com conta: <code>cc/modelo@principal</code>, <code>@{'{'}principal,time-b{'}'}</code>, <code>@tag:time</code>.
            </span>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="s-cliente">Cliente (User-Agent)</label>
              <select className="select" id="s-cliente" name="cliente" defaultValue={cliente}>
                {[...new Set([cliente, ...clientes].filter(Boolean))].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="s-tokens">Tokens de entrada</label>
              <input className="input" id="s-tokens" name="tokens" type="number" min={0} max={10_000_000} step={1} defaultValue={valores?.tokens ?? 1000} />
            </div>
            <div className="field">
              <label htmlFor="s-contas">Cabeçalho X-MR-Accounts</label>
              <input className="input input--mono" id="s-contas" name="contas" maxLength={500} placeholder="principal,time-b" defaultValue={valores?.contas ?? ''} autoComplete="off" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="s-sessao">Cabeçalho X-MR-Session</label>
              <input className="input input--mono" id="s-sessao" name="sessao" maxLength={200} placeholder="repo-api#feat-42" defaultValue={valores?.sessao ?? ''} autoComplete="off" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="s-ip">IP do cliente</label>
              <input className="input input--mono" id="s-ip" name="ip" maxLength={64} placeholder="203.0.113.7" defaultValue={valores?.ip ?? ''} autoComplete="off" spellCheck={false} />
              <span className="field__hint">Só pesa se a chave tem lista de IPs; sem IP, ela recusa.</span>
            </div>
          </div>
          <div className="row row-wrap">
            <label className="check">
              <input type="checkbox" name="imagem" defaultChecked={valores?.imagem ?? false} />
              Tem imagem
            </label>
            <label className="check">
              <input type="checkbox" name="schema" defaultChecked={valores?.schema ?? false} />
              Pede JSON schema
            </label>
          </div>
          {exemplos.length ? (
            <div className="stack-2">
              <span className="t-label">Exemplos prontos</span>
              <div className="chip-list">
                {exemplos.map((e) => (
                  <Link key={e.rotulo} className="chip chip--btn" href={e.href} scroll={false}>
                    {e.rotulo}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <div className="card__foot card__foot--actions">
        <button className="btn btn--primary" type="submit" disabled={simulando}>
          <Icone nome="play" />
          {simulando ? 'Simulando…' : 'Simular rota'}
        </button>
      </div>
    </form>
  );
}
