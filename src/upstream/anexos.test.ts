// A matriz de tradução de `anexos.ts` conferida no tradutor de VERDADE do motor: um sync que passe a levar (ou a perder)
// um anexo reprova aqui, e a rota e os indicadores mudam junto.
import { describe, expect, it } from 'vitest';
import { translateRequest } from 'open-sse/translator/index.js';
import { anexosPorFormato, comoChegaOAnexo, formatoDoDestino, repasseNativo, traducaoLevaOAnexo } from './anexos';
import type { TipoDeAnexo } from '@/engine/tipos';

const MARCA = 'TUFSQ0FEQUFORVhP';
const MIME: Record<TipoDeAnexo, string> = { imagem: 'image/png', pdf: 'application/pdf', audio: 'audio/wav' };
const GEMINI = ['gemini', 'gemini-cli', 'antigravity', 'vertex'];
/** Destino → um provedor que fala aquele formato. */
const DESTINOS: Record<string, string> = { openai: 'openai', 'openai-responses': 'codex', claude: 'claude', gemini: 'gemini', 'gemini-cli': 'gemini-cli', antigravity: 'antigravity', vertex: 'vertex' };

function pedido(origem: string, tipo: TipoDeAnexo): Record<string, unknown> {
  const url = `data:${MIME[tipo]};base64,${MARCA}`;
  const audio = { type: 'input_audio', input_audio: { data: MARCA, format: 'wav' } };
  if (origem === 'openai') {
    const bloco = tipo === 'imagem' ? { type: 'image_url', image_url: { url } } : tipo === 'pdf' ? { type: 'file', file: { filename: 'a.pdf', file_data: url } } : audio;
    return { model: 'm', messages: [{ role: 'user', content: [bloco] }] };
  }
  if (origem === 'openai-responses') {
    const bloco = tipo === 'imagem' ? { type: 'input_image', image_url: url } : tipo === 'pdf' ? { type: 'input_file', filename: 'a.pdf', file_data: url } : audio;
    return { model: 'm', input: [{ type: 'message', role: 'user', content: [bloco] }] };
  }
  if (origem === 'claude') return { model: 'm', max_tokens: 10, messages: [{ role: 'user', content: [{ type: tipo === 'imagem' ? 'image' : 'document', source: { type: 'base64', media_type: MIME[tipo], data: MARCA } }] }] };
  return { model: 'm', request: { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: MIME[tipo], data: MARCA } }] }] } };
}

type No = { type?: unknown; inlineData?: { data?: unknown; mimeType?: string; mime_type?: string }; source?: { data?: unknown; media_type?: string }; image_url?: unknown; input_audio?: { data?: unknown }; file?: { file_data?: unknown }; file_data?: unknown };
/** O bloco que o provedor daquele formato entende como este tipo de anexo, com o conteúdo dentro. */
function eOBlocoCerto(destino: string, tipo: TipoDeAnexo, no: No): boolean {
  const tem = (v: unknown) => typeof v === 'string' && v.includes(MARCA);
  const doTipo = (v: unknown) => typeof v === 'string' && v.startsWith(`data:${tipo === 'imagem' ? 'image/' : MIME[tipo]}`);
  if (GEMINI.includes(destino)) {
    const dados = no.inlineData;
    return !!dados && tem(dados.data) && (dados.mimeType ?? dados.mime_type) === MIME[tipo];
  }
  if (destino === 'claude') {
    const esperado = tipo === 'imagem' ? 'image' : tipo === 'pdf' ? 'document' : null;
    return no.type === esperado && tem(no.source?.data) && no.source?.media_type === MIME[tipo];
  }
  if (tipo === 'audio') return no.type === 'input_audio' && tem(no.input_audio?.data);
  if (destino === 'openai') {
    const url = (no.image_url as { url?: unknown } | undefined)?.url;
    if (tipo === 'imagem') return no.type === 'image_url' && doTipo(url) && tem(url);
    return no.type === 'file' && tem(no.file?.file_data);
  }
  if (tipo === 'imagem') return no.type === 'input_image' && doTipo(no.image_url) && tem(no.image_url);
  return no.type === 'input_file' && tem(no.file_data);
}

const achaBloco = (destino: string, tipo: TipoDeAnexo, no: unknown): boolean =>
  !!no && typeof no === 'object' && (eOBlocoCerto(destino, tipo, no as No) || Object.values(no).some((v) => achaBloco(destino, tipo, v)));

describe('tradução de anexos: a tabela bate com o tradutor do motor', () => {
  const casos = ['openai', 'openai-responses', 'claude', 'antigravity'].flatMap((origem) =>
    Object.keys(DESTINOS).flatMap((destino) =>
      (['imagem', 'pdf', 'audio'] as const)
        // O formato da Anthropic não tem bloco de áudio.
        .filter((tipo) => !(origem === 'claude' && tipo === 'audio'))
        .map((tipo) => ({ origem, destino, tipo })),
    ),
  );

  it.each(casos)('$tipo de $origem para $destino', ({ origem, destino, tipo }) => {
    let saiu: unknown = null;
    try {
      saiu = translateRequest(origem, destino, 'm', pedido(origem, tipo), true, { projectId: 'p' }, DESTINOS[destino]!, null);
    } catch {
      saiu = null;
    }
    expect(traducaoLevaOAnexo(origem, destino, tipo)).toBe(achaBloco(destino, tipo, saiu));
  });
});

