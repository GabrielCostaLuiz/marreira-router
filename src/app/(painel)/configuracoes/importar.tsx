'use client';
// Aba Importar: o data.sqlite de um 9router vira provedores, contas e combos daqui. Ler o arquivo mostra a prévia NA
// TELA (é consulta); importar pede confirmação e responde num modal, com a chave nova mostrada uma vez. Nada aqui chama
// provedor: as credenciais vão cifradas para o cofre como vieram.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { plural } from '@/lib/formato';
import type { PreviaDaImportacao, ResultadoDaImportacao } from '@/server/importar/nove-router';

type Desfecho<T> = { ok: true; dados: T } | { ok: false; titulo?: string; mensagem: string };

const SITUACAO: Record<PreviaDaImportacao['contas'][number]['situacao'], { rotulo: string; classe: string }> = {
  importar: { rotulo: 'Vai entrar', classe: 'badge badge--go' },
  'ja-existe': { rotulo: 'Já existe', classe: 'badge' },
  'sem-provedor': { rotulo: 'Fica de fora', classe: 'badge badge--caution' },
};

async function enviar<T>(arquivo: File, etapa: 'previa' | 'aplicar', escolha?: object): Promise<Desfecho<T>> {
  const fd = new FormData();
  fd.set('arquivo', arquivo);
  fd.set('etapa', etapa);
  if (escolha) fd.set('escolha', JSON.stringify(escolha));
  try {
    const r = await fetch('/api/painel/importar-9router', { method: 'POST', body: fd, headers: { 'x-mr-painel': '1' } });
    return (await r.json()) as Desfecho<T>;
  } catch {
    return { ok: false, titulo: 'Sem resposta do servidor', mensagem: 'Confira a conexão e tente de novo.' };
  }
}

