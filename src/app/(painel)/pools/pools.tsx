'use client';
// Tela de Pools: cartão de cada pool (contas em trilho, estratégia, saúde, quem usa), menu de ações e o modal de criar
// e editar. Gravar responde em modal; excluir pergunta antes e é recusado pelo servidor enquanto o pool estiver em uso.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { MenuDeAcoes } from '@/components/menu-de-acoes';
import { Interruptor, Lampada } from '@/components/pecas';
import { useResultado } from '@/components/resultado';
import { pct, plural } from '@/lib/formato';
import { ESTADO_DA_CONTA, ESTRATEGIA } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import type { ContaParaPool, PoolDaLista } from '@/server/painel/pools';
import { acaoCriarPool, acaoEditarPool, acaoExcluirPool } from './acoes';

type Estrategia = keyof typeof ESTRATEGIA;
const estado = (s: string) => ESTADO_DA_CONTA[s as keyof typeof ESTADO_DA_CONTA] ?? ESTADO_DA_CONTA.ok;

function DialogoDoPool({ pool, contas, aberto, aoFechar }: { pool: PoolDaLista | null; contas: ContaParaPool[]; aberto: boolean; aoFechar: () => void }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, setEnviando] = useState(false);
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
    setEnviando(true);
    const r = pool ? await acaoEditarPool(pool.id, dados) : await acaoCriarPool(dados);
    setEnviando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar o pool', mensagem: r.mensagem });
    aoFechar();
    mostrar({
      ok: true,
      titulo: pool ? 'Pool salvo' : 'Pool criado',
      mensagem: `“${dados.nome}” tem ${plural(dados.membros.length, 'conta', 'contas')}. Use-o como alvo de um estágio de combo ou no escopo de uma chave; quem entra ou sai dele vale na próxima requisição.`,
    });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--wide" rotuloId={rotuloId}>
      <form noValidate onSubmit={salvar} className="dlg__form">
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{pool ? `Editar ${pool.nome}` : 'Novo pool de contas'}</h2>
            <p>Junte contas de qualquer provedor. O pool vira um alvo único para combos, modelos virtuais e escopos de chave.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-nome`}>
                Nome <span className="field__req">*</span>
              </label>
              <input className="input" id={`${rotuloId}-nome`} name="nome" required maxLength={60} defaultValue={pool?.nome ?? ''} placeholder="Claude do time" />
            </div>
            <div className="field">
              <label htmlFor={`${rotuloId}-estrategia`}>Estratégia dentro do pool</label>
              <select className="select" id={`${rotuloId}-estrategia`} name="estrategia" defaultValue={pool?.estrategia ?? 'quota'}>
                {(Object.keys(ESTRATEGIA) as Estrategia[]).map((k) => (
                  <option key={k} value={k}>
                    {ESTRATEGIA[k].rotulo}
                  </option>
                ))}
              </select>
            </div>
            <div className="field span-2">
              <label htmlFor={`${rotuloId}-descricao`}>Descrição</label>
              <input className="input" id={`${rotuloId}-descricao`} name="descricao" maxLength={200} defaultValue={pool?.descricao ?? ''} placeholder="Para que serve este pool" />
            </div>
            <div className="span-2">
              <Interruptor nome="sticky" ligado={pool?.sticky ?? true} rotulo="Afinidade de sessão" dica="Uma sessão fica na mesma conta do pool enquanto ela estiver saudável (aproveita o cache de prompt)." />
            </div>
          </div>
          <fieldset className="field">
            <legend className="field__label">
              Contas <span className="field__req">*</span>
            </legend>
            <input type="hidden" aria-required="true" data-label="Contas"data-valid={escolhidas.length ? '1' : '0'} />
            {contas.length ? (
              <div className="acc-picker">
                {grupos.map(([provedorId, nome]) => (
                  <div key={provedorId} className="acc-picker__group">
                    <div className="row-2">
                      <span className="mono-badge mono-badge--sm" style={{ ['--h' as string]: seloDoProvedor({ id: provedorId, nome }).cor }} aria-hidden="true">
                        {seloDoProvedor({ id: provedorId, nome }).sigla}
                      </span>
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
              <p className="t-sm t-faint">Nenhuma conta conectada. Conecte um provedor antes de montar um pool.</p>
            )}
          </fieldset>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            <Icone nome="check" />
            {enviando ? 'Salvando…' : pool ? 'Salvar pool' : 'Criar pool'}
          </button>
        </footer>
      </form>
    </Dialogo>
  );
}

export function BotaoNovoPool({ contas }: { contas: ContaParaPool[] }) {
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
        Novo pool
      </button>
      <DialogoDoPool key={vez} pool={null} contas={contas} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}

export function CartaoDoPool({ pool, contas, podeEditar }: { pool: PoolDaLista; contas: ContaParaPool[]; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState(false);
  const [vez, setVez] = useState(0);
  const usos = [...pool.usadoPor.combos.map((c) => ({ tipo: 'combo' as const, nome: c })), ...pool.usadoPor.virtuais.map((v) => ({ tipo: 'virtual' as const, nome: v })), ...pool.usadoPor.chaves.map((k) => ({ tipo: 'chave' as const, nome: k }))];

  async function excluir() {
    if (usos.length) {
      return mostrar({ ok: false, titulo: 'Este pool está em uso', mensagem: `Tire o pool de ${usos.map((u) => `${u.tipo === 'chave' ? 'chave' : u.tipo === 'virtual' ? 'modelo virtual' : 'combo'} ${u.nome}`).join(', ')} antes de excluir. Assim nenhuma rota fica apontando para o vazio.` });
    }
    const sim = await confirmar({ titulo: `Excluir o pool “${pool.nome}”?`, mensagem: 'As contas continuam conectadas; só o agrupamento some.', rotulo: 'Excluir pool', perigo: true });
    if (!sim) return;
    const r = await acaoExcluirPool(pool.id);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível excluir', mensagem: r.mensagem });
    avisar(`Pool ${pool.nome} excluído`);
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
            rotulo={`Ações do pool ${pool.nome}`}
            itens={[
              {
                rotulo: 'Editar pool',
                icone: 'pencil',
                aoEscolher: () => {
                  setVez((v) => v + 1);
                  setEditando(true);
                },
              },
              '-',
              { rotulo: 'Excluir pool', icone: 'trash', perigo: true, aoEscolher: excluir },
            ]}
          />
        ) : null}
      </div>
      <div className="card__body">
        <div className="pool-rail" aria-label="Contas do pool">
          {pool.membros.map((m, i) => (
            <div key={m.id} className="pool-rail__stop">
              {i ? <span className="pool-rail__track" aria-hidden="true" /> : null}
              <span className="pool-rail__node">
                <Lampada tipo={estado(m.status).lamp} pulsando={m.status === 'cooldown'} />
                <span className="t-mono">{m.ref}</span>
              </span>
              <span className="t-xs t-faint">{[m.plano, m.cotaPct !== null ? `${pct(m.cotaPct)} da cota` : null].filter(Boolean).join(' · ') || estado(m.status).rotulo}</span>
            </div>
          ))}
        </div>
        <dl className="kv kv--compact">
          <dt>Estratégia</dt>
          <dd>
            {ESTRATEGIA[pool.estrategia as Estrategia]?.rotulo ?? pool.estrategia}
            {pool.sticky ? ' · com afinidade de sessão' : ''}
          </dd>
          <dt>Saúde</dt>
          <dd>
            {pool.atendendo} de {pool.membros.length} {pool.membros.length === 1 ? 'conta atendendo' : 'contas atendendo'} · {plural(pool.provedores, 'provedor', 'provedores')}
          </dd>
          <dt>Usado por</dt>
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
              <span className="t-faint">Nenhum combo, modelo virtual ou chave ainda</span>
            )}
          </dd>
        </dl>
      </div>
      {podeEditar ? <DialogoDoPool key={vez} pool={pool} contas={contas} aberto={editando} aoFechar={() => setEditando(false)} /> : null}
    </article>
  );
}
