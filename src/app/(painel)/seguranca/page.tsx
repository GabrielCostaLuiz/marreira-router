import { formatoDoPedido } from '@/i18n/servidor';
import { db } from '@/server/db';
import { exigirSessao } from '@/server/auth/sessao';
import { obterFoto } from '@/server/foto';
import { PainelDeSeguranca } from './painel';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('security');

export default async function Seguranca() {
  const usuario = await exigirSessao();
  const chaves = await db().passkey.findMany({ where: { userId: usuario.id }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, createdAt: true, deviceType: true, backedUp: true } });
  const datas = (await formatoDoPedido()).noFuso((await obterFoto()).configuracao.prefs.tz);
  return (
    <PainelDeSeguranca
      doisFatores={usuario.doisFatores}
      chaves={chaves.map((c) => ({ id: c.id, nome: c.name, criadaEm: c.createdAt ? datas.dataLonga(c.createdAt) : null, sincronizada: c.backedUp, tipo: c.deviceType }))}
    />
  );
}
