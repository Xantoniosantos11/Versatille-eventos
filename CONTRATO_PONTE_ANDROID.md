# Contrato pretendido da ponte Android de impressão (não implementado)

Este documento descreve uma possível interface entre a PWA e uma futura camada Android nativa que fale com uma impressora térmica 58/80 mm. A ponte não existe nesta entrega. A versão web usa a impressão do navegador e não confirma a saída do papel.

Este é um contrato de discussão, não uma garantia de compatibilidade, idempotência, retry seguro ou ausência de duplicatas. O comportamento final só pode ser definido depois de analisar o backend real, a implementação do frontend e o modelo de impressora.

## Interface pretendida

```js
window.VersatilleAndroidPrinter.print(payloadJSON)
```

- `payloadJSON`: string JSON; o schema final ainda depende da integração aprovada.
- Retorno pretendido: JSON tipado. Retorno inválido deve ser tratado como estado de erro ou desconhecido, nunca como confirmação física.

Exemplo meramente ilustrativo de aceitação:

```json
{ "accepted": true, "confirmed": false, "job_id": "abc-123", "printer": "XP-58" }
```

Exemplo meramente ilustrativo de falha:

```json
{ "accepted": false, "error": "Impressora não respondeu" }
```

`accepted: true` significaria apenas que a ponte aceitou ou preparou o trabalho, conforme a semântica que for validada. `confirmed: true` só poderia ser usado se a ponte e o hardware realmente fornecessem confirmação física confiável. Nenhum dos dois campos, isoladamente, prova que não houve uma impressão duplicada.

## Tratamento de falhas e estados desconhecidos

Se a ponte lançar erro, responder falha ou retornar formato inválido, o chamador deve registrar o resultado conforme o backend aprovado. Um timeout pode significar que o trabalho foi aceito e a resposta se perdeu; portanto, não se deve prometer que repetir é seguro nem disparar automaticamente uma segunda impressão sem uma política de negócio aprovada.

O fallback para `BROWSER_PRINT`, se vier a existir, deve ser definido pelo produto e testado para evitar dois caminhos de impressão concorrentes. A presença ou ausência dessa regra neste documento não altera o comportamento atual de `print-service.js`.

## Payload e autorização

Qualquer payload de pedido, evento, vendedor, itens, pagamentos ou motivo de reimpressão é apenas uma proposta e precisa corresponder ao contrato real do backend. A ponte não pode ser a única barreira de autorização. Permissões, registro de auditoria e regras de reimpressão devem ser validados no servidor, sem substituir RPC existente por suposição.

A auditoria deve distinguir, quando possível, tentativa, aceitação pela ponte, falha, resposta perdida e confirmação física. Auditoria é observabilidade posterior; não impede duplicatas nem transforma uma operação não analisada em idempotente.

## Compatibilidade Bluetooth

- Web Bluetooth depende de navegador, HTTPS, gesto do usuário e permissões, e normalmente não atende impressoras Bluetooth Classic SPP/RFCOMM.
- Um wrapper nativo pode ser necessário para Classic ou BLE, com permissões Android adequadas.
- `PrintManager.print()` abre o fluxo do sistema e não equivale a impressão silenciosa da ficha.

Não prometer compatibilidade sem spike com a impressora real: modelo, protocolo (BLE ou Classic), largura 58/80 mm, codepage, MTU/chunks, corte, permissões e comportamento após perda de conexão.

## Pré-requisitos e ordem de implantação

1. Inspecionar o banco real com `03_LEITURA_DO_BANCO_REAL.sql`.
2. Analisar as RPCs, tabelas, grants, roles e RLS existentes; preservar ou fortalecer RLS.
3. Aprovar e testar o backend antes de qualquer integração do frontend ou da ponte.
4. Só então definir a versão efetiva deste contrato, implementar a ponte e testar com hardware real.

Não há nesta revisão implementação da ponte, migração SQL executável, promessa de retry/idempotência, confirmação física universal ou garantia contra duplicatas. `print-service.js` já consome esse contrato quando a ponte existir; sem ponte, usa a impressão do navegador.
