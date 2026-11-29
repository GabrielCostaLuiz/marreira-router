'use client';
// O campo de modelo do painel: o `Seletor` com busca, em fonte monoespaçada, agrupado pela fonte do nome (combo,
// modelo virtual, modelo, endereço direto de um provedor). Aceita um id que não está na lista: provedor que serve `*`
// atende qualquer modelo, e a edição não pode perder o que já estava gravado.
import { useMemo } from 'react';
import { useTextos } from '@/i18n/cliente';
import { textosDoSeletor } from '@/i18n/seletor';
import { Seletor, type PropsDoSeletor } from './seletor';
import { itensDasFontes, type FontesDeModelo, type OpcaoDoSeletor } from './seletor-lista';

export type { FontesDeModelo, ModeloParaEscolher } from './seletor-lista';

type Props = Omit<PropsDoSeletor, 'opcoes' | 'mono' | 'comBusca' | 'valorLivre'> & {
  fontes: FontesDeModelo;
  /** Opções antes dos grupos ("Nenhum", "Automático"). */
  antes?: readonly OpcaoDoSeletor[];
  /** Só o que está na lista: sem "Usar <texto>". */
  soDaLista?: boolean;
};

export function SeletorDeModelo({ fontes, antes, soDaLista, ...resto }: Props) {
  const t = useTextos(textosDoSeletor);
  const opcoes = useMemo(() => [...(antes ?? []), ...itensDasFontes(fontes, t.fontes)], [antes, fontes, t]);
  return <Seletor {...resto} opcoes={opcoes} mono comBusca valorLivre={!soDaLista} />;
}
