// IP dentro de uma lista de CIDRs (IPv4 e IPv6), sem `node:net` (o motor é puro). O Node costuma entregar o IP do
// cliente como IPv4 mapeado em IPv6 (`::ffff:127.0.0.1`): é tratado como o IPv4.

function ipv4(texto: string): bigint | null {
  const partes = texto.split('.');
  if (partes.length !== 4) return null;
  let valor = 0n;
  for (const parte of partes) {
    if (!/^\d{1,3}$/.test(parte)) return null;
    const n = Number(parte);
    if (n > 255) return null;
    valor = (valor << 8n) | BigInt(n);
  }
  return valor;
}

function ipv6(texto: string): bigint | null {
  if (!texto.includes(':')) return null;
  let endereco = texto;
  // sufixo IPv4 (::ffff:1.2.3.4)
  const ultimo = endereco.slice(endereco.lastIndexOf(':') + 1);
  let cauda: number[] = [];
  if (ultimo.includes('.')) {
    const v4 = ipv4(ultimo);
    if (v4 === null) return null;
    cauda = [Number(v4 >> 16n), Number(v4 & 0xffffn)];
    endereco = endereco.slice(0, endereco.lastIndexOf(':') + 1) + '0:0';
  }
  const metades = endereco.split('::');
  if (metades.length > 2) return null;
  const blocos = (s: string) => (s ? s.split(':') : []);
  const esquerda = blocos(metades[0] ?? '');
  const direita = metades.length === 2 ? blocos(metades[1] ?? '') : [];
  const faltam = 8 - esquerda.length - direita.length;
  if ((metades.length === 1 && faltam !== 0) || faltam < 0) return null;
  const todos = [...esquerda, ...Array(metades.length === 2 ? faltam : 0).fill('0'), ...direita];
  let valor = 0n;
  for (const bloco of todos) {
    if (!/^[0-9a-f]{1,4}$/i.test(bloco)) return null;
    valor = (valor << 16n) | BigInt(parseInt(bloco, 16));
  }
  if (cauda.length) valor = (valor & ~0xffffffffn) | (BigInt(cauda[0] ?? 0) << 16n) | BigInt(cauda[1] ?? 0);
  return valor;
}

type Endereco = { familia: 4 | 6; valor: bigint };

function lerIp(texto: string): Endereco | null {
  const limpo = texto.trim().replace(/^\[|\]$/g, '');
  const v4 = ipv4(limpo);
  if (v4 !== null) return { familia: 4, valor: v4 };
  const v6 = ipv6(limpo);
  if (v6 === null) return null;
  // IPv4 mapeado (::ffff:a.b.c.d) vira IPv4
  if (v6 >> 32n === 0xffffn) return { familia: 4, valor: v6 & 0xffffffffn };
  return { familia: 6, valor: v6 };
}

export function ipNaFaixa(ip: string, cidr: string): boolean {
  const [base, tamanhoTexto] = cidr.trim().split('/');
  const endereco = lerIp(ip);
  const rede = lerIp(base ?? '');
  if (!endereco || !rede || endereco.familia !== rede.familia) return false;
  const bits = rede.familia === 4 ? 32 : 128;
  const tamanho = tamanhoTexto === undefined ? bits : Number(tamanhoTexto);
  if (!Number.isInteger(tamanho) || tamanho < 0 || tamanho > bits) return false;
  const deslocamento = BigInt(bits - tamanho);
  return endereco.valor >> deslocamento === rede.valor >> deslocamento;
}

/** IP solto ou rede em CIDR (IPv4 ou IPv6) bem formada? (`10.0.0.0/8`, `127.0.0.1`, `2001:db8::/32`) */
export function cidrValido(texto: string): boolean {
  const [base, tamanhoTexto, ...resto] = texto.trim().split('/');
  if (resto.length) return false;
  const rede = lerIp(base ?? '');
  if (!rede) return false;
  if (tamanhoTexto === undefined) return true;
  if (!/^\d{1,3}$/.test(tamanhoTexto)) return false;
  return Number(tamanhoTexto) <= (rede.familia === 4 ? 32 : 128);
}

/** Lista vazia = qualquer IP. IP desconhecido com lista definida = recusado. */
export function ipPermitido(ip: string | null, cidrs: string[]): boolean {
  if (!cidrs.length) return true;
  if (!ip) return false;
  return cidrs.some((cidr) => ipNaFaixa(ip, cidr));
}
