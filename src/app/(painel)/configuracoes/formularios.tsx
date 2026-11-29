'use client';
// Formulários das Configurações: geral (fuso, retenção, trava do login) e padrões de roteamento. Cada um grava e
// responde num modal; o obrigatório é conferido antes de a ação sair.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Icone } from '@/components/icone';
import { useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { ESTRATEGIAS, type Estrategia } from '@/engine/esquemas';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import { IDIOMAS, NOME_DO_IDIOMA } from '@/i18n/idioma';
import { ESTRATEGIA } from '@/lib/rotulos';
import type { Geral, Padroes } from '@/server/painel/configuracoes';
import { acaoSalvarGeral, acaoSalvarPadroes } from './acoes';

function Rodape({ enviando, rotulo }: { enviando: boolean; rotulo: string }) {
  return (
    <div className="card__foot card__foot--actions">
      <button type="submit" className="btn btn--primary" disabled={enviando}>
        <Icone nome="check" />
        {enviando ? 'Salvando…' : rotulo}
      </button>
    </div>
  );
}

export function FormularioGeral({ geral, fusos }: { geral: Geral; fusos: { brasil: string[]; todos: string[] } }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const dados = { idioma: String(fd.get('idioma')), fuso: String(fd.get('fuso')), retencaoDias: Number(fd.get('retencaoDias')), travaApos: Number(fd.get('travaApos')) };
    const r = await chamar(async () => await acaoSalvarGeral(dados));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    mostrar({ ok: true, titulo: 'Configurações salvas', mensagem: `Datas no fuso ${dados.fuso}, registro de requisições guardado por ${dados.retencaoDias} dias e conta travada depois de ${dados.travaApos} senhas erradas seguidas.` });
    roteador.refresh();
  }

  return (
    <form className="card" noValidate onSubmit={salvar}>
      <header className="card__head">
        <div className="card__title">
          <h2>Geral</h2>
          <p>Valem para a instância inteira, para todo mundo da equipe.</p>
        </div>
      </header>
      <div className="card__body">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="g-idioma">
              Idioma da instância <span className="field__req">*</span>
            </label>
            <select className="select" id="g-idioma" name="idioma" required defaultValue={geral.idioma}>
              {IDIOMAS.map((i) => (
                <option key={i} value={i}>
                  {NOME_DO_IDIOMA[i]}
                </option>
              ))}
            </select>
            <span className="field__hint">Vale para quem chega sem idioma escolhido e para o que é escrito sem ninguém olhando (rastro, auditoria, erros da API). Cada pessoa troca o próprio no menu da conta.</span>
          </div>
          <div className="field">
            <label htmlFor="g-fuso">
              Fuso horário <span className="field__req">*</span>
            </label>
            <select className="select" id="g-fuso" name="fuso" required defaultValue={geral.fuso}>
              <optgroup label="Brasil">
                {fusos.brasil.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </optgroup>
              <optgroup label="Outros">
                {fusos.todos.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </optgroup>
            </select>
            <span className="field__hint">Datas do painel, faixa de horário das regras e virada do orçamento do dia.</span>
          </div>
          <div className="field">
            <label htmlFor="g-retencao">
              Guardar o registro de requisições por (dias) <span className="field__req">*</span>
            </label>
            <input className="input" id="g-retencao" name="retencaoDias" type="number" required min={7} max={365} step={1} defaultValue={geral.retencaoDias} />
            <span className="field__hint">Entre 7 e 365. O que passar disso é apagado de hora em hora; o uso diário, que alimenta os orçamentos, fica.</span>
          </div>
          <div className="field">
            <label htmlFor="g-trava">
              Travar a conta do painel depois de (senhas erradas) <span className="field__req">*</span>
            </label>
            <input className="input" id="g-trava" name="travaApos" type="number" required min={3} max={20} step={1} defaultValue={geral.travaApos} />
            <span className="field__hint">Entre 3 e 20 seguidas. A conta trava por 15 minutos; a chave de acesso (passkey) continua entrando.</span>
          </div>
        </div>
      </div>
      <Rodape enviando={enviando} rotulo="Salvar" />
    </form>
  );
}

export function FormularioPadroes({ padroes }: { padroes: Padroes }) {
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
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    mostrar({ ok: true, titulo: 'Padrões salvos', mensagem: `Estratégia padrão: ${ESTRATEGIA[estrategia].rotulo.toLowerCase()}, tempo limite de ${dados.timeoutS} s. Provedores e estágios com configuração própria não mudam. Valem a partir da próxima requisição.` });
    roteador.refresh();
  }

  return (
    <form className="card" noValidate onSubmit={salvar}>
      <header className="card__head">
        <div className="card__title">
          <h2>Padrões de roteamento</h2>
          <p>Valem para provedores e estágios que não definem os próprios.</p>
        </div>
      </header>
      <div className="card__body">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="r-estrategia">Estratégia padrão</label>
            <select className="select" id="r-estrategia" value={estrategia} onChange={(e) => setEstrategia(e.currentTarget.value as Estrategia)}>
              {ESTRATEGIAS.map((s) => (
                <option key={s} value={s}>
                  {ESTRATEGIA[s].rotulo}
                </option>
              ))}
            </select>
            <span className="field__hint">{ESTRATEGIA[estrategia].descricao}</span>
          </div>
          <div className="field">
            <label htmlFor="r-timeout">
              Tempo limite (s) <span className="field__req">*</span>
            </label>
            <input className="input" id="r-timeout" name="timeoutS" type="number" required min={TEMPO_LIMITE_S.min} max={TEMPO_LIMITE_S.max} step={1} defaultValue={padroes.timeoutS} />
            <span className="field__hint">
              Entre {TEMPO_LIMITE_S.min} e {TEMPO_LIMITE_S.max}. Sem resposta nesse prazo, a tentativa conta como falha e o pedido segue.
            </span>
          </div>
          <div className="field">
            <label htmlFor="r-espera">
              Espera máxima de uma conta (min) <span className="field__req">*</span>
            </label>
            <input className="input" id="r-espera" name="esperaMaximaMin" type="number" required min={1} max={10080} step={1} defaultValue={padroes.esperaMaximaMin} />
            <span className="field__hint">Teto da pausa de uma conta depois de um limite (429) ou de um acesso negado (403), mesmo quando o provedor anuncia uma volta mais distante. Até 7 dias (10080).</span>
          </div>
          <div className="field">
            <label htmlFor="r-keepalive">
              Sinal de vida no stream (s) <span className="field__req">*</span>
            </label>
            <input className="input" id="r-keepalive" name="keepAliveS" type="number" required min={5} max={120} step={1} defaultValue={padroes.keepAliveS} />
            <span className="field__hint">Entre 5 e 120. Evita que o cliente derrube um raciocínio longo por silêncio (o Claude Code desiste em 180 s).</span>
          </div>
        </div>
      </div>
      <Rodape enviando={enviando} rotulo="Salvar padrões" />
    </form>
  );
}
