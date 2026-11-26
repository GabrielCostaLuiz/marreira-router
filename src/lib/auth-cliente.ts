'use client';
// Cliente do login no navegador. Mesmo basePath do servidor; a origem é a da página (nada de host montado à mão).
import { passkeyClient } from '@better-auth/passkey/client';
import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authCliente = createAuthClient({
  basePath: '/api/auth',
  plugins: [twoFactorClient(), passkeyClient()],
});
