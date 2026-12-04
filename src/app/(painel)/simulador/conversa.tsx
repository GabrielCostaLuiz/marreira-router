'use client';
// Aba "Conversa de teste" do Simulador (o playground do protótipo): a mensagem vai pelo roteador de verdade, com a
// chave escolhida, e a resposta volta com o que o registro anotou (conta, modelo, tokens reais, custo e rastro).
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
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

const LIMITE_DA_CONVERSA = 8 * 1024 * 1024;
const LIMITE_DE_ANEXOS = 20;
const TIPOS_DE_IMAGEM = new Set(['image/png', 'image/jpeg', 'image/webp']);
const TIPOS_DE_AUDIO = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav']);

type Anexo = { arquivo: File; previsualizacao: string; tipo: 'imagem' | 'audio' };
type Mensagem = { papel: 'user' | 'assistant'; texto: string; anexos: Anexo[]; erro?: boolean };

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
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const registro = useRef<HTMLDivElement>(null);
  const previsualizacoes = useRef(new Set<string>());

  useEffect(() => () => {
    for (const url of previsualizacoes.current) URL.revokeObjectURL(url);
    previsualizacoes.current.clear();
  }, []);

  function descartarPrevisualizacao(anexo: Anexo) {
    URL.revokeObjectURL(anexo.previsualizacao);
    previsualizacoes.current.delete(anexo.previsualizacao);
  }

  function tamanhoDosAnexosAtuais() {
    return [...mensagens.flatMap((mensagem) => mensagem.anexos), ...anexos].reduce((soma, anexo) => soma + anexo.arquivo.size, 0);
  }

  function selecionarArquivos(evento: ChangeEvent<HTMLInputElement>, tipo: Anexo['tipo']) {
    const arquivos = Array.from(evento.currentTarget.files ?? []);
    evento.currentTarget.value = '';
    if (!arquivos.length) return;
    if (arquivos.some((arquivo) => !arquivo.size)) {
      mostrar({ ok: false, titulo: t.anexoVazio.titulo, mensagem: t.anexoVazio.mensagem });
      return;
    }
    const tiposAceitos = tipo === 'imagem' ? TIPOS_DE_IMAGEM : TIPOS_DE_AUDIO;
    if (arquivos.some((arquivo) => !tiposAceitos.has(arquivo.type))) {
      mostrar({ ok: false, titulo: t.tipoDeAnexoInvalido.titulo, mensagem: t.tipoDeAnexoInvalido.mensagem });
      return;
    }
    const quantidade = mensagens.reduce((soma, mensagem) => soma + mensagem.anexos.length, anexos.length);
    if (quantidade + arquivos.length > LIMITE_DE_ANEXOS) {
      mostrar({ ok: false, titulo: t.anexosDemais.titulo, mensagem: t.anexosDemais.mensagem });
      return;
    }
    const total = tamanhoDosAnexosAtuais() + arquivos.reduce((soma, arquivo) => soma + arquivo.size, 0);
    if (total > LIMITE_DA_CONVERSA) {
      mostrar({ ok: false, titulo: t.anexosGrandes.titulo, mensagem: t.anexosGrandes.mensagem });
      return;
    }
    const novos = arquivos.map((arquivo) => {
      const previsualizacao = URL.createObjectURL(arquivo);
      previsualizacoes.current.add(previsualizacao);
      return { arquivo, previsualizacao, tipo };
    });
    setAnexos((atuais) => [...atuais, ...novos]);
  }

  function rolarParaOFim() {
    requestAnimationFrame(() => registro.current?.scrollTo({ top: registro.current.scrollHeight }));
  }

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    const conteudo = texto.trim();
    if ((!conteudo && !anexos.length) || enviando) return;
    if (!modelo.trim()) return mostrar({ ok: false, titulo: t.faltaOModelo.titulo, mensagem: t.faltaOModelo.mensagem });
    const anexosEnviados = anexos;
    // Só o que deu certo segue como histórico: a resposta de erro não é fala do modelo.
    const historico = [...mensagens.filter((m) => !m.erro), { papel: 'user' as const, texto: conteudo, anexos: anexosEnviados }];
    setMensagens((atual) => [...atual, { papel: 'user', texto: conteudo, anexos: anexosEnviados }]);
    setTexto('');
    setAnexos([]);
    rolarParaOFim();
    const formulario = new FormData();
    const arquivos: File[] = [];
    const mensagensDoPedido = historico.map((mensagem) => ({
      papel: mensagem.papel,
      texto: mensagem.texto,
      anexos: mensagem.anexos.map((anexo) => {
        const indice = arquivos.push(anexo.arquivo) - 1;
        return { indice, tipo: anexo.tipo };
      }),
    }));
    formulario.append('conversa', JSON.stringify({ chave, modelo, mensagens: mensagensDoPedido }));
    for (const arquivo of arquivos) formulario.append('arquivos', arquivo, arquivo.name);
    const r = await chamar(async () => {
      const resposta = await fetch('/api/painel/conversa', { method: 'POST', headers: { 'x-mr-painel': '1' }, body: formulario });
      return (await resposta.json()) as
        | { ok: true; dados: RespostaDaConversa }
        | { ok: false; titulo?: string; mensagem: string };
    });
    if (!r.ok) {
      setMensagens((atual) => atual.slice(0, -1));
      setTexto(conteudo);
      setAnexos(anexosEnviados);
      return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivelEnviar, mensagem: r.mensagem });
    }
    setUltima(r.dados);
    setMensagens((atual) => [...atual, { papel: 'assistant', texto: r.dados.texto || t.respostaVazia, anexos: [], erro: !r.dados.ok }]);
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
              {m.anexos.length ? (
                <div className="play__media">
                  {m.anexos.map((anexo, indice) => (
                    <div className="play__media-item" key={`${anexo.arquivo.name}-${indice}`}>
                      {anexo.tipo === 'imagem' ? (
                        <Image src={anexo.previsualizacao} alt={anexo.arquivo.name} width={320} height={220} unoptimized />
                      ) : (
                        <audio controls preload="metadata" src={anexo.previsualizacao} aria-label={anexo.arquivo.name} />
                      )}
                      <span className="t-sm t-muted">{anexo.arquivo.name}</span>
                    </div>
                  ))}
                </div>
              ) : null}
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
          <div className="play__composer">
            {anexos.length ? (
              <div className="play__attachments">
                {anexos.map((anexo, indice) => (
                  <div className="play__attachment" key={`${anexo.arquivo.name}-${indice}`}>
                    {anexo.tipo === 'imagem' ? (
                      <Image src={anexo.previsualizacao} alt="" width={80} height={56} unoptimized />
                    ) : (
                      <Icone nome="upload" />
                    )}
                    <span className="t-sm">{anexo.arquivo.name}</span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon btn--sm"
                      aria-label={t.removerAnexo(anexo.arquivo.name)}
                      disabled={enviando}
                      onClick={() => {
                        descartarPrevisualizacao(anexo);
                        setAnexos((atuais) => atuais.filter((_, i) => i !== indice));
                      }}
                    >
                      <Icone nome="x" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="row row-wrap">
              <label className="btn btn--sm">
                <Icone nome="image" />
                {t.adicionarImagem}
                <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple disabled={enviando} onChange={(e) => selecionarArquivos(e, 'imagem')} />
              </label>
              <label className="btn btn--sm">
                <Icone nome="upload" />
                {t.adicionarAudio}
                <input className="sr-only" type="file" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,.mp3,.wav" multiple disabled={enviando} onChange={(e) => selecionarArquivos(e, 'audio')} />
              </label>
              {mensagens.length ? (
                <button
                  type="button"
                  className="btn"
                  disabled={enviando}
                  onClick={() => {
                    for (const anexo of [...mensagens.flatMap((mensagem) => mensagem.anexos), ...anexos]) descartarPrevisualizacao(anexo);
                    setMensagens([]);
                    setTexto('');
                    setAnexos([]);
                    setUltima(null);
                  }}
                >
                  {t.novaConversa}
                </button>
              ) : null}
              <button type="submit" className="btn btn--primary" disabled={enviando || (!texto.trim() && !anexos.length)}>
                <Icone nome="send" />
                {enviando ? t.enviando : t.enviar}
              </button>
            </div>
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
