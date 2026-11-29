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
import { dinheiro, ms, num } from '@/lib/formato';
import { urlDasRequisicoes } from '@/lib/url';
import type { RespostaDaConversa } from '@/server/painel/conversa';
import { acaoConversar } from './acoes';

type Mensagem = { papel: 'user' | 'assistant'; texto: string; erro?: boolean };

type Props = { chaves: Array<{ id: string; nome: string }>; sugestoes: string[]; inicial: { chave: string; modelo: string } };

export function ConversaDeTeste({ chaves, sugestoes, inicial }: Props) {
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
    if (!modelo.trim()) return mostrar({ ok: false, titulo: 'Falta o modelo', mensagem: 'Informe o modelo (ou combo) que a conversa vai pedir.' });
    // Só o que deu certo segue como histórico: a resposta de erro não é fala do modelo.
    const historico = [...mensagens.filter((m) => !m.erro), { papel: 'user' as const, texto: conteudo }];
    setMensagens((atual) => [...atual, { papel: 'user', texto: conteudo }]);
    setTexto('');
    rolarParaOFim();
    const r = await chamar(() => acaoConversar({ chave, modelo, mensagens: historico.map(({ papel, texto: t }) => ({ papel, texto: t })) }));
    if (!r.ok) {
      setMensagens((atual) => atual.slice(0, -1));
      setTexto(conteudo);
      return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível enviar', mensagem: r.mensagem });
    }
    setUltima(r.dados);
    setMensagens((atual) => [...atual, { papel: 'assistant', texto: r.dados.texto || '(resposta vazia)', erro: !r.dados.ok }]);
    rolarParaOFim();
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void enviar();
    }
  }

  if (!chaves.length) {
    return <Vazio icone="key" titulo="Nenhuma chave ativa" texto="A conversa passa pelo roteador com uma chave: crie uma em Chaves de API." />;
  }

  return (
    <div className="play-grid">
      <section className="card play">
        <div className="card__head">
          <div className="card__title">
            <h2>Conversa de teste</h2>
            <p>Passa pelo roteador de verdade, com a chave escolhida.</p>
          </div>
          <div className="row row-wrap play__alvo">
            <select className="select select--sm" aria-label="Chave" value={chave} onChange={(e) => setChave(e.currentTarget.value)}>
              {chaves.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nome}
                </option>
              ))}
            </select>
            <input
              className="input input--sm input--mono"
              aria-label="Modelo"
              list="conversa-modelos"
              value={modelo}
              onChange={(e) => setModelo(e.currentTarget.value)}
              placeholder="modelo ou combo"
              spellCheck={false}
              autoComplete="off"
            />
            <datalist id="conversa-modelos">
              {sugestoes.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
        </div>
        <div className="card__body play__log" ref={registro} aria-live="polite">
          <div className="msg msg--sys">
            <Icone nome="info" />
            <span>Vai ao provedor de verdade: gasta do orçamento da chave e aparece em Requisições como &ldquo;conversa de teste&rdquo;.</span>
          </div>
          {mensagens.map((m, i) => (
            <div key={i} className={`msg ${m.papel === 'user' ? 'msg--user' : 'msg--ai'}${m.erro ? ' msg--err' : ''}`}>
              {m.texto}
            </div>
          ))}
          {enviando ? <div className="msg msg--ai t-muted">Pensando…</div> : null}
        </div>
        <form className="play__input" onSubmit={enviar}>
          <label className="sr-only" htmlFor="conversa-texto">
            Mensagem
          </label>
          <textarea
            className="textarea"
            id="conversa-texto"
            rows={2}
            value={texto}
            onChange={(e) => setTexto(e.currentTarget.value)}
            onKeyDown={aoTeclar}
            placeholder="Escreva uma mensagem… (Enter envia, Shift+Enter quebra linha)"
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
                Nova conversa
              </button>
            ) : null}
            <button type="submit" className="btn btn--primary" disabled={enviando || !texto.trim()}>
              <Icone nome="send" />
              {enviando ? 'Enviando…' : 'Enviar'}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Última resposta</h2>
            <p>O que o roteador anotou desta requisição.</p>
          </div>
        </div>
        <div className="card__body">
          {!ultima ? (
            <Vazio icone="message" titulo="Nenhuma mensagem ainda" texto="Envie uma mensagem para ver a rota, os tokens e o custo." />
          ) : (
            <>
              <dl className="kv">
                <dt>Resultado</dt>
                <dd>{ultima.ok ? `respondeu (${ultima.status})` : `recusado (${ultima.status})`}</dd>
                <dt>Conta</dt>
                <dd className="t-mono">{ultima.conta ?? '—'}</dd>
                <dt>Modelo</dt>
                <dd className="t-mono">{ultima.modeloServido ?? '—'}</dd>
                <dt>Tokens</dt>
                <dd>{ultima.entrada === null ? '—' : `${num(ultima.entrada)} entrada · ${num(ultima.saida ?? 0)} saída`}</dd>
                <dt>Custo</dt>
                <dd>{ultima.custoUsd === null ? '—' : ultima.custoUsd > 0 ? dinheiro(ultima.custoUsd) : `sem custo por uso (por API seria ${dinheiro(ultima.equivalenteUsd ?? 0)})`}</dd>
                <dt>Tempo</dt>
                <dd>{ms(ultima.latenciaMs)}</dd>
              </dl>
              {ultima.requisicaoId ? (
                <Link className="link t-sm" href={urlDasRequisicoes({ id: ultima.requisicaoId })}>
                  Ver em Requisições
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
