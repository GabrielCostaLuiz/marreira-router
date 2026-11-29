// As rotas do painel que recebem arquivo (importar o 9router, clonar voz) só atendem o próprio painel: sem o cabeçalho
// `x-mr-painel`, ou com `Origin` de outro site, a recusa sai antes da sessão e antes de ler o corpo.
import { describe, expect, it } from 'vitest';
import { POST as clonar } from '@/app/api/painel/elevenlabs/clonar/route';
import { recusaDeOrigem } from './rota-do-painel';

const pedido = (cabecalhos: Record<string, string>) => new Request('http://painel.local/api/painel/elevenlabs/clonar', { method: 'POST', headers: { host: 'painel.local', ...cabecalhos } });

describe('recusaDeOrigem', () => {
  it('sem o cabeçalho do painel: 403', async () => {
    const r = await recusaDeOrigem(pedido({}));
    expect(r?.status).toBe(403);
    expect(await r?.json()).toEqual({ ok: false, titulo: 'Pedido recusado', mensagem: 'Esta rota só atende o próprio painel.' });
  });

  it('com Origin de outro site: 403, mesmo com o cabeçalho', async () => {
    expect((await recusaDeOrigem(pedido({ 'x-mr-painel': '1', origin: 'https://outro.exemplo' })))?.status).toBe(403);
  });

  it('com Origin que não é endereço ("null" de iframe isolado): 403, não uma exceção', async () => {
    expect((await recusaDeOrigem(pedido({ 'x-mr-painel': '1', origin: 'null' })))?.status).toBe(403);
    expect((await recusaDeOrigem(pedido({ 'x-mr-painel': '1', origin: 'não é url' })))?.status).toBe(403);
  });

  it('do próprio painel (com ou sem Origin): passa', async () => {
    expect(await recusaDeOrigem(pedido({ 'x-mr-painel': '1', origin: 'http://painel.local' }))).toBeNull();
    expect(await recusaDeOrigem(pedido({ 'x-mr-painel': '1' }))).toBeNull();
  });
});

describe('POST /api/painel/elevenlabs/clonar', () => {
  it('envio acima de 50 MB é recusado pelo tamanho declarado, antes de ler o corpo', async () => {
    const r = await clonar(pedido({ 'x-mr-painel': '1', 'content-length': String(60 * 1024 * 1024) }));
    expect(r.status).toBe(413);
    expect(await r.json()).toMatchObject({ ok: false, titulo: 'Áudios grandes demais' });
  });

  it('sem o cabeçalho do painel: 403', async () => {
    expect((await clonar(pedido({}))).status).toBe(403);
  });
});
