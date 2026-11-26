'use client';
// Cartão de uma ferramenta e a gaveta que gera o perfil isolado dela. Nada é gravado: é texto para colar no terminal
// da própria máquina (o roteador roda num servidor e não alcança o PC de ninguém). Ver `src/lib/perfis.ts`.
import Link from 'next/link';
import { useState } from 'react';
import { BlocoDeCodigo } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { passosDoPerfil, type Ferramenta, type Sistema } from '@/lib/perfis';

type Chave = { id: string; nome: string; mascara: string };

export function CartaoDaFerramenta({ ferramenta: f, chaves, modelos, origem, sistemaPadrao }: { ferramenta: Ferramenta; chaves: Chave[]; modelos: string[]; origem: string; sistemaPadrao: Sistema }) {
  const [aberto, setAberto] = useState(false);
  // Chave com o nome da ferramenta, se houver (uma chave por ferramenta: revoga uma sem derrubar as outras).
  const sugerida = chaves.find((k) => k.nome.toLowerCase().includes(f.nome.toLowerCase().split(' ')[0]!)) ?? chaves[0];
  const [chaveId, setChaveId] = useState(sugerida?.id ?? '');
  const [modelo, setModelo] = useState(modelos[0] ?? '');
  const [modeloRapido, setModeloRapido] = useState('');
  const [sistema, setSistema] = useState<Sistema>(sistemaPadrao);
  const chave = chaves.find((k) => k.id === chaveId);
  const passos = passosDoPerfil(f.id, { origem, modelo, modeloRapido, sistema, mascaraDaChave: chave?.mascara ?? 'mr_live_…' });
  const rotuloId = `perfil-${f.id}`;

  return (
    <article className="card tool-card">
      <div className="card__head">
        <span className="mono-badge mono-badge--lg" style={{ ['--h' as string]: f.cor }} aria-hidden="true">
          {f.sigla}
        </span>
        <div className="card__title">
          <h3>{f.nome}</h3>
          <p>{f.formato}</p>
        </div>
      </div>
      <div className="card__body">
        <span className="t-sm t-muted">{f.tipo === 'perfil' ? 'Perfil isolado: pasta própria e um comando para abrir.' : 'Endereço, chave e modelo para colar na tela dela.'}</span>
      </div>
      <div className="card__foot card__foot--actions">
        <button type="button" className={`btn btn--sm${f.tipo === 'perfil' ? ' btn--primary' : ''}`} onClick={() => setAberto(true)}>
          {f.tipo === 'perfil' ? 'Gerar perfil' : 'Ver o que colar'}
        </button>
      </div>

      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} classe="sheet sheet--wide" rotuloId={rotuloId}>
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{f.tipo === 'perfil' ? `Perfil do ${f.nome}` : `Configurar o ${f.nome}`}</h2>
            <p>Formato {f.formato}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={() => setAberto(false)}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          {!chaves.length ? (
            <div className="callout callout--caution">
              <Icone nome="key" />
              <div className="callout__body">
                <strong>Nenhuma chave ativa.</strong>
                <span>
                  A ferramenta entra no roteador com uma chave de API. <Link className="link" href="/chaves/nova">Criar uma chave</Link>
                </span>
              </div>
            </div>
          ) : null}
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-chave`}>Chave usada pela ferramenta</label>
              <select className="select" id={`${rotuloId}-chave`} value={chaveId} onChange={(e) => setChaveId(e.currentTarget.value)} disabled={!chaves.length}>
                {chaves.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nome} ({k.mascara})
                  </option>
                ))}
              </select>
              <span className="field__hint">
                Prefira uma chave por ferramenta: dá para revogar uma sem derrubar as outras. <Link className="link" href="/chaves/nova">Criar uma chave</Link>
              </span>
            </div>
            <div className="field">
              <label htmlFor={`${rotuloId}-modelo`}>Modelo padrão</label>
              <input className="input input--mono" id={`${rotuloId}-modelo`} list={`${rotuloId}-modelos`} value={modelo} onChange={(e) => setModelo(e.currentTarget.value)} autoComplete="off" spellCheck={false} />
              <datalist id={`${rotuloId}-modelos`}>
                {modelos.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <span className="field__hint">Combo, modelo virtual ou modelo que a chave libera.</span>
            </div>
            {f.id === 'claude-code' ? (
              <div className="field">
                <label htmlFor={`${rotuloId}-rapido`}>Modelo das tarefas de fundo</label>
                <input className="input input--mono" id={`${rotuloId}-rapido`} list={`${rotuloId}-modelos`} value={modeloRapido} onChange={(e) => setModeloRapido(e.currentTarget.value)} placeholder="o mesmo do padrão" autoComplete="off" spellCheck={false} />
                <span className="field__hint">Título da sessão e resumos; um modelo barato basta.</span>
              </div>
            ) : null}
            {f.tipo === 'perfil' ? (
              <div className="field">
                <span className="field__label" id={`${rotuloId}-sis`}>
                  Terminal
                </span>
                <div className="seg" role="radiogroup" aria-labelledby={`${rotuloId}-sis`}>
                  {(
                    [
                      ['powershell', 'PowerShell'],
                      ['bash', 'bash / zsh'],
                    ] as const
                  ).map(([v, r]) => (
                    <label key={v}>
                      <input type="radio" name={`${rotuloId}-sistema`} value={v} checked={sistema === v} onChange={() => setSistema(v)} />
                      {r}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <ol className="stack-4 passos-do-perfil">
            {passos.map((p, i) => (
              <li key={p.titulo} className="stack-2">
                <h3 className="t-label">
                  {passos.length > 1 ? `${i + 1}. ` : ''}
                  {p.titulo}
                </h3>
                <p className="t-sm t-muted">{p.texto}</p>
                <BlocoDeCodigo titulo={p.arquivo ? `Cria ${p.arquivo}` : p.terminal ? 'Terminal' : 'Configuração'} codigo={p.codigo} terminal={p.terminal} />
              </li>
            ))}
          </ol>

          <div className="callout">
            <Icone nome="lock" />
            <div className="callout__body">
              <strong>{f.tipo === 'perfil' ? 'Nada global muda.' : 'A chave aparece mascarada.'}</strong>
              <span>
                {f.tipo === 'perfil'
                  ? 'A configuração da ferramenta continua a sua; o perfil mora numa pasta própria em ~/.marreira. Para desfazer, apague a pasta. A chave é digitada no terminal e fica num arquivo só dela, fora da configuração e do histórico.'
                  : 'O painel guarda só o hash da chave: cole o valor que você copiou ao criá-la. Perdeu? Gire a chave em Chaves de API.'}
              </span>
            </div>
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn btn--primary" onClick={() => setAberto(false)}>
            Fechar
          </button>
        </footer>
      </Dialogo>
    </article>
  );
}
