// Injeta o DSN do Sentry (env var VITE_SENTRY_DSN, só no ambiente de
// build/deploy do Cloudflare Pages do Eventos) em sentry-config.js.
// Sem a env var, gera config vazia: o app roda sem Sentry (harness/local).
// NUNCA imprime o valor — só confirma presença/ausência.
import { writeFileSync } from 'node:fs';

const dsn = (process.env.VITE_SENTRY_DSN || '').trim();
const out = new URL('../sentry-config.js', import.meta.url);
const body = dsn
  ? `// GERADO NO BUILD — não editar à mão. DSN público de ingestão (R1).\nwindow.__VE_SENTRY_DSN__ = ${JSON.stringify(dsn)};\n`
  : `// GERADO NO BUILD — sem DSN (harness/local): Sentry desligado.\nwindow.__VE_SENTRY_DSN__ = '';\n`;
writeFileSync(out, body);
console.log(dsn ? 'sentry-config: DSN injetado (valor não impresso).' : 'sentry-config: vazio (Sentry desligado).');
