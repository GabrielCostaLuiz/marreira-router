// Criptografia do cofre, pura (sem banco): derivação de chaves a partir da chave mestra e AES-256-GCM com contexto.
//
// Hierarquia: a chave mestra (`MR_MASTER_KEY`, só no ambiente) nunca cifra dado diretamente. Dela saem, por HKDF:
//   - a KEK, que embrulha as chaves de dados (guardadas no banco, tabela DataKey);
//   - o pepper das chaves de API (o banco guarda só o HMAC da chave).
// Cada credencial é cifrada com uma chave de dados e LIGADA AO SEU CONTEXTO (AAD, ex.: `conta:<id>`): copiar o
// conteúdo cifrado de uma conta para outra linha faz a decifragem falhar, em vez de entregar a credencial errada.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

const VERSAO = 1;
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;
const TAMANHO_CHAVE = 32;

export type ChavesDerivadas = {
  /** Embrulha as chaves de dados. */
  kek: Buffer;
  /** Pepper do HMAC das chaves de API. */
  pepper: Buffer;
  /** Segredo do login do painel (better-auth: assina cookies, cifra o segredo TOTP e os códigos de recuperação). */
  login: Buffer;
};

/** Lê a chave mestra (base64 ou hex de 32 bytes). Falha alto, com a forma de gerar: nunca há valor de reserva. */
export function lerChaveMestra(valor: string | undefined): Buffer {
  const texto = valor?.trim();
  if (!texto) {
    throw new Error('MR_MASTER_KEY não definida: o cofre não abre sem ela. Gere uma com `openssl rand -base64 32` e guarde fora do repositório.');
  }
  const bytes = /^[0-9a-f]{64}$/i.test(texto) ? Buffer.from(texto, 'hex') : Buffer.from(texto, 'base64');
  if (bytes.length !== TAMANHO_CHAVE) {
    throw new Error(`MR_MASTER_KEY precisa ter 32 bytes (base64 ou hex); veio com ${bytes.length}. Gere com \`openssl rand -base64 32\`.`);
  }
  return bytes;
}

export function derivarChaves(chaveMestra: Buffer): ChavesDerivadas {
  const derivar = (rotulo: string) => Buffer.from(hkdfSync('sha256', chaveMestra, Buffer.alloc(0), `marreira-router:${rotulo}`, TAMANHO_CHAVE));
  return { kek: derivar('kek'), pepper: derivar('pepper-chaves-de-api'), login: derivar('segredo-do-login') };
}

export function novaChaveDeDados(): Buffer {
  return randomBytes(TAMANHO_CHAVE);
}

/** Cifra `dados` com `chave`, ligado a `contexto`. Formato: versão (1) | iv (12) | tag (16) | texto cifrado. */
export function selar(chave: Buffer, dados: Buffer, contexto: string): Buffer {
  const iv = randomBytes(TAMANHO_IV);
  const cifra = createCipheriv('aes-256-gcm', chave, iv);
  cifra.setAAD(Buffer.from(contexto, 'utf8'));
  const cifrado = Buffer.concat([cifra.update(dados), cifra.final()]);
  return Buffer.concat([Buffer.from([VERSAO]), iv, cifra.getAuthTag(), cifrado]);
}

/** Abre o que `selar` produziu. Falha se a chave, o contexto ou qualquer byte não baterem. */
export function abrir(chave: Buffer, envelope: Buffer, contexto: string): Buffer {
  if (envelope.length < 1 + TAMANHO_IV + TAMANHO_TAG || envelope[0] !== VERSAO) {
    throw new Error('Conteúdo cifrado em formato desconhecido.');
  }
  const iv = envelope.subarray(1, 1 + TAMANHO_IV);
  const tag = envelope.subarray(1 + TAMANHO_IV, 1 + TAMANHO_IV + TAMANHO_TAG);
  const cifrado = envelope.subarray(1 + TAMANHO_IV + TAMANHO_TAG);
  const decifra = createDecipheriv('aes-256-gcm', chave, iv);
  decifra.setAAD(Buffer.from(contexto, 'utf8'));
  decifra.setAuthTag(tag);
  try {
    return Buffer.concat([decifra.update(cifrado), decifra.final()]);
  } catch {
    throw new Error('Não foi possível decifrar: chave, contexto ou conteúdo não conferem.');
  }
}

export function hmacHex(chave: Buffer, valor: string): string {
  return createHmac('sha256', chave).update(valor, 'utf8').digest('hex');
}
