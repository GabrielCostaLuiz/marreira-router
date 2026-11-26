// O "agora" de uma requisição do painel: um instante só para a tela inteira (React `cache`), para "há 5 min" e
// "expira em 2 dias" não misturarem dois relógios, e para o render não chamar `Date.now()` solto.
import { cache } from 'react';

export const agoraDaRequisicao = cache((): number => Date.now());
