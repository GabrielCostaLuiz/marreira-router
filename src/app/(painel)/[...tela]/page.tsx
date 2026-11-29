// Todo endereço do painel que não é de nenhuma página cai aqui e responde 404 DENTRO da casca (o `not-found.tsx` do
// painel), depois de o layout conferir a sessão. Sem esta rota, o endereço desconhecido sairia pelo `not-found.tsx` da
// raiz, fora da casca.
//
// Já foi a tela provisória ("Esta tela chega na etapa E6"). Com todas as telas prontas, ela respondia 200 a qualquer
// subcaminho de uma tela que existe (`/pools/qualquer-coisa`), com um aviso que deixou de ser verdade. Não tem
// `loading.tsx` de propósito: ninguém chega aqui por link, e sem o esqueleto a resposta sai com o status 404.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { textosGerais } from '@/i18n/geral';
import { textosDe } from '@/i18n/servidor';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosGerais)).naoEncontrada.titulo };
}

export default function EnderecoDesconhecido(): never {
  notFound();
}
