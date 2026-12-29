/* VERSATILLE | IMPRESSÃO E AUDITORIA
 *
 * Contrato da ponte Android (futura camada nativa, ainda não existe nesta versão web):
 *   window.VersatilleAndroidPrinter.print(payloadJSON) -> resposta
 * - payload: JSON com kind, sale_id, order_number, event_name, seller_name, type,
 *   reason, created_at, items[{name,quantity,unit_price,line_total}],
 *   payments[{method,amount}] e total.
 * - resposta esperada: string JSON (ou objeto) com
 *   { accepted: boolean, confirmed?: boolean, job_id?: string, printer?: string, error?: string }
 *   accepted===true é obrigatório para considerar a ponte aceita. confirmed===true
 *   apenas informa confirmação física separada, quando a ponte suporta; não é presumida.
 *   Respostas legadas sem accepted são tratadas como falha para não transformar uma
 *   resposta ambígua em sucesso.
 *
 * Sem ponte Android, usa a impressão do navegador. Nesse caso, SUCESSO significa
 * apenas "janela/trabalho preparado pelo navegador" — nunca confirmação física.
 * A auditoria continua pós-impressão porque o contrato RPC existente não define uma
 * operação de reserva/pré-auditoria nem seus status. Assim, não se afirma garantia
 * de auditoria anterior; a trava local apenas impede retries concorrentes nesta aba.
 */
