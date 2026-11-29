import type { TextosDoFormato } from '../pt/formato';

export const formato = {
  mil: (n) => `${n}K`,
  milhao: (n) => `${n}M`,
  bilhao: (n) => `${n}B`,
  menosDeUmMinuto: 'less than 1 min',
  minutos: (m) => `${m} min`,
  horas: (h, m) => `${h} h${m ? ` ${m} min` : ''}`,
  dias: (d, h) => `${d} ${d === 1 ? 'day' : 'days'}${h ? ` ${h} h` : ''}`,
  nunca: 'never',
  agora: 'just now',
  ha: (duracao) => `${duracao} ago`,
  jaPassou: 'already passed',
  em: (duracao) => `in ${duracao}`,
} satisfies TextosDoFormato;
