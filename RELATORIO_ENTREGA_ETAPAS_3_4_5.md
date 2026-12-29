# Versatille Eventos — Entrega das Etapas 3, 4 e 5

Data desta entrega: 29/12/2026. Base comparada: ZIP “IMPRESSÃO REVISADA” fornecido. Nada foi enviado ao GitHub, nenhum deploy foi feito e o Supabase real não foi acessado nem alterado nesta sessão.

## O que foi entregue

Pasta atualizada em `Versatille-eventos-ETAPAS-3-4-5-2026-12-29/` e ZIP completo com o mesmo conteúdo. A interface ganhou visual preto/dourado mais chamativo, logo oficial no setup, login, topo e ícones do PWA, navegação inferior por perfil, KPIs do ADM, tela de venda do garçom com busca, chips de categoria, grade de produtos, resumo fixo do carrinho e pagamento dividido preservado. Os IDs e fluxos principais foram mantidos; organização continua somente consulta.

## Arquivos modificados em relação à base

- `app.js` — KPIs do ADM (com aviso de limite/parcial e erro explícito), navegação inferior, realtime por evento apenas como notificação para recarregar dados, tela de venda com busca/chips/grade/barra de carrinho, verificação real de período liberado, bloqueio de envio após resultado ambíguo de rede, bloqueio quando o estoque não pôde ser confirmado, remoção da falsa idempotência (`p_client_mutation_id` não é mais enviado), impressão tolerante à ausência de `order_number`, mensagens corretas para falha de auditoria após impressão e remoção do retry de impressão do garçom.
- `print-service.js` — aceita somente `accepted === true` da ponte Android; resposta sem esse campo é falha; exige motivo para `REIMPRESSAO`; trava local contra cliques concorrentes na mesma aba; se a auditoria pós-impressão falhar, lança `AUDIT_FAILED_AFTER_PRINT` para a tela avisar que a ficha pode ter sido enviada e que não se deve repetir.
- `index.html` — logo oficial, metadados PWA/iOS, `apple-touch-icon`, botões com `type="button"`, assets versionados (`style.css?v=11`, `print-service.js?v=4`, `app.js?v=31`).
- `style.css` — visual preto/dourado, grade de venda, chips, barra fixa do carrinho, KPIs, navegação inferior, tabelas com rolagem horizontal e ajustes para telas de até 480 px.
- `service-worker.js` — cache `versatille-pwa-v23`, pré-cache tolerante a falha de um asset, navegação online com fallback ao shell offline, cache apenas de respostas OK e ignorando requisições não-GET. O `app.js` registra `./service-worker.js?v=23`.
- `manifest.json` — fundo escuro alinhado à logo; ícones 192/512 refeitos com a logo sobre fundo escuro e `icon.svg` ajustado.
- `config.js` — comentários de configuração; continua sem chave embutida: usa a Publishable key salva no aparelho ou a que você colar em produção (nunca `service_role` no frontend).
- `README.md`, `README_IMPRESSAO.md`, `README_REVISAO.md`, `README_ATUALIZACAO.txt` — documentação corrigida e alinhada aos limites reais.

## Arquivos novos

- `logo.png` — logo oficial recortada/redimensionada com transparência, usada no setup, login, topo e `icon.svg`.
- `CONTRATO_PONTE_ANDROID.md` — contrato pretendido da ponte Android (ainda não implementada).
- `SQL_PROPOSTO_REVISAO/01_IMPRESSAO_AUDITORIA_PROPOSTO.sql` — esboço **não executável**.
- `SQL_PROPOSTO_REVISAO/02_REALTIME_E_IDEMPOTENCIA_PROPOSTO.sql` — esboço **não executável**.
- `SQL_PROPOSTO_REVISAO/03_LEITURA_DO_BANCO_REAL.sql` — inspeção **somente leitura**.
- `supabase/config.toml` e `supabase/functions/create-event-seller/index.ts` — Edge Function organizada na estrutura padrão do Supabase; a cópia na raiz da base (`index.ts`/`config.toml` soltos) foi removida da entrega para não duplicar.
- `RELATORIO_ENTREGA_ETAPAS_3_4_5.md` — este relatório.

## SQLs separados — onde executar

