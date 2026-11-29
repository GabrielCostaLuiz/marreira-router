/** O fuso do navegador de quem está olhando (`America/Sao_Paulo`), ou null. Só no cliente. */
export function fusoDoNavegador(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