(function(){
  function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));}
  function money(v){const n=Number(v||0);return Number.isFinite(n)?n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'R$ 0,00';}
  function paymentLabel(m){return ({PIX:'PIX',DINHEIRO:'Dinheiro',DEBITO:'Débito',CREDITO:'Crédito'})[m]||m||'Outro';}
  function safeMessage(v){return String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,200);}
  const printing=new Set();

  function buildOrderDocument(sale){
    const items=(sale.sale_items||[]).map(i=>{
      const qty=Number(i.quantity||0);
      const unit=i.unit_price!=null?Number(i.unit_price):null;
      const name=i.products?.name||i.name||'Produto';
      const left=unit!=null?`${esc(qty)}× ${esc(name)} — ${money(unit)}`:`${esc(qty)}× ${esc(name)}`;
      const right=unit!=null?`<span style="float:right">${money(qty*unit)}</span>`:'';
      return `<div class="line">${left}${right}</div>`;
    }).join('');
    const payments=sale.payments||[];
    const payRows=payments.length?payments.map(p=>`<div class="line">${esc(paymentLabel(p.method))}<span style="float:right">${money(p.amount)}</span></div>`).join(''):'';
    const total=sale.total!=null?Number(sale.total):null;
    const created=new Date(sale.created_at);
    const dateText=Number.isNaN(created.getTime())?'':created.toLocaleString('pt-BR');
    return `<div class="ticket"><div class="center bold">VERSATILLE EVENTOS</div><div class="center bold">FICHA DE RETIRADA</div><hr><div><b>PEDIDO Nº ${esc(sale.order_number||sale.id)}</b></div>${sale.event_name?`<div>EVENTO: ${esc(sale.event_name)}</div>`:''}<div>GARÇOM: ${esc(sale.seller_name||'Garçom')}</div><div>${esc(dateText)}</div><hr>${items||'<div>Sem itens</div>'}${payRows?`<hr>${payRows}`:''}${total!=null&&Number.isFinite(total)?`<hr><div class="line bold">TOTAL<span style="float:right">${money(total)}</span></div>`:''}<hr><div class="center bold">RETIRADA NO BAR</div></div>`;
  }

  function browserPrint(title,body){
    let w=null;
    try{ w=window.open('','_blank','width=420,height=720'); }catch{ return false; }
    if(!w) return false;
    try{
      w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;margin:0;padding:10px;background:#fff;color:#000}.ticket{width:100%;max-width:360px;margin:auto;font-size:14px;line-height:1.45}.center{text-align:center}.bold{font-weight:700}.line{padding:3px 0}hr{border:0;border-top:1px dashed #000;margin:9px 0}.card{border:0!important;box-shadow:none!important}@media print{body{padding:0}}</style></head><body>${body}</body></html>`);
      w.document.close();
      try{ w.focus(); }catch{}
      setTimeout(()=>{ try{ if(!w.closed) w.print(); }catch{} },180);
      return true;
    }catch{
      try{ if(!w.closed) w.close(); }catch{}
      return false;
    }
  }

  // Só accepted===true é sucesso da ponte. confirmed não é confirmação presumida.
  function parseBridgeResult(raw){
    if(raw===undefined||raw===null) return {ok:false,status:'SEM_RESPOSTA',message:'A ponte Android não retornou resposta.'};
    let p=raw;
    if(typeof raw==='string'){
      try{p=JSON.parse(raw);}catch{return {ok:false,status:'RESPOSTA_INVALIDA',message:safeMessage(raw)};}
    }
    if(!p||typeof p!=='object'||typeof p.accepted!=='boolean'){
      return {ok:false,status:'RESPOSTA_INVALIDA',message:'Resposta da ponte sem accepted booleano.'};
    }
    return {ok:p.accepted===true,confirmed:p.confirmed===true,status:p.accepted===true?'ACEITO':'FALHA',job_id:safeMessage(p.job_id)||null,printer:safeMessage(p.printer)||null,message:safeMessage(p.error||p.message)||null};
  }

  function validatePrint(sale,type,reason){
    if(!sale||sale.id===undefined||sale.id===null||String(sale.id)==='') throw new Error('Pedido inválido para impressão.');
    if(type!=='ORIGINAL'&&type!=='REIMPRESSAO') throw new Error('Tipo de impressão inválido.');
    if(type==='REIMPRESSAO'&&!String(reason||'').trim()) throw new Error('Informe o motivo da reimpressão.');
  }

  window.VersatillePrinter={
    async register(saleId,type,status,reason,metadata={}){
      if(!window.supabaseClient) throw new Error('Supabase indisponível.');
      const r=await window.supabaseClient.rpc('register_print_event',{p_sale_id:saleId,p_print_type:type,p_status:status,p_reason:reason||null,p_metadata:metadata});
      if(r.error) throw r.error; return r.data;
    },
    printDocument(title,html){return browserPrint(title,html);},
    async printOrder(sale,type='ORIGINAL',reason=null){
      validatePrint(sale,type,reason);
      const key=`${String(sale.id)}:${type}`;
      if(printing.has(key)) throw new Error('Já existe uma impressão deste pedido em andamento. Aguarde o resultado antes de tentar novamente.');
      printing.add(key);
      try{
        const items=(sale.sale_items||[]).map(i=>{
          const q=Number(i.quantity||0); const u=i.unit_price!=null?Number(i.unit_price):null;
          return {name:String(i.products?.name||i.name||'Produto'),quantity:q,unit_price:u,line_total:u!=null?Number((q*u).toFixed(2)):null};
        });
        const payload={version:2,kind:'ORDER',sale_id:sale.id,order_number:sale.order_number??null,event_name:sale.event_name||null,seller_name:sale.seller_name||null,type,reason,created_at:sale.created_at,items,payments:(sale.payments||[]).map(p=>({method:p.method,amount:Number(p.amount||0)})),total:sale.total!=null?Number(sale.total):null};
        let transport='BROWSER_PRINT',ok=false; const meta={};
        try{
          const bridge=window.VersatilleAndroidPrinter;
          if(bridge&&typeof bridge.print==='function'){
            transport='ANDROID_BRIDGE';
            const parsed=parseBridgeResult(await bridge.print(JSON.stringify(payload)));
            ok=parsed.ok; meta.bridge_status=parsed.status; meta.confirmed_physical=parsed.confirmed===true;
            if(parsed.job_id)meta.job_id=parsed.job_id; if(parsed.printer)meta.printer=parsed.printer; if(parsed.message)meta.bridge_message=parsed.message;
          }else ok=browserPrint(`Pedido ${sale.order_number||sale.id}`,buildOrderDocument(sale));
        }catch(err){console.error('print:',err);ok=false;meta.print_error=safeMessage(err?.message||err);}
        try{
          await this.register(sale.id,type,ok?'SUCESSO':'FALHA',reason,{transport,accepted:ok,confirmed_physical:meta.confirmed_physical===true,...meta,audit_note:'Auditoria pós-impressão; SUCESSO indica aceitação/preparação, não confirmação física.'});
        }catch(err){
          console.error('print audit:',err);
          const auditError=new Error('A ficha pode ter sido enviada, mas a auditoria não foi registrada. Não repita a impressão; avise o ADM.');
          auditError.code='AUDIT_FAILED_AFTER_PRINT';
          throw auditError;
        }
        return ok;
      }finally{printing.delete(key);}
    }
  };
})();
