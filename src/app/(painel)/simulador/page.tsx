import Link from 'next/link';
import { BlocoDeCodigo } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Selo, Vazio } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { Rastro } from '@/components/rastro';
import { seloDoProvedor } from '@/lib/selos';
import { argumentoDeShell } from '@/lib/shell';
import { linkPublico, urlDaAbaDeMidia, urlDaConversaDeTeste, urlDoSimulador } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { provedoresDeBusca } from '@/server/painel/teste-de-midia';
import { CLIENTES_DE_EXEMPLO, dadosDoSimulador, simulacaoDaUrl, simularRota, type ResultadoDaSimulacao, type Simulacao } from '@/server/painel/simulador';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDoSimulador } from '@/i18n/simulador';
import { formatoDoPedido, rotulosDoPedido, textosDe } from '@/i18n/servidor';
import { ConversaDeTeste } from './conversa';
import { esqueletosDoSimulador } from './esqueletos';
import { FormularioDoSimulador } from './formulario';
import { BuscaDeTeste, ImagemDeTeste, VideoDeTeste } from './midia';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('simulator');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * A chamada equivalente por `curl`, com o dry-run ligado (mesma resposta, em JSON, sem chamar provedor). Cliente,
 * contas, sessão e modelo vêm da URL da simulação: vão por `argumentoDeShell`, senão um link montado por outra pessoa
 * poria `$(…)` no comando que quem abriu copia e cola no terminal.
 */
function curlDa(s: Simulacao): string {
  const linhas = [`curl ${linkPublico('/v1/chat/completions')} \\`, '  -H "Authorization: Bearer $MR_KEY" \\'];
  if (s.cliente) linhas.push(`  -H ${argumentoDeShell(`User-Agent: ${s.cliente}`)} \\`);
  if (s.contas) linhas.push(`  -H ${argumentoDeShell(`X-MR-Accounts: ${s.contas}`)} \\`);
  if (s.sessao) linhas.push(`  -H ${argumentoDeShell(`X-MR-Session: ${s.sessao}`)} \\`);
  linhas.push('  -H "X-MR-Dry-Run: 1" \\');
  linhas.push(`  -d ${argumentoDeShell(JSON.stringify({ model: s.modelo, messages: [{ role: 'user', content: '…' }] }))}`);
  return linhas.join('\n');
}

