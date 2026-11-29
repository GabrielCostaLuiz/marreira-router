// Onde está o texto que o compressor pode trocar, em cada formato de pedido: só a SAÍDA DE FERRAMENTA (o que enche a
// conversa de um agente). Lista do que é permitido, nunca do que é proibido: raciocínio, raciocínio cifrado, imagem,
// documento, citação, texto do usuário, instrução e chamada de ferramenta não aparecem aqui, e tipo novo que um provedor
// invente também não. Só lê: o corpo nunca é mudado no lugar (ver `aplicarEdicoes`).
import { FORMATOS_LIDOS, type FormatoLido } from './formatos';
import { leituraDeArquivo } from './leitura';

export type Caminho = Array<string | number>;

export type Bloco = {
  /** Onde o texto mora no corpo. */
  caminho: Caminho;
  texto: string;
  /** Nome da ferramenta que produziu a saída. Null = a chamada não está no pedido. */
  ferramenta: string | null;
  /**
   * Saída de leitura de arquivo (ou de ferramenta desconhecida): o agente edita a partir dela, e o trecho que ele mandar
   * trocar precisa casar com o arquivo. Nunca é reformatada nem cortada.
   */
  intocavel: boolean;
  /** Saída marcada como erro: só as etapas sem perda. */
  erro: boolean;
};

export type Edicao = { caminho: Caminho; de: string; para: string };

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const textoDe = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** id da chamada → nome e argumentos da ferramenta. */
type Chamadas = Map<string, { nome: string; argumentos: unknown }>;

