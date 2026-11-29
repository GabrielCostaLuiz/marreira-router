import Link from 'next/link';
import { BlocoDeCodigo } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Selo, Vazio } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { Rastro } from '@/components/rastro';
import { dinheiro, ms, num } from '@/lib/formato';
import { ESTRATEGIA, motivoLegivel } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import { argumentoDeShell } from '@/lib/shell';
import { linkPublico, urlDaConversaDeTeste, urlDoSimulador } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { CLIENTES_DE_EXEMPLO, dadosDoSimulador, simulacaoDaUrl, simularRota, type ResultadoDaSimulacao, type Simulacao } from '@/server/painel/simulador';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ConversaDeTeste } from './conversa';
import { ESQUELETOS_DO_SIMULADOR } from './esqueletos';
import { FormularioDoSimulador } from './formulario';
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

function Resultado({ r, s, podeConversar }: { r: ResultadoDaSimulacao; s: Simulacao; podeConversar: boolean }) {
  const { plano, escolhida } = r;
  const bloqueio = plano.bloqueio;
  return (
    <div className="stack-6">
      {bloqueio || !escolhida ? (
        <div className="sim-head sim-head--stop">
          <Icone nome="x-circle" />
          <div>
            <span className="t-label">Sem rota · resposta {bloqueio?.http ?? 503}</span>
            <strong>{bloqueio ? motivoLegivel(bloqueio.codigo) : 'nenhuma conta disponível'}</strong>
            <p>{bloqueio?.mensagem ?? 'Nenhum estágio tem conta que possa atender agora.'}</p>
          </div>
        </div>
      ) : (
        <div className="sim-head">
          <Selo selo={seloDoProvedor({ id: escolhida.provedorId, nome: escolhida.provedorNome })} tamanho="lg" />
          <div className="grow">
            <span className="t-label">Rota escolhida · estágio {escolhida.estagio + 1}</span>
            <strong className="t-mono">
              <span className="parte-inteira">{escolhida.ref}</span> · <span className="parte-inteira">{escolhida.modelo}</span>
            </strong>
            <p>{[escolhida.rotulo, escolhida.plano, escolhida.p95Ms ? `p95 de ${ms(escolhida.p95Ms)}` : null, escolhida.sticky ? 'afinidade de sessão ligada' : null].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="sim-cost">
            <span className="t-label">Custo da entrada</span>
            <strong>{escolhida.custoDaEntradaUsd === null ? '—' : dinheiro(escolhida.custoDaEntradaUsd)}</strong>
            <span className="t-xs t-faint">
              {escolhida.custoDaEntradaUsd === null
                ? 'modelo sem preço no catálogo'
                : escolhida.custoZero
                  ? `sem custo por uso; por API seria ${dinheiro(escolhida.equivalenteDaEntradaUsd ?? 0)}`
                  : `${num(s.tokens)} tokens; a saída depende da resposta`}
            </span>
          </div>
        </div>
      )}

      <section className="stack-3">
        <h3 className="t-label">Passo a passo</h3>
        <Rastro passos={plano.passos} />
      </section>

      {plano.estagios.length ? (
        <section className="stack-3">
          <h3 className="t-label">Candidatas por estágio</h3>
          <div>
            {plano.estagios.map((e, i) => (
              <details key={i} className="stage-detail" open={i === (escolhida?.estagio ?? 0)}>
                <summary>
                  <span className="t-label">Estágio {i + 1}</span>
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
                        <th>Conta</th>
                        <th>Situação</th>
                        <th>Motivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {e.candidatas.map((c, j) => (
                        <tr key={c.contaId}>
                          <td className="t-mono">{c.ref}</td>
                          <td>{escolhida && escolhida.estagio === i && escolhida.contaId === c.contaId ? <span className="badge badge--solid-lamp">escolhida</span> : <span className="badge">candidata #{j + 1}</span>}</td>
                          <td className="t-sm t-muted">{c.motivo}</td>
                        </tr>
                      ))}
                      {e.excluidas.map((x) => (
                        <tr key={x.ref}>
                          <td className="t-mono t-faint">{x.ref}</td>
                          <td>
                            <span className="badge badge--stop">fora</span>
                          </td>
                          <td className="t-sm t-muted">{x.motivo}</td>
                        </tr>
                      ))}
                      {!e.candidatas.length && !e.excluidas.length ? (
                        <tr>
                          <td colSpan={3} className="t-faint">
                            Nenhuma conta neste alvo.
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
        <h3 className="t-label">A mesma chamada, de verdade</h3>
        <BlocoDeCodigo titulo="Terminal" codigo={curlDa(s)} terminal />
        <p className="t-xs t-faint">Sem o X-MR-Dry-Run, a chamada vai ao provedor. Com X-MR-Explain: 1, o rastro volta no cabeçalho X-MR-Trace. Os dois exigem a chave com o diagnóstico ligado (Chaves de API → Segurança).</p>
        {podeConversar && !bloqueio ? (
          <Link className="link t-sm" href={urlDaConversaDeTeste({ chave: s.chave, modelo: s.modelo })}>
            Conversar com essa rota
          </Link>
        ) : null}
      </section>
    </div>
  );
}

export default async function Simulador({ searchParams }: Props) {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const params = await searchParams;
  const dados = await dadosDoSimulador();
  // A conversa vai ao provedor e gasta do orçamento da chave: só para quem opera contas.
  const podeConversar = pode(usuario.papel, 'contas.operar');
  const aba = params.aba === 'conversa' && podeConversar ? 'conversa' : 'rota';
  const daUrl = simulacaoDaUrl(params);
  const s = daUrl ?? dados.padrao;
  const resultado = aba === 'rota' && s ? await simularRota(s, agora) : null;
  const ativas = dados.chaves.filter((k) => k.status === 'active').map((k) => ({ id: k.id, nome: k.name }));
  const umParam = (k: string) => (typeof params[k] === 'string' ? (params[k] as string) : '');
  const chaveDaConversa = ativas.find((k) => k.id === umParam('chave'))?.id ?? ativas[0]?.id ?? '';

  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...(aba === 'conversa' ? cabecalhos.conversaDeTeste : cabecalhos.simulador)} />
      <TrocaNaUrl ativo={aba}>
        {podeConversar ? (
          <nav className="tabs" aria-label="Seções do simulador">
            <LinkDaTroca alvo="rota" className="tab" href={s ? urlDoSimulador(s) : urlDoSimulador()}>
              <Icone nome="route" />
              Rota
            </LinkDaTroca>
            <LinkDaTroca alvo="conversa" className="tab" href={urlDaConversaDeTeste({ chave: s?.chave, modelo: s?.modelo })}>
              <Icone nome="message" />
              Conversa de teste
            </LinkDaTroca>
          </nav>
        ) : null}
        <CorpoDaTroca esqueletos={ESQUELETOS_DO_SIMULADOR}>
          {aba === 'conversa' ? (
            <ConversaDeTeste chaves={ativas} sugestoes={dados.sugestoes} inicial={{ chave: chaveDaConversa, modelo: umParam('modelo') || (s?.modelo ?? '') }} />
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
                  <h2>Resultado</h2>
                  <p>{daUrl ? 'Atualiza a cada simulação.' : s ? 'Um exemplo com a sua configuração; mude o pedido ao lado.' : 'Atualiza a cada simulação.'}</p>
                </div>
              </div>
              <div className="card__body">
                {!dados.chaves.length ? (
                  <Vazio icone="key" titulo="Nenhuma chave ainda" texto="O roteador decide pela chave: crie uma em Chaves de API para simular." />
                ) : !s ? (
                  <Vazio icone="flask" titulo="Monte uma requisição" texto="Escolha a chave e o modelo ao lado." />
                ) : !resultado ? (
                  <Vazio icone="key" titulo="Chave não encontrada" texto="A chave da URL não existe mais. Escolha outra ao lado." />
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
