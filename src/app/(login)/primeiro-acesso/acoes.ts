'use server';
// Ação do primeiro acesso: só cria o proprietário (com o token do log). A sessão abre pelo CLIENTE, numa chamada à
// API de login: se esta ação gravasse o cookie, o Next renderizaria a página de novo, ela veria que já existe usuário
// e redirecionaria, e o fluxo perderia os passos seguintes (códigos de recuperação e autenticador). Visto na tela.
import { headers } from 'next/headers';
import { textosDoLogin } from '@/i18n/login';
import { idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { logDaArea } from '@/lib/log';
import { criarProprietario } from '@/server/auth/primeiro-acesso';
import { DadoRecusado } from '@/server/auth/usuarios';
import { definirPreferenciasDaInstancia } from '@/server/painel/configuracoes';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';

const log = logDaArea('primeiro-acesso');

export type Desfecho = { ok: true } | { ok: false; mensagem: string };

export async function criarInstancia({ fuso, ...dados }: { token: string; nome: string; email: string; senha: string; fuso: string | null }): Promise<Desfecho> {
  try {
    await criarProprietario({ ...dados, ip: ipDoCliente(await headers(), saltosDeProxy()) });
    // A instância nasce no idioma e no fuso de quem a criou (o que o navegador pediu, ou o que a pessoa escolheu na tela).
    // Muda depois em Configurações → Geral. Não conseguir gravar não desfaz a conta: fica o padrão.
    try {
      await definirPreferenciasDaInstancia({ idioma: await idiomaDoPedido(), fuso });
    } catch (erro) {
      log.warn({ erro: (erro as Error).message }, 'não foi possível gravar o idioma e o fuso da instância');
    }
    return { ok: true };
  } catch (erro) {
    // O motivo volta no idioma de quem pediu (o `message` do erro é sempre pt-BR, para o log).
    const { recusas } = await textosDe(textosDoLogin);
    if (erro instanceof DadoRecusado) return { ok: false, mensagem: recusas[erro.codigo] };
    log.error({ erro: (erro as Error).message }, 'falha ao criar o proprietário');
    return { ok: false, mensagem: recusas.falhaNoPrimeiroAcesso };
  }
}
