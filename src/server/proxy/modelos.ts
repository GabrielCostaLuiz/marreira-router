// `/v1/models` honesto: lista só o que ESTA chave pode chamar e que tem conta servindo agora. Quem decide é o mesmo
// planejador do proxy (um plano sem bloqueio por modelo), então a lista nunca promete o que a rota recusaria. O
// 9router listava o catálogo inteiro, inclusive modelo sem conta nenhuma.
import { planejar } from '@/engine/planejar';
import type { Chave, Foto, Pedido } from '@/engine/tipos';

export type ModeloListado = { id: string; tipo: 'modelo' | 'combo' | 'virtual'; nome: string; contexto: number | null };

export function modelosDaChave(foto: Foto, chave: Chave, contexto: Pick<Pedido, 'ip' | 'gasto' | 'agora'>): ModeloListado[] {
  const servivel = (modelo: string) =>
    planejar(foto, {
      chave,
      modelo,
      contasDoCabecalho: [],
      excluirDoCabecalho: [],
      estrategiaDoCabecalho: null,
      userAgent: '',
      endpoint: '/v1/models',
      tokensDeEntrada: 0,
      temImagem: false,
      temAudio: false,
      garanteSchema: null,
      sessao: null,
      ip: contexto.ip,
      gasto: contexto.gasto,
      agora: contexto.agora,
      aleatorio: () => 0,
      afinidade: () => null,
      rodizio: () => 0,
    }).bloqueio === null;

  const saida: ModeloListado[] = [];
  for (const combo of foto.combos) if (combo.ativo && servivel(combo.id)) saida.push({ id: combo.id, tipo: 'combo', nome: `Combo ${combo.id}`, contexto: null });
  for (const virtual of foto.modelosVirtuais) if (servivel(virtual.id)) saida.push({ id: virtual.id, tipo: 'virtual', nome: virtual.id, contexto: null });
  const servidos = [...new Set(foto.provedores.flatMap((p) => p.modelos.filter((m) => m !== '*')))].sort();
  for (const id of servidos) {
    if (!servivel(id)) continue;
    const doCatalogo = foto.modelos.find((m) => m.id === id);
    saida.push({ id, tipo: 'modelo', nome: doCatalogo?.nome ?? id, contexto: doCatalogo?.contexto ?? null });
  }
  return saida;
}

/** No formato da OpenAI, ou da Anthropic quando o cliente manda `anthropic-version` (Claude Code, SDK Anthropic). */
export function respostaDeModelos(modelos: ModeloListado[], formato: 'openai' | 'anthropic', criadoEm: Date): unknown {
  if (formato === 'anthropic') {
    return {
      data: modelos.map((m) => ({ type: 'model', id: m.id, display_name: m.nome, created_at: criadoEm.toISOString() })),
      has_more: false,
      first_id: modelos[0]?.id ?? null,
      last_id: modelos.at(-1)?.id ?? null,
    };
  }
  const created = Math.floor(criadoEm.getTime() / 1000);
  return {
    object: 'list',
    data: modelos.map((m) => ({ id: m.id, object: 'model', created, owned_by: 'gabriel-router', ...(m.contexto ? { context_length: m.contexto } : {}) })),
  };
}
