// Por que um endereço que a pessoa digitou (provedor compatível, servidor local) não pode ser chamado
// (`src/upstream/destino.ts`). Recebe o host, que só o endereço interno cita.
export const destino = {
  invalido: () => 'endereço inválido',
  semHttp: () => 'o endereço precisa ser http(s)',
  comSenha: () => 'o endereço não pode levar usuário e senha (a chave vai na credencial da conta)',
  comCerquilha: () => 'o endereço não pode ter "#"',
  interno: (host: string) => `o endereço ${host} é interno (loopback, rede privada ou nome de container); libere em MR_DESTINOS_INTERNOS se for um servidor local de verdade`,
};

export type TextosDoDestino = typeof destino;
/** O problema de um endereço, por código. `host` vazio quando o endereço nem chega a ter um. */
export type ProblemaDoDestino = { codigo: keyof TextosDoDestino; host: string };
