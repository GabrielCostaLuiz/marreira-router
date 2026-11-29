// Palavras da formatação: número abreviado, duração e tempo relativo. Os números em si saem do `Intl`, pelo `locale`
// do idioma (`src/lib/formato.ts`).
export const formato = {
  mil: (n: string) => `${n} mil`,
  milhao: (n: string) => `${n} mi`,
  bilhao: (n: string) => `${n} bi`,
  menosDeUmMinuto: 'menos de 1 min',
  minutos: (m: number) => `${m} min`,
  horas: (h: number, m: number) => `${h} h${m ? ` ${m} min` : ''}`,
  dias: (d: number, h: number) => `${d} ${d === 1 ? 'dia' : 'dias'}${h ? ` ${h} h` : ''}`,
  nunca: 'nunca',
  agora: 'agora',
  ha: (duracao: string) => `há ${duracao}`,
  jaPassou: 'já passou',
  em: (duracao: string) => `em ${duracao}`,
};

export type TextosDoFormato = typeof formato;
