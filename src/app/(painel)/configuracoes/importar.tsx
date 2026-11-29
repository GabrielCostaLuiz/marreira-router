'use client';
// Aba Importar: o data.sqlite de um 9router vira provedores, contas e combos daqui. Ler o arquivo mostra a prévia NA
// TELA (é consulta); importar pede confirmação e responde num modal, com a chave nova mostrada uma vez. Nada aqui chama
// provedor: as credenciais vão cifradas para o cofre como vieram.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { rico } from '@/i18n/rico';
import type { PreviaDaImportacao, ResultadoDaImportacao } from '@/server/importar/nove-router';

type Desfecho<T> = { ok: true; dados: T } | { ok: false; titulo?: string; mensagem: string };

/** A classe de cada situação; o NOME dela vem do dicionário (`previa.situacao`). */
const SITUACAO: Record<PreviaDaImportacao['contas'][number]['situacao'], string> = {
  importar: 'badge badge--go',
  'ja-existe': 'badge',
  'sem-provedor': 'badge badge--caution',
};

/** `semResposta` é a falha de quem não teve resposta do servidor, já no idioma da tela. */
async function enviar<T>(arquivo: File, etapa: 'previa' | 'aplicar', semResposta: { titulo: string; mensagem: string }, escolha?: object): Promise<Desfecho<T>> {
  const fd = new FormData();
  fd.set('arquivo', arquivo);
  fd.set('etapa', etapa);
  if (escolha) fd.set('escolha', JSON.stringify(escolha));
  try {
    const r = await fetch('/api/painel/importar-9router', { method: 'POST', body: fd, headers: { 'x-mr-painel': '1' } });
    return (await r.json()) as Desfecho<T>;
  } catch {
    return { ok: false, ...semResposta };
  }
}

