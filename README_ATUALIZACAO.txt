VERSATILLE EVENTOS - FINAL PAGAMENTO DIVIDIDO + CONTROLE DE PERIODOS

Esta versão reúne:
- pagamento dividido em uma única venda via create_sale_split();
- controle manual de períodos operacionais;
- liberação individual de garçons por período;
- fechamento individual do garçom no período;
- consulta de fechamento individual por período;
- relatórios diários e relatório do evento;
- organização somente leitura;
- PWA/instalação.

BANCO (leia também RELATORIO_ENTREGA_ETAPAS_3_4_5.md):
- A função create_sale() existente NÃO é substituída.
- O app chama create_sale_split(uuid,jsonb,jsonb), cuja definição real NÃO foi versionada nem inspecionada nesta sessão.
- Não substituir nem recriar essa RPC sem exportar/analisar a definição real e aprovar em homologação.

APP:
- Em ADM > Eventos > Períodos, o ADM cria cada período manualmente.
- Depois deve liberar cada garçom individualmente.
- Fechar um garçom bloqueia novas vendas dele somente naquele período.
- O próximo período exige nova liberação manual.
