// Formatação pt-BR das telas (o `MR.fmt` do protótipo). Hora e data saem SEMPRE no fuso da instância: no Docker o
// servidor roda em UTC, e "14:30" sem fuso sairia errado. Relativos ("há 5 min") recebem o "agora" de quem chama,
// para a mesma tela não misturar dois instantes.
const nf = new Intl.NumberFormat('pt-BR');
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const usd = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' });
const usd4 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

const tirarZero = (s: string) => s.replace(/,0$/, '');

export const num = (n: number | null | undefined) => nf.format(Math.round(n ?? 0));
export const dec = (n: number | null | undefined) => nf1.format(n ?? 0);
export const plural = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

export function tokens(n: number | null | undefined): string {
  const v = n ?? 0;
  if (v < 1000) return nf.format(v);
  if (v < 1e6) return `${tirarZero(nf1.format(v / 1e3))} mil`;
  if (v < 1e9) return `${tirarZero(nf1.format(v / 1e6))} mi`;
  return `${tirarZero(nf1.format(v / 1e9))} bi`;
}

/** Dólares; valores pequenos (custo de uma requisição) ganham até 4 casas. */
export const dinheiro = (n: number | null | undefined) => {
  const v = n ?? 0;
  return v !== 0 && Math.abs(v) < 0.01 ? usd4.format(v) : usd.format(v);
};
export const pct = (n: number, casas: 0 | 1 = 0) => `${casas === 0 ? nf.format(Math.round(n)) : nf1.format(n)}%`;
// Milissegundo inteiro: percentil vem fracionado do banco ("26,75 ms" não diz nada a mais que "27 ms"). Zero e
// ausente viram "—" (sem medida); o eixo de gráfico, que precisa do zero, formata o próprio.
export const ms = (n: number | null | undefined) => (!n ? '—' : n < 999.5 ? `${nf.format(Math.round(n))} ms` : `${nf1.format(n / 1000)} s`);

/** Duração legível: "menos de 1 min", "12 min", "3 h 5 min", "2 dias 4 h". */
export function duracao(intervalo: number): string {
  const d = Math.abs(intervalo);
  if (d < MIN) return 'menos de 1 min';
  // Arredonda o TOTAL antes de dividir: "23 h 60 min" e "1 dia 24 h" não existem.
  const minutos = Math.round(d / MIN);
  if (minutos < 60) return `${minutos} min`;
  if (minutos < 24 * 60) {
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return `${h} h${m ? ` ${m} min` : ''}`;
  }
  // A partir de 4 dias as horas somem do texto, então o dia arredonda ("90 dias" para uma chave criada agora).
  if (d >= 4 * DIA) {
    const dias = Math.round(d / DIA);
    return `${dias} dias`;
  }
  const horas = Math.round(d / HORA);
  const dias = Math.floor(horas / 24);
  const h = horas % 24;
  return `${dias} ${dias === 1 ? 'dia' : 'dias'}${h ? ` ${h} h` : ''}`;
}

const instante = (t: Date | number) => (typeof t === 'number' ? t : t.getTime());

export function ha(quando: Date | number | null | undefined, agora: number): string {
  if (quando == null) return 'nunca';
  const d = agora - instante(quando);
  return d < 45_000 ? 'agora' : `há ${duracao(d)}`;
}

export function daqui(quando: Date | number | null | undefined, agora: number): string {
  if (quando == null) return '—';
  const d = instante(quando) - agora;
  return d <= 0 ? 'já passou' : `em ${duracao(d)}`;
}

/** Datas e horas no fuso da instância (`Settings.prefs.tz`). */
export function noFuso(fuso: string) {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, ...o });
  const hora = f({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const hm = f({ hour: '2-digit', minute: '2-digit' });
  const dia = f({ day: '2-digit', month: '2-digit' });
  const longa = f({ day: '2-digit', month: 'short', year: 'numeric' });
  const diaHora = f({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return {
    hora: (t: Date | number) => hora.format(instante(t)),
    hm: (t: Date | number) => hm.format(instante(t)),
    dia: (t: Date | number) => dia.format(instante(t)),
    dataLonga: (t: Date | number) => longa.format(instante(t)),
    diaHora: (t: Date | number) => diaHora.format(instante(t)),
  };
}
export type Datas = ReturnType<typeof noFuso>;
