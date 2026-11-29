// Limites da chave: requisições por minuto, tokens por minuto (estimados na entrada) e requisições simultâneas.
// Em memória, janela deslizante de 60 s (um processo por instância nesta fase). 0 = sem limite.
import type { LimitesDaChave } from '@/engine/esquemas';
import { unicoNoProcesso } from '@/server/unico';

const JANELA_MS = 60_000;

type Uso = { pedidos: number[]; tokens: Array<{ em: number; n: number }>; emCurso: number };
// Um por processo (ver `unico.ts`): o limite da chave vale somado, venha o pedido pelo `/v1` ou pela conversa de teste.
const usos = unicoNoProcesso('limitador', () => new Map<string, Uso>());

function uso(chaveId: string): Uso {
  let u = usos.get(chaveId);
  if (!u) {
    u = { pedidos: [], tokens: [], emCurso: 0 };
    usos.set(chaveId, u);
  }
  return u;
}

/** Qual limite da chave estourou (o nome dele em cada idioma: `erros.limites`, em `src/i18n/pt/proxy.ts`). */
export type Recusa = { limite: 'conc' | 'rpm' | 'tpm'; max: number; tenteEmS: number };

/** Reserva um lugar para a requisição. Devolve a recusa (429) ou a função que libera o lugar ao terminar. */
export function reservar(chaveId: string, limites: LimitesDaChave, tokens: number, agora = Date.now()): { recusa: Recusa } | { liberar: () => void } {
  const u = uso(chaveId);
  u.pedidos = u.pedidos.filter((t) => agora - t < JANELA_MS);
  u.tokens = u.tokens.filter((t) => agora - t.em < JANELA_MS);
  const tenteEm = (desde: number | undefined) => Math.max(1, Math.ceil(((desde ?? agora) + JANELA_MS - agora) / 1000));

  if (limites.conc > 0 && u.emCurso >= limites.conc) return { recusa: { limite: 'conc', max: limites.conc, tenteEmS: 1 } };
  if (limites.rpm > 0 && u.pedidos.length >= limites.rpm) return { recusa: { limite: 'rpm', max: limites.rpm, tenteEmS: tenteEm(u.pedidos[0]) } };
  const tokensNaJanela = u.tokens.reduce((s, t) => s + t.n, 0);
  if (limites.tpm > 0 && tokensNaJanela + tokens > limites.tpm) {
    return { recusa: { limite: 'tpm', max: limites.tpm, tenteEmS: tenteEm(u.tokens[0]?.em) } };
  }

  u.pedidos.push(agora);
  u.tokens.push({ em: agora, n: tokens });
  u.emCurso += 1;
  let liberado = false;
  return {
    liberar: () => {
      if (liberado) return;
      liberado = true;
      u.emCurso = Math.max(0, u.emCurso - 1);
    },
  };
}

/** Só para os testes. */
export function zerarLimitador(): void {
  usos.clear();
}
