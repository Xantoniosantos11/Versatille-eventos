# Revisão de impressão - Versatille

## Corrigido
- Integração da impressão original após venda confirmada.
- Garçom não recebe botão de reimpressão.
- Auditoria ADM não depende de nomes de foreign keys do Supabase.
- Fechamento individual inclui contagem de impressões e reimpressões.
- Impressão de fechamento individual, resumo diário e relatório do evento imprime somente o documento selecionado.
- Contrato pretendido da ponte `window.VersatilleAndroidPrinter.print(...)` documentado em `CONTRATO_PONTE_ANDROID.md` (a ponte NÃO existe nesta entrega).
- Fallback atual continua sendo impressão do navegador.

## Limitação honesta
A versão web não confirma fisicamente a saída do papel: sucesso significa apenas aceitação/preparação do trabalho. A ponte Android ainda não existe; é preciso construí-la e testá-la com a impressora real 58/80 mm. Auditoria pós-impressão é observabilidade e não impede duplicatas.