async function Resultado({ r, s, podeConversar }: { r: ResultadoDaSimulacao; s: Simulacao; podeConversar: boolean }) {
  const [textos, { dinheiro, ms, num }, { ESTRATEGIA, motivoLegivel }] = await Promise.all([textosDe(textosDoSimulador), formatoDoPedido(), rotulosDoPedido()]);
  const t = textos.resultado;
  const { plano, escolhida } = r;
  const bloqueio = plano.bloqueio;
  return (
    <div className="stack-6">
      {bloqueio || !escolhida ? (
        <div className="sim-head sim-head--stop">
          <Icone nome="x-circle" />
          <div>
            <span className="t-label">
              {t.semRota} · {t.resposta(bloqueio?.http ?? 503)}
            </span>
            <strong>{bloqueio ? motivoLegivel(bloqueio.codigo) : t.nenhumaConta}</strong>
            <p>{bloqueio?.mensagem ?? t.nenhumEstagio}</p>
          </div>
        </div>
      ) : (
        <div className="sim-head">
          <Selo selo={seloDoProvedor({ id: escolhida.provedorId, nome: escolhida.provedorNome })} tamanho="lg" />
          <div className="grow">
            <span className="t-label">
              {t.rotaEscolhida} · {t.estagioDaRota(escolhida.estagio + 1)}
            </span>
            <strong className="t-mono">
              <span className="parte-inteira">{escolhida.ref}</span> · <span className="parte-inteira">{escolhida.modelo}</span>
            </strong>
            <p>{[escolhida.rotulo, escolhida.plano, escolhida.p95Ms ? t.p95(ms(escolhida.p95Ms)) : null, escolhida.sticky ? t.afinidade : null].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="sim-cost">
            <span className="t-label">{t.custoDaEntrada}</span>
            <strong>{escolhida.custoDaEntradaUsd === null ? '—' : dinheiro(escolhida.custoDaEntradaUsd)}</strong>
            <span className="t-xs t-faint">
              {escolhida.custoDaEntradaUsd === null
                ? t.semPreco
                : escolhida.custoZero
                  ? t.semCusto(dinheiro(escolhida.equivalenteDaEntradaUsd ?? 0))
                  : t.tokensDeEntrada(num(s.tokens))}
            </span>
          </div>
        </div>
      )}

      <section className="stack-3">
        <h3 className="t-label">{t.passoAPasso}</h3>
        <Rastro passos={plano.passos} />
      </section>

      {plano.estagios.length ? (
        <section className="stack-3">
          <h3 className="t-label">{t.candidatas}</h3>
          <div>
            {plano.estagios.map((e, i) => (
              <details key={i} className="stage-detail" open={i === (escolhida?.estagio ?? 0)}>
                <summary>
                  <span className="t-label">{t.estagio(i + 1)}</span>
                  <span className="t-mono">{e.modelo}</span>
                  <span className="t-faint t-sm">
                    {e.rotulo} · {ESTRATEGIA[e.estrategia]?.rotulo ?? e.estrategia}
                  </span>
                  <Icone nome="chevron-down" />
                </summary>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t.colunas.conta}</th>
                        <th>{t.colunas.situacao}</th>
                        <th>{t.colunas.motivo}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {e.candidatas.map((c, j) => (
                        <tr key={c.contaId}>
                          <td className="t-mono">{c.ref}</td>
                          <td>{escolhida && escolhida.estagio === i && escolhida.contaId === c.contaId ? <span className="badge badge--solid-lamp">{t.escolhida}</span> : <span className="badge">{t.candidata(j + 1)}</span>}</td>
                          <td className="t-sm t-muted">{c.motivo}</td>
                        </tr>
                      ))}
                      {e.excluidas.map((x) => (
                        <tr key={x.ref}>
                          <td className="t-mono t-faint">{x.ref}</td>
                          <td>
                            <span className="badge badge--stop">{t.fora}</span>
                          </td>
                          <td className="t-sm t-muted">{x.motivo}</td>
                        </tr>
                      ))}
                      {!e.candidatas.length && !e.excluidas.length ? (
                        <tr>
                          <td colSpan={3} className="t-faint">
                            {t.semContas}
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      <section className="stack-3">
        <h3 className="t-label">{t.chamada.titulo}</h3>
        <BlocoDeCodigo titulo={t.chamada.terminal} codigo={curlDa(s)} terminal />
        <p className="t-xs t-faint">{t.chamada.nota}</p>
        {podeConversar && !bloqueio ? (
          <Link className="link t-sm" href={urlDaConversaDeTeste({ chave: s.chave, modelo: s.modelo })}>
            {t.chamada.conversar}
          </Link>
        ) : null}
      </section>
    </div>
  );
}

/** As abas que vão ao provedor de verdade (a conversa e os testes de mídia): só para quem opera contas. */
const ABAS_DE_TESTE = ['conversa', 'busca', 'imagem', 'video'] as const;

export default async function Simulador({ searchParams }: Props) {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDoSimulador)]);
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const params = await searchParams;
  const dados = await dadosDoSimulador();
  // A conversa vai ao provedor e gasta do orçamento da chave: só para quem opera contas.
  const podeConversar = pode(usuario.papel, 'contas.operar');
  const aba = podeConversar ? (ABAS_DE_TESTE.find((a) => a === params.aba) ?? 'rota') : 'rota';
  const daUrl = simulacaoDaUrl(params);
  const s = daUrl ?? dados.padrao;
  const resultado = aba === 'rota' && s ? await simularRota(s, agora) : null;
  const ativas = dados.chaves.filter((k) => k.status === 'active').map((k) => ({ id: k.id, nome: k.name }));
  const umParam = (k: string) => (typeof params[k] === 'string' ? (params[k] as string) : '');
  const chaveDaConversa = ativas.find((k) => k.id === umParam('chave'))?.id ?? ativas[0]?.id ?? '';
  const provedoresDaBusca = aba === 'busca' ? await provedoresDeBusca() : [];

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...(aba === 'conversa' ? cabecalhos.conversaDeTeste : aba === 'busca' ? cabecalhos.buscaDeTeste : aba === 'imagem' ? cabecalhos.imagemDeTeste : aba === 'video' ? cabecalhos.videoDeTeste : cabecalhos.simulador)}
      />
      <TrocaNaUrl ativo={aba}>
        {podeConversar ? (
          <nav className="tabs" aria-label={t.abas.rotulo}>
            <LinkDaTroca alvo="rota" className="tab" href={s ? urlDoSimulador(s) : urlDoSimulador()}>
              <Icone nome="route" />
              {t.abas.rota}
            </LinkDaTroca>
            <LinkDaTroca alvo="conversa" className="tab" href={urlDaConversaDeTeste({ chave: s?.chave, modelo: s?.modelo })}>
              <Icone nome="message" />
              {t.abas.conversa}
            </LinkDaTroca>
            <LinkDaTroca alvo="busca" className="tab" href={urlDaAbaDeMidia('busca')}>
              <Icone nome="search" />
              {t.abas.busca}
            </LinkDaTroca>
            <LinkDaTroca alvo="imagem" className="tab" href={urlDaAbaDeMidia('imagem')}>
              <Icone nome="image" />
              {t.abas.imagem}
            </LinkDaTroca>
            <LinkDaTroca alvo="video" className="tab" href={urlDaAbaDeMidia('video')}>
              <Icone nome="play" />
              {t.abas.video}
            </LinkDaTroca>
          </nav>
        ) : null}
        <CorpoDaTroca esqueletos={esqueletosDoSimulador(t)}>
          {aba === 'conversa' ? (
            <ConversaDeTeste chaves={ativas} sugestoes={dados.sugestoes} inicial={{ chave: chaveDaConversa, modelo: umParam('modelo') || (s?.modelo ?? '') }} />
          ) : aba === 'busca' ? (
            <BuscaDeTeste chaves={ativas} provedores={provedoresDaBusca} inicial={{ chave: chaveDaConversa }} />
          ) : aba === 'imagem' ? (
            <ImagemDeTeste chaves={ativas} inicial={{ chave: chaveDaConversa }} />
          ) : aba === 'video' ? (
            <VideoDeTeste chaves={ativas} inicial={{ chave: chaveDaConversa }} />
          ) : (
          <div className="sim-grid">
            <FormularioDoSimulador
              key={JSON.stringify(s)}
              chaves={dados.chaves}
              sugestoes={dados.sugestoes}
              clientes={CLIENTES_DE_EXEMPLO}
              exemplos={dados.exemplos.map((e) => ({ rotulo: e.rotulo, href: urlDoSimulador(e.s) }))}
              valores={s}
            />
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.resultado.titulo}</h2>
                  <p>{daUrl ? t.resultado.atualiza : s ? t.resultado.exemplo : t.resultado.atualiza}</p>
                </div>
              </div>
              <div className="card__body">
                {!dados.chaves.length ? (
                  <Vazio icone="key" titulo={t.resultado.semChaves.titulo} texto={t.resultado.semChaves.texto} />
                ) : !s ? (
                  <Vazio icone="flask" titulo={t.resultado.semRequisicao.titulo} texto={t.resultado.semRequisicao.texto} />
                ) : !resultado ? (
                  <Vazio icone="key" titulo={t.resultado.chaveSumiu.titulo} texto={t.resultado.chaveSumiu.texto} />
                ) : (
                  <Resultado r={resultado} s={s} podeConversar={podeConversar} />
                )}
              </div>
            </section>
          </div>
          )}
        </CorpoDaTroca>
      </TrocaNaUrl>
    </div>
  );
}
