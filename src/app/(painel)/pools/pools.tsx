'use client';
// Tela de Pools: cartão de cada pool (contas em trilho, estratégia, saúde, quem usa), menu de ações e o modal de criar
// e editar. Gravar responde em modal; excluir pergunta antes e é recusado pelo servidor enquanto o pool estiver em uso.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { MenuDeAcoes } from '@/components/menu-de-acoes';
import { Interruptor, Lampada, Selo } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { opcoesDoMapa } from '@/components/seletor-lista';
import type { Estrategia } from '@/engine/esquemas';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDosPools } from '@/i18n/pools';
import { seloDoProvedor } from '@/lib/selos';
import type { ContaParaPool, PoolDaLista } from '@/server/painel/pools';
import { acaoCriarPool, acaoEditarPool, acaoExcluirPool } from './acoes';

/** O estado de uma conta (lâmpada e nome), no idioma da tela. Estado que o painel não conhece cai em "ativa". */
function useEstadoDaConta() {
  const { ESTADO_DA_CONTA } = useRotulos();
  return (s: string) => ESTADO_DA_CONTA[s as keyof typeof ESTADO_DA_CONTA] ?? ESTADO_DA_CONTA.ok;
}

function DialogoDoPool({ pool, contas, aberto, aoFechar }: { pool: PoolDaLista | null; contas: ContaParaPool[]; aberto: boolean; aoFechar: () => void }) {
  const t = useTextos(textosDosPools);
  const c = useTextos(textosComuns);
  const { plural } = useFormato();
  const { ESTRATEGIA } = useRotulos();
  const estado = useEstadoDaConta();
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const [escolhidas, setEscolhidas] = useState<string[]>(pool?.membros.map((m) => m.id) ?? []);
  const rotuloId = pool ? `dlg-pool-${pool.id}` : 'dlg-pool-novo';
  const grupos = [...new Map(contas.map((c) => [c.provedorId, c.provedorNome])).entries()];

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const dados = {
      nome: String(fd.get('nome') ?? '').trim(),
      descricao: String(fd.get('descricao') ?? '').trim(),
      estrategia: String(fd.get('estrategia') ?? 'quota'),
      sticky: fd.get('sticky') === 'on',
      // Na ordem em que aparecem na tela (provedor, depois prioridade): é a ordem do trilho e da estratégia "prioridade".
      membros: contas.map((c) => c.id).filter((id) => escolhidas.includes(id)),
    };
    const r = await chamar(async () => pool ? await acaoEditarPool(pool.id, dados) : await acaoCriarPool(dados));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.gravacao.falhou, mensagem: r.mensagem });
    aoFechar();
    mostrar({
      ok: true,
      titulo: pool ? t.gravacao.salvo : t.gravacao.criado,
      mensagem: t.gravacao.resumo(dados.nome, plural(dados.membros.length, ...c.plural.conta)),
    });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--wide" rotuloId={rotuloId}>
      <form noValidate onSubmit={salvar} className="dlg__form">
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{pool ? t.dialogo.tituloEditar(pool.nome) : t.dialogo.tituloNovo}</h2>
            <p>{t.dialogo.texto}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={aoFechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-nome`}>
                {c.nome} <span className="field__req">*</span>
              </label>
              <input className="input" id={`${rotuloId}-nome`} name="nome" required maxLength={60} defaultValue={pool?.nome ?? ''} placeholder={t.dialogo.nomeExemplo} />
            </div>
            <div className="field">
              <label htmlFor={`${rotuloId}-estrategia`}>{t.dialogo.estrategia}</label>
              <Seletor id={`${rotuloId}-estrategia`} name="estrategia" valorInicial={pool?.estrategia ?? 'quota'} opcoes={opcoesDoMapa(ESTRATEGIA)} />
            </div>
            <div className="field span-2">
              <label htmlFor={`${rotuloId}-descricao`}>{c.descricao}</label>
              <input className="input" id={`${rotuloId}-descricao`} name="descricao" maxLength={200} defaultValue={pool?.descricao ?? ''} placeholder={t.dialogo.descricaoExemplo} />
            </div>
            <div className="span-2">
              <Interruptor nome="sticky" ligado={pool?.sticky ?? true} rotulo={t.dialogo.afinidade} dica={t.dialogo.afinidadeDica} />
            </div>
          </div>
          <fieldset className="field">
            <legend className="field__label">
              {t.dialogo.contas} <span className="field__req">*</span>
            </legend>
            <input type="hidden" aria-required="true" data-label={t.dialogo.contas} data-valid={escolhidas.length ? '1' : '0'} />
            {contas.length ? (
              <div className="acc-picker">
                {grupos.map(([provedorId, nome]) => (
                  <div key={provedorId} className="acc-picker__group">
                    <div className="row-2">
                      <Selo selo={seloDoProvedor({ id: provedorId, nome })} tamanho="sm" />
                      <strong>{nome}</strong>
                    </div>
                    {contas
                      .filter((c) => c.provedorId === provedorId)
                      .map((c) => (
                        <label key={c.id} className="check">
                          <input
                            type="checkbox"
                            checked={escolhidas.includes(c.id)}
                            onChange={(e) => {
                              const marcado = e.currentTarget.checked;
                              setEscolhidas((atual) => (marcado ? [...atual, c.id] : atual.filter((x) => x !== c.id)));
                            }}
                          />
                          <Lampada tipo={estado(c.status).lamp} />
                          <span className="t-mono">{c.alias}</span>
                          {c.plano ? <span className="t-faint t-xs">{c.plano}</span> : null}
                        </label>
                      ))}
                  </div>
                ))}
              </div>
            ) : (
              <p className="t-sm t-faint">{t.dialogo.semContas}</p>
            )}
          </fieldset>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoFechar}>
            {c.cancelar}
          </button>
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            <Icone nome="check" />
            {enviando ? c.salvando : pool ? t.dialogo.salvar : t.dialogo.criar}
          </button>
        </footer>
      </form>
    </Dialogo>
  );
}

export function BotaoNovoPool({ contas }: { contas: ContaParaPool[] }) {
  const t = useTextos(textosDosPools);
  const [aberto, setAberto] = useState(false);
  const [vez, setVez] = useState(0);
  return (
    <>
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => {
          // Formulário limpo a cada abertura.
          setVez((v) => v + 1);
          setAberto(true);
        }}
      >
        <Icone nome="plus" />
        {t.novo}
      </button>
      <DialogoDoPool key={vez} pool={null} contas={contas} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}

export function CartaoDoPool({ pool, contas, podeEditar }: { pool: PoolDaLista; contas: ContaParaPool[]; podeEditar: boolean }) {
  const t = useTextos(textosDosPools);
  const c = useTextos(textosComuns);
  const { pct, plural } = useFormato();
  const { ESTRATEGIA } = useRotulos();
  const estado = useEstadoDaConta();
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState(false);
  const [vez, setVez] = useState(0);
  const usos = [...pool.usadoPor.combos.map((c) => ({ tipo: 'combo' as const, nome: c })), ...pool.usadoPor.virtuais.map((v) => ({ tipo: 'virtual' as const, nome: v })), ...pool.usadoPor.chaves.map((k) => ({ tipo: 'chave' as const, nome: k }))];

  async function excluir() {
    if (usos.length) {
      return mostrar({ ok: false, titulo: t.exclusao.emUso, mensagem: t.exclusao.tireAntes(usos.map((u) => t.exclusao.uso[u.tipo](u.nome)).join(', ')) });
    }
    const sim = await confirmar({ titulo: t.exclusao.pergunta(pool.nome), mensagem: t.exclusao.consequencia, rotulo: t.cartao.excluir, perigo: true });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirPool(pool.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelExcluir, mensagem: r.mensagem });
    avisar(t.exclusao.excluido(pool.nome));
    roteador.refresh();
  }

  return (
    <article className="card pool-card">
      <div className="card__head">
        <div className="card__title">
          <h3>{pool.nome}</h3>
          {pool.descricao ? <p>{pool.descricao}</p> : null}
        </div>
        {podeEditar ? (
          <MenuDeAcoes
            rotulo={t.cartao.acoes(pool.nome)}
            itens={[
              {
                rotulo: t.cartao.editar,
                icone: 'pencil',
                aoEscolher: () => {
                  setVez((v) => v + 1);
                  setEditando(true);
                },
              },
              '-',
              { rotulo: t.cartao.excluir, icone: 'trash', perigo: true, aoEscolher: excluir },
            ]}
          />
        ) : null}
      </div>
      <div className="card__body">
        <div className="pool-rail" aria-label={t.cartao.contasDoPool}>
          {pool.membros.map((m, i) => (
            <div key={m.id} className="pool-rail__stop">
              {i ? <span className="pool-rail__track" aria-hidden="true" /> : null}
              <span className="pool-rail__node">
                <Lampada tipo={estado(m.status).lamp} pulsando={m.status === 'cooldown'} />
                <span className="t-mono">{m.ref}</span>
              </span>
              <span className="t-xs t-faint">{[m.plano, m.cotaPct !== null ? t.cartao.daCota(pct(m.cotaPct)) : null].filter(Boolean).join(' · ') || estado(m.status).rotulo}</span>
            </div>
          ))}
        </div>
        <dl className="kv kv--compact">
          <dt>{t.cartao.estrategia}</dt>
          <dd>
            {ESTRATEGIA[pool.estrategia as Estrategia]?.rotulo ?? pool.estrategia}
            {pool.sticky ? ` · ${t.cartao.comAfinidade}` : ''}
          </dd>
          <dt>{t.cartao.saude}</dt>
          <dd>
            {t.cartao.atendendo(pool.atendendo, pool.membros.length)} · {plural(pool.provedores, ...c.plural.provedor)}
          </dd>
          <dt>{t.cartao.usadoPor}</dt>
          <dd>
            {usos.length ? (
              <span className="chip-list">
                {usos.map((u) => (
                  <span key={`${u.tipo}-${u.nome}`} className="chip">
                    {u.tipo === 'chave' ? <Icone nome="key" /> : u.tipo === 'virtual' ? <Icone nome="sparkles" /> : <Icone nome="workflow" />}
                    <span className={u.tipo === 'chave' ? undefined : 't-mono'}>{u.nome}</span>
                  </span>
                ))}
              </span>
            ) : (
              <span className="t-faint">{t.cartao.semUso}</span>
            )}
          </dd>
        </dl>
      </div>
      {podeEditar ? <DialogoDoPool key={vez} pool={pool} contas={contas} aberto={editando} aoFechar={() => setEditando(false)} /> : null}
    </article>
  );
}
