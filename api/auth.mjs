// OmniPlay accounts: invite-only, kept in OmniPlay's own Neon database. © Masked Group 2026. All rights reserved.
import { neon } from '@neondatabase/serverless';
import { makeAuth, webHandler } from '../lib/masked-auth.mjs';

let auth = null;
export function POST(request) {
  if (!auth) { const sql = neon(process.env.DATABASE_URL); auth = makeAuth({ q: (t, p = []) => sql.query(t, p), signupCode: process.env.SIGNUP_CODE, app: 'omniplay' }); }
  return webHandler(auth, request);
}
