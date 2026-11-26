import { describe, expect, it } from 'vitest';
import { comoChegaOSchema, FORMATS, pedeJsonSchema } from './index';

const schema = { type: 'object', properties: { a: { type: 'string' } } };

describe('pedeJsonSchema: o schema de saída em cada formato de cliente', () => {
  it('OpenAI: response_format json_schema sim, json_object não', () => {
    expect(pedeJsonSchema({ response_format: { type: 'json_schema', json_schema: { name: 'x', schema } } }, FORMATS.OPENAI)).toBe(true);
    expect(pedeJsonSchema({ response_format: { type: 'json_object' } }, FORMATS.OPENAI)).toBe(false);
    expect(pedeJsonSchema({ messages: [] }, FORMATS.OPENAI)).toBe(false);
  });

  it('Responses (Codex): text.format', () => {
    expect(pedeJsonSchema({ text: { format: { type: 'json_schema', name: 'x', schema } } }, FORMATS.OPENAI_RESPONSES)).toBe(true);
    expect(pedeJsonSchema({ text: { verbosity: 'low' } }, FORMATS.OPENAI_RESPONSES)).toBe(false);
  });

  it('Claude: output_config.format (o effort sozinho não conta)', () => {
    expect(pedeJsonSchema({ output_config: { format: { type: 'json_schema', schema } } }, FORMATS.CLAUDE)).toBe(true);
    expect(pedeJsonSchema({ output_config: { effort: 'high' } }, FORMATS.CLAUDE)).toBe(false);
  });

  it('o campo de outro formato não conta (corpo OpenAI não tem output_config)', () => {
    expect(pedeJsonSchema({ output_config: { format: { type: 'json_schema', schema } } }, FORMATS.OPENAI)).toBe(false);
    expect(pedeJsonSchema(null, FORMATS.OPENAI)).toBe(false);
  });
});

describe('comoChegaOSchema: por provedor do motor', () => {
  it('nativo nas famílias que têm o campo: Claude, Codex, OpenAI com nome', () => {
    expect(comoChegaOSchema('claude', FORMATS.OPENAI)).toBe('nativo');
    expect(comoChegaOSchema('anthropic-compatible-meu', FORMATS.OPENAI)).toBe('nativo');
    expect(comoChegaOSchema('codex', FORMATS.OPENAI)).toBe('nativo');
    expect(comoChegaOSchema('openai-compatible-responses-meu', FORMATS.OPENAI)).toBe('nativo');
    expect(comoChegaOSchema('deepseek', FORMATS.OPENAI)).toBe('nativo');
  });

  it('compatível com OpenAI cadastrado à mão: só instrução (o motor rebaixa para json_object)', () => {
    expect(comoChegaOSchema('openai-compatible-chat-meu', FORMATS.OPENAI)).toBe('instrucao');
  });

  it('ausente onde o formato não tem o campo, ou o provedor recusa o output_config', () => {
    expect(comoChegaOSchema('antigravity', FORMATS.OPENAI)).toBe('ausente');
    expect(comoChegaOSchema('kiro', FORMATS.CLAUDE)).toBe('ausente');
    expect(comoChegaOSchema('minimax', FORMATS.CLAUDE)).toBe('ausente');
  });
});
