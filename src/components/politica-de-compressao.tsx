'use client';
// Os três campos da política do compressor (modo, perfil, resposta concisa), iguais nos quatro lugares onde ela se define:
// instância, chave, combo e provedor. Fora da instância cada campo pode herdar, e a dica diz de onde e quanto vale hoje.
import type { PoliticaDaInstancia, PoliticaHerdavel } from '@/engine/esquemas';
import { useTextos } from '@/i18n/cliente';
import { textosDaCompressao } from '@/i18n/compressao';
import { rico } from '@/i18n/rico';
import { Seletor } from './seletor';

type Campo = keyof PoliticaHerdavel;

/** `nivel` ausente = a da instância, que é a base e não herda. `instancia` = o que vale lá. */
type Props =
  | { id: string; nivel?: undefined; valor: PoliticaDaInstancia; aoMudar: (p: PoliticaDaInstancia) => void; instancia?: undefined; desabilitado?: boolean }
  | { id: string; nivel: 'chave' | 'combo' | 'provedor'; valor: PoliticaHerdavel; aoMudar: (p: PoliticaHerdavel) => void; instancia: PoliticaDaInstancia; desabilitado?: boolean };

export function PoliticaDeCompressao({ id, nivel, valor, aoMudar, instancia, desabilitado }: Props) {
  const t = useTextos(textosDaCompressao);
  const textos: Record<Campo, { nomes: Record<string, string>; explica: Record<string, string> }> = {
    modo: { nomes: t.modo, explica: t.modoTexto },
    perfil: { nomes: t.perfil, explica: t.perfilTexto },
    concisa: { nomes: t.concisa, explica: t.concisaTexto },
  };
  const campo = (c: Campo) => {
    const { nomes, explica } = textos[c];
    const opcoes = Object.keys(nomes).map((v) => ({ valor: v, rotulo: nomes[v]!, descricao: explica[v]! }));
    const atual = valor[c];
    const hoje = instancia ? nomes[instancia[c]]!.toLowerCase() : '';
    return (
      <div className="field" key={c}>
        <label htmlFor={`${id}-${c}`}>{t.campos[c]}</label>
        <Seletor
          id={`${id}-${c}`}
          valor={atual}
          aoMudar={(v) => aoMudar({ ...valor, [c]: v } as never)}
          opcoes={nivel ? [{ valor: 'herdar', rotulo: t.herdar }, ...opcoes] : opcoes}
          desabilitado={desabilitado}
        />
        <span className="field__hint">{atual === 'herdar' && nivel ? t.herda[nivel](hoje) : explica[atual]}</span>
      </div>
    );
  };
  return (
    <div className="form">
      {campo('modo')}
      {campo('perfil')}
      {campo('concisa')}
      <p className="t-xs t-faint">{rico(t.cartao.nota)}</p>
    </div>
  );
}