export function ImportarDo9router({ podeCriarChave }: { podeCriarChave: boolean }) {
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
    const r = await enviar<{ etapa: 'previa'; previa: PreviaDaImportacao }>(arquivo, 'previa');
    setLendo(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não deu para ler o arquivo', mensagem: r.mensagem });
    setPrevia(r.dados.previa);
    setMarcadas(new Set(r.dados.previa.contas.filter((c) => c.situacao === 'importar').map((c) => c.origemId)));
    setCombos(r.dados.previa.combos.some((c) => c.situacao === 'importar'));
  }

  async function importar() {
    if (!arquivo || !previa) return;
    const n = marcadas.size;
    const sim = await confirmar({
      titulo: `Importar ${plural(n, 'conta', 'contas')}?`,
      mensagem: `As credenciais vão cifradas para o cofre e nenhum provedor é chamado agora.${combos ? ' Os combos marcados entram junto.' : ''} Para desfazer, exclua as contas em Provedores.`,
      rotulo: 'Importar',
    });
    if (!sim) return;
    setImportando(true);
    const r = await enviar<{ etapa: 'aplicar'; resultado: ResultadoDaImportacao }>(arquivo, 'aplicar', { contas: [...marcadas], combos, gerarChave: gerarChave && podeCriarChave });
    setImportando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível importar', mensagem: r.mensagem });
    const res = r.dados.resultado;
    setPrevia(null);
    setArquivo(null);
    mostrar({
      ok: true,
      titulo: 'Importação concluída',
      mensagem: (
        <div className="stack-3">
          <p>
            {plural(res.contas.length, 'conta importada', 'contas importadas')}
            {res.provedoresNovos.length ? `, ${plural(res.provedoresNovos.length, 'provedor novo', 'provedores novos')} (${res.provedoresNovos.map((p) => `${p}/`).join(', ')})` : ''}
            {res.combos.length ? ` e ${plural(res.combos.length, 'combo', 'combos')} (${res.combos.join(', ')})` : ''}. As contas levam a etiqueta “importada”.
          </p>
          {res.chave ? (
            <>
              <p>
                Chave nova <strong>{res.chave.nome}</strong>, mostrada só agora:
              </p>
              <CopiaEmLinha texto={res.chave.valor} rotulo="Copiar a chave nova" />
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
            <h2>Importar do 9router</h2>
            <p>Provedores, contas e combos de um 9router entram aqui. Primeiro uma prévia; nada muda até você confirmar.</p>
          </div>
        </header>
        <div className="card__body stack-4">
          <div className="field">
            <label htmlFor="imp-arquivo">
              Banco do 9router (data.sqlite) <span className="field__req">*</span>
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
            <span className="field__hint">
              No Windows fica em <code>%APPDATA%\9router\db\data.sqlite</code>; no Linux, em <code>~/.9router/db/data.sqlite</code>. Feche o 9router antes de copiar: o que ainda estiver só no arquivo <code>-wal</code> não vem.
            </span>
          </div>
        </div>
        <div className="card__foot card__foot--actions">
          <button type="submit" className="btn" disabled={lendo}>
            <Icone nome="upload" />
            {lendo ? 'Lendo…' : 'Ler o arquivo'}
          </button>
        </div>
      </form>

      {previa ? (
        <section className="card">
          <header className="card__head">
            <div className="card__title">
              <h2>Prévia{previa.versao ? ` · 9router ${previa.versao}` : ''}</h2>
              <p>{plural(importaveis.length, 'conta pode entrar', 'contas podem entrar')}. Desmarque o que não quiser trazer.</p>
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
                      <span className="sr-only">Importar</span>
                    </th>
                    <th>Conta no 9router</th>
                    <th>Entra como</th>
                    <th>Tipo</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {previa.contas.map((c) => (
                    <tr key={c.origemId}>
                      <td className="min">
                        <input
                          type="checkbox"
                          aria-label={`Importar ${c.rotulo}`}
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
                            {c.identificacao !== c.rotulo ? ` · ${c.identificacao}` : ''}
                          </span>
                        </span>
                      </td>
                      <td className="t-mono t-sm">{c.prefixo && c.alias ? `${c.prefixo}@${c.alias}` : '—'}</td>
                      <td className="t-sm">{c.tipo === 'oauth' ? 'Assinatura' : c.tipo === 'apikey' ? 'Chave de API' : c.tipo}</td>
                      <td>
                        <span className={SITUACAO[c.situacao].classe}>{SITUACAO[c.situacao].rotulo}</span>
                        {c.situacao === 'importar' && !c.ativa ? <span className="t-xs t-faint"> entra pausada</span> : null}
                        {c.motivo ? <div className="t-xs t-faint">{c.motivo}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {previa.provedores.length ? (
              <div className="stack-2">
                <span className="t-label">Provedores</span>
                <div className="chip-list">
                  {previa.provedores.map((p) => (
                    <span key={p.prefixo} className="chip" title={p.proprios.length || p.desligados.length ? `${p.proprios.length} modelo(s) próprio(s), ${p.desligados.length} desligado(s)` : undefined}>
                      <span className="t-mono">{p.prefixo}/</span>
                      <span>
                        {p.nome}
                        {p.novo ? ` · novo, ${p.modelos} modelos` : ' · já existe'}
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
                  Importar os combos
                </label>
                <ul className="stack-2">
                  {previa.combos.map((c) => (
                    <li key={c.id} className="stack-2">
                      <span>
                        <strong className="t-mono">{c.id}</strong>
                        {c.situacao === 'ja-existe' ? <> <span className="badge">já existe</span></> : c.situacao === 'sem-estagio' ? <> <span className="badge badge--caution">sem estágio possível</span></> : null}
                        <span className="t-sm t-muted"> {c.estagios.map((e, i) => `${i + 1}. ${e.prefixo}/${e.modelo}`).join(' → ')}</span>
                      </span>
                      {c.ignorados.length ? <span className="t-xs t-faint">Fora: {c.ignorados.map((i) => `${i.ref} (${i.motivo})`).join('; ')}</span> : null}
                      {c.aviso ? <span className="t-xs t-faint">{c.aviso}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {podeCriarChave ? (
              <label className="check">
                <input type="checkbox" checked={gerarChave} onChange={(e) => setGerarChave(e.currentTarget.checked)} />
                Gerar uma chave de API nova que alcança as contas importadas
              </label>
            ) : null}

            {previa.ficaDeFora.length ? (
              <div className="stack-2">
                <span className="t-label">Não vem</span>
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
              {importando ? 'Importando…' : marcadas.size ? `Importar ${plural(marcadas.size, 'conta', 'contas')}` : 'Importar os combos'}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
