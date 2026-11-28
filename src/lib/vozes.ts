// Limites das vozes do ElevenLabs que o painel cobra dos dois lados: o formulário (minLength/maxLength e o aviso de
// tamanho) e o servidor (o Zod de `src/server/painel/vozes.ts` e o teto da rota de clonagem). Fonte única.

/** Criar por descrição (`/v1/text-to-voice/design`): descrição de 20 a 1000 caracteres, texto de 100 a 1000. */
export const LIMITES_DO_DESENHO = { descricao: { min: 20, max: 1000 }, texto: { min: 100, max: 1000 } } as const;

/** Nome de voz e descrição da voz clonada. */
export const LIMITES_DA_VOZ = { nome: 100, descricaoDaClonagem: 500 } as const;

/** Clonagem instantânea: até 25 amostras e 50 MB no total (o teto da rota de envio). */
export const LIMITE_DA_CLONAGEM = { arquivos: 25, bytes: 50 * 1024 * 1024 } as const;

/** Extensões de áudio aceitas quando o navegador não diz o tipo do arquivo. */
export const EXTENSAO_DE_AUDIO = /\.(mp3|wav|m4a|ogg|oga|opus|flac|webm|aac|mp4)$/i;
