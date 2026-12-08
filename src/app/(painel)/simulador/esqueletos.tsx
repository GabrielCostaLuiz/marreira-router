// Esqueleto de cada aba do Simulador (Rota e Conversa de teste): o loading.tsx usa o da aba pedida na URL; as abas, o
// do destino enquanto o servidor responde. Texto fixo (rótulo de campo, título de cartão) no idioma de quem pediu, por
// isso é função.
import type { ReactNode } from 'react';
import { EsqueletoDeBotao, EsqueletoDeCampos, EsqueletoDeLinhas, Osso } from '@/components/esqueleto';
import type { TextosDoSimulador } from '@/i18n/pt/simulador';

/** Busca, imagem e vídeo têm o mesmo corpo: o cartão do formulário (rótulos de verdade) e o do resultado (osso). */
function esqueletoDeMidia(c: { titulo: string; texto: string; campos: Array<string | { rotulo: string; dica?: number }>; resultado: { titulo: string; texto: string } }): ReactNode {
  return (
    <div className="play-grid">
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{c.titulo}</h2>
            <p>{c.texto}</p>
          </div>
        </div>
        <div className="card__body stack-4">
          <Osso bloco altura={44} />
          <EsqueletoDeCampos campos={c.campos} />
          <EsqueletoDeBotao largura={140} />
        </div>
      </section>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{c.resultado.titulo}</h2>
            <p>{c.resultado.texto}</p>
          </div>
        </div>
        <div className="card__body">
          <Osso bloco altura={194} />
        </div>
      </section>
    </div>
  );
}

export function esqueletosDoSimulador(t: TextosDoSimulador): Record<string, ReactNode> {
  const f = t.formulario;
  return {
    busca: esqueletoDeMidia({ titulo: t.busca.titulo, texto: t.busca.texto, campos: [t.busca.provedor, t.busca.consulta], resultado: t.busca.resultados }),
    imagem: esqueletoDeMidia({ titulo: t.imagem.titulo, texto: t.imagem.texto, campos: [t.imagem.modelo, t.imagem.descricao], resultado: t.imagem.resultado }),
    video: esqueletoDeMidia({ titulo: t.video.titulo, texto: t.video.texto, campos: [t.video.modelo, t.video.descricao], resultado: t.video.resultado }),
    rota: (
      <div className="sim-grid">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{f.titulo}</h2>
              <p>{f.texto}</p>
            </div>
          </div>
          <div className="card__body">
            <div className="form">
              <EsqueletoDeCampos campos={[f.chave, { rotulo: f.modelo, dica: 2 }]} />
              <div className="form-grid">
                <EsqueletoDeCampos campos={[f.cliente, f.tokens, f.contas, f.sessao, { rotulo: f.ip, dica: 1 }]} />
              </div>
              <div className="row row-wrap">
                <Osso largura={110} altura={20} />
                <Osso largura={140} altura={20} />
              </div>
              <div className="stack-2">
                <span className="t-label">{f.exemplos}</span>
                <div className="chip-list">
                  {[90, 120, 150, 110, 96, 130].map((l, i) => (
                    <Osso key={i} largura={l} altura={30} redondo />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="card__foot card__foot--actions">
            <EsqueletoDeBotao largura={140} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.resultado.titulo}</h2>
              <p>
                <Osso largura="min(40ch, 80%)" />
              </p>
            </div>
          </div>
          <div className="card__body">
            <div className="stack-6">
              <Osso bloco altura={96} />
              <section className="stack-3">
                <h3 className="t-label">{t.resultado.passoAPasso}</h3>
                <EsqueletoDeLinhas quantidade={6} />
              </section>
              <Osso bloco altura={180} />
            </div>
          </div>
        </section>
      </div>
    ),
    conversa: (
      <div className="play-grid">
        <section className="card play">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.conversa.titulo}</h2>
              <p>{t.conversa.texto}</p>
            </div>
            <div className="row row-wrap play__alvo">
              <Osso largura={160} altura={32} redondo />
              <Osso largura={220} altura={32} redondo />
            </div>
          </div>
          <div className="card__body play__log">
            <Osso largura="70%" />
          </div>
          <div className="play__input">
            <span className="sk-campo grow" style={{ minHeight: 64 }} aria-hidden="true" />
            <EsqueletoDeBotao largura={110} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.conversa.ultima.titulo}</h2>
              <p>{t.conversa.ultima.texto}</p>
            </div>
          </div>
          <div className="card__body">
            <Osso bloco altura={194} />
          </div>
        </section>
      </div>
    ),
  };
}
