'use client';
// Resets de limite de uma conta: a linha embaixo das cotas e o modal do Codex. O modal mostra o uso de agora antes de
// confirmar, porque reset gasto não volta. No Claude, a linha só leva ao site: o roteador não gasta o reset dele.
import { useRouter } from 'next/navigation';
import { Dialogo } from '@/components/dialogo';
import { useEnvio } from '@/components/envio';
import { Icone } from '@/components/icone';
import { Medidor } from '@/components/pecas';
import { useResultado } from '@/components/resultado';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasContas } from '@/i18n/contas';
import { rico } from '@/i18n/rico';
import { URL_DOS_RESETS_DO_CLAUDE, type TipoDeReset } from '@/lib/resets';
import type { DetalheDoProvedor } from '@/server/painel/provedores';
import { acaoUsarReset } from '../acoes';

type Conta = DetalheDoProvedor['contas'][number];

export function ResetsDaConta({ conta, refDaConta, tipo, podeUsar, agora, aoUsar }: { conta: Conta; refDaConta: string; tipo: TipoDeReset; podeUsar: boolean; agora: number; aoUsar: () => void }) {
  const t = useTextos(textosDasContas).resets;
  const { daqui, plural } = useFormato();
  const r = conta.resets;
  if (!r) return null;
  // `seven_day_opus` e parecidos viram "semanal do Opus"; nome que o painel não conhece fica de fora.
  const limites = [...new Set(r.limpa.map((l) => t.limites[l] ?? (l.startsWith('seven_day_') ? t.modeloSemanal(l.slice(10, 11).toUpperCase() + l.slice(11)) : null)))].filter((x): x is string => x !== null);
  const temBotao = tipo === 'codex' && podeUsar && (r.disponiveis > 0 || r.semResposta);
  return (
    <div className="resets">
      {r.disponiveis > 0 ? (
        <p className="resets__linha t-xs">
          <Icone nome="refresh" />
          <span>
            <strong>{plural(r.disponiveis, ...t.disponiveis)}</strong>
            {[r.validoAte ? t.expira(daqui(r.validoAte, agora)) : null, limites.length ? t.cobre(limites.join(', ')) : null].filter(Boolean).map((parte) => ` · ${parte}`)}
          </span>
        </p>
      ) : (
        <p className="resets__linha t-xs t-faint">{t.nenhum}</p>
      )}
      {r.semResposta && tipo === 'codex' ? <p className="resets__linha t-xs t-stop">{t.semResposta}</p> : null}
      {temBotao ? (
        <button type="button" className="btn btn--sm" aria-label={`${r.semResposta ? t.tentarDeNovo : t.usar}: ${refDaConta}`} onClick={aoUsar}>
          {r.semResposta ? t.tentarDeNovo : t.usar}
        </button>
      ) : null}
      {tipo === 'claude' && r.disponiveis > 0 ? (
        <a className="btn btn--sm" href={URL_DOS_RESETS_DO_CLAUDE} target="_blank" rel="noreferrer">
          {t.noSiteDoClaude}
          <Icone nome="external" />
        </a>
      ) : null}
    </div>
  );
}

export function DialogoDeReset({ conta, prefixo, agora, aoFechar }: { conta: Conta | null; prefixo: string; agora: number; aoFechar: () => void }) {
  const t = useTextos(textosDasContas);
  const comum = useTextos(textosComuns);
  const { daqui, num, plural } = useFormato();
  const { janelaDeCota } = useRotulos();
  const roteador = useRouter();
  const { mostrar } = useResultado();
  const [enviando, chamar] = useEnvio();
  const td = t.resets.dialogo;
  const resets = conta?.resets ?? null;

  async function usar() {
    if (!conta) return;
    const r = await chamar(async () => await acaoUsarReset(conta.id));
    aoFechar();
    roteador.refresh();
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.resets.resultado.falhou, mensagem: r.mensagem });
    const { resultado, ref, status, detalhe, pausada, cotaRelida } = r.dados;
    const texto = t.resets.resultado[resultado];
    const aceito = resultado === 'resetado' || resultado === 'ja-aceito';
    const resposta = resultado === 'recusado' || resultado === 'incerto' ? [status, detalhe].filter(Boolean).join(' · ') : '';
    mostrar({
      ok: aceito,
      tipo: resultado === 'nada-a-resetar' || resultado === 'sem-reset' ? 'caution' : 'stop',
      titulo: texto.titulo,
      mensagem: (
        <span className="stack-2">
          <span>{rico(texto.texto(ref))}</span>
          {aceito ? <span>{pausada ? t.resets.continuaPausada : cotaRelida ? t.resets.voltou : t.resets.voltouSemCota}</span> : null}
          {resposta ? <span className="t-muted">{t.resets.resposta(resposta)}</span> : null}
        </span>
      ),
    });
  }

  return (
    <Dialogo aberto={conta !== null} aoFechar={aoFechar} rotuloId="dlg-reset">
      {conta && resets ? (
        <>
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-reset">{rico(td.titulo(`${prefixo}@${conta.alias}`))}</h2>
              <p>
                {td.texto} {td.disponiveis(plural(resets.disponiveis, ...t.resets.disponiveis))}
              </p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={comum.fechar} onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="stack-3">
              {resets.semResposta ? (
                <div className="callout callout--caution">
                  <Icone nome="alert" />
                  <div className="callout__body">
                    <strong>{td.repetirTitulo}</strong>
                    <span>{td.repetir}</span>
                  </div>
                </div>
              ) : null}
              {resets.poucoARecuperar ? (
                <div className="callout callout--caution">
                  <Icone nome="alert" />
                  <div className="callout__body">
                    <strong>{td.poucoTitulo}</strong>
                    <span>{td.pouco}</span>
                  </div>
                </div>
              ) : null}
              <span className="t-label">{td.cotaAtual}</span>
              {conta.cotas.length ? (
                conta.cotas.map((q) => (
                  <Medidor
                    key={q.rotulo}
                    rotulo={janelaDeCota(q.rotulo)}
                    usado={q.usadoPct}
                    direita={q.renovaEm ? t.cota.renova(daqui(q.renovaEm, agora)) : undefined}
                    detalhe={q.usado !== null && q.total !== null ? t.cota.detalhe(num(q.usado), num(q.total)) : undefined}
                  />
                ))
              ) : (
                <span className="t-faint">{td.semCota}</span>
              )}
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar} autoFocus>
              {comum.cancelar}
            </button>
            <button type="button" className="btn btn--primary" disabled={enviando} onClick={() => void usar()}>
              {enviando ? td.usando : td.confirmar}
            </button>
          </footer>
        </>
      ) : null}
    </Dialogo>
  );
}
