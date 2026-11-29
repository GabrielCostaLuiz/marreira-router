import type { TextosDosModais } from '../pt/modais';

export const modais = {
  pronto: 'Done',
  naoConcluiu: 'Could not complete',
  fechar: 'Close',
  entendi: 'Got it',
  cancelar: 'Cancel',
  confirmar: 'Confirm',
  paraConfirmarDigite: 'To confirm, type',

  falta: (n) => (n === 1 ? '1 field is missing' : `${n} fields are missing`),
  faltaTexto: 'Fill in what is listed below. Click an item to go to it.',
  revise: (n) => (n === 1 ? 'Review 1 field' : `Review ${n} fields`),
  reviseTexto: 'Fix what is listed below. Click an item to go to it.',
  item: (campo, motivo) => `${campo}: ${motivo}`,
  campo: 'field',
  motivo: {
    obrigatorio: 'required',
    naoENumero: 'not a number',
    enderecoInvalido: 'invalid address (start with http:// or https://)',
    emailInvalido: 'invalid email',
    formatoInvalido: 'invalid format',
    minimoDeCaracteres: (n) => `at least ${n} characters`,
    maximoDeCaracteres: (n) => `at most ${n} characters`,
    oMinimoE: (valor) => `the minimum is ${valor}`,
    oMaximoE: (valor) => `the maximum is ${valor}`,
    numeroInteiro: 'use a whole number',
    multiplosDe: (passo) => `use multiples of ${passo}`,
    valorInvalido: 'invalid value',
  },

  semResposta: {
    titulo: 'No response from the server',
    mensagem: 'The request did not reach the server or the response was lost. Check your connection and try again. If the panel was just updated, reload the page.',
  },
} satisfies TextosDosModais;
