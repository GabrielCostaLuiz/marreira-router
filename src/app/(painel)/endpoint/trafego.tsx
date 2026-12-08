// Cartão "Tráfego por rota" da tela Endpoint: o que cada rota da API (/v1/chat/completions, /v1/messages, /v1/audio/speech…)
// recebeu no período escolhido. As leituras são da instância toda; a tabela quebra por rota, da que mais recebe para a que menos.
import { LeiturasDoPeriodo, NotaDasEstatisticas, SemDadosNoPeriodo, TabelaDeEstatisticas, type QualLeitura } from '@/components/estatisticas';
import { EsqueletoDasLeiturasDoPeriodo } from '@/components/esqueleto-das-estatisticas';
import { EsqueletoDeSeg, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import { SeletorDePeriodo } from '@/components/seletor-de-periodo';
import { CorpoDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { textosDoEndpoint } from '@/i18n/endpoint';
import { textosDe } from '@/i18n/servidor';
import { PERIODO_PADRAO, PERIODOS, type Periodo } from '@/lib/periodos';
import { estatisticas } from '@/server/painel/estatisticas';

const LEITURAS: QualLeitura[] = ['pedidos', 'sucesso', 'p95', 'tokens', 'custo'];

export async function EsqueletoDoCorpoDoTrafego({ periodo = PERIODO_PADRAO }: { periodo?: Periodo }) {
  const c = (await textosDe(textosDasEstatisticas)).tabela.colunas;
  return (
    <>
      <EsqueletoDasLeiturasDoPeriodo quais={LEITURAS} periodo={periodo} />
      <EsqueletoDeTabela semEnvelope colunas={[c.rota, { rotulo: c.pedidos, num: true }, { rotulo: c.sucesso, num: true }, { rotulo: c.falhas, num: true }, { rotulo: c.tokens, num: true }, { rotulo: c.custo, num: true }, { rotulo: c.p95, num: true }]} linhas={4} />
    </>
  );
}

/** O cartão inteiro como esqueleto (o `loading.tsx` da tela): título e botões de período de verdade, o resto em osso. */
export async function EsqueletoDoCartaoDoTrafego() {
  const [est, t] = await Promise.all([textosDe(textosDasEstatisticas), textosDe(textosDoEndpoint)]);
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{t.trafego.titulo}</h2>
          <p>
            <Osso largura="min(40ch, 90%)" />
          </p>
        </div>
        <EsqueletoDeSeg opcoes={PERIODOS.map((p) => est.periodos[p].rotulo)} ativa={PERIODOS.indexOf(PERIODO_PADRAO)} />
      </div>
      <div className="card__body stack-6">
        <EsqueletoDoCorpoDoTrafego />
      </div>
    </section>
  );
}

export async function CartaoDoTrafego({ periodo, agora }: { periodo: Periodo; agora: number }) {
  const [est, t, e] = await Promise.all([textosDe(textosDasEstatisticas), textosDe(textosDoEndpoint), estatisticas(periodo, { tipo: 'tudo' }, { agora, detalhes: ['rota'] })]);
  return (
    <TrocaNaUrl ativo={periodo}>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.trafego.titulo}</h2>
            <p>{t.trafego.texto(est.periodos[periodo].nome)}</p>
          </div>
          <SeletorDePeriodo base="/endpoint" textos={est} />
        </div>
        <div className="card__body stack-6">
          <CorpoDaTroca esqueletos={Object.fromEntries(PERIODOS.map((p) => [p, <EsqueletoDoCorpoDoTrafego key={p} periodo={p} />]))}>
            {e.total === 0 ? (
              <SemDadosNoPeriodo />
            ) : (
              <>
                <LeiturasDoPeriodo e={e} quais={LEITURAS} />
                <NotaDasEstatisticas e={e} />
                <TabelaDeEstatisticas primeira="rota" linhas={e.detalhes.rota ?? []} colunas={['pedidos', 'sucesso', 'falhas', 'tokens', 'custo', 'p95']} aproximado={e.p95Aproximado} />
              </>
            )}
          </CorpoDaTroca>
        </div>
      </section>
    </TrocaNaUrl>
  );
}
