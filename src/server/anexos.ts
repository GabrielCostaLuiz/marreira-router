// O que uma rota ou um modelo aceita de anexo, para o `/v1/models` e para o painel. É a mesma conta do planejador: o
// motor (por provedor+modelo e formato do cliente) e a visão desmarcada no catálogo.
import type { Foto, Plano } from '@/engine/tipos';
import { anexosPorFormato, FORMATOS_DE_API, type FormatoDeApi } from '@/upstream';

export type AnexosAceitos = Record<'imagem' | 'pdf' | 'audio', FormatoDeApi[]>;

/** O que UM provedor recebe com UM modelo, já com a restrição do catálogo. */
export function anexosDoModeloNoProvedor(foto: Pick<Foto, 'modelos'>, upstreamId: string, modelo: string): AnexosAceitos {
  const doMotor = anexosPorFormato(upstreamId, modelo);
  const doCatalogo = foto.modelos.find((m) => m.id === modelo);
  return doCatalogo && !doCatalogo.capacidades.includes('vision') ? { ...doMotor, imagem: [] } : doMotor;
}

/** A soma das candidatas de um plano: o anexo chega por um formato quando ALGUMA delas o recebe (as outras saem da rota). */
export function anexosDasCandidatas(foto: Pick<Foto, 'modelos'>, plano: Plano): AnexosAceitos {
  const pares = new Map<string, { upstreamId: string; modelo: string }>();
  for (const estagio of plano.estagios) for (const c of estagio.candidatas) pares.set(`${c.upstreamId}|${estagio.modelo}`, { upstreamId: c.upstreamId, modelo: estagio.modelo });
  const todos = [...pares.values()].map((p) => anexosDoModeloNoProvedor(foto, p.upstreamId, p.modelo));
  const uniao = (tipo: keyof AnexosAceitos) => FORMATOS_DE_API.filter((f) => todos.some((a) => a[tipo].includes(f)));
  return { imagem: uniao('imagem'), pdf: uniao('pdf'), audio: uniao('audio') };
}
