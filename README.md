# Versatille Eventos

Sistema de gestão de vendas, estoque, garçons, pagamentos divididos,
períodos operacionais, fechamentos, relatórios e impressão com auditoria
para bares em eventos. PWA estática (HTML/CSS/JS) + Supabase (Auth,
PostgreSQL, RPCs, RLS) + Cloudflare Pages.

## Configuração

- A URL pública do Supabase fica em `config.js`.
- A Publishable key (pública) pode ficar salva no aparelho (tela de
  configuração inicial, uma vez por celular) **ou** embutida em
  `config.js` em produção (recomendado — ver comentário no arquivo).
- **Nunca** coloque Secret key/`service_role` no frontend. A chave secreta
  só existe como variável de ambiente na Edge Function (servidor).

## Publicar

1. **Banco primeiro/junto** (ver `SQL_PROPOSTO_REVISAO/` e o relatório
   final) — nunca publicar o front de impressão antes de conferir o SQL.
2. Front: arquivos estáticos da raiz no Cloudflare Pages.
3. Edge Function `create-event-seller`: deploy pelo Supabase CLI a partir
   de `supabase/` (ver `supabase/config.toml`).

## Arquivos principais

- `index.html` — telas (login, setup, dashboard).
- `app.js` — lógica do app por perfil (ADM, garçom, organização).
- `print-service.js` — impressão e auditoria (`window.VersatillePrinter`).
- `service-worker.js` — cache PWA (bumpar a versão a cada release).
- `logo.png` — logo oficial enviada pelo dono (transparente, fundo escuro).
- `supabase/functions/create-event-seller/` — criação de acessos pelo ADM.
- `SQL_PROPOSTO_REVISAO/` — SQLs **propostos para revisão** (não executados).

## Limitação honesta

A impressão web (navegador) não confirma a saída do papel nem fala com
impressora Bluetooth térmica diretamente. A ponte Android/ESC-POS está
com contrato definido em `CONTRATO_PONTE_ANDROID.md`, mas ainda precisa
ser construída e testada com impressora real 58/80 mm.
