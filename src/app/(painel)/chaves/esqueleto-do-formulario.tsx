// Esqueleto do formulário de chave (nova e editar escopo): os cinco cartões da coluna principal com os rótulos de
// verdade e o resumo "Alcance desta chave" ao lado. A lista de provedores vem do banco: linhas em osso.
import type { ReactNode } from 'react';
import { EsqueletoDeBotao, EsqueletoDeCampos, Osso } from '@/components/esqueleto';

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

export function EsqueletoDoFormularioDaChave() {
  return (
    <div className="key-form">
      <div className="stack-6">
        <Cartao titulo="Identificação">
          <div className="form-grid">
            <EsqueletoDeCampos campos={[{ rotulo: 'Nome', dica: 1 }, 'Responsável']} />
          </div>
        </Cartao>
        <Cartao titulo="Contas que a chave alcança" descricao="Por provedor: nenhuma, todas, contas escolhidas ou por etiqueta. Some pools, se quiser.">
          <div className="scope-list">
            {[0, 1, 2, 3].map((i) => (
              <Osso key={i} bloco altura={66} />
            ))}
          </div>
          <Osso bloco altura={79} />
        </Cartao>
        <Cartao titulo="Modelos e combos" descricao="Dentro das contas alcançadas, o que pode ser pedido.">
          <Osso largura={360} altura={40} redondo />
          <EsqueletoDeCampos campos={[{ rotulo: 'Modelo fixo', dica: 1 }]} />
        </Cartao>
        <Cartao titulo="Limites" descricao="Em branco, não limita.">
          <div className="form-grid">
            <EsqueletoDeCampos campos={['Requisições por minuto', 'Tokens por minuto', 'Requisições simultâneas', 'Teto por dia (US$)', { rotulo: 'Teto por mês (US$)', dica: 1 }, 'Ao atingir o teto']} />
          </div>
        </Cartao>
        <Cartao titulo="Segurança">
          <EsqueletoDeCampos campos={['Expira em', { rotulo: 'IPs e redes permitidos', area: true, dica: 1 }]} />
        </Cartao>
      </div>
      <aside className="key-aside">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Alcance desta chave</h2>
              <p>Atualiza enquanto você marca.</p>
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
