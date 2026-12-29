# Versatille Eventos — Impressão e auditoria

## Escopo desta revisão

Os arquivos em `SQL_PROPOSTO_REVISAO/` não são uma migração aprovada. O banco não foi inspecionado nesta sessão. O arquivo `03_LEITURA_DO_BANCO_REAL.sql` contém consultas de catálogo somente leitura; os arquivos `01` e `02` são **ESBOÇOS NÃO EXECUTÁVEIS** e não devem ser colados no SQL Editor.

Nenhuma RPC existente, inclusive `create_sale()` ou `create_sale_split()`, foi substituída. Nenhuma policy foi removida ou recriada. RLS deve ser preservada ou fortalecida, nunca enfraquecida para fazer o frontend funcionar.

`app.js` e `print-service.js` foram revistos nesta entrega (Etapas 3–5) sem substituir RPCs existentes: ver `RELATORIO_ENTREGA_ETAPAS_3_4_5.md` para o que mudou e seus limites.

## Ordem segura, condicionada à análise

1. Executar apenas `03_LEITURA_DO_BANCO_REAL.sql` e guardar os resultados.
2. Conferir no banco real as tabelas, colunas, funções/RPCs, assinaturas, grants, roles, policies e RLS. Confirmar também as regras de venda, estoque e autorização.
3. Elaborar uma proposta de backend compatível com o schema encontrado. Qualquer mudança precisa de revisão e aprovação específicas; não usar `CREATE OR REPLACE`, `DROP POLICY`, `ALTER TABLE`, grants/revokes ou alteração de publicação por suposição.
4. Implementar e testar o backend primeiro, em homologação, com RLS e permissões verificadas.
5. Só depois avaliar a integração do frontend e publicar a camada web. A existência de uma auditoria não prova que uma venda foi impressa nem corrige automaticamente uma divergência entre frontend e backend.

A ordem “backend antes do frontend” é um pré-requisito operacional, não uma garantia de funcionamento: sem análise e implantação compatível, não se deve publicar uma interface que dependa de RPC ou tabela presumida.

## Limitações que devem permanecer explícitas

- O navegador pode aceitar/preparar um trabalho sem confirmar a saída do papel.
- Uma ponte Android pode informar aceitação, mas `confirmed` só significa confirmação física se o hardware e a ponte realmente suportarem essa informação.
- Registrar tentativas após a impressão é auditoria; não impede, por si só, duplicatas, concorrência, reenvio ou impressão repetida.
- Não há promessa nesta revisão de idempotência, retry seguro, fila offline, reserva de estoque ou deduplicação de vendas. Esses comportamentos exigem contrato e implementação de backend analisados e testados.
- Não há promessa de Bluetooth universal. É necessário testar o modelo real, largura 58/80 mm, protocolo, permissões, codificação, fragmentação e corte.
- A ponte Android descrita em `CONTRATO_PONTE_ANDROID.md` ainda é um contrato pretendido, não uma implementação existente.

## Não fazer

- Não executar os arquivos `01_IMPRESSAO_AUDITORIA_PROPOSTO.sql` ou `02_REALTIME_E_IDEMPOTENCIA_PROPOSTO.sql`.
- Não substituir RPC, policy, trigger, tabela, índice, publicação ou regra de RLS sem inspeção, análise e aprovação.
- Não apagar dados nem assumir nomes de tabelas, colunas, roles ou foreign keys.
- Não declarar uma impressão como fisicamente confirmada apenas porque houve retorno do navegador ou registro de auditoria.
