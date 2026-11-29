'use client';
// Formulários das Configurações: geral (fuso, retenção, trava do login) e padrões de roteamento. Cada um grava e
// responde num modal; o obrigatório é conferido antes de a ação sair.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Icone } from '@/components/icone';
import { useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { opcoesDoMapa, opcoesSimples } from '@/components/seletor-lista';
import { ESTRATEGIAS, type Estrategia } from '@/engine/esquemas';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import { useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { IDIOMAS, NOME_DO_IDIOMA } from '@/i18n/idioma';
import type { Geral, Padroes } from '@/server/painel/configuracoes';
import { acaoSalvarGeral, acaoSalvarPadroes } from './acoes';

function Rodape({ enviando, rotulo }: { enviando: boolean; rotulo: string }) {
  const c = useTextos(textosComuns);
  return (
    <div className="card__foot card__foot--actions">
      <button type="submit" className="btn btn--primary" disabled={enviando}>
        <Icone nome="check" />
        {enviando ? c.salvando : rotulo}
      </button>
    </div>
  );
}

export function FormularioGeral({ geral, fusos }: { geral: Geral; fusos: { brasil: string[]; todos: string[] } }) {
  const t = useTextos(textosDasConfiguracoes).geral;
  const c = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const dados = { idioma: String(fd.get('idioma')), fuso: String(fd.get('fuso')), retencaoDias: Number(fd.get('retencaoDias')), travaApos: Number(fd.get('travaApos')) };
    const r = await chamar(async () => await acaoSalvarGeral(dados));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    mostrar({ ok: true, titulo: t.salvas, mensagem: t.resumo(dados.fuso, dados.retencaoDias, dados.travaApos) });
    roteador.refresh();
  }

  return (
    <form className="card" noValidate onSubmit={salvar}>
      <header className="card__head">
        <div className="card__title">
          <h2>{t.titulo}</h2>
          <p>{t.texto}</p>
        </div>
      </header>
      <div className="card__body">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="g-idioma">
              {t.idioma} <span className="field__req">*</span>
            </label>
            <Seletor id="g-idioma" name="idioma" obrigatorio valorInicial={geral.idioma} opcoes={IDIOMAS.map((i) => ({ valor: i, rotulo: NOME_DO_IDIOMA[i] }))} />
            <span className="field__hint">{t.idiomaDica}</span>
          </div>
          <div className="field">
            <label htmlFor="g-fuso">
              {t.fuso} <span className="field__req">*</span>
            </label>
            <Seletor
              id="g-fuso"
              name="fuso"
              obrigatorio
              valorInicial={geral.fuso}
              opcoes={[
                { grupo: t.grupoBrasil, opcoes: opcoesSimples(fusos.brasil) },
                { grupo: t.grupoOutros, opcoes: opcoesSimples(fusos.todos) },
              ]}
            />
            <span className="field__hint">{t.fusoDica}</span>
          </div>
          <div className="field">
            <label htmlFor="g-retencao">
              {t.retencao} <span className="field__req">*</span>
            </label>
            <input className="input" id="g-retencao" name="retencaoDias" type="number" required min={7} max={365} step={1} defaultValue={geral.retencaoDias} />
            <span className="field__hint">{t.retencaoDica}</span>
          </div>
          <div className="field">
            <label htmlFor="g-trava">
              {t.trava} <span className="field__req">*</span>
            </label>
            <input className="input" id="g-trava" name="travaApos" type="number" required min={3} max={20} step={1} defaultValue={geral.travaApos} />
            <span className="field__hint">{t.travaDica}</span>
          </div>
        </div>
      </div>
      <Rodape enviando={enviando} rotulo={c.salvar} />
    </form>
  );
}

export function FormularioPadroes({ padroes }: { padroes: Padroes }) {
  const t = useTextos(textosDasConfiguracoes).padroes;
  const c = useTextos(textosComuns);
  const { ESTRATEGIA } = useRotulos();
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const [estrategia, setEstrategia] = useState<Estrategia>(padroes.estrategia);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const dados = { estrategia, timeoutS: Number(fd.get('timeoutS')), esperaMaximaMin: Number(fd.get('esperaMaximaMin')), keepAliveS: Number(fd.get('keepAliveS')) };
    const r = await chamar(async () => await acaoSalvarPadroes(dados));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    mostrar({ ok: true, titulo: t.salvos, mensagem: t.resumo(ESTRATEGIA[estrategia].rotulo.toLowerCase(), dados.timeoutS) });
    roteador.refresh();
  }

  return (
    <form className="card" noValidate onSubmit={salvar}>
      <header className="card__head">
        <div className="card__title">
          <h2>{t.titulo}</h2>
          <p>{t.texto}</p>
        </div>
      </header>
      <div className="card__body">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="r-estrategia">{t.estrategia}</label>
            <Seletor id="r-estrategia" valor={estrategia} aoMudar={(v) => setEstrategia(v as Estrategia)} opcoes={opcoesDoMapa(ESTRATEGIA, ESTRATEGIAS)} />
            <span className="field__hint">{ESTRATEGIA[estrategia].descricao}</span>
          </div>
          <div className="field">
            <label htmlFor="r-timeout">
              {t.tempoLimite} <span className="field__req">*</span>
            </label>
            <input className="input" id="r-timeout" name="timeoutS" type="number" required min={TEMPO_LIMITE_S.min} max={TEMPO_LIMITE_S.max} step={1} defaultValue={padroes.timeoutS} />
            <span className="field__hint">{t.tempoLimiteDica(TEMPO_LIMITE_S.min, TEMPO_LIMITE_S.max)}</span>
          </div>
          <div className="field">
            <label htmlFor="r-espera">
              {t.espera} <span className="field__req">*</span>
            </label>
            <input className="input" id="r-espera" name="esperaMaximaMin" type="number" required min={1} max={10080} step={1} defaultValue={padroes.esperaMaximaMin} />
            <span className="field__hint">{t.esperaDica}</span>
          </div>
          <div className="field">
            <label htmlFor="r-keepalive">
              {t.sinalDeVida} <span className="field__req">*</span>
            </label>
            <input className="input" id="r-keepalive" name="keepAliveS" type="number" required min={5} max={120} step={1} defaultValue={padroes.keepAliveS} />
            <span className="field__hint">{t.sinalDeVidaDica}</span>
          </div>
        </div>
      </div>
      <Rodape enviando={enviando} rotulo={t.salvar} />
    </form>
  );
}
