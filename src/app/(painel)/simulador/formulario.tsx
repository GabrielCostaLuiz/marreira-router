'use client';
// Formulário do Simulador: monta a requisição de teste e leva para a URL (`urlDoSimulador`); quem simula é o servidor,
// ao renderizar a página. Consulta, não escrita: o resultado fica na tela, sem modal. Os obrigatórios são cobrados
// antes de sair (`conferir`).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Icone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { opcoesSimples, type FontesDeModelo } from '@/components/seletor-lista';
import { useTextos } from '@/i18n/cliente';
import { rico } from '@/i18n/rico';
import { textosDoSimulador } from '@/i18n/simulador';
import { urlDoSimulador, type SimulacaoNaUrl } from '@/lib/url';

type Props = {
  chaves: Array<{ id: string; name: string; status: string }>;
  sugestoes: FontesDeModelo;
  clientes: string[];
  exemplos: Array<{ rotulo: string; href: string }>;
  valores: Required<SimulacaoNaUrl> | null;
};

export function FormularioDoSimulador({ chaves, sugestoes, clientes, exemplos, valores }: Props) {
  const t = useTextos(textosDoSimulador).formulario;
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
      audio: d.get('audio') === 'on',
      video: d.get('video') === 'on',
      pdf: d.get('pdf') === 'on',
      schema: d.get('schema') === 'on',
    });
    iniciar(() => roteador.push(url, { scroll: false }));
  };

  return (
    <form className="card" noValidate onSubmit={enviar}>
      <div className="card__head">
        <div className="card__title">
          <h2>{t.titulo}</h2>
          <p>{t.texto}</p>
        </div>
      </div>
      <div className="card__body">
        <div className="form">
          <div className="field">
            <label htmlFor="s-chave">
              {t.chave} <span className="field__req">*</span>
            </label>
            <Seletor id="s-chave" name="chave" obrigatorio vazio={t.chaveVazio} valorInicial={valores?.chave ?? ''} opcoes={chaves.map((k) => ({ valor: k.id, rotulo: k.status !== 'active' ? t.chaveRevogada(k.name) : k.name }))} />
          </div>
          <div className="field">
            <label htmlFor="s-modelo">
              {t.modelo} <span className="field__req">*</span>
            </label>
            <SeletorDeModelo id="s-modelo" name="modelo" obrigatorio tamanhoMaximo={300} valorInicial={valores?.modelo ?? ''} fontes={sugestoes} />
            <span className="field__hint">{rico(t.modeloDica)}</span>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="s-cliente">{t.cliente}</label>
              <Seletor id="s-cliente" name="cliente" valorInicial={cliente} opcoes={opcoesSimples([...new Set([cliente, ...clientes].filter(Boolean))])} />
            </div>
            <div className="field">
              <label htmlFor="s-tokens">{t.tokens}</label>
              <input className="input" id="s-tokens" name="tokens" type="number" min={0} max={10_000_000} step={1} defaultValue={valores?.tokens ?? 1000} />
            </div>
            <div className="field">
              <label htmlFor="s-contas">{t.contas}</label>
              <input className="input input--mono" id="s-contas" name="contas" maxLength={500} placeholder={t.contasExemplo} defaultValue={valores?.contas ?? ''} autoComplete="off" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="s-sessao">{t.sessao}</label>
              <input className="input input--mono" id="s-sessao" name="sessao" maxLength={200} placeholder={t.sessaoExemplo} defaultValue={valores?.sessao ?? ''} autoComplete="off" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="s-ip">{t.ip}</label>
              <input className="input input--mono" id="s-ip" name="ip" maxLength={64} placeholder="203.0.113.7" defaultValue={valores?.ip ?? ''} autoComplete="off" spellCheck={false} />
              <span className="field__hint">{t.ipDica}</span>
            </div>
          </div>
          <div className="row row-wrap">
            <label className="check">
              <input type="checkbox" name="imagem" defaultChecked={valores?.imagem ?? false} />
              {t.imagem}
            </label>
            <label className="check">
              <input type="checkbox" name="audio" defaultChecked={valores?.audio ?? false} />
              {t.audio}
            </label>
            <label className="check">
              <input type="checkbox" name="video" defaultChecked={valores?.video ?? false} />
              {t.video}
            </label>
            <label className="check">
              <input type="checkbox" name="pdf" defaultChecked={valores?.pdf ?? false} />
              {t.pdf}
            </label>
            <label className="check">
              <input type="checkbox" name="schema" defaultChecked={valores?.schema ?? false} />
              {t.schema}
            </label>
          </div>
          {exemplos.length ? (
            <div className="stack-2">
              <span className="t-label">{t.exemplos}</span>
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
          {simulando ? t.simulando : t.simular}
        </button>
      </div>
    </form>
  );
}
