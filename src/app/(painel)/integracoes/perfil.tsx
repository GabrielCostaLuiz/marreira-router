'use client';
// Cartão de uma ferramenta e a gaveta que gera o perfil isolado dela. Nada é gravado: é texto para colar no terminal
// da própria máquina (o roteador roda num servidor e não alcança o PC de ninguém). Ver `src/lib/perfis.ts`.
import Link from 'next/link';
import { useState } from 'react';
import { BlocoDeCodigo } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { primeiroDasFontes, type FontesDeModelo } from '@/components/seletor-lista';
import { useIdioma, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasIntegracoes } from '@/i18n/integracoes';
import { passosDoPerfil, type Ferramenta, type Sistema } from '@/lib/perfis';
import { MolduraDaFerramenta } from './moldura';

type Chave = { id: string; nome: string; mascara: string };

export function CartaoDaFerramenta({ ferramenta: f, chaves, modelos, origem, sistemaPadrao }: { ferramenta: Ferramenta; chaves: Chave[]; modelos: FontesDeModelo; origem: string; sistemaPadrao: Sistema }) {
  const t = useTextos(textosDasIntegracoes);
  const c = useTextos(textosComuns);
  const idioma = useIdioma();
  const [aberto, setAberto] = useState(false);
  // Chave com o nome da ferramenta, se houver (uma chave por ferramenta: revoga uma sem derrubar as outras).
  const sugerida = chaves.find((k) => k.nome.toLowerCase().includes(f.nome.toLowerCase().split(' ')[0]!)) ?? chaves[0];
  const [chaveId, setChaveId] = useState(sugerida?.id ?? '');
  const [modelo, setModelo] = useState(() => primeiroDasFontes(modelos));
  const [modeloRapido, setModeloRapido] = useState('');
  const [sistema, setSistema] = useState<Sistema>(sistemaPadrao);
  const chave = chaves.find((k) => k.id === chaveId);
  const passos = passosDoPerfil(f.id, { origem, modelo, modeloRapido, sistema, mascaraDaChave: chave?.mascara ?? t.gaveta.chaveDeExemplo }, idioma);
  const rotuloId = `perfil-${f.id}`;

  return (
    <MolduraDaFerramenta
      ferramenta={f}
      descricao={t.moldura[f.tipo]}
      acao={
        <button type="button" className={`btn btn--sm${f.tipo === 'perfil' ? ' btn--primary' : ''}`} onClick={() => setAberto(true)}>
          {f.tipo === 'perfil' ? t.cartao.gerarPerfil : t.cartao.verOQueColar}
        </button>
      }
    >
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} classe="sheet sheet--wide" rotuloId={rotuloId}>
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{f.tipo === 'perfil' ? t.gaveta.tituloDoPerfil(f.nome) : t.gaveta.tituloDeConfigurar(f.nome)}</h2>
            <p>{t.gaveta.formato(f.formato)}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={() => setAberto(false)}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          {!chaves.length ? (
            <div className="callout callout--caution">
              <Icone nome="key" />
              <div className="callout__body">
                <strong>{t.gaveta.semChave}</strong>
                <span>
                  {t.gaveta.semChaveTexto}{' '}
                  <Link className="link" href="/chaves/nova">
                    {t.gaveta.criarChave}
                  </Link>
                </span>
              </div>
            </div>
          ) : null}
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-chave`}>{t.gaveta.chave}</label>
              <Seletor id={`${rotuloId}-chave`} valor={chaveId} aoMudar={setChaveId} desabilitado={!chaves.length} opcoes={chaves.map((k) => ({ valor: k.id, rotulo: `${k.nome} (${k.mascara})` }))} />
              <span className="field__hint">
                {t.gaveta.chaveDica}{' '}
                <Link className="link" href="/chaves/nova">
                  {t.gaveta.criarChave}
                </Link>
              </span>
            </div>
            <div className="field">
              <label htmlFor={`${rotuloId}-modelo`}>{t.gaveta.modelo}</label>
              <SeletorDeModelo id={`${rotuloId}-modelo`} valor={modelo} aoMudar={setModelo} fontes={modelos} />
              <span className="field__hint">{t.gaveta.modeloDica}</span>
            </div>
            {f.id === 'claude-code' ? (
              <div className="field">
                <label htmlFor={`${rotuloId}-rapido`}>{t.gaveta.modeloRapido}</label>
                <SeletorDeModelo id={`${rotuloId}-rapido`} valor={modeloRapido} aoMudar={setModeloRapido} antes={[{ valor: '', rotulo: t.gaveta.omesmoDoPadrao }]} fontes={modelos} />
                <span className="field__hint">{t.gaveta.modeloRapidoDica}</span>
              </div>
            ) : null}
            {f.tipo === 'perfil' ? (
              <div className="field">
                <span className="field__label" id={`${rotuloId}-sis`}>
                  {t.gaveta.terminal}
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
                <BlocoDeCodigo titulo={p.arquivo ? t.gaveta.criaArquivo(p.arquivo) : p.terminal ? t.gaveta.terminal : t.gaveta.configuracao} codigo={p.codigo} terminal={p.terminal} />
              </li>
            ))}
          </ol>

          <div className="callout">
            <Icone nome="lock" />
            <div className="callout__body">
              <strong>{f.tipo === 'perfil' ? t.gaveta.nadaGlobal : t.gaveta.chaveMascarada}</strong>
              <span>{f.tipo === 'perfil' ? t.gaveta.nadaGlobalTexto : t.gaveta.chaveMascaradaTexto}</span>
            </div>
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn btn--primary" onClick={() => setAberto(false)}>
            {c.fechar}
          </button>
        </footer>
      </Dialogo>
    </MolduraDaFerramenta>
  );
}
