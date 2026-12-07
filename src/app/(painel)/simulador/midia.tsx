'use client';
// Abas "Busca", "Imagem" e "Vídeo" do Simulador: o pedido vai pelo roteador de verdade, com a chave escolhida, e o resultado
// aparece ao lado (as fontes, a figura, o vídeo) com o que o registro anotou (conta, tempo). Mesmo molde da conversa de teste.
import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosDoSimulador } from '@/i18n/simulador';
import { urlDasRequisicoes } from '@/lib/url';
import type { AndamentoDoVideo, RespostaDaBusca, RespostaDaImagem, RespostaDoVideo } from '@/server/painel/teste-de-midia';
import { acaoAndamentoDoVideo, acaoBuscarDeTeste, acaoCriarVideoDeTeste, acaoGerarImagemDeTeste } from './acoes';

type Chaves = Array<{ id: string; nome: string }>;
/** O vídeo termina em um destes: depois deles não há mais o que consultar. */
const ESTADOS_FINAIS = new Set(['completed', 'failed', 'cancelled', 'expired', 'not_found']);
const CONSULTA_A_CADA_MS = 10_000;

/** O que o roteador anotou do pedido (a conta que serviu e o tempo), mais o atalho para Requisições. */
function Anotado({ ok, status, conta, latenciaMs, requisicaoId }: { ok: boolean; status: number; conta: string | null; latenciaMs: number; requisicaoId: string | null }) {
  const t = useTextos(textosDoSimulador).conversa.ultima;
  const { ms } = useFormato();
  return (
    <>
      <dl className="kv">
        <dt>{t.resultado}</dt>
        <dd>{ok ? t.respondeu(status) : t.recusado(status)}</dd>
        <dt>{t.conta}</dt>
        <dd className="t-mono">{conta ?? '—'}</dd>
        <dt>{t.tempo}</dt>
        <dd>{ms(latenciaMs)}</dd>
      </dl>
      {requisicaoId ? (
        <Link className="link t-sm" href={urlDasRequisicoes({ id: requisicaoId })}>
          {t.verEmRequisicoes}
        </Link>
      ) : null}
    </>
  );
}

/** A casca das três abas: o cartão do formulário à esquerda e o do resultado ao lado. */
function Casca({ titulo, texto, aviso, formulario, resultado }: { titulo: string; texto: string; aviso: string; formulario: ReactNode; resultado: ReactNode }) {
  return (
    <div className="play-grid">
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{titulo}</h2>
            <p>{texto}</p>
          </div>
        </div>
        <div className="card__body stack-4">
          <div className="msg msg--sys">
            <Icone nome="info" />
            <span>{aviso}</span>
          </div>
          {formulario}
        </div>
      </section>
      {resultado}
    </div>
  );
}

function CartaoDeResultado({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{titulo}</h2>
          <p>{texto}</p>
        </div>
      </div>
      <div className="card__body stack-4 midia-teste">{children}</div>
    </section>
  );
}

function SemChaves() {
  const t = useTextos(textosDoSimulador).semChavesDeMidia;
  return <Vazio icone="key" titulo={t.titulo} texto={t.texto} />;
}

export function BuscaDeTeste({ chaves, provedores, inicial }: { chaves: Chaves; provedores: Array<{ id: string; nome: string }>; inicial: { chave: string } }) {
  const t = useTextos(textosDoSimulador).busca;
  const { mostrar } = useResultado();
  const [chave, setChave] = useState(inicial.chave);
  const [provedor, setProvedor] = useState('');
  const [consulta, setConsulta] = useState('');
  const [resposta, setResposta] = useState<RespostaDaBusca | null>(null);
  const [enviando, chamar] = useEnvio();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!consulta.trim() || enviando) return;
    const r = await chamar(() => acaoBuscarDeTeste({ chave, provedor, consulta }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivel, mensagem: r.mensagem });
    setResposta(r.dados);
  }

  if (!chaves.length) return <SemChaves />;
  return (
    <Casca
      titulo={t.titulo}
      texto={t.texto}
      aviso={t.aviso}
      formulario={
        <form className="form stack-4" onSubmit={enviar}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="busca-chave">{t.chave}</label>
              <Seletor id="busca-chave" rotulo={t.chave} valor={chave} aoMudar={setChave} opcoes={chaves.map((k) => ({ valor: k.id, rotulo: k.nome }))} />
            </div>
            <div className="field">
              <label htmlFor="busca-provedor">{t.provedor}</label>
              <Seletor id="busca-provedor" rotulo={t.provedor} valor={provedor} aoMudar={setProvedor} opcoes={[{ valor: '', rotulo: t.automatico }, ...provedores.map((p) => ({ valor: p.id, rotulo: p.nome }))]} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="busca-consulta">{t.consulta}</label>
            <input className="input" id="busca-consulta" value={consulta} onChange={(e) => setConsulta(e.currentTarget.value)} maxLength={500} placeholder={t.consultaExemplo} />
          </div>
          <div className="row row-wrap">
            <button type="submit" className="btn btn--primary" disabled={enviando || !consulta.trim()}>
              <Icone nome="search" />
              {enviando ? t.buscando : t.buscar}
            </button>
          </div>
        </form>
      }
      resultado={
        <CartaoDeResultado titulo={t.resultados.titulo} texto={t.resultados.texto}>
          {!resposta ? (
            <Vazio icone="search" titulo={t.resultados.vazio.titulo} texto={t.resultados.vazio.texto} />
          ) : (
            <>
              <Anotado ok={resposta.ok} status={resposta.status} conta={resposta.conta} latenciaMs={resposta.latenciaMs} requisicaoId={resposta.requisicaoId} />
              {resposta.mensagem ? <p className="t-sm">{resposta.mensagem}</p> : null}
              {resposta.ok && !resposta.resultados.length ? <p className="t-sm t-muted">{t.resultados.nenhum}</p> : null}
              <ol className="stack-3 midia-teste__fontes">
                {resposta.resultados.map((r) => (
                  <li key={r.url} className="stack-1">
                    <a className="link" href={r.url} target="_blank" rel="noopener noreferrer">
                      {r.titulo}
                    </a>
                    <span className="t-sm t-muted t-mono midia-teste__url">{r.url}</span>
                    {r.trecho ? <p className="t-sm">{r.trecho}</p> : null}
                  </li>
                ))}
              </ol>
            </>
          )}
        </CartaoDeResultado>
      }
    />
  );
}

