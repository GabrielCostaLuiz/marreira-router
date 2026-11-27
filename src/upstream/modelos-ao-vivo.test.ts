// Onde perguntar a lista de modelos de cada provedor e como ler a resposta dos formatos mais comuns. A chamada de
// verdade (endereço + autenticação pelo executor do motor) é testada contra o provedor de mentira em
// `src/server/painel/modelos-do-provedor.server.test.ts`.
import { describe, expect, it } from 'vitest';
import REGISTRY from 'open-sse/providers/registry/index.js';
import { lerListaDeModelos, listaDeMidia, urlDaListaDeModelos } from './modelos-ao-vivo';

describe('urlDaListaDeModelos', () => {
  it('usa o modelsUrl do registro antes de tudo', () => {
    expect(urlDaListaDeModelos({ modelsUrl: 'https://x.dev/v1/models/metadata', validateUrl: 'https://x.dev/v1/models' }, 'https://x.dev/v1/chat/completions')).toBe(
      'https://x.dev/v1/models/metadata',
    );
  });

  it('usa o validateUrl só quando ele É a rota de modelos (saldo e uso não servem)', () => {
    expect(urlDaListaDeModelos({ validateUrl: 'https://api.groq.com/openai/v1/models' }, null)).toBe('https://api.groq.com/openai/v1/models');
    expect(urlDaListaDeModelos({ validateUrl: 'https://ollama.com/api/tags' }, null)).toBe('https://ollama.com/api/tags');
    expect(urlDaListaDeModelos({ validateUrl: 'https://xquik.com/api/v1/credits' }, 'https://xquik.com/api/v1/chat/completions')).toBe('https://xquik.com/api/v1/models');
    expect(urlDaListaDeModelos({ validateUrl: 'https://api.synthetic.new/v2/quotas' }, null)).toBeNull();
  });

  it.each([
    ['https://openrouter.ai/api/v1/chat/completions', 'https://openrouter.ai/api/v1/models'],
    ['https://chatgpt.com/backend-api/codex/responses', 'https://chatgpt.com/backend-api/codex/models'],
    ['https://api.anthropic.com/v1/messages', 'https://api.anthropic.com/v1/models'],
    ['https://api.anthropic.com/v1/messages?beta=true', 'https://api.anthropic.com/v1/models'],
    ['https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:streamGenerateContent?alt=sse', 'https://generativelanguage.googleapis.com/v1beta/models'],
    ['https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent', 'https://generativelanguage.googleapis.com/v1beta/models'],
    ['http://localhost:11434/api/chat', 'http://localhost:11434/api/tags'],
  ])('deriva do endereço de conversa: %s', (conversa, lista) => {
    expect(urlDaListaDeModelos(undefined, conversa)).toBe(lista);
  });

  it('sem nada que dê para derivar, não inventa endereço', () => {
    expect(urlDaListaDeModelos(undefined, 'https://exemplo.com/agent.v1.AgentService/Run')).toBeNull();
    expect(urlDaListaDeModelos(undefined, null)).toBeNull();
  });

  it('os provedores do registro que declaram modelsUrl caem nele', () => {
    const comLista = REGISTRY.filter((e) => e.transport?.modelsUrl);
    expect(comLista.length).toBeGreaterThan(0);
    for (const e of comLista) expect(urlDaListaDeModelos(e.transport, null)).toBe(e.transport!.modelsUrl);
  });
});

describe('listaDeMidia', () => {
  it('ElevenLabs: /v1/models na raiz da API do ttsConfig, com o cabeçalho que ele declara', () => {
    expect(listaDeMidia({ baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech', authHeader: 'xi-api-key' })).toEqual({ url: 'https://api.elevenlabs.io/v1/models', cabecalho: 'xi-api-key' });
    const el = REGISTRY.find((e) => e.id === 'elevenlabs')!;
    expect(listaDeMidia(el.ttsConfig as { baseUrl?: string; authHeader?: string })?.url).toBe('https://api.elevenlabs.io/v1/models');
  });

  it('sem cabeçalho declarado ou endereço inválido, não inventa', () => {
    expect(listaDeMidia({ baseUrl: 'https://api.exemplo.com/v1/tts' })).toBeNull();
    expect(listaDeMidia({ baseUrl: 'nao é url', authHeader: 'x' })).toBeNull();
    expect(listaDeMidia(undefined)).toBeNull();
  });
});

describe('lerListaDeModelos', () => {
  it('ElevenLabs: lista solta com model_id; o que só converte voz fica de fora', () => {
    expect(
      lerListaDeModelos([
        { model_id: 'eleven_multilingual_v2', name: 'Eleven Multilingual v2', can_do_text_to_speech: true },
        { model_id: 'eleven_english_sts_v2', name: "Eleven English v2 (STS)", can_do_text_to_speech: false, can_do_voice_conversion: true },
      ]),
    ).toEqual([{ id: 'eleven_multilingual_v2', nome: 'Eleven Multilingual v2', contexto: null }]);
  });

  it('OpenAI e OpenRouter: data[] com contexto (direto ou no top_provider)', () => {
    expect(
      lerListaDeModelos({
        object: 'list',
        data: [
          { id: 'gpt-5', object: 'model' },
          { id: 'z/modelo', name: 'Z: Modelo', context_length: 200_000 },
          { id: 'y/outro', top_provider: { context_length: 64_000 } },
        ],
      }),
    ).toEqual([
      { id: 'gpt-5', nome: null, contexto: null },
      { id: 'y/outro', nome: null, contexto: 64_000 },
      { id: 'z/modelo', nome: 'Z: Modelo', contexto: 200_000 },
    ]);
  });

  it('Anthropic: display_name vira o nome', () => {
    expect(lerListaDeModelos({ data: [{ id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', type: 'model' }], has_more: false })).toEqual([
      { id: 'claude-opus-5-5', nome: 'Claude Opus 5.5', contexto: null },
    ]);
  });

  it('Gemini: models[] com o prefixo models/ tirado do id', () => {
    expect(lerListaDeModelos({ models: [{ name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', inputTokenLimit: 1_048_576 }] })).toEqual([
      { id: 'gemini-2.5-pro', nome: 'Gemini 2.5 Pro', contexto: 1_048_576 },
    ]);
  });

  it('Ollama: models[] com name e model iguais', () => {
    expect(lerListaDeModelos({ models: [{ name: 'llama3:8b', model: 'llama3:8b', size: 1 }] })).toEqual([{ id: 'llama3:8b', nome: null, contexto: null }]);
  });

  it('lista solta de ids, repetidos e lixo', () => {
    expect(lerListaDeModelos(['b', 'a', 'b', '', 3, null, { sem: 'id' }])).toEqual([
      { id: 'a', nome: null, contexto: null },
      { id: 'b', nome: null, contexto: null },
    ]);
    expect(lerListaDeModelos({ erro: 'nada aqui' })).toEqual([]);
    expect(lerListaDeModelos(null)).toEqual([]);
  });
});
