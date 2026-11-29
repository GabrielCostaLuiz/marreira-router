// O que o compressor enxerga em cada formato, o que ele não pode enxergar, e a troca sem tocar no original.
import { describe, expect, it } from 'vitest';
import { aplicarEdicoes, caracteresDoCorpo, copiaDasMensagens, lerBlocos } from './blocos';
import { leituraDeArquivo } from './leitura';

/** Congela em profundidade: qualquer escrita no original vira exceção. */
function congelar<T>(v: T): T {
  if (v && typeof v === 'object') {
    Object.values(v).forEach(congelar);
    Object.freeze(v);
  }
  return v;
}

const claude = congelar({
  system: [{ type: 'text', text: 'instrução', cache_control: { type: 'ephemeral' } }],
  messages: [
    { role: 'user', content: [{ type: 'text', text: 'pergunta' }, { type: 'image', source: { type: 'base64', data: 'AAAA' } }] },
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'raciocínio', signature: 'x' },
        { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'pnpm test' } },
        { type: 'tool_use', id: 't2', name: 'Read', input: { file_path: 'a.ts' } },
        { type: 'tool_use', id: 't3', name: 'mcp__x__listar', input: {} },
      ],
    },
    {
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: 't1', content: 'saída do teste', is_error: true },
        { type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: 'conteúdo do arquivo', cache_control: { type: 'ephemeral' } }] },
        { type: 'tool_result', tool_use_id: 't3', content: [{ type: 'text', text: 'parte 1' }, { type: 'image', source: {} }, { type: 'text', text: 'citado', citations: [{}] }, { type: 'text', text: 'parte 2' }] },
        { type: 'tool_result', tool_use_id: 'sumiu', content: 'de uma chamada que o cliente tirou' },
        { type: 'text', text: 'e agora?' },
      ],
    },
  ],
});

describe('lerBlocos', () => {
  it('Anthropic: só o texto das saídas de ferramenta, com o nome de quem produziu', () => {
    expect(lerBlocos(claude, 'claude').map((b) => [b.texto, b.ferramenta, b.intocavel, b.erro])).toEqual([
      ['saída do teste', 'Bash', false, true],
      ['conteúdo do arquivo', 'Read', true, false],
      ['parte 1', 'mcp__x__listar', false, false],
      ['parte 2', 'mcp__x__listar', false, false],
      ['de uma chamada que o cliente tirou', null, true, false],
    ]);
  });

  it('OpenAI: mensagem de ferramenta, em texto ou em partes', () => {
    const corpo = congelar({
      messages: [
        { role: 'system', content: 'x' },
        { role: 'assistant', content: 'texto', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'shell', arguments: '{"command":["bash","-lc","cat a.ts"]}' } }, { id: 'c2', type: 'function', function: { name: 'shell', arguments: '{"command":"ls"}' } }] },
        { role: 'tool', tool_call_id: 'c1', content: 'conteúdo' },
        { role: 'tool', tool_call_id: 'c2', content: [{ type: 'text', text: 'lista' }, { type: 'image_url', image_url: { url: 'data:…' } }] },
        { role: 'function', name: 'antiga', content: 'forma antiga' },
      ],
    });
    expect(lerBlocos(corpo, 'openai').map((b) => [b.texto, b.ferramenta, b.intocavel])).toEqual([
      ['conteúdo', 'shell', true],
      ['lista', 'shell', false],
      ['forma antiga', 'antiga', false],
    ]);
  });

  it('Responses: saídas de função, de ferramenta própria e do shell; raciocínio cifrado nunca', () => {
    const corpo = congelar({
      input: [
        { type: 'reasoning', encrypted_content: 'zzz', summary: [] },
        { type: 'function_call', call_id: 'f1', name: 'exec_command', arguments: '{"cmd":"pnpm build"}' },
        { type: 'function_call_output', call_id: 'f1', output: 'saída' },
        { type: 'custom_tool_call', call_id: 'f2', name: 'apply_patch', input: '*** Begin Patch' },
        { type: 'custom_tool_call_output', call_id: 'f2', output: [{ type: 'input_text', text: 'feito' }] },
        { type: 'local_shell_call', call_id: 'f3', action: { command: ['git', 'status'] } },
        { type: 'local_shell_call_output', call_id: 'f3', output: 'limpo' },
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'oi' }] },
      ],
    });
    const esperado = [
      ['saída', 'exec_command', false],
      ['feito', 'apply_patch', true],
      ['limpo', 'local_shell', false],
    ];
    expect(lerBlocos(corpo, 'openai-responses').map((b) => [b.texto, b.ferramenta, b.intocavel])).toEqual(esperado);
    // O Cursor manda esse corpo para /v1/chat/completions.
    expect(lerBlocos(corpo, 'openai').map((b) => [b.texto, b.ferramenta, b.intocavel])).toEqual(esperado);
  });

  it('formato que não sabe ler, e corpo fora da forma: nada', () => {
    expect(lerBlocos(claude, 'antigravity')).toEqual([]);
    expect(lerBlocos({ messages: 'x' }, 'claude')).toEqual([]);
    expect(lerBlocos({ messages: [null, 1, { role: 'tool' }, { role: 'tool', content: [null, 3] }] }, 'openai')).toEqual([]);
    expect(lerBlocos({ input: ['texto de embedding'] }, 'openai')).toEqual([]);
  });
});

