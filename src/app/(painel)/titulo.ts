// O título da aba do navegador de cada tela do painel, no idioma de quem pediu. Uso, na página:
//   export const generateMetadata = tituloDaTela('pools');
import type { Metadata } from 'next';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDaCasca } from '@/i18n/casca';
import type { IdDoCabecalho } from '@/i18n/pt/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import type { IdDaTela } from './navegacao';

/** Tela do menu: o mesmo nome que ela tem na navegação. */
export const tituloDaTela =
  (id: IdDaTela) =>
  async (): Promise<Metadata> => ({ title: (await textosDe(textosDaCasca)).telas[id] });

/** Tela de dentro (nova chave, novo combo): o título do cabeçalho dela. */
export const tituloDoCabecalho =
  (id: IdDoCabecalho) =>
  async (): Promise<Metadata> => ({ title: (await textosDe(textosDosCabecalhos))[id].titulo });
