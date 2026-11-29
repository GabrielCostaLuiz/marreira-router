'use client';
// Aba "Conversa de teste" do Simulador (o playground do protótipo): a mensagem vai pelo roteador de verdade, com a
// chave escolhida, e a resposta volta com o que o registro anotou (conta, modelo, tokens reais, custo e rastro).
import Link from 'next/link';
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { Rastro } from '@/components/rastro';
import { useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import type { FontesDeModelo } from '@/components/seletor-lista';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosDoSimulador } from '@/i18n/simulador';
import { urlDasRequisicoes } from '@/lib/url';
import type { RespostaDaConversa } from '@/server/painel/conversa';
import { acaoConversar } from './acoes';

type Mensagem = { papel: 'user' | 'assistant'; texto: string; erro?: boolean };

type Props = { chaves: Array<{ id: string; nome: string }>; sugestoes: FontesDeModelo; inicial: { chave: string; modelo: string } };

export function ConversaDeTeste({ chaves, sugestoes, inicial }: Props) {
  const t = useTextos(textosDoSimulador).conversa;
  const { dinheiro, ms, num } = useFormato();
  const { mostrar } = useResultado();
  const [chave, setChave] = useState(inicial.chave);
  const [modelo, setModelo] = useState(inicial.modelo);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [ultima, setUltima] = useState<RespostaDaConversa | null>(null);
  const [enviando, chamar] = useEnvio();
  const [texto, setTexto] = useState('');
  const registro = useRef<HTMLDivElement>(null);

  function rolarParaOFim() {
    requestAnimationFrame(() => registro.current?.scrollTo({ top: registro.current.scrollHeight }));
  }

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    const conteudo = texto.trim();
    if (!conteudo || enviando) return;
    if (!modelo.trim()) return mostrar({ ok: false, titulo: t.faltaOModelo.titulo, mensagem: t.faltaOModelo.mensagem });
    // Só o que deu certo segue como histórico: a resposta de erro não é fala do modelo.
    const historico = [...mensagens.filter((m) => !m.erro), { papel: 'user' as const, texto: conteudo }];
    setMensagens((atual) => [...atual, { papel: 'user', texto: conteudo }]);
    setTexto('');
    rolarParaOFim();
    const r = await chamar(() => acaoConversar({ chave, modelo, mensagens: historico.map(({ papel, texto: fala }) => ({ papel, texto: fala })) }));
    if (!r.ok) {
      setMensagens((atual) => atual.slice(0, -1));
      setTexto(conteudo);
      return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivelEnviar, mensagem: r.mensagem });
    }
    setUltima(r.dados);
    setMensagens((atual) => [...atual, { papel: 'assistant', texto: r.dados.texto || t.respostaVazia, erro: !r.dados.ok }]);
    rolarParaOFim();
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void enviar();
    }
  }

  if (!chaves.length) {
    return <Vazio icone="key" titulo={t.semChaves.titulo} texto={t.semChaves.texto} />;
  }

  return (
    <div className="play-grid">
      <section className="card play">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.titulo}</h2>
            <p>{t.texto}</p>
          </div>
          <div className="row row-wrap play__alvo">
            <Seletor tamanho="sm" rotulo={t.chave} valor={chave} aoMudar={setChave} opcoes={chaves.map((k) => ({ valor: k.id, rotulo: k.nome }))} />
            <SeletorDeModelo tamanho="sm" classe="play__modelo" rotulo={t.modelo} valor={modelo} aoMudar={setModelo} vazio={t.modeloVazio} fontes={sugestoes} />
          </div>
        </div>
        <div className="card__body play__log" ref={registro} aria-live="polite">
          <div className="msg msg--sys">
            <Icone nome="info" />
            <span>{t.aviso}</span>
          </div>
          {mensagens.map((m, i) => (
            <div key={i} className={`msg ${m.papel === 'user' ? 'msg--user' : 'msg--ai'}${m.erro ? ' msg--err' : ''}`}>
              {m.texto}
            </div>
          ))}
          {enviando ? <div className="msg msg--ai t-muted">{t.pensando}</div> : null}
        </div>
        <form className="play__input" onSubmit={enviar}>
          <label className="sr-only" htmlFor="conversa-texto">
            {t.mensagem}
          </label>
          <textarea
            className="textarea"
            id="conversa-texto"
            rows={2}
            value={texto}
            onChange={(e) => setTexto(e.currentTarget.value)}
            onKeyDown={aoTeclar}
            placeholder={t.escreva}
          />
          <div className="row row-wrap">
            {mensagens.length ? (
              <button
                type="button"
                className="btn"
                disabled={enviando}
                onClick={() => {
                  setMensagens([]);
                  setUltima(null);
                }}
              >
                {t.novaConversa}
              </button>
            ) : null}
            <button type="submit" className="btn btn--primary" disabled={enviando || !texto.trim()}>
              <Icone nome="send" />
              {enviando ? t.enviando : t.enviar}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.ultima.titulo}</h2>
            <p>{t.ultima.texto}</p>
          </div>
        </div>
        <div className="card__body">
          {!ultima ? (
            <Vazio icone="message" titulo={t.ultima.vazio.titulo} texto={t.ultima.vazio.texto} />
          ) : (
            <>
              <dl className="kv">
                <dt>{t.ultima.resultado}</dt>
                <dd>{ultima.ok ? t.ultima.respondeu(ultima.status) : t.ultima.recusado(ultima.status)}</dd>
                <dt>{t.ultima.conta}</dt>
                <dd className="t-mono">{ultima.conta ?? '—'}</dd>
                <dt>{t.ultima.modelo}</dt>
                <dd className="t-mono">{ultima.modeloServido ?? '—'}</dd>
                <dt>{t.ultima.tokens}</dt>
                <dd>{ultima.entrada === null ? '—' : `${t.ultima.entrada(num(ultima.entrada))} · ${t.ultima.saida(num(ultima.saida ?? 0))}`}</dd>
                <dt>{t.ultima.custo}</dt>
                <dd>{ultima.custoUsd === null ? '—' : ultima.custoUsd > 0 ? dinheiro(ultima.custoUsd) : t.ultima.semCusto(dinheiro(ultima.equivalenteUsd ?? 0))}</dd>
                <dt>{t.ultima.tempo}</dt>
                <dd>{ms(ultima.latenciaMs)}</dd>
              </dl>
              {ultima.requisicaoId ? (
                <Link className="link t-sm" href={urlDasRequisicoes({ id: ultima.requisicaoId })}>
                  {t.ultima.verEmRequisicoes}
                </Link>
              ) : null}
              <Rastro passos={ultima.rastro} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
