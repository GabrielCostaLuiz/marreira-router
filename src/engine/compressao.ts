// Política do compressor: o que vale para UMA tentativa, e de onde veio. A cadeia, do mais específico ao mais geral:
// cabeçalho do pedido (só desliga) > chave > combo > provedor > instância. Cada campo herda sozinho: a chave pode ligar
// o modo e deixar o perfil com o combo. A conta não tem política própria: vale a do provedor dela. Pura: quem mexe no
// texto é `src/server/proxy/compressao/`.
import type { NivelDaRespostaConcisa, PerfilDeCompressao, PoliticaDaInstancia, PoliticaHerdavel } from './esquemas';

/** De onde veio um campo da política. */
export type OrigemDaPolitica = 'cabecalho' | 'chave' | 'combo' | 'provedor' | 'instancia';

export type PoliticaEfetiva = {
  modo: PoliticaDaInstancia['modo'];
  perfil: PerfilDeCompressao;
  concisa: NivelDaRespostaConcisa;
  origem: { modo: OrigemDaPolitica; perfil: OrigemDaPolitica; concisa: OrigemDaPolitica };
};

export type NiveisDaPolitica = {
  /** `X-MR-Compress: off`: o cliente pediu o corpo como ele mandou (nem compressão, nem resposta concisa). */
  desligadaNoPedido: boolean;
  chave: PoliticaHerdavel | null;
  combo: PoliticaHerdavel | null;
  provedor: PoliticaHerdavel | null;
  instancia: PoliticaDaInstancia;
};

/** A política que vale para a tentativa. */
export function politicaEfetiva(n: NiveisDaPolitica): PoliticaEfetiva {
  if (n.desligadaNoPedido) {
    return { modo: 'desligado', perfil: n.instancia.perfil, concisa: 'desligada', origem: { modo: 'cabecalho', perfil: 'instancia', concisa: 'cabecalho' } };
  }
  const niveis = [
    ['chave', n.chave],
    ['combo', n.combo],
    ['provedor', n.provedor],
  ] as const;
  const resolver = <C extends keyof PoliticaHerdavel>(campo: C): { valor: PoliticaDaInstancia[C]; origem: OrigemDaPolitica } => {
    for (const [origem, politica] of niveis) {
      const valor = politica?.[campo];
      if (valor && valor !== 'herdar') return { valor: valor as PoliticaDaInstancia[C], origem };
    }
    return { valor: n.instancia[campo], origem: 'instancia' };
  };
  const [modo, perfil, concisa] = [resolver('modo'), resolver('perfil'), resolver('concisa')];
  return { modo: modo.valor, perfil: perfil.valor, concisa: concisa.valor, origem: { modo: modo.origem, perfil: perfil.origem, concisa: concisa.origem } };
}
