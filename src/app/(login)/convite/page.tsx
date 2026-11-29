import type { Metadata } from 'next';
import { textosDoLogin } from '@/i18n/login';
import { textosDe } from '@/i18n/servidor';
import { ConviteDoLink } from './do-link';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosDoLogin)).convite.aba, robots: { index: false } };
}

/** `/convite#token=…`: o link que a equipe gera desde 27/11/2026 (o `/convite/<token>` segue valendo para os antigos). */
export default function PaginaDoConvite() {
  return <ConviteDoLink />;
}
