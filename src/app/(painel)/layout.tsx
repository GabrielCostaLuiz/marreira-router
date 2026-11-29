// Painel: só com sessão (conferida aqui, no servidor; o `proxy.ts` só adianta o redirecionamento de quem nem tem
// cookie). Monta a casca com as telas que o papel alcança.
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Casca } from '@/components/casca/casca';
import { textosDosPapeis } from '@/i18n/papeis';
import { textosDe } from '@/i18n/servidor';
import { COOKIE_DO_MENU_RECOLHIDO, COOKIE_DO_TEMA, temaValido } from '@/lib/tema';
import { urlPublica } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirSessao } from '@/server/auth/sessao';
import pacote from '../../../package.json';
import { TELAS } from './navegacao';
import '../estilos/views.css';

export const dynamic = 'force-dynamic';

export default async function LayoutDoPainel({ children }: { children: ReactNode }) {
  const usuario = await exigirSessao();
  const biscoitos = await cookies();
  const papeis = await textosDe(textosDosPapeis);
  return (
    <Casca
      usuario={{ nome: usuario.nome, email: usuario.email, papelRotulo: papeis[usuario.papel].rotulo, doisFatores: usuario.doisFatores }}
      telasVisiveis={TELAS.filter((t) => pode(usuario.papel, t.permissao)).map((t) => t.id)}
      enderecoDaApi={new URL(urlPublica()).host}
      versao={pacote.version}
      temaInicial={temaValido(biscoitos.get(COOKIE_DO_TEMA)?.value)}
      recolhidoInicial={biscoitos.get(COOKIE_DO_MENU_RECOLHIDO)?.value === '1'}
    >
      {children}
    </Casca>
  );
}
