// Destino de rede que o servidor chama a pedido de quem configura (endereço de provedor compatível, servidor local).
// Sem esta conferência, quem cadastra um provedor podia apontar o roteador para dentro do servidor (outros containers
// da rede, o painel do proxy reverso, o metadado da nuvem) e ler o começo da resposta pelo "Testar" e pela lista de
// modelos. A regra: http(s), sem usuário e senha na URL, sem `#` (enganava a montagem do endereço `/models`), e host
// público, conferido também pelo DNS (o `ssrfGuard` do 9router: nome que RESOLVE para endereço interno é recusado).
//
// Servidor local de verdade (Ollama, LM Studio na rede da casa ou ao lado no Docker) entra pela lista da instância:
// `MR_DESTINOS_INTERNOS` = hosts separados por vírgula, com ou sem porta (`ollama:11434,192.168.0.10`).
import { assertPublicUrlResolved } from '@/shared/utils/ssrfGuard.js';

const VALIDADE_MS = 60_000;
const conferidos = new Map<string, { motivo: string | null; ate: number }>();

/** A forma do endereço, sem rede: o motivo da recusa, ou `null` se a forma serve. */
export function problemaNaFormaDoDestino(valor: string): string | null {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return 'endereço inválido';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'o endereço precisa ser http(s)';
  if (url.username || url.password) return 'o endereço não pode levar usuário e senha (a chave vai na credencial da conta)';
  if (valor.includes('#')) return 'o endereço não pode ter "#"';
  return null;
}

function liberados(): string[] {
  return (process.env.MR_DESTINOS_INTERNOS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

/** Host liberado pela instância: a entrada sem porta vale para qualquer porta; com porta, só para ela. */
export function destinoLiberado(url: URL, lista = liberados()): boolean {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const porta = url.port || (url.protocol === 'https:' ? '443' : '80');
  return lista.some((entrada) => {
    const [h, p] = entrada.startsWith('[') ? [entrada.slice(1, entrada.indexOf(']')), entrada.split(']:')[1]] : entrada.split(':');
    return h === host && (!p || p === porta);
  });
}

/**
 * Pode chamar este endereço? Devolve o motivo da recusa, ou `null`. Guarda o resultado 60 s (o caminho quente do proxy
 * confere a cada tentativa de conta com endereço próprio).
 */
export async function problemaNoDestino(valor: string, agora = Date.now()): Promise<string | null> {
  const guardado = conferidos.get(valor);
  if (guardado && guardado.ate > agora) return guardado.motivo;
  let motivo = problemaNaFormaDoDestino(valor);
  if (!motivo && !destinoLiberado(new URL(valor))) {
    try {
      await assertPublicUrlResolved(valor);
    } catch {
      motivo = `o endereço ${new URL(valor).host} é interno (loopback, rede privada ou nome de container); libere em MR_DESTINOS_INTERNOS se for um servidor local de verdade`;
    }
  }
  conferidos.set(valor, { motivo, ate: agora + VALIDADE_MS });
  if (conferidos.size > 1_000) for (const [k, v] of conferidos) if (v.ate <= agora) conferidos.delete(k);
  return motivo;
}

/** Só para os testes. */
export function esquecerDestinos(): void {
  conferidos.clear();
}
