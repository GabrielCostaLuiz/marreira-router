// Esqueleto do formulário de chave (nova e editar escopo): os seis cartões da coluna principal com os rótulos de
// verdade e o resumo "Alcance desta chave" ao lado. A lista de provedores vem do banco: linhas em osso.
import type { ReactNode } from 'react';
import { EsqueletoDeBotao, EsqueletoDeCampos, Osso } from '@/components/esqueleto';
import { EsqueletoDaPoliticaDeCompressao } from '@/components/esqueleto-da-politica-de-compressao';
import { textosDasChaves } from '@/i18n/chaves';
import { textosComuns } from '@/i18n/comum';
import { textosDe } from '@/i18n/servidor';

function Cartao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{titulo}</h2>
          {descricao && <p>{descricao}</p>}
        </div>
      </div>
      <div className="card__body">{children}</div>
    </section>
  );
}

export async function EsqueletoDoFormularioDaChave() {
  const [{ formulario: f }, c] = await Promise.all([textosDe(textosDasChaves), textosDe(textosComuns)]);
  return (
    <div className="key-form">
      <div className="stack-6">
        <Cartao titulo={f.identificacao.titulo}>
          <div className="form-grid">
            <EsqueletoDeCampos campos={[{ rotulo: c.nome, dica: 1 }, f.identificacao.responsavel]} />
          </div>
        </Cartao>
        <Cartao titulo={f.contas.titulo} descricao={f.contas.texto}>
          <div className="scope-list">
            {[0, 1, 2, 3].map((i) => (
              <Osso key={i} bloco altura={66} />
            ))}
          </div>
          <Osso bloco altura={79} />
        </Cartao>
        <Cartao titulo={f.modelos.titulo} descricao={f.modelos.texto}>
          <Osso largura={360} altura={40} redondo />
          <EsqueletoDeCampos campos={[{ rotulo: f.modelos.fixo, dica: 1 }]} />
        </Cartao>
        <Cartao titulo={f.limites.titulo} descricao={f.limites.texto}>
          <div className="form-grid">
            <EsqueletoDeCampos campos={[f.limites.rpm, f.limites.tpm, f.limites.simultaneas, f.limites.tetoDia, { rotulo: f.limites.tetoMes, dica: 1 }, f.limites.aoAtingir]} />
          </div>
        </Cartao>
        <Cartao titulo={f.seguranca.titulo}>
          <EsqueletoDeCampos campos={[f.seguranca.expiraEm, { rotulo: f.seguranca.ips, area: true, dica: 1 }]} />
        </Cartao>
        <EsqueletoDaPoliticaDeCompressao nivel="chave" />
      </div>
      <aside className="key-aside">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{f.resumo.titulo}</h2>
              <p>{f.resumo.texto}</p>
            </div>
          </div>
          <div className="card__body">
            <Osso bloco altura={120} />
            <Osso bloco altura={102} />
          </div>
          <div className="card__foot card__foot--actions">
            <EsqueletoDeBotao largura={110} />
            <EsqueletoDeBotao largura={130} />
          </div>
        </section>
      </aside>
    </div>
  );
}
