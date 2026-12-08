// `/v1/models` honesto: lista só o que ESTA chave pode chamar e que tem conta servindo agora. Quem decide é o mesmo
// planejador do proxy (um plano sem bloqueio por modelo), então a lista nunca promete o que a rota recusaria. O
// 9router listava o catálogo inteiro, inclusive modelo sem conta nenhuma.
import { planejar } from '@/engine/planejar';
import type { Chave, Foto, Pedido, Plano } from '@/engine/tipos';
import { anexosDasCandidatas, type AnexosAceitos } from '@/server/anexos';

export type ModeloListado = { id: string; tipo: 'modelo' | 'combo' | 'virtual'; nome: string; contexto: number | null; anexos: AnexosAceitos };

export function modelosDaChave(foto: Foto, chave: Chave, contexto: Pick<Pedido, 'ip' | 'gasto' | 'agora'>): ModeloListado[] {
  const plano = (modelo: string): Plano =>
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
      temVideo: false,
      garanteSchema: null,
      sessao: null,
      ip: contexto.ip,
      gasto: contexto.gasto,
      agora: contexto.agora,
      aleatorio: () => 0,
      afinidade: () => null,
      rodizio: () => 0,
    });

  const saida: ModeloListado[] = [];
  // Entra o que tem rota agora, com os anexos que alguma candidata dessa rota recebe.
  const listar = (id: string, tipo: ModeloListado['tipo'], nome: string, contexto: number | null) => {
    const doPedido = plano(id);
    if (doPedido.bloqueio === null) saida.push({ id, tipo, nome, contexto, anexos: anexosDasCandidatas(foto, doPedido) });
  };
  for (const combo of foto.combos) if (combo.ativo) listar(combo.id, 'combo', `Combo ${combo.id}`, null);
  for (const virtual of foto.modelosVirtuais) listar(virtual.id, 'virtual', virtual.id, null);
  const servidos = [...new Set(foto.provedores.flatMap((p) => p.modelos.filter((m) => m !== '*')))].sort();
  for (const id of servidos) {
    const doCatalogo = foto.modelos.find((m) => m.id === id);
    listar(id, 'modelo', doCatalogo?.nome ?? id, doCatalogo?.contexto ?? null);
  }
  return saida;
}

/** Na API as chaves saem em inglês; cada lista diz por quais formatos de API aquele anexo chega (vazia = não chega). */
const anexosNaApi = (a: AnexosAceitos) => ({ image: a.imagem, pdf: a.pdf, audio: a.audio });

/** No formato da OpenAI, ou da Anthropic quando o cliente manda `anthropic-version` (Claude Code, SDK Anthropic). */
export function respostaDeModelos(modelos: ModeloListado[], formato: 'openai' | 'anthropic', criadoEm: Date): unknown {
  if (formato === 'anthropic') {
    return {
      data: modelos.map((m) => ({ type: 'model', id: m.id, display_name: m.nome, created_at: criadoEm.toISOString(), attachments: anexosNaApi(m.anexos) })),
      has_more: false,
      first_id: modelos[0]?.id ?? null,
      last_id: modelos.at(-1)?.id ?? null,
    };
  }
  const created = Math.floor(criadoEm.getTime() / 1000);
  return {
    object: 'list',
    data: modelos.map((m) => ({ id: m.id, object: 'model', created, owned_by: 'gabriel-router', ...(m.contexto ? { context_length: m.contexto } : {}), attachments: anexosNaApi(m.anexos) })),
  };
}