/** Chave, modelo e descrição: o formulário que a imagem e o vídeo dividem. */
function FormularioDeGeracao(props: {
  prefixo: string;
  textos: { chave: string; modelo: string; modeloExemplo: string; descricao: string; descricaoExemplo: string };
  chaves: Chaves;
  chave: string;
  aoMudarChave: (v: string) => void;
  modelo: string;
  aoMudarModelo: (v: string) => void;
  descricao: string;
  aoMudarDescricao: (v: string) => void;
  enviando: boolean;
  rotuloDoBotao: string;
  icone: 'image' | 'play';
  aoEnviar: (e: FormEvent) => void;
}) {
  const { prefixo, textos: t } = props;
  return (
    <form className="form stack-4" onSubmit={props.aoEnviar}>
      <div className="field">
        <label htmlFor={`${prefixo}-chave`}>{t.chave}</label>
        <Seletor id={`${prefixo}-chave`} rotulo={t.chave} valor={props.chave} aoMudar={props.aoMudarChave} opcoes={props.chaves.map((k) => ({ valor: k.id, rotulo: k.nome }))} />
      </div>
      <div className="field">
        <label htmlFor={`${prefixo}-modelo`}>{t.modelo}</label>
        <input className="input input--mono" id={`${prefixo}-modelo`} value={props.modelo} onChange={(e) => props.aoMudarModelo(e.currentTarget.value)} maxLength={200} placeholder={t.modeloExemplo} autoComplete="off" spellCheck={false} />
      </div>
      <div className="field">
        <label htmlFor={`${prefixo}-descricao`}>{t.descricao}</label>
        <textarea className="textarea" id={`${prefixo}-descricao`} rows={3} value={props.descricao} onChange={(e) => props.aoMudarDescricao(e.currentTarget.value)} maxLength={4000} placeholder={t.descricaoExemplo} />
      </div>
      <div className="row row-wrap">
        <button type="submit" className="btn btn--primary" disabled={props.enviando || !props.modelo.trim() || !props.descricao.trim()}>
          <Icone nome={props.icone} />
          {props.rotuloDoBotao}
        </button>
      </div>
    </form>
  );
}

export function ImagemDeTeste({ chaves, inicial }: { chaves: Chaves; inicial: { chave: string } }) {
  const t = useTextos(textosDoSimulador).imagem;
  const { mostrar } = useResultado();
  const [chave, setChave] = useState(inicial.chave);
  const [modelo, setModelo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [resposta, setResposta] = useState<RespostaDaImagem | null>(null);
  const [enviando, chamar] = useEnvio();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const r = await chamar(() => acaoGerarImagemDeTeste({ chave, modelo, descricao }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivel, mensagem: r.mensagem });
    setResposta(r.dados);
  }

  if (!chaves.length) return <SemChaves />;
  return (
    <Casca
      titulo={t.titulo}
      texto={t.texto}
      aviso={t.aviso}
      formulario={
        <FormularioDeGeracao
          prefixo="imagem"
          textos={t}
          chaves={chaves}
          chave={chave}
          aoMudarChave={setChave}
          modelo={modelo}
          aoMudarModelo={setModelo}
          descricao={descricao}
          aoMudarDescricao={setDescricao}
          enviando={enviando}
          rotuloDoBotao={enviando ? t.gerando : t.gerar}
          icone="image"
          aoEnviar={enviar}
        />
      }
      resultado={
        <CartaoDeResultado titulo={t.resultado.titulo} texto={t.resultado.texto}>
          {!resposta ? (
            <Vazio icone="image" titulo={t.resultado.vazio.titulo} texto={t.resultado.vazio.texto} />
          ) : (
            <>
              <Anotado ok={resposta.ok} status={resposta.status} conta={resposta.conta} latenciaMs={resposta.latenciaMs} requisicaoId={resposta.requisicaoId} />
              {resposta.mensagem ? <p className="t-sm">{resposta.mensagem}</p> : null}
              {resposta.imagem ? (
                // eslint-disable-next-line @next/next/no-img-element -- a figura vem do provedor (endereço ou base64), não do projeto
                <img src={resposta.imagem} alt={t.resultado.alt} />
              ) : resposta.ok ? (
                <p className="t-sm t-muted">{t.resultado.semImagem}</p>
              ) : null}
            </>
          )}
        </CartaoDeResultado>
      }
    />
  );
}

