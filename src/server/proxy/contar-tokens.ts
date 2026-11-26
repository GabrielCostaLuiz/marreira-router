// Estimativa para `/v1/messages/count_tokens` (o Claude Code consulta para medir anexos e contexto). Conta só o
// TEXTO (system, ferramentas, blocos das mensagens), ~4 caracteres por token. Mesma regra da rota do 9router (MIT),
// que fica fora do motor copiado.
function caracteres(valor: unknown): number {
  if (valor == null) return 0;
  if (typeof valor === 'string') return valor.length;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor).length;
  if (Array.isArray(valor)) return valor.reduce((soma: number, item) => soma + caracteres(item), 0);
  if (typeof valor === 'object') return Object.entries(valor).reduce((soma, [chave, item]) => soma + chave.length + caracteres(item), 0);
  return 0;
}

function caracteresDoBloco(bloco: unknown): number {
  if (bloco == null) return 0;
  if (typeof bloco === 'string') return bloco.length;
  if (typeof bloco !== 'object') return caracteres(bloco);
  const b = bloco as Record<string, unknown>;
  switch (b.type) {
    case 'text':
      return caracteres(b.text);
    case 'tool_use':
      return caracteres(b.name) + caracteres(b.input);
    case 'tool_result':
      return caracteres(b.content);
    case 'thinking':
      return caracteres(b.thinking);
    default:
      return caracteres(b);
  }
}

export function estimarTokensAnthropic(corpo: Record<string, unknown>): number {
  const mensagens = Array.isArray(corpo.messages) ? corpo.messages : [];
  let total = caracteres(corpo.system) + caracteres(corpo.tools);
  for (const m of mensagens) {
    const conteudo = (m as { content?: unknown } | null)?.content;
    total += typeof conteudo === 'string' ? conteudo.length : Array.isArray(conteudo) ? conteudo.reduce((s: number, b) => s + caracteresDoBloco(b), 0) : caracteres(conteudo);
  }
  return Math.ceil(total / 4);
}
