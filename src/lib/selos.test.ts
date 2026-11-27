// Logotipos dos provedores: o mapa gerado pelo `scripts/sync-9router.mjs` aponta para arquivos que existem, e cada
// provedor do catálogo mostra o PRÓPRIO logotipo pelo prefixo (o id dele no Marreira Router), nunca o de outro.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogoDeProvedores } from '@/upstream/catalogo';
import LOGOS from './logos-dos-provedores.json';
import { logoDoProvedor, seloDoProvedor } from './selos';

const PASTA = join(process.cwd(), 'public', 'logos');
const FORMATOS = ['svg', 'png', 'webp', 'jpg'];

describe('logotipos dos provedores', () => {
  it('todo arquivo citado no mapa existe em public/logos', () => {
    const faltando = [...new Set(Object.values(LOGOS))].filter((arquivo) => !existsSync(join(PASTA, arquivo)));
    expect(faltando).toEqual([]);
  });

  it('cada provedor do catálogo acha o logotipo do próprio id no motor, ou nenhum', () => {
    const arquivos = new Set(readdirSync(PASTA));
    const itens = catalogoDeProvedores();
    expect(itens.length).toBeGreaterThan(50);
    for (const i of itens) {
      const proprio = FORMATOS.map((f) => `${i.upstreamId}.${f}`).find((a) => arquivos.has(a));
      expect(logoDoProvedor(i.prefixo), `${i.prefixo} (${i.upstreamId})`).toBe(proprio ? `/logos/${proprio}` : null);
    }
  });

  it('o selo leva o logotipo quando há; sem ele, fica a sigla', () => {
    expect(seloDoProvedor({ id: 'cc', nome: 'Claude Code' })).toMatchObject({ sigla: 'CC', logo: '/logos/claude.png' });
    expect(seloDoProvedor({ id: 'el', nome: 'ElevenLabs' })).toMatchObject({ logo: '/logos/elevenlabs.png' });
    expect(seloDoProvedor({ id: 'meu-gateway', nome: 'Meu gateway' })).toMatchObject({ sigla: 'ME', logo: null });
    // Chave que existe em todo objeto JavaScript não pode virar um logotipo.
    expect(logoDoProvedor('constructor')).toBeNull();
    expect(logoDoProvedor('toString')).toBeNull();
  });
});
