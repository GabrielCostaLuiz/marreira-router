// Cofre de credenciais: cifra e decifra o que é segredo de uma conta (token OAuth, chave de API do provedor) e calcula
// o hash das chaves de API do roteador. Ver a hierarquia de chaves em `./cripto.ts`.
//
// Uso: `cofre().cifrarCredencial(idDaConta, objeto)` → { dados, dataKeyId } para gravar em Account; e
// `cofre().decifrarCredencial(idDaConta, dados, dataKeyId)` → objeto. A chave de dados ativa é criada no primeiro uso.
import { db } from '@/server/db';
import { abrir, derivarChaves, hmacHex, lerChaveMestra, novaChaveDeDados, selar, type ChavesDerivadas } from './cripto';

/** Onde as chaves de dados (embrulhadas pela KEK) ficam guardadas. */
export type RepositorioDeChavesDeDados = {
  ativa(): Promise<{ id: number; wrapped: Buffer } | null>;
  porId(id: number): Promise<{ id: number; wrapped: Buffer } | null>;
  criar(wrapped: Buffer): Promise<{ id: number }>;
  aposentar(id: number): Promise<void>;
};

const CONTEXTO_DA_CHAVE_DE_DADOS = 'chave-de-dados';
const contextoDaConta = (idDaConta: string) => `conta:${idDaConta}`;

export class Cofre {
  private readonly chaves: ChavesDerivadas;
  private readonly abertas = new Map<number, Buffer>();
  private ativaEmCriacao: Promise<{ id: number; chave: Buffer }> | null = null;

  constructor(
    chaveMestra: Buffer,
    private readonly repositorio: RepositorioDeChavesDeDados,
  ) {
    this.chaves = derivarChaves(chaveMestra);
  }

  /** Segredo do login do painel (hex), derivado da chave-mestra: nenhum segredo a mais para guardar. */
  segredoDoLogin(): string {
    return this.chaves.login.toString('hex');
  }

  /** Hash da chave de API do roteador (o que vai para `ApiKey.hash`). */
  hashDaChaveDeApi(valor: string): string {
    return hmacHex(this.chaves.pepper, valor);
  }

  async cifrarCredencial(idDaConta: string, credencial: unknown): Promise<{ dados: Buffer; dataKeyId: number }> {
    const { id, chave } = await this.chaveAtiva();
    const dados = selar(chave, Buffer.from(JSON.stringify(credencial), 'utf8'), contextoDaConta(idDaConta));
    return { dados, dataKeyId: id };
  }

  async decifrarCredencial<T = unknown>(idDaConta: string, dados: Uint8Array, dataKeyId: number): Promise<T> {
    const chave = await this.chavePorId(dataKeyId);
    return JSON.parse(abrir(chave, Buffer.from(dados), contextoDaConta(idDaConta)).toString('utf8')) as T;
  }

  /** Aposenta a chave de dados ativa: as próximas cifragens usam uma nova; as antigas continuam abrindo. */
  async rotacionarChaveDeDados(): Promise<number> {
    const atual = await this.repositorio.ativa();
    if (atual) await this.repositorio.aposentar(atual.id);
    this.ativaEmCriacao = null;
    return (await this.chaveAtiva()).id;
  }

  private async chaveAtiva(): Promise<{ id: number; chave: Buffer }> {
    // Uma única criação mesmo com várias cifragens concorrentes no primeiro uso.
    this.ativaEmCriacao ??= (async () => {
      const existente = await this.repositorio.ativa();
      if (existente) return { id: existente.id, chave: this.desembrulhar(existente.id, existente.wrapped) };
      const chave = novaChaveDeDados();
      const { id } = await this.repositorio.criar(selar(this.chaves.kek, chave, CONTEXTO_DA_CHAVE_DE_DADOS));
      this.abertas.set(id, chave);
      return { id, chave };
    })();
    try {
      return await this.ativaEmCriacao;
    } catch (erro) {
      this.ativaEmCriacao = null;
      throw erro;
    }
  }

  private async chavePorId(id: number): Promise<Buffer> {
    const aberta = this.abertas.get(id);
    if (aberta) return aberta;
    const linha = await this.repositorio.porId(id);
    if (!linha) throw new Error(`Chave de dados ${id} não existe: a credencial não pode ser decifrada.`);
    return this.desembrulhar(id, linha.wrapped);
  }

  private desembrulhar(id: number, embrulhada: Buffer): Buffer {
    const chave = abrir(this.chaves.kek, embrulhada, CONTEXTO_DA_CHAVE_DE_DADOS);
    this.abertas.set(id, chave);
    return chave;
  }
}

export const repositorioPostgres: RepositorioDeChavesDeDados = {
  async ativa() {
    const linha = await db().dataKey.findFirst({ where: { retiredAt: null }, orderBy: { id: 'desc' } });
    return linha ? { id: linha.id, wrapped: Buffer.from(linha.wrapped) } : null;
  },
  async porId(id) {
    const linha = await db().dataKey.findUnique({ where: { id } });
    return linha ? { id: linha.id, wrapped: Buffer.from(linha.wrapped) } : null;
  },
  async criar(wrapped) {
    return db().dataKey.create({ data: { wrapped: new Uint8Array(wrapped) }, select: { id: true } });
  },
  async aposentar(id) {
    await db().dataKey.update({ where: { id }, data: { retiredAt: new Date() } });
  },
};

const globalComCofre = globalThis as typeof globalThis & { __mrCofre?: Cofre };

/** O cofre do processo, aberto com `MR_MASTER_KEY` na primeira chamada (sem a chave, falha alto). */
export function cofre(): Cofre {
  globalComCofre.__mrCofre ??= new Cofre(lerChaveMestra(process.env.MR_MASTER_KEY), repositorioPostgres);
  return globalComCofre.__mrCofre;
}
