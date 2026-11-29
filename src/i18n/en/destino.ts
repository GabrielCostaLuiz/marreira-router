import type { TextosDoDestino } from '../pt/destino';

export const destino = {
  invalido: () => 'invalid address',
  semHttp: () => 'the address must be http(s)',
  comSenha: () => 'the address cannot carry a user and password (the key goes in the account credential)',
  comCerquilha: () => 'the address cannot contain "#"',
  interno: (host) => `the address ${host} is internal (loopback, private network or container name); allow it in MR_DESTINOS_INTERNOS if it really is a local server`,
} satisfies TextosDoDestino;