describe('como o anexo chega a um provedor+modelo', () => {
  it('Codex: lê PDF nos modelos com visão (patch 008), inclusive os que a tabela do motor não lista', () => {
    for (const modelo of ['gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-6.2-sol']) expect(anexosPorFormato('codex', modelo).pdf).toEqual(['chat_completions', 'responses', 'messages', 'gemini']);
    expect(comoChegaOAnexo('cx', 'gpt-5.6-terra', 'openai', 'pdf')).toBe('chega');
    // O inverso: sem visão, sem PDF; e o áudio segue de fora.
    expect(comoChegaOAnexo('codex', 'gpt-reserve', 'openai', 'pdf')).toBe('modelo');
    expect(comoChegaOAnexo('codex', 'gpt-5.6-terra', 'openai', 'audio')).toBe('modelo');
  });

  it('PDF chega ao Claude pelos quatro formatos de API (antes do patch 007, o Responses o perdia)', () => {
    expect(anexosPorFormato('claude', 'claude-sonnet-5-5').pdf).toEqual(['chat_completions', 'responses', 'messages', 'gemini']);
  });

  it('o modelo lê, mas a tradução não leva: o motivo é a conversão', () => {
    expect(comoChegaOAnexo('claude', 'claude-sonnet-5-5', 'claude', 'audio')).toBe('modelo');
    expect(traducaoLevaOAnexo('claude', 'kiro', 'pdf')).toBe(false);
  });

  it('o mesmo modelo muda de resposta conforme o provedor', () => {
    expect(anexosPorFormato('claude', 'claude-haiku-5-5').pdf.length).toBeGreaterThan(0);
    expect(anexosPorFormato('opencode-go', 'claude-haiku-5-5').pdf).toEqual([]);
  });

  it('o destino é o do motor', () => {
    expect(formatoDoDestino('codex', 'gpt-5.6-terra', 'openai')).toBe('openai-responses');
    expect(formatoDoDestino('claude', 'claude-sonnet-5-5', 'openai')).toBe('claude');
  });

  it('passagem nativa: só quando a ferramenta e o provedor são da mesma casa', () => {
    const codex = { 'user-agent': 'codex_cli_rs/0.61' };
    expect(repasseNativo(codex, {}, 'codex')).toBe(true);
    expect(repasseNativo(codex, {}, 'claude')).toBe(false);
    expect(repasseNativo({ 'user-agent': 'curl/8.9' }, {}, 'codex')).toBe(false);
  });
});

describe('o que vai dentro depois de traduzir (patch 007)', () => {
  const PDF = `data:application/pdf;base64,${MARCA}`;
  const traduzir = (origem: string, destino: string, corpo: Record<string, unknown>) => JSON.stringify(translateRequest(origem, destino, 'm', corpo, true, { projectId: 'p' }, DESTINOS[destino]!, null));

  it('Chat Completions → Responses: vira input_file com o nome, nunca o base64 como texto', () => {
    const saiu = traduzir('openai', 'openai-responses', { model: 'm', messages: [{ role: 'user', content: [{ type: 'file', file: { filename: 'nota.pdf', file_data: PDF } }, { type: 'text', text: 'resuma' }] }] });
    expect(saiu).toContain(`{"type":"input_file","filename":"nota.pdf","file_data":"${PDF}"}`);
    expect(saiu.split(MARCA)).toHaveLength(2);
  });

  it('PDF que a ferramenta devolveu (Claude Code) segue como arquivo, não como JSON no texto', () => {
    const corpo = { model: 'm', max_tokens: 10, messages: [
      { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'Read', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: MARCA } }] }] },
    ] };
    const saiu = traduzir('claude', 'openai-responses', corpo);
    expect(saiu).toContain(`"type":"input_file","filename":"document.pdf","file_data":"${PDF}"`);
    expect(saiu.split(MARCA)).toHaveLength(2);
  });

  it('documento de texto da Anthropic vira texto', () => {
    const saiu = traduzir('claude', 'openai', { model: 'm', max_tokens: 10, messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'text', media_type: 'text/plain', data: 'linha do documento' } }] }] });
    expect(saiu).toContain('linha do documento');
  });

  it('o inverso: imagem segue como imagem nos mesmos caminhos', () => {
    expect(traduzir('openai', 'openai-responses', pedido('openai', 'imagem'))).toContain('"type":"input_image"');
    expect(traduzir('antigravity', 'openai', pedido('antigravity', 'imagem'))).toContain('"type":"image_url"');
  });
});