- `03_LEITURA_DO_BANCO_REAL.sql`: **único executável agora**, somente leitura, no SQL Editor do projeto Supabase. Rode-o antes de qualquer mudança e guarde o resultado (tabelas/colunas, RPCs e assinaturas, policies, RLS, existência de `print_events` e de `sales.order_number`).
- `01_...sql` e `02_...sql`: **não executar**. São esboços não executáveis, sem DDL, sem `CREATE OR REPLACE`, sem `DROP POLICY` e sem alteração de RPC/RLS. Servem só como lista de perguntas/requisitos para a proposta de backend.

## Instruções de publicação (na ordem certa)

1. Rode somente o SQL `03` no Supabase e revise o resultado com quem cuida do banco. Não substitua `create_sale_split` nem mexa em RLS por suposição.
2. Se `print_events`/`register_print_event` já existirem no banco real, ótimo: o front usa essa auditoria pós-impressão. Se não existirem, a impressão do navegador ainda prepara a ficha, mas a auditoria vai falhar e a tela vai avisar para não repetir e chamar o ADM — nesse caso, aprove uma migração própria em homologação antes de depender da auditoria.
3. Publique os arquivos estáticos da raiz no Cloudflare Pages. Troque a versão dos assets a cada release (`?v=`) e suba o número do cache no `service-worker.js`.
4. Opcional, se for criar garçom/organização pela tela: faça deploy da Edge Function com o Supabase CLI a partir de `supabase/` (`supabase functions deploy create-event-seller`), com `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` e `SUPABASE_SECRET_KEYS` só no servidor. Essa função não foi testada contra o Supabase real nesta sessão.
5. Em produção, embuta a Publishable key em `config.js` (chave pública) para dispensar o setup por aparelho, ou mantenha o setup atual. Nunca coloque a Secret key/`service_role` no frontend.
6. Teste em um aparelho que já tinha o PWA instalado: feche e reabra o app para o novo Service Worker atualizar o cache; confira online e offline.

## Testes realizados nesta sessão

- `node --check` em `app.js`, `print-service.js` e `service-worker.js`: OK.
- `manifest.json` válido; todos os assets locais referenciados encontrados.
- Servidor HTTP local: HTTP 200 para `index.html`, `style.css?v=11`, `app.js?v=31`, `print-service.js?v=4`, `service-worker.js?v=23`, `manifest.json`, `logo.png`, `icon-192.png` e `icon-512.png`.
- Chromium headless com backend **simulado** (mock isolado, sem tocar o Supabase real), viewport 390×844: VENDEDOR viu dashboard sem erros, grade com 1 produto, selo “Período atual liberado para venda”, carrinho com o produto, barra do carrinho visível e área de pagamento dividido; ADM viu a área admin e os KPIs; ORGANIZACAO viu só a área de organização (admin oculta). Um primeiro teste falhou porque o mock não tinha período/liberacao — foi corrigido no mock, não no app.
- Varredura de segredos na pasta: nenhum `service_role`/chave secreta real; só textos de aviso e o comentário da Edge Function.

## O que NÃO foi testado (não afirmar como funcionando)

- Supabase real: login real, RLS, policies, grants, RPCs `create_sale_split`/`adjust_event_stock`/`close_event`/`register_print_event`, realtime real e Edge Function implantada.
- Impressora física/Bluetooth/ponte Android: a ponte não existe nesta entrega; sem hardware real (58/80 mm) não há como validar aceite, corte, codepage ou confirmação física. O sucesso da impressão web significa só que o navegador preparou o trabalho.
- Instalação efetiva do PWA em Android/iOS e troca de versão do Service Worker em aparelho com a versão antiga instalada.
- Deploy no Cloudflare Pages e push no GitHub (não executados por instrução).

## Limites importantes para operar

- Sem idempotência real no servidor, um timeout/erro de rede na venda é tratado como resultado incerto: a sessão bloqueia o reenvio, mantém o carrinho e manda conferir “Minhas vendas” com o ADM. Não repita a venda sem verificar.
- A auditoria de impressão continua **depois** da impressão porque o contrato atual não tem reserva/pré-auditoria. Se a auditoria falhar, a tela avisa que a ficha pode ter sido enviada e pede para não repetir.
- Relatórios usam limites de linhas; quando o limite é atingido, os KPIs avisam que o número é parcial em vez de fingir um total exato.
- Para “funcionando de verdade” em produção, falta o passo do item 1 das instruções: inspecionar o banco real com o SQL `03` e só então aprovar qualquer migração. Sem isso, esta entrega está pronta como código testado localmente com mocks, mas não como sistema validado contra o seu Supabase e a sua impressora.
