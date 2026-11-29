// `pnpm carga`: quanto o ROTEADOR acrescenta a um pedido, fase por fase, com corpos de 50 KB, 1 MB e 5 MB contra o
// provedor falso local (nada sai desta máquina). Os tempos vêm do `Server-Timing` do proxy (`src/server/proxy/fases.ts`).
// "fria" = 1ª passagem do corpo (o compressor ainda não viu os blocos); "quente" = mediana das seguintes, que é o caso de
// uma conversa de agente: a cada turno o pedido inteiro volta com um bloco a mais.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, it } from 'vitest';
import { POST as messages } from '@/app/api/v1/messages/route';
import type { ModoDeCompressao, PerfilDeCompressao } from '@/engine/esquemas';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { FASES } from '@/server/proxy/fases';
import { descarregarRegistros } from '@/server/proxy/registro';
import { iniciarProvedorFalso, type ProvedorFalso } from '@/upstream/teste/provedor-falso';

const REPETICOES = 12;
const TAMANHOS = { '50 KB': 50_000, '1 MB': 1_000_000, '5 MB': 5_000_000 };
const CENARIOS: Array<[string, ModoDeCompressao, PerfilDeCompressao]> = [
  ['desligada', 'desligado', 'seguro'],
  ['aplicar/seguro', 'aplicar', 'seguro'],
  ['aplicar/agressivo', 'aplicar', 'agressivo'],
];

let provedor: ProvedorFalso;
let chave = '';

/** Uma conversa de agente até o tamanho pedido: texto, terminal, JSON, busca e leitura de arquivo, em partes iguais. */
function conversa(tamanho: number): unknown[] {
  const saidas = [
    (i: number) => ['Bash', { command: `pnpm test --run ${i}` }, Array.from({ length: 60 }, (_, l) => `\u001b[32m✓\u001b[0m src/caso-${i}-${l}.test.ts (${l % 7} tests) ${l}ms`).join('\n')] as const,
    (i: number) => ['Bash', { command: `curl api/${i}` }, JSON.stringify(Array.from({ length: 25 }, (_, l) => ({ id: i * 100 + l, nome: `item ${l}`, ativo: l % 2 === 0 })), null, 2)] as const,
    (i: number) => ['Grep', { pattern: `alvo${i}` }, Array.from({ length: 60 }, (_, l) => `src/pasta/arquivo${l % 9}.ts:${l + 1}:  const alvo${i} = valor(${l});`).join('\n')] as const,
    (i: number) => ['Read', { file_path: `/repo/src/a${i}.ts` }, Array.from({ length: 60 }, (_, l) => `${String(l + 1).padStart(6)}\tconst x${i}_${l} = calcular(${l}, 'a');`).join('\n')] as const,
  ];
  const mensagens: unknown[] = [{ role: 'user', content: 'Corrija os testes que falham.' }];
  for (let i = 0, soma = 0; soma < tamanho; i++) {
    const [name, input, texto] = saidas[i % saidas.length]!(i);
    mensagens.push({ role: 'assistant', content: [{ type: 'text', text: `Passo ${i}.` }, { type: 'tool_use', id: `t${i}`, name, input }] });
    mensagens.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${i}`, content: texto }] });
    soma += texto.length + 200;
  }
  return mensagens;
}

async function politica(modo: ModoDeCompressao, perfil: PerfilDeCompressao) {
  await db().settings.update({ where: { id: 1 }, data: { data: { compressao: { modo, perfil, concisa: 'desligada' } } } });
  invalidarFoto();
}

async function pedir(corpo: string): Promise<Record<string, number>> {
  const r = await messages(
    new Request('http://localhost/v1/messages', { method: 'POST', body: corpo, headers: { 'content-type': 'application/json', 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'x-mr-explain': '1' } }),
  );
  const tempos = r.headers.get('server-timing');
  const texto = await r.text();
  if (!r.ok || !tempos) throw new Error(`${r.status} ${texto.slice(0, 300)}`);
  return Object.fromEntries(tempos.split(', ').map((p) => [p.split(';')[0]!, Number(p.split('dur=')[1])]));
}

const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

beforeAll(async () => {
  process.env.MR_MASTER_KEY ||= randomBytes(32).toString('base64');
  provedor = await iniciarProvedorFalso();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "ComboStage", "Combo", "Rule", "Account", "Provider", "ApiKey", "Model", "Settings", "DataKey" RESTART IDENTITY CASCADE');
  await db().settings.create({ data: { id: 1, data: {} } });
  await db().provider.create({ data: { id: 'fa', upstreamId: 'anthropic-compatible-fa', name: 'Falso', kind: 'apikey', strategy: 'priority', retries: 0, models: ['modelo-a'], config: { baseUrl: `${provedor.url}/v1` } } });
  const { dados, dataKeyId } = await cofre().cifrarCredencial('ca', { apiKey: 'carga' });
  await db().account.create({ data: { id: 'ca', providerId: 'fa', alias: 'a', label: 'a', credentials: Uint8Array.from(dados), dataKeyId } });
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 10_000_000, capabilities: ['tools'], priceInPerM: 1, priceOutPerM: 2 } });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: { name: 'carga', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { fa: { mode: 'all' } } }, models: { mode: 'all' }, limits: { rpm: 0, tpm: 0, conc: 0 }, security: { diagnostico: true } },
  });
  invalidarFoto();
  esquecerChaves();
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await provedor.fechar();
  await db().$disconnect();
});

it('mede as fases', async () => {
  await politica('desligado', 'seguro');
  await pedir(JSON.stringify({ model: 'fa/modelo-a', max_tokens: 10, messages: conversa(5_000) })); // esquenta o processo
  for (const [tamanho, bytes] of Object.entries(TAMANHOS)) {
    const corpo = JSON.stringify({ model: 'fa/modelo-a', max_tokens: 10, messages: conversa(bytes) });
    const linhas: string[] = [['cenário'.padEnd(26), ...[...FASES, 'total'].map((f) => f.padStart(10))].join('')];
    for (const [nome, modo, perfil] of CENARIOS) {
      await politica(modo, perfil);
      await pedir(JSON.stringify({ model: 'fa/modelo-a', max_tokens: 10, messages: [] }).replace('[]', '[{"role":"user","content":"oi"}]')); // a foto nova, fora da conta
      const fria = await pedir(corpo);
      const quentes: Array<Record<string, number>> = [];
      for (let i = 0; i < REPETICOES; i++) quentes.push(await pedir(corpo));
      const linha = (rotulo: string, de: (fase: string) => number) => void linhas.push([rotulo.padEnd(26), ...[...FASES, 'total'].map((f) => de(f).toFixed(1).padStart(10))].join(''));
      linha(`${nome} fria`, (f) => fria[f] ?? 0);
      linha(`${nome} quente`, (f) => mediana(quentes.map((q) => q[f] ?? 0)));
    }
    process.stdout.write(`\n${tamanho} (${(corpo.length / 1024).toFixed(0)} KB), ms:\n${linhas.join('\n')}\n`);
  }
}, 600_000);
