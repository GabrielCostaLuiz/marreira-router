import type { Metadata } from 'next';
import { ConviteDoLink } from './do-link';

export const metadata: Metadata = { title: 'Convite para a equipe', robots: { index: false } };

/** `/convite#token=…`: o link que a equipe gera desde 27/11/2026 (o `/convite/<token>` segue valendo para os antigos). */
export default function PaginaDoConvite() {
  return <ConviteDoLink />;
}