export function VideoDeTeste({ chaves, inicial }: { chaves: Chaves; inicial: { chave: string } }) {
  const t = useTextos(textosDoSimulador).video;
  const { dinheiro } = useFormato();
  const { mostrar } = useResultado();
  const [chave, setChave] = useState(inicial.chave);
  const [modelo, setModelo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [criado, setCriado] = useState<RespostaDoVideo | null>(null);
  const [andamento, setAndamento] = useState<AndamentoDoVideo | null>(null);
  const [semResposta, setSemResposta] = useState(false);
  const [enviando, chamar] = useEnvio();
  const id = criado?.id ?? null;
  const terminou = andamento !== null && ESTADOS_FINAIS.has(andamento.status);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const r = await chamar(() => acaoCriarVideoDeTeste({ chave, modelo, descricao }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoiPossivel, mensagem: r.mensagem });
    setAndamento(null);
    setSemResposta(false);
    setCriado(r.dados);
  }

  // Consulta o job sozinha, a cada 10 s, até um estado final. Sair da aba (ou criar outro vídeo) cancela o laço.
  useEffect(() => {
    if (!id || terminou) return;
    let ativo = true;
    let relogio: ReturnType<typeof setTimeout>;
    const consultar = async () => {
      const r = await tentar(() => acaoAndamentoDoVideo({ id }));
      if (!ativo) return;
      if (r.ok) {
        setSemResposta(!r.dados.ok);
        setAndamento(r.dados);
        if (ESTADOS_FINAIS.has(r.dados.status)) return;
      } else {
        setSemResposta(true);
      }
      relogio = setTimeout(() => void consultar(), CONSULTA_A_CADA_MS);
    };
    relogio = setTimeout(() => void consultar(), 2_000);
    return () => {
      ativo = false;
      clearTimeout(relogio);
    };
  }, [id, terminou]);

  if (!chaves.length) return <SemChaves />;
  const estado = andamento?.status ?? criado?.andamento ?? null;
  return (
    <Casca
      titulo={t.titulo}
      texto={t.texto}
      aviso={t.aviso}
      formulario={
        <FormularioDeGeracao
          prefixo="video"
          textos={t}
          chaves={chaves}
          chave={chave}
          aoMudarChave={setChave}
          modelo={modelo}
          aoMudarModelo={setModelo}
          descricao={descricao}
          aoMudarDescricao={setDescricao}
          enviando={enviando}
          rotuloDoBotao={enviando ? t.gerando : t.gerar}
          icone="play"
          aoEnviar={enviar}
        />
      }
      resultado={
        <CartaoDeResultado titulo={t.resultado.titulo} texto={t.resultado.texto}>
          {!criado ? (
            <Vazio icone="play" titulo={t.resultado.vazio.titulo} texto={t.resultado.vazio.texto} />
          ) : (
            <>
              <Anotado ok={criado.ok} status={criado.status} conta={criado.conta} latenciaMs={criado.latenciaMs} requisicaoId={criado.requisicaoId} />
              {criado.mensagem ? <p className="t-sm">{criado.mensagem}</p> : null}
              {id ? (
                <>
                  <dl className="kv">
                    <dt>{t.resultado.id}</dt>
                    <dd className="t-mono midia-teste__url">{id}</dd>
                    <dt>{t.resultado.andamento}</dt>
                    <dd>{estado ? (t.resultado.estado[estado] ?? estado) : '—'}</dd>
                    {andamento?.custoUsd != null ? (
                      <>
                        <dt>{t.resultado.custo}</dt>
                        <dd>{dinheiro(andamento.custoUsd)}</dd>
                      </>
                    ) : null}
                  </dl>
                  {andamento?.mensagem ? <p className="t-sm">{andamento.mensagem}</p> : null}
                  {!terminou ? <p className="t-sm t-muted">{semResposta ? t.resultado.semResposta : t.resultado.consultando}</p> : null}
                  {andamento?.pronto ? (
                    <>
                      <video controls preload="metadata" src={`/api/painel/video/${id}?index=0`} />
                      <a className="link t-sm" href={`/api/painel/video/${id}?index=0`} download>
                        {t.resultado.baixar}
                      </a>
                    </>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </CartaoDeResultado>
      }
    />
  );
}
