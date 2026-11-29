// A máscara do log: cabeçalho de credencial e token saem como `****` na raiz e em até dois níveis de objeto, que é
// onde eles aparecem quando alguém loga `{ headers }` ou `{ req: { headers } }` por descuido.
import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { CAMINHOS_MASCARADOS } from './log';

function linhaDe(objeto: Record<string, unknown>): Record<string, unknown> {
  const linhas: string[] = [];
  const saida = new Writable({
    write(pedaco, _codificacao, fim) {
      linhas.push(String(pedaco));
      fim();
    },
  });
  pino({ redact: { paths: CAMINHOS_MASCARADOS, censor: '****' } }, saida).info(objeto, 'teste');
  return JSON.parse(linhas[0] ?? '{}') as Record<string, unknown>;
}

describe('máscara do log', () => {
  it('cabeçalho de credencial some na raiz, em `headers` e em `req.headers`', () => {
    const cabecalhos = { authorization: 'Bearer mr_segredo', cookie: 'sessao=abc', 'x-api-key': 'sk-ant-1', 'x-goog-api-key': 'AIza1', 'xi-api-key': 'xi1', 'set-cookie': 'a=b', 'content-type': 'application/json' };
    const mascarados = { authorization: '****', cookie: '****', 'x-api-key': '****', 'x-goog-api-key': '****', 'xi-api-key': '****', 'set-cookie': '****', 'content-type': 'application/json' };
    const linha = linhaDe({ ...cabecalhos, headers: cabecalhos, req: { headers: cabecalhos, url: '/v1/messages' } });
    expect(linha).toMatchObject({ ...mascarados, headers: mascarados, req: { headers: mascarados, url: '/v1/messages' } });
    expect(JSON.stringify(linha)).not.toMatch(/mr_segredo|sessao=abc|sk-ant-1|AIza1|xi1/);
  });

  it('token e senha, nos dois estilos de nome; o resto passa como veio', () => {
    const linha = linhaDe({ contaId: 'a1', credencial: { accessToken: 'at', refresh_token: 'rt', apiKey: 'k' }, corpo: { password: 'p', senha: 's', client_secret: 'cs', modelo: 'gpt-5' }, token: 't' });
    expect(linha).toMatchObject({ contaId: 'a1', credencial: '****', corpo: { password: '****', senha: '****', client_secret: '****', modelo: 'gpt-5' }, token: '****' });
  });
});
