-- =====================================================================
-- VERSATILLE EVENTOS — LEITURA DO BANCO REAL (somente SELECT)
-- =====================================================================
-- STATUS: inspeção somente leitura. Não é migração e não altera dados,
-- funções, policies, RLS, grants, publicações ou configurações.
--
-- Execute estes blocos antes de desenhar qualquer mudança. Os resultados
-- devem ser revisados pelo responsável; esta consulta não autoriza substituir
-- RPCs nem revela, sozinha, todas as regras de negócio. Se alguma tabela
-- abaixo não existir, remova/adapte apenas esse bloco após registrar o fato.
-- =====================================================================

-- 1) Tabelas e colunas do schema public
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

-- 2) Funções/RPCs existentes no schema public (assinaturas e segurança)
select p.proname as function_name,
       pg_get_function_arguments(p.oid) as arguments,
       pg_get_function_result(p.oid) as returns,
       p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname, arguments;

-- 3) Políticas RLS existentes
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 4) RLS habilitada por tabela
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- 5) A tabela de auditoria de impressão já existe?
select table_name
from information_schema.tables
where table_schema = 'public' and table_name = 'print_events';

-- 6) sales possui campos relevantes?
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'sales'
  and column_name in ('order_number','total','status','seller_id','event_id');

-- 7) Valores de role realmente usados em profiles (se a tabela existir)
select role, count(*) as total
from public.profiles
group by role
order by role;

-- =====================================================================
-- FIM DA INSPEÇÃO. Não execute os arquivos 01 ou 02: são esboços não
-- executáveis. Nenhuma RPC, policy, RLS ou migração deve ser substituída sem
-- análise do resultado e aprovação específica.
-- =====================================================================