export function ImportarDo9router({ podeCriarChave }: { podeCriarChave: boolean }) {
  const t = useTextos(textosDasConfiguracoes).importar;
  const c = useTextos(textosComuns);
  const { plural } = useFormato();
  const { TIPO_DE_PROVEDOR, identificacao } = useRotulos();
  const roteador = useRouter();
  const { mostrar, conferir, confirmar } = useResultado();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<PreviaDaImportacao | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [combos, setCombos] = useState(true);
  const [gerarChave, setGerarChave] = useState(podeCriarChave);
  const [lendo, setLendo] = useState(false);
  const [importando, setImportando] = useState(false);

  async function ler(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget) || !arquivo) return;
    setLendo(true);
    const r = await enviar<{ etapa: 'previa'; previa: PreviaDaImportacao }>(arquivo, 'previa', t.semResposta);
    setLendo(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoLeu, mensagem: r.mensagem });
    setPrevia(r.dados.previa);
    setMarcadas(new Set(r.dados.previa.contas.filter((c) => c.situacao === 'importar').map((c) => c.origemId)));
    setCombos(r.dados.previa.combos.some((c) => c.situacao === 'importar'));
  }

  async function importar() {
    if (!arquivo || !previa) return;
    const n = marcadas.size;
    const sim = await confirmar({
      titulo: t.confirmacao.pergunta(plural(n, ...c.plural.conta)),
      mensagem: t.confirmacao.consequencia(combos),
      rotulo: t.confirmacao.rotulo,
    });
    if (!sim) return;
    setImportando(true);
    const r = await enviar<{ etapa: 'aplicar'; resultado: ResultadoDaImportacao }>(arquivo, 'aplicar', t.semResposta, { contas: [...marcadas], combos, gerarChave: gerarChave && podeCriarChave });
    setImportando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.naoFoi, mensagem: r.mensagem });
    const res = r.dados.resultado;
    setPrevia(null);
    setArquivo(null);
    mostrar({
      ok: true,
      titulo: t.concluida.titulo,
      mensagem: (
        <div className="stack-3">
          <p>
            {t.concluida.resumo(
              plural(res.contas.length, ...t.contaImportada),
              res.provedoresNovos.length ? `${plural(res.provedoresNovos.length, ...t.provedorNovo)} (${res.provedoresNovos.map((p) => `${p}/`).join(', ')})` : null,
              res.combos.length ? `${plural(res.combos.length, ...c.plural.combo)} (${res.combos.join(', ')})` : null,
            )}
          </p>
          {res.chave ? (
            <>
              <p>
                {t.concluida.chaveNovaAntes} <strong>{res.chave.nome}</strong>
                {t.concluida.chaveNovaDepois}
              </p>
              <CopiaEmLinha texto={res.chave.valor} rotulo={t.concluida.copiarChave} />
            </>
          ) : null}
          {res.falhas.length ? <p className="t-sm t-caution">{res.falhas.join(' ')}</p> : null}
        </div>
      ),
    });
    roteador.refresh();
  }

  const importaveis = previa?.contas.filter((c) => c.situacao === 'importar') ?? [];

  return (
    <div className="stack-6">
      <form className="card" noValidate onSubmit={ler}>
        <header className="card__head">
          <div className="card__title">
            <h2>{t.titulo}</h2>
            <p>{t.texto}</p>
          </div>
        </header>
        <div className="card__body stack-4">
          <div className="field">
            <label htmlFor="imp-arquivo">
              {t.arquivo} <span className="field__req">*</span>
            </label>
            <input
              className="input"
              id="imp-arquivo"
              type="file"
              accept=".sqlite,.sqlite3,.db"
              required
              onChange={(e) => {
                setArquivo(e.currentTarget.files?.[0] ?? null);
                setPrevia(null);
              }}
            />
            <span className="field__hint">{rico(t.arquivoDica)}</span>
          </div>
        </div>
        <div className="card__foot card__foot--actions">
          <button type="submit" className="btn" disabled={lendo}>
            <Icone nome="upload" />
            {lendo ? t.lendo : t.ler}
          </button>
        </div>
      </form>

      {previa ? (
        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>
                {t.previa.titulo}
                {previa.versao ? ` · ${t.previa.daVersao(previa.versao)}` : ''}
              </h2>
              <p>{t.previa.texto(plural(importaveis.length, ...t.previa.podeEntrar))}</p>
            </div>
          </header>
          <div className="card__body stack-4">
            {previa.avisos.map((a) => (
              <div key={a} className="callout callout--caution">
                <Icone nome="alert" />
                <div className="callout__body">
                  <span>{a}</span>
                </div>
              </div>
            ))}
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>
                      <span className="sr-only">{t.previa.colunas.importar}</span>
                    </th>
                    <th>{t.previa.colunas.conta}</th>
                    <th>{t.previa.colunas.entraComo}</th>
                    <th>{t.previa.colunas.tipo}</th>
                    <th>{t.previa.colunas.situacao}</th>
                  </tr>
                </thead>
                <tbody>
                  {previa.contas.map((c) => (
                    <tr key={c.origemId}>
                      <td className="min">
                        <input
                          type="checkbox"
                          aria-label={t.previa.importarConta(c.rotulo)}
                          disabled={c.situacao !== 'importar'}
                          checked={marcadas.has(c.origemId)}
                          onChange={(e) => {
                            const nova = new Set(marcadas);
                            if (e.currentTarget.checked) nova.add(c.origemId);
                            else nova.delete(c.origemId);
                            setMarcadas(nova);
                          }}
                        />
                      </td>
                      <td>
                        <span className="cell-main">
                          <strong>{c.rotulo}</strong>
                          <span>
                            {c.provedor}
                            {c.identificacao !== c.rotulo ? ` · ${identificacao(c.identificacao)}` : ''}
                          </span>
                        </span>
                      </td>
                      <td className="t-mono t-sm">{c.prefixo && c.alias ? `${c.prefixo}@${c.alias}` : '—'}</td>
                      <td className="t-sm">{c.tipo === 'oauth' || c.tipo === 'apikey' ? (TIPO_DE_PROVEDOR[c.tipo]?.rotulo ?? c.tipo) : c.tipo}</td>
                      <td>
                        <span className={SITUACAO[c.situacao]}>{t.previa.situacao[c.situacao]}</span>
                        {c.situacao === 'importar' && !c.ativa ? <span className="t-xs t-faint"> {t.previa.entraPausada}</span> : null}
                        {c.motivo ? <div className="t-xs t-faint">{c.motivo}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {previa.provedores.length ? (
              <div className="stack-2">
                <span className="t-label">{t.previa.provedores}</span>
                <div className="chip-list">
                  {previa.provedores.map((p) => (
                    <span key={p.prefixo} className="chip" title={p.proprios.length || p.desligados.length ? t.previa.modelosDoProvedor(p.proprios.length, p.desligados.length) : undefined}>
                      <span className="t-mono">{p.prefixo}/</span>
                      <span>
                        {p.nome}
                        {p.novo ? ` · ${t.previa.novo(plural(p.modelos, ...c.plural.modelo))}` : ` · ${t.previa.jaExiste}`}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {previa.combos.length ? (
              <div className="stack-2">
                <label className="check">
                  <input type="checkbox" checked={combos} disabled={!previa.combos.some((c) => c.situacao === 'importar')} onChange={(e) => setCombos(e.currentTarget.checked)} />
                  {t.previa.importarOsCombos}
                </label>
                <ul className="stack-2">
                  {previa.combos.map((c) => (
                    <li key={c.id} className="stack-2">
                      <span>
                        <strong className="t-mono">{c.id}</strong>
                        {c.situacao === 'ja-existe' ? <> <span className="badge">{t.previa.jaExiste}</span></> : c.situacao === 'sem-estagio' ? <> <span className="badge badge--caution">{t.previa.semEstagio}</span></> : null}
                        <span className="t-sm t-muted"> {c.estagios.map((e, i) => `${i + 1}. ${e.prefixo}/${e.modelo}`).join(' → ')}</span>
                      </span>
                      {c.ignorados.length ? <span className="t-xs t-faint">{t.previa.fora(c.ignorados.map((i) => `${i.ref} (${i.motivo})`).join('; '))}</span> : null}
                      {c.aviso ? <span className="t-xs t-faint">{c.aviso}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {podeCriarChave ? (
              <label className="check">
                <input type="checkbox" checked={gerarChave} onChange={(e) => setGerarChave(e.currentTarget.checked)} />
                {t.previa.gerarChave}
              </label>
            ) : null}

            {previa.ficaDeFora.length ? (
              <div className="stack-2">
                <span className="t-label">{t.previa.naoVem}</span>
                <ul className="t-sm t-muted stack-2">
                  {previa.ficaDeFora.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <div className="card__foot card__foot--actions">
            <button type="button" className="btn btn--primary" disabled={importando || (!marcadas.size && !combos)} onClick={importar}>
              <Icone nome="download" />
              {importando ? t.importando : marcadas.size ? t.importarContas(plural(marcadas.size, ...c.plural.conta)) : t.previa.importarOsCombos}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