describe('leituraDeArquivo', () => {
  it.each([
    ['Read', {}, ''],
    ['read_file', {}, ''],
    ['mcp__filesystem__read_text_file', {}, ''],
    ['mcp__gh__get_file_contents', {}, ''],
    ['str_replace_based_edit_tool', {}, ''],
    ['Bash', { command: 'cd x && sed -n 1,80p a.ts' }, ''],
    ['Bash', { command: "find . -name '*.json' -exec cat {} +" }, ''],
    ['Bash', { command: 'git show HEAD:a.ts' }, ''],
    ['Bash', { command: 'python -c "print(open(\'a.ts\').read())"' }, ''],
    ['shell', { command: ['bash', '-lc', '/usr/bin/cat a.ts | grep x'] }, ''],
    ['shell', { command: 'powershell Get-Content a.ts' }, ''],
    ['shell', { command: 'type a.ts' }, ''],
    ['qualquer', {}, '     1→import x\n     2→import y\n     3→\n     4→const z = 1;'],
    ['qualquer', {}, '1\timport x\n2\timport y\n3\tconst z = 1;'],
  ])('%s %j é leitura', (nome, argumentos, texto) => {
    expect(leituraDeArquivo(nome, argumentos, texto)).toBe(true);
  });

  it.each([
    ['Bash', { command: 'pnpm test' }, 'Tests 12 passed'],
    ['Bash', { command: 'git status && git diff' }, ''],
    ['Bash', { command: 'grep -rn "type Foo" src' }, ''],
    ['Grep', { pattern: 'x' }, 'src/a.ts:1:x'],
    ['Bash', { command: 'docker logs app' }, '12:30:45 INFO a\n12:30:46 INFO b\n12:30:47 INFO c\n12:30:48 INFO d'],
    ['WebFetch', { url: 'https://exemplo.com' }, 'texto'],
  ])('%s %j não é leitura', (nome, argumentos, texto) => {
    expect(leituraDeArquivo(nome, argumentos, texto)).toBe(false);
  });
});

describe('aplicarEdicoes', () => {
  it('troca só o texto pedido, sem tocar no original, e copia só o caminho', () => {
    const [saida, , parte1] = lerBlocos(claude, 'claude');
    const novo = aplicarEdicoes(claude, [
      { caminho: saida!.caminho, de: saida!.texto, para: 'A' },
      { caminho: parte1!.caminho, de: parte1!.texto, para: 'B' },
    ]) as typeof claude;
    expect(lerBlocos(novo, 'claude').map((b) => b.texto)).toEqual(['A', 'conteúdo do arquivo', 'B', 'parte 2', 'de uma chamada que o cliente tirou']);
    expect(novo.messages[0]).toBe(claude.messages[0]);
    expect(novo.messages[2]!.content[1]).toBe(claude.messages[2]!.content[1]);
    expect(novo.messages[2]).not.toBe(claude.messages[2]);
  });

  it('o texto já não é o esperado (o motor mexeu nas mensagens): a troca é ignorada', () => {
    const novo = aplicarEdicoes(claude, [
      { caminho: ['messages', 2, 'content', 0, 'content'], de: 'outra coisa', para: 'X' },
      { caminho: ['messages', 9, 'content', 'nada'], de: 'x', para: 'X' },
    ]);
    expect(novo).toEqual(claude);
  });
});

describe('copiaDasMensagens', () => {
  it('o que o motor põe no system ou no começo das mensagens não volta para o corpo original', () => {
    const corpo = { system: [{ type: 'text', text: 'a' }], messages: [{ role: 'system', content: [{ type: 'text', text: 's' }] }, { role: 'user', content: 'oi' }], input: [{ type: 'message', role: 'system', content: 'i' }] };
    const antes = structuredClone(corpo);
    const copia = copiaDasMensagens(corpo) as typeof corpo;
    copia.system.push({ type: 'text', text: 'b' });
    copia.messages.unshift({ role: 'system', content: 'x' } as never);
    (copia.messages[1]!.content as object[]).push({});
    (copia.messages[1]!.content as Array<{ text: string }>)[0]!.text = 'mudou';
    copia.input[0]!.content = 'mudou';
    expect(corpo).toEqual(antes);
  });
});

describe('caracteresDoCorpo', () => {
  it('conta o texto e ignora imagem e raciocínio cifrado', () => {
    const base = caracteresDoCorpo({ messages: [{ role: 'user', content: 'abc' }] });
    expect(caracteresDoCorpo({ messages: [{ role: 'user', content: 'abcdef' }] })).toBe(base + 3);
    const comImagem = (dado: string) => caracteresDoCorpo({ messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', data: dado } }, { type: 'image_url', image_url: { url: dado } }] }], input: [{ encrypted_content: dado }] });
    expect(comImagem('A'.repeat(50_000))).toBe(comImagem(''));
  });
});
