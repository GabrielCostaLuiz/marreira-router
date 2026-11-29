// Formatação das telas (o `MR.fmt` do protótipo), por idioma: os números saem do `Intl` no `locale` do idioma e as
// palavras ("mil", "há", "dias") do dicionário (`src/i18n/pt/formato.ts`). Hora e data saem SEMPRE no fuso da
// instância: no Docker o servidor roda em UTC, e "14:30" sem fuso sairia errado. Relativos ("há 5 min") recebem o
// "agora" de quem chama, para a mesma tela não misturar dois instantes.
//
// Quem usa: `await formatoDoPedido()` no servidor, `useFormato()` no navegador (os dois de `src/i18n/`). As funções
// soltas do fim do arquivo são o formato em pt-BR, para as telas que ainda não foram traduzidas.
import { textosDoFormato } from '@/i18n/formato';
import { LOCALE, type Idioma } from '@/i18n/idioma';

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

const instante = (t: Date | number) => (typeof t === 'number' ? t : t.getTime());

function criar(idioma: Idioma) {
  const local = LOCALE[idioma];
  const t = textosDoFormato[idioma];
  const nf = new Intl.NumberFormat(local);
  const nf1 = new Intl.NumberFormat(local, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  // Abreviado: uma casa só quando ela não é zero ("1,5 mil", mas "2 mil").
  const curto = new Intl.NumberFormat(local, { maximumFractionDigits: 1 });
  const usd = new Intl.NumberFormat(local, { style: 'currency', currency: 'USD' });
  const usd4 = new Intl.NumberFormat(local, { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });

  const num = (n: number | null | undefined) => nf.format(Math.round(n ?? 0));
  const dec = (n: number | null | undefined) => nf1.format(n ?? 0);
  const plural = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

  function tokens(n: number | null | undefined): string {
    const v = n ?? 0;
    if (v < 1000) return nf.format(v);
    if (v < 1e6) return t.mil(curto.format(v / 1e3));
    if (v < 1e9) return t.milhao(curto.format(v / 1e6));
    return t.bilhao(curto.format(v / 1e9));
  }

  /** Dólares; valores pequenos (custo de uma requisição) ganham até 4 casas. */
  const dinheiro = (n: number | null | undefined) => {
    const v = n ?? 0;
    return v !== 0 && Math.abs(v) < 0.01 ? usd4.format(v) : usd.format(v);
  };
  const pct = (n: number, casas: 0 | 1 = 0) => `${casas === 0 ? nf.format(Math.round(n)) : nf1.format(n)}%`;
  // Milissegundo inteiro: percentil vem fracionado do banco ("26,75 ms" não diz nada a mais que "27 ms"). Zero e
  // ausente viram "—" (sem medida); o eixo de gráfico, que precisa do zero, formata o próprio.
  const ms = (n: number | null | undefined) => (!n ? '—' : n < 999.5 ? `${nf.format(Math.round(n))} ms` : `${nf1.format(n / 1000)} s`);

  /** Duração legível: "menos de 1 min", "12 min", "3 h 5 min", "2 dias 4 h". */
  function duracao(intervalo: number): string {
    const d = Math.abs(intervalo);
    if (d < MIN) return t.menosDeUmMinuto;
    // Arredonda o TOTAL antes de dividir: "23 h 60 min" e "1 dia 24 h" não existem.
    const minutos = Math.round(d / MIN);
    if (minutos < 60) return t.minutos(minutos);
    if (minutos < 24 * 60) return t.horas(Math.floor(minutos / 60), minutos % 60);
    // A partir de 4 dias as horas somem do texto, então o dia arredonda ("90 dias" para uma chave criada agora).
    if (d >= 4 * DIA) return t.dias(Math.round(d / DIA), 0);
    const horas = Math.round(d / HORA);
    return t.dias(Math.floor(horas / 24), horas % 24);
  }

  function ha(quando: Date | number | null | undefined, agora: number): string {
    if (quando == null) return t.nunca;
    const d = agora - instante(quando);
    return d < 45_000 ? t.agora : t.ha(duracao(d));
  }

  function daqui(quando: Date | number | null | undefined, agora: number): string {
    if (quando == null) return '—';
    const d = instante(quando) - agora;
    return d <= 0 ? t.jaPassou : t.em(duracao(d));
  }

  /** Datas e horas no fuso da instância (`Settings.prefs.tz`). Relógio de 24 h nos dois idiomas: é tela de operação. */
  function noFuso(fuso: string) {
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(local, { timeZone: fuso, hourCycle: 'h23', ...o });
    const hora = f({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const hm = f({ hour: '2-digit', minute: '2-digit' });
    const dia = f({ day: '2-digit', month: '2-digit' });
    const longa = f({ day: '2-digit', month: 'short', year: 'numeric' });
    const diaHora = f({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return {
      hora: (x: Date | number) => hora.format(instante(x)),
      hm: (x: Date | number) => hm.format(instante(x)),
      dia: (x: Date | number) => dia.format(instante(x)),
      dataLonga: (x: Date | number) => longa.format(instante(x)),
      diaHora: (x: Date | number) => diaHora.format(instante(x)),
    };
  }

  return { idioma, num, dec, plural, tokens, dinheiro, pct, ms, duracao, ha, daqui, noFuso };
}

export type Formato = ReturnType<typeof criar>;
export type Datas = ReturnType<Formato['noFuso']>;

const prontos = new Map<Idioma, Formato>();

/** O formatador de um idioma (montado uma vez: criar um `Intl` custa). */
export function formatoDe(idioma: Idioma): Formato {
  let f = prontos.get(idioma);
  if (!f) prontos.set(idioma, (f = criar(idioma)));
  return f;
}

// ─── Em pt-BR, para as telas que ainda não foram traduzidas ──────────────────────────────────────────────────────────
// Some quando a lista de dispensa do guard de texto solto zerar (Fase 6 do plano de idiomas).
export const { num, dec, plural, tokens, dinheiro, pct, ms, duracao, ha, daqui, noFuso } = formatoDe('pt-BR');
