// Modal de resultado, confirmação, conferência dos campos antes do envio e a falha de quem não teve resposta do
// servidor (`src/components/resultado.tsx`, `formulario.ts` e `envio.ts`).
export const modais = {
  pronto: 'Pronto',
  naoConcluiu: 'Não foi possível concluir',
  fechar: 'Fechar',
  entendi: 'Entendi',
  cancelar: 'Cancelar',
  confirmar: 'Confirmar',
  paraConfirmarDigite: 'Para confirmar, digite',

  falta: (n: number) => (n === 1 ? 'Falta 1 campo' : `Faltam ${n} campos`),
  faltaTexto: 'Preencha o que está listado abaixo. Clique num item para ir até ele.',
  revise: (n: number) => (n === 1 ? 'Revise 1 campo' : `Revise ${n} campos`),
  reviseTexto: 'Corrija o que está listado abaixo. Clique num item para ir até ele.',
  /** A linha da lista: o nome do campo e o que há com ele. */
  item: (campo: string, motivo: string) => `${campo}: ${motivo}`,
  campo: 'campo',
  motivo: {
    obrigatorio: 'obrigatório',
    naoENumero: 'não é um número',
    enderecoInvalido: 'endereço inválido (comece com http:// ou https://)',
    emailInvalido: 'e-mail inválido',
    formatoInvalido: 'formato inválido',
    minimoDeCaracteres: (n: number) => `mínimo de ${n} caracteres`,
    maximoDeCaracteres: (n: number) => `máximo de ${n} caracteres`,
    oMinimoE: (valor: string) => `o mínimo é ${valor}`,
    oMaximoE: (valor: string) => `o máximo é ${valor}`,
    numeroInteiro: 'use um número inteiro',
    multiplosDe: (passo: string) => `use múltiplos de ${passo}`,
    valorInvalido: 'valor inválido',
  },

  semResposta: {
    titulo: 'Sem resposta do servidor',
    mensagem: 'O pedido não chegou ao servidor ou a resposta se perdeu. Confira a conexão e tente de novo. Se o painel acabou de ser atualizado, recarregue a página.',
  },
};

export type TextosDosModais = typeof modais;