/** Argumentos que vêm como JSON em texto (OpenAI) ou já em objeto (Anthropic). */
function argumentosDe(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

/** Os blocos que o compressor pode tocar, na ordem da conversa. */
export function lerBlocos(corpo: Objeto, formato: string): Bloco[] {
  if (!(FORMATOS_LIDOS as readonly string[]).includes(formato)) return [];
  const blocos: Bloco[] = [];
  const chamadas: Chamadas = new Map();
  const novo = (caminho: Caminho, texto: string, id: unknown, nomeDireto: string | null, erro: boolean) => {
    const chamada = typeof id === 'string' ? chamadas.get(id) : undefined;
    const ferramenta = chamada?.nome ?? nomeDireto;
    blocos.push({ caminho, texto, ferramenta, erro, intocavel: ferramenta === null || leituraDeArquivo(ferramenta, chamada?.argumentos, texto) });
  };
  /** Conteúdo em texto, ou em partes das quais só as de texto entram. */
  const conteudo = (caminho: Caminho, valor: unknown, tipoDaParte: readonly string[], id: unknown, nomeDireto: string | null, erro: boolean) => {
    if (typeof valor === 'string') return novo(caminho, valor, id, nomeDireto, erro);
    for (const [k, parte] of lista(valor).entries()) {
      if (ehObjeto(parte) && tipoDaParte.includes(String(parte.type)) && typeof parte.text === 'string' && !parte.citations) novo([...caminho, k, 'text'], parte.text, id, nomeDireto, erro);
    }
  };

  const leitores: Record<FormatoLido, () => void> = {
    claude: () => {
      for (const [i, m] of lista(corpo.messages).entries()) {
        if (!ehObjeto(m)) continue;
        for (const [j, b] of lista(m.content).entries()) {
          if (!ehObjeto(b)) continue;
          if (b.type === 'tool_use' && typeof b.id === 'string') chamadas.set(b.id, { nome: String(b.name ?? ''), argumentos: b.input });
          if (b.type === 'tool_result') conteudo(['messages', i, 'content', j, 'content'], b.content, ['text'], b.tool_use_id, null, b.is_error === true);
        }
      }
    },
    openai: () => {
      for (const [i, m] of lista(corpo.messages).entries()) {
        if (!ehObjeto(m)) continue;
        for (const c of lista(m.tool_calls)) {
          if (!ehObjeto(c) || typeof c.id !== 'string') continue;
          const f = ehObjeto(c.function) ? c.function : ehObjeto(c.custom) ? c.custom : {};
          chamadas.set(c.id, { nome: String(f.name ?? ''), argumentos: argumentosDe(f.arguments ?? f.input) });
        }
        if (m.role === 'tool' || m.role === 'function') conteudo(['messages', i, 'content'], m.content, ['text'], m.tool_call_id, textoDe(m.name), false);
      }
      // Cursor manda o corpo do Responses (`input`) para `/v1/chat/completions`.
      if (!Array.isArray(corpo.messages)) leitores['openai-responses']();
    },
    'openai-responses': () => {
      for (const [i, item] of lista(corpo.input).entries()) {
        if (!ehObjeto(item) || typeof item.call_id !== 'string') continue;
        if (item.type === 'function_call' || item.type === 'custom_tool_call') chamadas.set(item.call_id, { nome: String(item.name ?? ''), argumentos: argumentosDe(item.arguments ?? item.input) });
        if (item.type === 'local_shell_call') chamadas.set(item.call_id, { nome: 'local_shell', argumentos: item.action });
        if (item.type === 'function_call_output' || item.type === 'custom_tool_call_output' || item.type === 'local_shell_call_output') {
          conteudo(['input', i, 'output'], item.output, ['input_text', 'output_text', 'text'], item.call_id, null, item.status === 'failed');
        }
      }
    },
  };
  leitores[formato as FormatoLido]();
  return blocos;
}

/**
 * Um corpo novo com as trocas feitas, sem mudar o original: só os objetos do caminho de cada troca são copiados. Troca
 * cujo texto de agora não é o esperado é ignorada (o motor muda `messages` por dentro, e uma tentativa anterior pode ter
 * deslocado as posições).
 */
export function aplicarEdicoes(corpo: Objeto, edicoes: Edicao[]): Objeto {
  const copiados = new Map<unknown, unknown>();
  const copiar = <T>(v: T): T => {
    const ja = copiados.get(v);
    if (ja) return ja as T;
    const copia = (Array.isArray(v) ? [...v] : { ...v }) as T;
    copiados.set(v, copia);
    copiados.set(copia, copia);
    return copia;
  };
  const novo = copiar(corpo);
  for (const { caminho, de, para } of edicoes) {
    let no: unknown = corpo;
    for (const passo of caminho) no = no !== null && typeof no === 'object' ? (no as Objeto)[passo as string] : undefined;
    if (no !== de) continue;
    let pai: Objeto = novo;
    for (const passo of caminho.slice(0, -1)) {
      pai[passo as string] = copiar(pai[passo as string]);
      pai = pai[passo as string] as Objeto;
    }
    pai[caminho.at(-1) as string] = para;
  }
  return novo;
}

/**
 * Cópia do que o motor muda por dentro: as listas de mensagens, cada mensagem e cada bloco dela. Ele tira do corpo a
 * mídia que o modelo da conta não lê (`stripUnsupportedModalities`), apaga `cache_control` e assinatura de blocos e põe
 * instrução no system (`injectSystemPrompt`), tudo no lugar: sem a cópia, a conta seguinte receberia o pedido já sem a imagem, ou com a
 * instrução da anterior. O texto em si não é copiado.
 */
export function copiaDasMensagens(corpo: Objeto): Objeto {
  const novo: Objeto = { ...corpo };
  for (const campo of ['messages', 'input', 'system', 'contents']) {
    const listaAtual = novo[campo];
    if (!Array.isArray(listaAtual)) continue;
    novo[campo] = listaAtual.map((m: unknown) => {
      if (!ehObjeto(m)) return m;
      const copia = { ...m };
      for (const conteudo of ['content', 'parts']) if (Array.isArray(copia[conteudo])) copia[conteudo] = (copia[conteudo] as unknown[]).map((b) => (ehObjeto(b) ? { ...b } : b));
      return copia;
    });
  }
  return novo;
}

const DADO_BINARIO = new Set(['data', 'image_url', 'file_data', 'encrypted_content', 'signature']);

/**
 * Caracteres de texto do corpo inteiro, sem imagem, áudio e blocos cifrados (o provedor não os conta por caractere). É o
 * denominador da conta "tokens por caractere" do pedido.
 */
export function caracteresDoCorpo(corpo: unknown): number {
  let total = 0;
  const pilha: unknown[] = [corpo];
  while (pilha.length) {
    const no = pilha.pop();
    if (typeof no === 'string') total += no.length;
    else if (Array.isArray(no)) for (const item of no) pilha.push(item);
    else if (ehObjeto(no)) {
      for (const [chave, valor] of Object.entries(no)) {
        if (DADO_BINARIO.has(chave)) continue;
        total += chave.length;
        pilha.push(valor);
      }
    } else if (no !== null && no !== undefined) total += 4;
  }
  return total;
}
