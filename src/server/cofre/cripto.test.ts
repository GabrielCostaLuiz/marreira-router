import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { abrir, derivarChaves, hmacHex, lerChaveMestra, novaChaveDeDados, selar } from './cripto';

const MESTRA = randomBytes(32);

describe('lerChaveMestra', () => {
  it('aceita base64 e hex de 32 bytes', () => {
    expect(lerChaveMestra(MESTRA.toString('base64')).equals(MESTRA)).toBe(true);
    expect(lerChaveMestra(MESTRA.toString('hex')).equals(MESTRA)).toBe(true);
  });

  it('falha sem a chave, dizendo como gerar (nunca usa valor de reserva)', () => {
    expect(() => lerChaveMestra(undefined)).toThrow(/openssl rand -base64 32/);
    expect(() => lerChaveMestra('   ')).toThrow(/não definida/);
  });

  it('falha com tamanho errado', () => {
    expect(() => lerChaveMestra(randomBytes(16).toString('base64'))).toThrow(/32 bytes/);
  });
});

describe('derivarChaves', () => {
  it('é determinística e separa KEK de pepper', () => {
    const a = derivarChaves(MESTRA);
    const b = derivarChaves(MESTRA);
    expect(a.kek.equals(b.kek)).toBe(true);
    expect(a.kek.equals(a.pepper)).toBe(false);
    expect(a.kek.equals(MESTRA)).toBe(false);
    expect(a.login.equals(b.login)).toBe(true);
    expect([a.kek, a.pepper].some((k) => k.equals(a.login))).toBe(false);
  });

  it('chave mestra diferente gera chaves diferentes', () => {
    expect(derivarChaves(randomBytes(32)).kek.equals(derivarChaves(MESTRA).kek)).toBe(false);
  });
});

describe('selar / abrir', () => {
  const chave = novaChaveDeDados();
  const credencial = Buffer.from(JSON.stringify({ accessToken: 'tok_123', refreshToken: 'ref_456' }));

  it('ida e volta', () => {
    const envelope = selar(chave, credencial, 'conta:a1');
    expect(abrir(chave, envelope, 'conta:a1').equals(credencial)).toBe(true);
  });

  it('o envelope não contém o texto puro e muda a cada selagem (IV aleatório)', () => {
    const e1 = selar(chave, credencial, 'conta:a1');
    const e2 = selar(chave, credencial, 'conta:a1');
    expect(e1.includes(Buffer.from('tok_123'))).toBe(false);
    expect(e1.equals(e2)).toBe(false);
  });

  it('credencial copiada para outra conta não abre (contexto ligado)', () => {
    const envelope = selar(chave, credencial, 'conta:a1');
    expect(() => abrir(chave, envelope, 'conta:a2')).toThrow(/não conferem/);
  });

  it('um byte alterado não abre', () => {
    const envelope = selar(chave, credencial, 'conta:a1');
    envelope[envelope.length - 1] = (envelope[envelope.length - 1] ?? 0) ^ 0xff;
    expect(() => abrir(chave, envelope, 'conta:a1')).toThrow();
  });

  it('chave errada não abre', () => {
    const envelope = selar(chave, credencial, 'conta:a1');
    expect(() => abrir(novaChaveDeDados(), envelope, 'conta:a1')).toThrow();
  });

  it('formato desconhecido é recusado antes de tentar', () => {
    expect(() => abrir(chave, Buffer.from([9, 1, 2]), 'conta:a1')).toThrow(/formato desconhecido/);
  });
});

describe('hmacHex', () => {
  it('é determinístico e depende da chave', () => {
    const k = randomBytes(32);
    expect(hmacHex(k, 'mr_live_x')).toBe(hmacHex(k, 'mr_live_x'));
    expect(hmacHex(k, 'mr_live_x')).not.toBe(hmacHex(randomBytes(32), 'mr_live_x'));
    expect(hmacHex(k, 'mr_live_x')).toMatch(/^[0-9a-f]{64}$/);
  });
});
