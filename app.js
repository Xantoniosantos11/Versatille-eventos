
// ===== CONTROLE DE OPERAÇÃO DO EVENTO =====
async function loadEventOperationsControls(eventId, targetId="eventOperationsPanel") {
  const c = document.getElementById(targetId);
  if (!c || !eventId) return;
  window.currentAdminEventId = eventId;
  c.innerHTML = `<div class="card muted">Carregando controle operacional...</div>`;

  const [evR, hoursR, periodsR, sellersR, accessR] = await Promise.all([
    supabaseClient.from("events").select("id,name,event_date,location,status,closed_at").eq("id",eventId).maybeSingle(),
    supabaseClient.from("event_operating_hours").select("start_time,end_time,active").eq("event_id",eventId).maybeSingle(),
    supabaseClient.from("event_operating_periods").select("id,period_start,period_end,created_at").eq("event_id",eventId).order("period_start",{ascending:false}),
    supabaseClient.from("event_sellers").select("user_id,active,profiles(full_name)").eq("event_id",eventId).order("created_at",{ascending:true}),
    supabaseClient.from("event_seller_period_access").select("id,period_id,seller_id,released_at,closed_at,closed_by").eq("event_id",eventId)
  ]);
  const firstError=[evR,hoursR,periodsR,sellersR,accessR].find(r=>r.error);
  if(firstError){
    c.innerHTML=`<div class="card error">Não foi possível carregar o controle operacional: ${escapeHtml(firstError.error.message)}</div>`;
    return;
  }
  const ev=evR.data;
  if(!ev){ c.innerHTML=`<div class="card error">Evento não encontrado.</div>`; return; }
  const closed=ev.status!=="ABERTO";
  const periods=periodsR.data||[];
  const sellers=(sellersR.data||[]).filter(s=>s.active!==false);
  const accesses=accessR.data||[];
  const hours=hoursR.data;

  const fmtDateTime=v=>v?new Date(v).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"";
  const periodRows=periods.length ? periods.map(period=>{
    const pa=accesses.filter(a=>a.period_id===period.id);
    const sellerRows=sellers.length ? sellers.map(s=>{
      const a=pa.find(x=>x.seller_id===s.user_id);
      const name=s.profiles?.full_name||`Garçom ${String(s.user_id).slice(0,8)}`;
      let status="Não liberado";
      if(a && a.released_at && !a.closed_at) status="🟢 Liberado";
      if(a && a.closed_at) status="🔒 Fechado";
      return `<div class="card" style="margin-top:8px;padding:12px">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap">
          <div><strong>🍹 ${escapeHtml(name)}</strong><br><span class="muted">${status}</span></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${(!a || a.closed_at) && !closed ? `<button class="primary compact" data-release-period="${period.id}" data-release-seller="${s.user_id}">🟢 Liberar</button>` : ""}
            ${a && a.released_at && !a.closed_at && !closed ? `<button class="danger-btn small-btn" data-close-seller-period="${period.id}" data-close-seller="${s.user_id}">🔒 Fechar</button>` : ""}
            ${a ? `<button class="ghost small-btn" data-seller-period-report="${period.id}" data-report-seller="${s.user_id}">📄 Ver fechamento</button>` : ""}
          </div>
        </div>
      </div>`;
    }).join("") : `<div class="muted">Nenhum garçom ativo vinculado a este evento.</div>`;
    return `<div class="card" style="margin-top:12px">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap">
        <div><div class="eyebrow">PERÍODO OPERACIONAL</div><strong>${fmtDateTime(period.period_start)} → ${fmtDateTime(period.period_end)}</strong></div>
        ${!closed ? `<button class="ghost small-btn" data-refresh-periods="${eventId}">↻ Atualizar</button>` : ""}
      </div>
      <div style="margin-top:8px">${sellerRows}</div>
      <div id="sellerPeriodReport-${period.id}" style="margin-top:8px"></div>
    </div>`;
  }).join("") : `<div class="card muted" style="margin-top:12px">Nenhum período operacional criado ainda.</div>`;

  c.innerHTML=`
    <div class="card">
      <div class="eyebrow">CONTROLE OPERACIONAL</div>
      <h2>${escapeHtml(ev.name)}</h2>
      <p class="muted">O ADM define manualmente cada período. O garçom só pode vender quando estiver dentro do período e tiver sido liberado individualmente.</p>
      <div class="grid">
        <label>Início do novo período\n          <input id="periodStartInput" type="datetime-local" ${closed?"disabled":""}>\n        </label>
        <label>Fim do novo período\n          <input id="periodEndInput" type="datetime-local" ${closed?"disabled":""}>\n        </label>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button id="createPeriodBtn" class="primary compact" ${closed?"disabled":""}>➕ Criar período</button>
        <button id="closeEventDayBtn" class="secondary compact" ${closed?"disabled":""}>📊 Fechar relatório do dia</button>
        <button id="closeEventBtn" class="danger-btn small-btn" ${closed?"disabled":""}>🔒 Fechar evento</button>
        ${closed?'<button id="deleteFinishedEventBtn" class="danger-btn small-btn">🗑️ Excluir evento definitivamente</button>':""}
      </div>
      <p id="periodControlError" class="error"></p>
    </div>

    <div class="card">
      <div class="eyebrow">HORÁRIO GERAL DO EVENTO</div>
      <p class="muted">Mantido como configuração geral. O controle de vendas usa os períodos manuais acima.</p>
      <div class="grid">
        <label>Início<input id="eventStartTime" type="time" value="${hours?.start_time?.slice(0,5)||""}" ${closed?"disabled":""}></label>
        <label>Fim<input id="eventEndTime" type="time" value="${hours?.end_time?.slice(0,5)||""}" ${closed?"disabled":""}></label>
      </div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px">
        <input id="eventHoursActive" type="checkbox" ${hours?.active !== false ? "checked":""} ${closed?"disabled":""}> Horário ativo
      </label>
      <button id="saveEventHoursBtn" class="ghost small-btn" style="margin-top:10px" ${closed?"disabled":""}>💾 Salvar horário geral</button>
    </div>

    <div>
      <div class="eyebrow" style="margin-top:18px">PERÍODOS E GARÇONS</div>
      ${periodRows}
    </div>`;

  document.getElementById("createPeriodBtn")?.addEventListener("click",()=>createEventPeriodFromApp(eventId,targetId));
  document.getElementById("saveEventHoursBtn")?.addEventListener("click",saveEventOperationsHours);
  document.getElementById("closeEventDayBtn")?.addEventListener("click",closeEventDayFromApp);
  document.getElementById("closeEventBtn")?.addEventListener("click",async()=>{await closeEventFromApp(); await loadEventOperationsControls(eventId,targetId); await loadEvents();});
  document.getElementById("deleteFinishedEventBtn")?.addEventListener("click",async()=>{await deleteFinishedEventFromApp();});
  document.querySelectorAll("[data-release-period]").forEach(b=>b.onclick=async()=>{
    const {error}=await supabaseClient.rpc("release_seller_for_period",{p_period_id:b.dataset.releasePeriod,p_seller_id:b.dataset.releaseSeller});
    if(error) return alert(error.message);
    await loadEventOperationsControls(eventId,targetId);
  });
  document.querySelectorAll("[data-close-seller-period]").forEach(b=>b.onclick=async()=>{
    if(!confirm("Fechar este garçom para este período? Ele não poderá realizar novas vendas neste período.")) return;
    const {error}=await supabaseClient.rpc("close_seller_period",{p_period_id:b.dataset.closeSellerPeriod,p_seller_id:b.dataset.closeSeller});
    if(error) return alert(error.message);
    await loadEventOperationsControls(eventId,targetId);
  });
  document.querySelectorAll("[data-seller-period-report]").forEach(b=>b.onclick=()=>renderSellerPeriodReport(b.dataset.sellerPeriodReport,b.dataset.reportSeller,eventId,targetId));
  document.querySelectorAll("[data-refresh-periods]").forEach(b=>b.onclick=()=>loadEventOperationsControls(eventId,targetId));
}

async function createEventPeriodFromApp(eventId,targetId="eventOperationsPanel") {
  const start=document.getElementById("periodStartInput")?.value;
  const end=document.getElementById("periodEndInput")?.value;
  const err=document.getElementById("periodControlError");
  if(err) err.textContent="";
  if(!start||!end){ if(err) err.textContent="Informe início e fim do período."; return; }
  const startIso=new Date(start).toISOString();
  const endIso=new Date(end).toISOString();
  if(new Date(endIso)<=new Date(startIso)){ if(err) err.textContent="O fim deve ser depois do início."; return; }
  const {error}=await supabaseClient.rpc("create_event_operating_period",{p_event_id:eventId,p_period_start:startIso,p_period_end:endIso});
  if(error){if(err) err.textContent=error.message; return;}
  alert("Período criado com sucesso. Agora libere cada garçom individualmente.");
  await loadEventOperationsControls(eventId,targetId);
}

async function renderSellerPeriodReport(periodId,sellerId,eventId,targetId="eventOperationsPanel") {
  const target=document.getElementById(`sellerPeriodReport-${periodId}`);
  if(!target) return;
  target.innerHTML=`<div class="card muted">Gerando fechamento individual...</div>`;
  const [periodR,salesR,nameR]=await Promise.all([
    supabaseClient.from("event_operating_periods").select("period_start,period_end").eq("id",periodId).single(),
    supabaseClient.from("sales").select("id,total,status,created_at,sale_items(quantity,unit_price,products(name)),payments(method,amount)").eq("event_id",eventId).eq("seller_id",sellerId).order("created_at",{ascending:true}).limit(5000),
    supabaseClient.from("profiles").select("full_name").eq("id",sellerId).maybeSingle()
  ]);
  const e=[periodR,salesR,nameR].find(r=>r.error);
  if(e){target.innerHTML=`<div class="card error">${escapeHtml(e.error.message)}</div>`;return;}
  const p=periodR.data;
  const sales=(salesR.data||[]).filter(s=>new Date(s.created_at)>=new Date(p.period_start)&&new Date(s.created_at)<new Date(p.period_end));
  const confirmed=sales.filter(s=>s.status==="CONFIRMADA");
  const revenue=confirmed.reduce((a,s)=>a+Number(s.total||0),0);
  const payments={}; const products={};
  confirmed.forEach(s=>{
    (s.payments||[]).forEach(x=>payments[x.method]=(payments[x.method]||0)+Number(x.amount||0));
    (s.sale_items||[]).forEach(i=>{const n=i.products?.name||"Produto";products[n]=(products[n]||0)+Number(i.quantity||0);});
  });
  const paymentRows=Object.entries(payments).map(([k,v])=>`<div style="display:flex;justify-content:space-between;padding:6px 0"><span>${escapeHtml(reportPaymentLabel(k))}</span><strong>${formatMoney(v)}</strong></div>`).join("")||'<div class="muted">Nenhum pagamento.</div>';
  const productRows=Object.entries(products).map(([k,v])=>`<div style="display:flex;justify-content:space-between;padding:6px 0"><span>${escapeHtml(k)}</span><strong>${v}</strong></div>`).join("")||'<div class="muted">Nenhum produto.</div>';
  const saleRows=sales.map(s=>`<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between"><strong>${new Date(s.created_at).toLocaleString("pt-BR")}</strong><strong>${formatMoney(s.total)}</strong></div><div class="muted">${escapeHtml((s.sale_items||[]).map(i=>`${i.quantity}× ${i.products?.name||"Produto"}`).join(", "))} • ${escapeHtml(s.status)}</div></div>`).join("")||'<div class="muted">Nenhuma venda neste período.</div>';
  const name=nameR.data?.full_name||"Garçom";
  const saleIds=sales.map(x=>x.id);
  let printRows=[];
  if(saleIds.length){ const pr=await supabaseClient.from("print_events").select("sale_id,print_type,status").in("sale_id",saleIds); if(!pr.error) printRows=pr.data||[]; }
  const originalCount=printRows.filter(x=>x.print_type==="ORIGINAL"&&x.status==="SUCESSO").length;
  const reprintCount=printRows.filter(x=>x.print_type==="REIMPRESSAO"&&x.status==="SUCESSO").length;
  const printSummary=`<h4>Controle de impressões</h4><div class="grid"><div><strong>${originalCount}</strong><br><small>Originais</small></div><div><strong>${reprintCount}</strong><br><small>Reimpressões</small></div></div>`;
  target.innerHTML=`<div class="card" style="margin-top:8px"><div class="eyebrow">FECHAMENTO INDIVIDUAL</div><h3>${escapeHtml(name)}</h3><div class="muted">${new Date(p.period_start).toLocaleString("pt-BR")} → ${new Date(p.period_end).toLocaleString("pt-BR")}</div><div class="grid" style="margin-top:10px"><div><strong>${confirmed.length}</strong><br><small>Vendas</small></div><div><strong>${formatMoney(revenue)}</strong><br><small>Total</small></div></div><h4>Pagamentos</h4>${paymentRows}<h4>Produtos</h4>${productRows}${printSummary}<h4>Vendas • data e hora</h4>${saleRows}<button class="ghost small-btn" style="margin-top:10px" data-print-seller-close>🖨️ Imprimir fechamento</button></div>`;
  target.querySelector("[data-print-seller-close]")?.addEventListener("click",()=>window.VersatillePrinter.printDocument("Fechamento do garçom",target.innerHTML));
}
async function saveEventOperationsHours() {
  const id=window.currentAdminEventId, start=document.getElementById("eventStartTime")?.value, end=document.getElementById("eventEndTime")?.value;
  const active=document.getElementById("eventHoursActive")?.checked ?? true;
  if(!id) return alert("Selecione um evento.");
  if(!start||!end) return alert("Informe início e término.");
  const {error}=await supabaseClient.from("event_operating_hours").upsert(
    {event_id:id,start_time:start,end_time:end,active,updated_at:new Date().toISOString()},
    {onConflict:"event_id"});
  if(error) return alert(error.message);
  alert("Horário salvo com sucesso.");
}
async function closeEventDayFromApp() {
  const id=window.currentAdminEventId;
  if(!id) return alert("Selecione um evento.");
  const date=new Date().toISOString().slice(0,10);
  if(!confirm(`Fechar o relatório do dia ${date}?\n\nAs vendas realizadas serão preservadas.`)) return;
  const {error}=await supabaseClient.rpc("close_event_day",{p_event_id:id,p_closure_date:date});
  if(error) return alert(error.message);
  alert("Relatório diário fechado com sucesso.");
}
async function closeEventFromApp() {
  const id=window.currentAdminEventId;
  if(!id) return alert("Selecione um evento.");
  if(!confirm("⚠️ Fechar este evento impedirá novas vendas e movimentações.\n\nDeseja continuar?")) return;
  const {error}=await supabaseClient.rpc("close_event",{p_event_id:id});
  if(error) return alert(error.message);
  alert("Evento fechado com sucesso.");
}
async function deleteFinishedEventFromApp() {
  const id=window.currentAdminEventId;
  if(!id) return alert("Selecione um evento.");
  if(!confirm("🗑️ EXCLUSÃO DEFINITIVA\n\nSerão removidos vendas, pagamentos, estoque, movimentações e vínculos deste evento.\n\nProdutos e usuários NÃO serão apagados.\n\nContinuar?")) return;
  if(prompt("Digite EXCLUIR para confirmar:")!=="EXCLUIR") return alert("Exclusão cancelada.");
  const {error}=await supabaseClient.rpc("delete_finished_event",{p_event_id:id});
  if(error) return alert(error.message);
  alert("Evento excluído definitivamente.");
  location.reload();
}

const cfg = window.SUPABASE_CONFIG;

/* ===== Temas v50 (Premium/Festiva/Clean Clara) =====
   Só CSS por variáveis + data-theme na raiz. O seletor vive na topbar
   (FORA do .content), então clearSessionUi nunca o destrói e trocar de
   tema não toca em carrinho/sessão. O index já aplica o tema salvo
   antes da pintura; aqui só sincronizamos botões e troca ao vivo. */
const THEME_KEY = "versatille_theme";
const THEME_META = { "a-premium":"#0b0b0d", "b-festiva":"#170b26", "c-clara":"#fff8ec" };
const THEME_ALIASES = { premium:"a-premium", festiva:"b-festiva", clara:"c-clara" };
const THEME_DEFAULT = "c-clara";
function currentTheme(){
  const t = document.documentElement.dataset.theme;
  return (t==="b-festiva"||t==="c-clara"||t==="a-premium") ? t : THEME_DEFAULT;
}
function savedTheme(){
  try{
    const raw = localStorage.getItem(THEME_KEY) || localStorage.getItem("versatille-theme") || "";
    const t = THEME_ALIASES[raw] || raw;
    return (t==="b-festiva"||t==="c-clara"||t==="a-premium") ? t : THEME_DEFAULT;
  }catch(e){ return currentTheme(); }
}
function syncThemeButtons(){
  const cur = currentTheme();
  document.querySelectorAll("[data-theme-pick]").forEach(b=>{
    const on = b.dataset.themePick===cur;
    b.classList.toggle("active",on);
    b.setAttribute("aria-pressed", String(on));
  });
}
function applyTheme(name, persist=true){
  const mapped = THEME_ALIASES[name] || name;
  const t = (mapped==="b-festiva"||mapped==="c-clara"||mapped==="a-premium") ? mapped : THEME_DEFAULT;
  document.documentElement.dataset.theme = t;
  if(persist){ try{ localStorage.setItem(THEME_KEY,t); }catch(e){} }
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute("content", THEME_META[t]);
  syncThemeButtons();
  syncStatusDotTheme();
}
document.querySelectorAll("[data-theme-pick]").forEach(b=>{
  b.addEventListener("click",()=>applyTheme(b.dataset.themePick));
});
applyTheme(savedTheme(), false);

const setupScreen = document.getElementById("setupScreen");
const setupForm = document.getElementById("setupForm");
const setupError = document.getElementById("setupError");
const loginScreen = document.getElementById("loginScreen");
const signupScreen = document.getElementById("signupScreen");
const signupForm = document.getElementById("signupForm");
const signupFullName = document.getElementById("signupFullName");
const signupUsername = document.getElementById("signupUsername");
const signupPassword = document.getElementById("signupPassword");
const signupPasswordConfirm = document.getElementById("signupPasswordConfirm");
const signupError = document.getElementById("signupError");
const signupSuccess = document.getElementById("signupSuccess");
const createAccountBtn = document.getElementById("createAccountBtn");
const signupBackBtn = document.getElementById("signupBackBtn");
const mustChangeScreen = document.getElementById("mustChangeScreen");
const mustChangeForm = document.getElementById("mustChangeForm");
const mustChangePasswordInput = document.getElementById("mustChangePassword");
const mustChangePasswordConfirmInput = document.getElementById("mustChangePasswordConfirm");
const mustChangeError = document.getElementById("mustChangeError");
const mustChangeSuccess = document.getElementById("mustChangeSuccess");
const MUST_CHANGE_KEY = "versatille_must_change_password";
const recoverScreen = document.getElementById("recoverScreen");
const resetScreen = document.getElementById("resetScreen");
const recoverForm = document.getElementById("recoverForm");
const recoverEmail = document.getElementById("recoverEmail");
const recoverError = document.getElementById("recoverError");
const recoverSuccess = document.getElementById("recoverSuccess");
const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
const recoverBackBtn = document.getElementById("recoverBackBtn");
const resetForm = document.getElementById("resetForm");
const resetPasswordInput = document.getElementById("resetPassword");
const resetPasswordConfirmInput = document.getElementById("resetPasswordConfirm");
const resetError = document.getElementById("resetError");
const resetSuccess = document.getElementById("resetSuccess");
const dashboardScreen = document.getElementById("dashboardScreen");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const logoutBtn = document.getElementById("logoutBtn");
const userInfo = document.getElementById("userInfo");
let roleBadge = document.getElementById("roleBadge");
let panelTitle = document.getElementById("panelTitle");
let panelSubtitle = document.getElementById("panelSubtitle");
let admArea = document.getElementById("admArea");
let sellerArea = document.getElementById("sellerArea");
let organizationArea = document.getElementById("organizationArea");
let statusText = document.getElementById("statusText");
let statusDot = document.querySelector(".dot");

let supabaseClient = null;
window.supabaseClient = null;
window.currentProfileRole = null;
const dashboardContent = document.querySelector(".content");
const initialDashboardHtml = dashboardContent ? dashboardContent.innerHTML : "";
function resetSaleState(){
  saleState = { event: null, products: [], cart: [], splitPayments: [], search: "", category: "TODOS", stockByProduct: {}, pendingMutationId: null, submissionBlocked: false, stockLoaded: false };
}
function resetOrganizationState(){
  organizationState = { events: [], eventId: null };
}
function clearSessionUi(){
  unsubscribeEventRealtime();
  window.currentProfileRole = null;
  window.__versatilleCurrentSection = null;
  window.currentAdminEventId = null;
  resetSaleState();
  resetOrganizationState();
  document.body.classList.remove("sale-page-has-cartbar");
  if(dashboardContent) dashboardContent.innerHTML = initialDashboardHtml;
  // Restaurar o HTML inicial destrói e recria os nós dentro de .content:
  // todas as refs para esses nós precisam ser recapturadas, senão o
  // loadProfile seguinte escreve em elementos órfãos (fora do DOM) e o
  // cabeçalho visível fica preso em "Bem-vindo / Carregando...".
  admArea = document.getElementById("admArea");
  sellerArea = document.getElementById("sellerArea");
  organizationArea = document.getElementById("organizationArea");
  statusText = document.getElementById("statusText");
  statusDot = document.querySelector(".dot");
  panelTitle = document.getElementById("panelTitle");
  panelSubtitle = document.getElementById("panelSubtitle");
  roleBadge = document.getElementById("roleBadge");
  if(roleBadge) roleBadge.textContent = "...";
  admArea?.classList.add("hidden");
  sellerArea?.classList.add("hidden");
  organizationArea?.classList.add("hidden");
  userInfo.textContent = "";
  if(panelTitle) panelTitle.textContent = "Bem-vindo";
  if(panelSubtitle) panelSubtitle.textContent = "Carregando...";
  document.getElementById("admKpis")?.replaceChildren();
  renderBottomNav(null);
  // Defesa em profundidade: tema mora no <html> (fora do .content), mas
  // reaplica aqui cobrindo logout/troca/expirada sem apagar a preferência.
  applyTheme(savedTheme(), false);
  setStatus("Conectado ao Supabase", true);
}
function sectionAllowedForRole(section, role){
  if(role === "ADM") return ["events","products","stock","users","reports","settlement"].includes(section);
  if(role === "VENDEDOR") return ["sale","mySales"].includes(section);
  if(role === "ORGANIZACAO") return section === "organizationDashboard";
  return false;
}

function setStatus(text, ok=false){
  statusText.textContent = text;
  syncStatusDotTheme(ok);
}
function syncStatusDotTheme(ok=true){
  // Consulta o DOM (não a variável statusDot): applyTheme roda no boot,
  // antes da declaração de statusDot, e acessar a variável seria TDZ.
  const dot = document.querySelector("#statusBox .dot") || document.querySelector(".dot");
  if(!dot) return;
  const t = currentTheme();
  if(t==="c-clara"){ dot.style.background = ok ? "#017a03" : "#9a6200"; return; }
  if(t==="b-festiva"){ dot.style.background = ok ? "#7ef0a0" : "#ffb703"; return; }
  dot.style.background = ok ? "#55d98a" : "#e0a83b";
}

function showSetup(){
  setupScreen.classList.remove("hidden");
  loginScreen.classList.add("hidden");
  signupScreen?.classList.add("hidden");
  mustChangeScreen?.classList.add("hidden");
  recoverScreen?.classList.add("hidden");
  resetScreen?.classList.add("hidden");
  dashboardScreen.classList.add("hidden");
}

function showLogin(){
  clearSessionUi();
  setupScreen.classList.add("hidden");
  signupScreen?.classList.add("hidden");
  mustChangeScreen?.classList.add("hidden");
  recoverScreen?.classList.add("hidden");
  resetScreen?.classList.add("hidden");
  loginScreen.classList.remove("hidden");
  dashboardScreen.classList.add("hidden");
}

function showDashboard(){
  loginScreen.classList.add("hidden");
  signupScreen?.classList.add("hidden");
  mustChangeScreen?.classList.add("hidden");
  recoverScreen?.classList.add("hidden");
  resetScreen?.classList.add("hidden");
  dashboardScreen.classList.remove("hidden");
}

function showSignup(){
  if(signupError) signupError.textContent = "";
  if(signupSuccess) signupSuccess.textContent = "";
  setupScreen.classList.add("hidden");
  loginScreen.classList.add("hidden");
  mustChangeScreen?.classList.add("hidden");
  recoverScreen?.classList.add("hidden");
  resetScreen?.classList.add("hidden");
  dashboardScreen.classList.add("hidden");
  signupScreen?.classList.remove("hidden");
  try{ signupUsername?.focus(); }catch(e){}
}

/* v50: troca obrigatória após reset assistido pelo ADM. BACK-1 não criou
   coluna no perfil (sinalizador na auditoria/resposta da Edge); o front
   marca localmente neste aparelho ao detectar o sinal e bloqueia o
   painel até updateUser concluir. Sem coluna inventada no banco. */
function isMustChangePending(){
  try{ return sessionStorage.getItem(MUST_CHANGE_KEY) === "1"; }catch(e){ return false; }
}
function setMustChangePending(v){
  try{
    if(v) sessionStorage.setItem(MUST_CHANGE_KEY, "1");
    else sessionStorage.removeItem(MUST_CHANGE_KEY);
  }catch(e){}
}
function showMustChange(message=""){
  if(mustChangeError) mustChangeError.textContent = message || "";
  if(mustChangeSuccess) mustChangeSuccess.textContent = "";
  try{ renderBottomNav(null); }catch(e){}
  setupScreen.classList.add("hidden");
  loginScreen.classList.add("hidden");
  signupScreen?.classList.add("hidden");
  recoverScreen?.classList.add("hidden");
  resetScreen?.classList.add("hidden");
  dashboardScreen.classList.add("hidden");
  mustChangeScreen?.classList.remove("hidden");
  try{ mustChangePasswordInput?.focus(); }catch(e){}
}

/* ===== FRONT-1/v50 (BACK-1 validado pela Sol) =====
   Signup C(ii) via Edge signup_public: usuário+senha da própria pessoa,
   email_confirm forçado server-side, sem sessão retornada, volta ao login.
   Sem select de papel/role: trigger força VENDEDOR, ADM nunca opção.
   Picker A1: garçom lista eventos ABERTOS liberados do dia (leitura por
   RLS) e cria só a própria linha em event_sellers (INSERT user_id=uid,
   active=true); sem UPDATE/DELETE próprio — ADM remove, trigger audita. */
const SELECTED_EVENT_KEY = "versatille_selected_event";
function getSelectedEventId(){
  try{ return sessionStorage.getItem(SELECTED_EVENT_KEY) || localStorage.getItem(SELECTED_EVENT_KEY) || null; }catch(e){ return null; }
}
function setSelectedEventId(id){
  try{
    if(id){ sessionStorage.setItem(SELECTED_EVENT_KEY, id); }
    else { sessionStorage.removeItem(SELECTED_EVENT_KEY); localStorage.removeItem(SELECTED_EVENT_KEY); }
  }catch(e){}
}
function isToday(dateStr){
  if(!dateStr) return false;
  const t = new Date(); const y=t.getFullYear(), m=String(t.getMonth()+1).padStart(2,"0"), d=String(t.getDate()).padStart(2,"0");
  return String(dateStr).slice(0,10) === `${y}-${m}-${d}`;
}
function isEventClosed(ev){
  return !!ev?.closed_at || ev?.status === "FECHADO" || ev?.status === "ENCERRADO";
}

/* ===== Recovery v49 (só e-mail real; mock não dispara e-mail) =====
   Detecção antes do loadProfile normal: evento PASSWORD_RECOVERY ou
   retorno com hash type=recovery. Sessão de recovery expirada mostra
   mensagem clara, sem TypeError. */
let recoveryPending = false;
function isRecoveryReturn(){
  try{
    const h = window.location.hash || "";
    if(/(^|[#&])type=recovery(&|$)/.test(h)) return true;
    const p = new URLSearchParams(window.location.search || "");
    if(p.get("type") === "recovery") return true;
  }catch(e){}
  return false;
}
function showRecover(){
  if(recoverError) recoverError.textContent = "";
  if(recoverSuccess) recoverSuccess.textContent = "";
  setupScreen.classList.add("hidden");
  loginScreen.classList.add("hidden");
  signupScreen?.classList.add("hidden");
  mustChangeScreen?.classList.add("hidden");
  resetScreen?.classList.add("hidden");
  dashboardScreen.classList.add("hidden");
  recoverScreen?.classList.remove("hidden");
  try{ recoverEmail?.focus(); }catch(e){}
}
function showReset(message=""){
  if(resetError) resetError.textContent = message || "";
  if(resetSuccess) resetSuccess.textContent = "";
  setupScreen.classList.add("hidden");
  loginScreen.classList.add("hidden");
  signupScreen?.classList.add("hidden");
  mustChangeScreen?.classList.add("hidden");
  recoverScreen?.classList.add("hidden");
  dashboardScreen.classList.add("hidden");
  resetScreen?.classList.remove("hidden");
  try{ resetPasswordInput?.focus(); }catch(e){}
}
function clearRecoveryHash(){
  try{ history.replaceState(null, "", window.location.pathname + window.location.search); }catch(e){}
}

async function init(){
  applyTheme(savedTheme(), false);
  if(!cfg?.url || !cfg.anonKey){
    setStatus("Cole a Publishable key do Supabase para começar.");
    showSetup();
    return;
  }

  supabaseClient = window.supabase.createClient(cfg.url, cfg.anonKey);
  window.supabaseClient = supabaseClient;
  setStatus("Conectado ao Supabase", true);

  recoveryPending = isRecoveryReturn();
  const {data:{session}} = await supabaseClient.auth.getSession();
  if(recoveryPending && session) showReset();
  else if(recoveryPending && !session) showReset("Link de recuperação expirado ou inválido. Peça um novo link no login.");
  else if(session) await loadProfile(session.user);
  else showLogin();

  supabaseClient.auth.onAuthStateChange(async (event, session)=>{
    if(session?.access_token){
      // Sem setAuth, postgres_changes roda como anon e as policies de
      // authenticated filtram tudo silenciosamente (nenhum evento chega).
      try{ await supabaseClient.realtime?.setAuth?.(session.access_token); }catch(err){ console.warn("Realtime setAuth:",err); }
    }
    if(event === "PASSWORD_RECOVERY" || recoveryPending){
      recoveryPending = true;
      if(session) showReset();
      return;
    }
    if(session) await loadProfile(session.user);
    else showLogin();
  });
}

async function loadProfile(user){
  // v50: sinalizador local de reset assistido (ver MUST_CHANGE_KEY).
  // Detectado no perfil/metadata quando presente; nunca libera o painel
  // antes da troca. Coluna própria no perfil ficou fora do BACK-1.
  const needsMustChange = isMustChangePending()
    || user?.user_metadata?.must_change_password === true
    || user?.user_metadata?.mustChangePassword === true;
  if(needsMustChange){
    setMustChangePending(true);
    showMustChange();
    return;
  }
  const {data: profile, error} = await supabaseClient
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", user.id)
    .single();

  if(error){
    loginError.textContent = "Não foi possível carregar o perfil.";
    clearSessionUi();
    showLogin();
    return;
  }

  if(!profile.active){
    loginError.textContent = "Usuário desativado.";
    clearSessionUi();
    await supabaseClient.auth.signOut();
    return;
  }

  clearSessionUi();

  userInfo.textContent = profile.full_name || user.email;
  roleBadge.textContent = profile.role;
  window.currentProfileRole = profile.role;

  if(profile.role === "ADM"){
    panelTitle.textContent = "Painel administrativo";
    panelSubtitle.textContent = "Controle de eventos, produtos, estoque e relatórios.";
  } else if(profile.role === "ORGANIZACAO"){
    panelTitle.textContent = "Painel da organização";
    panelSubtitle.textContent = "Acompanhamento do evento em modo somente leitura.";
  } else {
    panelTitle.textContent = "Painel do vendedor";
    panelSubtitle.textContent = "Registre vendas do evento com seu usuário individual.";
  }

  // Sentry (R4): evento ativo só pelo id (nunca nome de usuário/evento).
  try{ window.__VE_SENTRY__ && window.__VE_SENTRY__.setEventId && window.__VE_SENTRY__.setEventId((window.saleState && window.saleState.event && window.saleState.event.id) || null); }catch(e){}

  renderBottomNav(null);
  admArea.classList.toggle("hidden", profile.role !== "ADM");
  if(profile.role === "ADM") loadAdmKpis();
  sellerArea.classList.toggle("hidden", profile.role !== "VENDEDOR");
  organizationArea.classList.toggle("hidden", profile.role !== "ORGANIZACAO");
  showDashboard();
  if(profile.role === "VENDEDOR") await loadSellerOpenEvents(user);
}

/* Painel inicial do garçom (A1 travado): lista eventos ABERTOS liberados
   de hoje em diante (leitura events por RLS) já vinculados ou não; ao
   selecionar um sem vínculo, cria SÓ a própria linha em event_sellers
   (INSERT user_id=uid, active=true). Sem UPDATE/DELETE próprio: ADM
   remove, trigger audita. Evento FECHADO não aparece (só ADM lê). */
async function loadSellerOpenEvents(user){
  const box = document.getElementById("sellerEventPicker");
  if(!box) return;
  box.innerHTML = `<p class="muted">Carregando eventos de hoje...</p>`;
  try{
    const todayIso = (()=>{ const t=new Date(); return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`; })();
    const [{data: linksData, error: linksError}, {data: eventsData, error: eventsError}] = await Promise.all([
      supabaseClient.from("event_sellers")
        .select("event_id,active,events(id,name,event_date,status,closed_at)")
        .eq("user_id", user.id)
        .eq("active", true),
      supabaseClient.from("events")
        .select("id,name,event_date,status,closed_at")
        .eq("status", "ABERTO")
        .gte("event_date", todayIso)
        .order("event_date", {ascending:true})
    ]);
    if(linksError || eventsError) throw (linksError || eventsError);
    const linkedIds = new Set((linksData || []).filter(x=>x.events).map(x=>x.events.id));
    const closedLinked = (linksData || []).filter(x=>x.events && isEventClosed(x.events));
    const openEvents = (eventsData || []).filter(ev => ev.status === "ABERTO" && !isEventClosed(ev) && String(ev.event_date||"").slice(0,10) >= todayIso);
    if(!openEvents.length){
      const msg = closedLinked.length
        ? "Seu evento foi encerrado. Somente o ADM acessa eventos fechados."
        : "Nenhum evento aberto hoje. Quando o ADM liberar um evento, ele aparece aqui.";
      box.innerHTML = `<p class="muted">${escapeHtml(msg)}</p>`;
      return;
    }
    let current = getSelectedEventId();
    if(!current || !openEvents.some(ev=>ev.id===current)){
      current = openEvents[0].id;
      setSelectedEventId(current);
    }
    box.innerHTML = `
      <label>Evento de hoje
        <select id="sellerTodayEventSelect" class="select">
          ${openEvents.map(ev=>`<option value="${ev.id}" ${ev.id===current?"selected":""}>${escapeHtml(ev.name)} • ${formatDate(ev.event_date)}${linkedIds.has(ev.id)?"":" • tocar para participar"}</option>`).join("")}
        </select>
      </label>
      <p class="muted" id="sellerEventPickerHint" style="margin-top:6px">Conta única para todos os eventos — troque o evento aqui sem recadastro.</p>`;
    const sel = document.getElementById("sellerTodayEventSelect");
    const hint = document.getElementById("sellerEventPickerHint");
    if(sel) sel.onchange = async ()=>{
      const evId = sel.value;
      setSelectedEventId(evId);
      resetSaleState();
      if(linkedIds.has(evId)){
        if(hint) hint.textContent = "Evento selecionado.";
        return;
      }
      if(hint) hint.textContent = "Vinculando você a este evento...";
      const {error: insError} = await supabaseClient.from("event_sellers")
        .insert({event_id: evId, user_id: user.id, active: true});
      if(insError){
        const dup = /duplicate|unique|already/i.test(insError.message || "");
        if(hint) hint.textContent = dup ? "Você já está vinculado a este evento." : "Não foi possível vincular agora. Confira com o ADM.";
        if(!dup) return;
      }
      linkedIds.add(evId);
      if(hint) hint.textContent = "Você entrou neste evento. Boa venda!";
    };
  }catch(e){
    box.innerHTML = `<p class="muted">Não foi possível carregar os eventos de hoje. Atualize a tela ou procure o ADM.</p>`;
  }
}


setupForm.addEventListener("submit", (e)=>{
  e.preventDefault();
  const key = document.getElementById("publishableKey").value.trim();
  if(!key.startsWith("sb_publishable_")){
    setupError.textContent = "Use a Publishable key que começa com sb_publishable_.";
    return;
  }
  localStorage.setItem("versatille_publishable_key", key);
  location.reload();
});

loginForm.addEventListener("submit", async (e)=>{
  e.preventDefault();
  loginError.textContent = "";
  if(!supabaseClient){
    loginError.textContent = "Configure o Supabase primeiro.";
    return;
  }

  const login = document.getElementById("email").value.trim().toLowerCase();
  const password = document.getElementById("password").value;
  const email = login.includes("@") ? login : `${login}@login.versatille-eventos.local`;

  // Sentry (medição R7): login medido do submit; captura só exceção/rede
  // inesperada, nunca credencial. Fluxo e mensagens seguem idênticos.
  const veSentry = window.__VE_SENTRY__;
  try{
    const authResult = await (veSentry && veSentry.measure ? veSentry.measure("login.to_panel", () => supabaseClient.auth.signInWithPassword({email,password})) : supabaseClient.auth.signInWithPassword({email,password}));
    const error = authResult && authResult.error;
    if(error){
      loginError.textContent = "E-mail ou senha inválidos.";
      if(/network|fetch|timeout|timed out|aborted|gateway|502|503|504|connection|offline/i.test(String(error.message||"")))
        veSentry && veSentry.captureNamed && veSentry.captureNamed("login_network_error", "login");
    }
  }catch(err){
    loginError.textContent = "E-mail ou senha inválidos.";
    veSentry && veSentry.captureNamed && veSentry.captureNamed("login_exception", "login");
  }
});

createAccountBtn?.addEventListener("click", ()=>showSignup());
signupBackBtn?.addEventListener("click", ()=>showLogin());

signupForm?.addEventListener("submit", async (e)=>{
  e.preventDefault();
  if(signupError) signupError.textContent = "";
  if(signupSuccess) signupSuccess.textContent = "";
  if(!supabaseClient){
    if(signupError) signupError.textContent = "Configure o Supabase primeiro.";
    return;
  }
  const fullName = (signupFullName?.value || "").trim();
  const username = (signupUsername?.value || "").trim().toLowerCase();
  const password = signupPassword?.value || "";
  const confirm = signupPasswordConfirm?.value || "";
  if(!fullName){
    if(signupError) signupError.textContent = "Digite seu nome.";
    return;
  }
  if(!/^[a-z0-9._-]{3,40}$/.test(username)){
    if(signupError) signupError.textContent = "Usuário inválido. Use 3 a 40 caracteres: letras, números, ponto, hífen ou sublinhado.";
    return;
  }
  if(password.length < 6){
    if(signupError) signupError.textContent = "A senha precisa ter pelo menos 6 caracteres.";
    return;
  }
  if(password !== confirm){
    if(signupError) signupError.textContent = "As senhas não conferem.";
    return;
  }
  // BACK-1 C(ii): Edge signup_public cria .local confirmada server-side,
  // sem sessão retornada. Front NÃO chama auth.signUp direto.
  let result = null, fnError = null;
  try{
    const invoked = await supabaseClient.functions.invoke("create-event-seller", {
      body: { action: "signup_public", full_name: fullName, username, password }
    });
    result = invoked.data; fnError = invoked.error;
  }catch(err){ fnError = err; }
  if(fnError || !result?.success){
    // Sentry (R5): falha da Edge só como exceção/5xx/timeout — nunca o payload
    // (nome/usuário/senha de cadastro jamais entram no evento).
    try{
      const st = Number((fnError && (fnError.status || fnError.code)) || 0);
      const amb = /network|fetch|timeout|timed out|aborted|gateway|502|503|504|connection|offline/i.test(String((fnError && fnError.message) || ""));
      if(st >= 500 || amb) window.__VE_SENTRY__ && window.__VE_SENTRY__.captureNamed && window.__VE_SENTRY__.captureNamed(amb ? "create_event_seller_timeout" : "create_event_seller_5xx", "signup-edge");
      else if(fnError && !result) window.__VE_SENTRY__ && window.__VE_SENTRY__.captureNamed && window.__VE_SENTRY__.captureNamed("create_event_seller_exception", "signup-edge");
    }catch(e){}
    let message = "Não foi possível criar a conta. Confira os dados e tente de novo.";
    try{
      if(fnError?.context){ const b = await fnError.context.json(); if(b?.error) message = b.error; }
      else if(result?.error) message = result.error;
      else if(fnError?.message && !/fetch|network/i.test(fnError.message)) message = fnError.message;
    }catch(err2){}
    if(signupError) signupError.textContent = message;
    return;
  }
  // Pós-signup: volta pro login, sem sessão (regra do dono).
  if(signupSuccess) signupSuccess.textContent = "Conta criada. Faça login com seu usuário e senha.";
  const loginInput = document.getElementById("email");
  if(loginInput) loginInput.value = username;
  showLogin();
  if(loginError) loginError.textContent = "Conta criada. Faça login para continuar.";
});

mustChangeForm?.addEventListener("submit", async (e)=>{
  e.preventDefault();
  if(mustChangeError) mustChangeError.textContent = "";
  if(mustChangeSuccess) mustChangeSuccess.textContent = "";
  if(!supabaseClient){
    if(mustChangeError) mustChangeError.textContent = "Configure o Supabase primeiro.";
    return;
  }
  const nova = mustChangePasswordInput?.value || "";
  const confirma = mustChangePasswordConfirmInput?.value || "";
  if(nova.length < 6){
    if(mustChangeError) mustChangeError.textContent = "A nova senha precisa ter pelo menos 6 caracteres.";
    return;
  }
  if(nova !== confirma){
    if(mustChangeError) mustChangeError.textContent = "As senhas não conferem.";
    return;
  }
  const {data:{session}} = await supabaseClient.auth.getSession();
  if(!session){
    if(mustChangeError) mustChangeError.textContent = "Sessão expirada. Faça login novamente.";
    return;
  }
  const {error} = await supabaseClient.auth.updateUser({password: nova});
  if(error){
    if(mustChangeError) mustChangeError.textContent = "Não foi possível salvar a nova senha. Tente de novo.";
    return;
  }
  setMustChangePending(false);
  if(mustChangeSuccess) mustChangeSuccess.textContent = "Senha atualizada. Entrando...";
  await loadProfile(session.user);
});

logoutBtn.addEventListener("click", async ()=>{
  setMustChangePending(false);
  clearSessionUi();
  await supabaseClient.auth.signOut();
  showLogin();
});

forgotPasswordBtn?.addEventListener("click", ()=>showRecover());
recoverBackBtn?.addEventListener("click", ()=>showLogin());

recoverForm?.addEventListener("submit", async (e)=>{
  e.preventDefault();
  if(recoverError) recoverError.textContent = "";
  if(recoverSuccess) recoverSuccess.textContent = "";
  if(!supabaseClient){
    if(recoverError) recoverError.textContent = "Configure o Supabase primeiro.";
    return;
  }
  const email = (recoverEmail?.value || "").trim().toLowerCase();
  if(!email || !email.includes("@")){
    if(recoverError) recoverError.textContent = "Digite um e-mail real válido.";
    return;
  }
  const redirectTo = window.location.origin + window.location.pathname;
  const {error} = await supabaseClient.auth.resetPasswordForEmail(email, {redirectTo});
  if(error){
    if(recoverError) recoverError.textContent = "Não foi possível enviar o link agora. Confira o e-mail e tente de novo.";
    return;
  }
  if(recoverSuccess) recoverSuccess.textContent = "Se o e-mail estiver cadastrado, enviamos um link para definir a nova senha. Confira sua caixa de entrada.";
});

resetForm?.addEventListener("submit", async (e)=>{
  e.preventDefault();
  if(resetError) resetError.textContent = "";
  if(resetSuccess) resetSuccess.textContent = "";
  if(!supabaseClient){
    if(resetError) resetError.textContent = "Configure o Supabase primeiro.";
    return;
  }
  const nova = resetPasswordInput?.value || "";
  const confirma = resetPasswordConfirmInput?.value || "";
  if(nova.length < 6){
    if(resetError) resetError.textContent = "A nova senha precisa ter pelo menos 6 caracteres.";
    return;
  }
  if(nova !== confirma){
    if(resetError) resetError.textContent = "As senhas não conferem.";
    return;
  }
  const {data:{session}} = await supabaseClient.auth.getSession();
  if(!session){
    if(resetError) resetError.textContent = "Sessão de recuperação expirada. Peça um novo link no login.";
    recoveryPending = false;
    return;
  }
  const {error} = await supabaseClient.auth.updateUser({password: nova});
  if(error){
    if(resetError) resetError.textContent = "Não foi possível salvar a nova senha. Peça um novo link e tente de novo.";
    return;
  }
  recoveryPending = false;
  clearRecoveryHash();
  if(resetSuccess) resetSuccess.textContent = "Senha atualizada. Entrando...";
  await loadProfile(session.user);
});


async function handleDashboardSection(section){
  if(!sectionAllowedForRole(section, window.currentProfileRole)){
    window.__versatilleCurrentSection = null;
    renderBottomNav(null);
    return;
  }
  window.__versatilleCurrentSection=section;
  renderBottomNav(section);
  if(section === "events") await openEvents();
  else if(section === "products") await openProducts();
  else if(section === "users") await openEventSellers();
  else if(section === "stock") await openStock();
  else if(section === "sale") await openNewSale();
  else if(section === "mySales") await openMySales();
  else if(section === "organizationDashboard") await openOrganizationDashboard();
  else if(section === "reports") await openReports();
  else if(section === "settlement") await openSettlement();
  else alert(`Módulo "${section}" será construído na próxima etapa.`);
}

document.addEventListener("click", async (event)=>{
  const btn = event.target.closest("[data-section]");
  if(!btn) return;
  event.preventDefault();
  await handleDashboardSection(btn.dataset.section);
});

async function openEvents(){
  const content = document.querySelector(".content");
  const oldHtml = content.innerHTML;

  content.innerHTML = `
    <div class="module-head">
      <div>
        <button id="backDashboard" class="ghost">← Voltar</button>
        <div class="eyebrow">ADMINISTRAÇÃO</div>
        <h1>Eventos</h1>
        <p class="muted">Crie, abra, feche e consulte os eventos da Versatille.</p>
      </div>
      <button id="newEventBtn" class="primary compact">+ Novo evento</button>
    </div>

    <div id="eventFormWrap" class="card hidden">
      <h2>Novo evento</h2>
      <form id="eventForm">
        <label>Nome do evento
          <input id="eventName" required maxlength="120" placeholder="Ex.: Automotubas Experience">
        </label>
        <label>Data
          <input id="eventDate" type="date" required>
        </label>
        <label>Local
          <input id="eventLocation" maxlength="180" placeholder="Ex.: Goiânia - GO">
        </label>
        <div class="form-actions">
          <button type="button" id="cancelEventForm" class="ghost">Cancelar</button>
          <button type="submit" class="primary compact">Criar evento</button>
        </div>
        <p id="eventFormError" class="error"></p>
      </form>
    </div>

    <div id="eventsList" class="list"></div>
    <div id="eventOperationsPanel"></div>
  `;

  document.getElementById("backDashboard").onclick = () => {
    content.innerHTML = oldHtml;
    rebindDashboardButtons();
  };
  document.getElementById("newEventBtn").onclick = () => {
    document.getElementById("eventFormWrap").classList.remove("hidden");
    document.getElementById("eventDate").value = new Date().toISOString().slice(0,10);
    document.getElementById("eventName").focus();
  };
  document.getElementById("cancelEventForm").onclick = () => {
    document.getElementById("eventFormWrap").classList.add("hidden");
  };
  document.getElementById("eventForm").onsubmit = createEvent;
  await loadEvents();
}

function rebindDashboardButtons(){
  // Compatibilidade com módulos antigos. O roteador usa delegação de eventos.
}
async function loadEvents(){
  const list = document.getElementById("eventsList");
  list.innerHTML = `<div class="card muted">Carregando eventos...</div>`;

  const {data, error} = await supabaseClient
    .from("events")
    .select("id,name,event_date,location,status,created_at,closed_at")
    .order("event_date", {ascending:false})
    .order("created_at", {ascending:false});

  if(error){
    list.innerHTML = `<div class="card error">Não foi possível carregar os eventos: ${escapeHtml(error.message)}</div>`;
    return;
  }

  if(!data?.length){
    list.innerHTML = `<div class="card empty">Nenhum evento cadastrado ainda. Toque em <b>+ Novo evento</b> para criar o primeiro.</div>`;
    return;
  }

  list.innerHTML = data.map(e => `
    <article class="event-card card">
      <div>
        <div class="event-title">${escapeHtml(e.name)}</div>
        <div class="muted">${formatDate(e.event_date)}${e.location ? " • " + escapeHtml(e.location) : ""}</div>
      </div>
      <div class="event-right">
        <span class="status ${e.status.toLowerCase()}">${escapeHtml(e.status)}</span>
        <div class="event-actions">
          ${e.status === "ABERTO" ? `<button class="ghost small-btn" data-operations="${e.id}">⏱️ Períodos</button>` : ""}
          ${e.status === "ABERTO" ? `<button class="ghost small-btn" data-close="${e.id}">Fechar</button>` : ""}
          ${e.status !== "CANCELADO" && e.status !== "FECHADO" ? `<button class="danger-btn small-btn" data-cancel="${e.id}">Cancelar</button>` : ""}
        </div>
      </div>
    </article>
  `).join("");

  document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => updateEventStatus(b.dataset.close, "FECHADO"));
  document.querySelectorAll("[data-cancel]").forEach(b => b.onclick = () => updateEventStatus(b.dataset.cancel, "CANCELADO"));
  document.querySelectorAll("[data-operations]").forEach(b => b.onclick = () => loadEventOperationsControls(b.dataset.operations, "eventOperationsPanel"));
}

async function createEvent(e){
  e.preventDefault();
  const err = document.getElementById("eventFormError");
  err.textContent = "";

  const {data:{user}} = await supabaseClient.auth.getUser();
  if(!user){ err.textContent = "Sessão expirada. Faça login novamente."; return; }

  const payload = {
    name: document.getElementById("eventName").value.trim(),
    event_date: document.getElementById("eventDate").value,
    location: document.getElementById("eventLocation").value.trim() || null,
    status: "ABERTO",
    created_by: user.id
  };

  const {error} = await supabaseClient.from("events").insert(payload);
  if(error){
    err.textContent = error.message;
    return;
  }

  document.getElementById("eventForm").reset();
  document.getElementById("eventFormWrap").classList.add("hidden");
  await loadEvents();
}

async function updateEventStatus(id, status){
  const label = status === "FECHADO" ? "fechar" : "cancelar";
  const message = status === "FECHADO"
    ? "Tem certeza que deseja fechar este evento?\n\nDepois do fechamento, novas vendas e movimentações de estoque serão bloqueadas."
    : "Tem certeza que deseja cancelar este evento?";

  if(!confirm(message)) return;

  // Fechamento usa a função protegida do banco.
  // Isso garante que o evento só seja fechado de forma segura pelo ADM.
  if(status === "FECHADO"){
    const {error} = await supabaseClient.rpc("close_event", { p_event_id: id });
    if(error){
      alert("Não foi possível fechar o evento: " + error.message);
      return;
    }
  } else {
    const {error} = await supabaseClient
      .from("events")
      .update({ status: "CANCELADO" })
      .eq("id", id);

    if(error){
      alert("Não foi possível cancelar o evento: " + error.message);
      return;
    }
  }

  await loadEvents();
}

function formatDate(value){
  if(!value) return "";
  return new Date(value + "T00:00:00").toLocaleDateString("pt-BR");
}

function escapeHtml(value){
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
  }[c]));
}


// ===== IMPRESSAO E AUDITORIA =====
function withTimeout(promise, ms, label="Operação"){
  let timer;
  const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error(`${label} demorou demais e foi cancelada para não travar a venda.`)),ms);
  });
  return Promise.race([Promise.resolve(promise),timeout]).finally(()=>clearTimeout(timer));
}
async function getSaleForPrint(saleId){
  const {data,error}=await supabaseClient.from("sales").select("id,event_id,seller_id,total,status,created_at,sale_items(quantity,unit_price,products(name)),payments(method,amount)").eq("id",saleId).single();
  if(error) throw error;
  const [nameR,eventR]=await Promise.all([
    supabaseClient.from("profiles").select("full_name").eq("id",data.seller_id).maybeSingle(),
    data.event_id ? supabaseClient.from("events").select("name").eq("id",data.event_id).maybeSingle() : Promise.resolve({data:null})
  ]);
  data.seller_name=nameR.data?.full_name||"Garçom";
  data.event_name=eventR.data?.name||null;
  // order_number pode não existir no banco real (SQL proposto ainda não
  // executado): buscar em consulta separada e tolerar a ausência.
  try{
    const {data:ord,error:ordErr}=await supabaseClient.from("sales").select("order_number").eq("id",saleId).maybeSingle();
    data.order_number=ordErr ? null : (ord?.order_number ?? null);
  }catch{ data.order_number=null; }
  return data;
}
async function printSaleOriginal(saleId){
  if(window.currentProfileRole!=="VENDEDOR") return false;
  try{
    const sale=await withTimeout(getSaleForPrint(saleId),8000,"Preparar ficha");
    return await withTimeout(window.VersatillePrinter.printOrder(sale,"ORIGINAL"),10000,"Imprimir ficha");
  }
  catch(err){
    if(err?.code==="AUDIT_FAILED_AFTER_PRINT"){
      console.error("printSaleOriginal audit:",err);
      return "AUDIT_FAILED_AFTER_PRINT";
    }
    
    console.error(err);
    return false;
  }
}
async function reprintSaleAsAdmin(saleId){
  if(window.currentProfileRole!=="ADM"){ alert("Somente ADM pode reimprimir pedidos."); return; }
  const reason=prompt("Motivo da reimpressão (obrigatório):","");
  if(reason===null) return;
  if(!reason.trim()) return alert("Informe o motivo da reimpressão.");
  try{ await window.VersatillePrinter.printOrder(await getSaleForPrint(saleId),"REIMPRESSAO",reason.trim()); }
  catch(err){
    if(err?.code==="AUDIT_FAILED_AFTER_PRINT"){
      console.error("reprintSaleAsAdmin audit:",err);
      alert("A ficha pode ter sido enviada, mas a auditoria não foi registrada. Não repita a reimpressão; verifique o evento e chame o ADM responsável.");
      return;
    }
    alert("Não foi possível reimprimir: "+(err.message||err));
  }
}
async function renderPrintAudit(eventId){
  const host=document.getElementById("printAuditArea");
  if(!host) return;
  try{
    const {data,error}=await supabaseClient.from("print_events")
      .select("id,sale_id,seller_id,requested_by,print_type,copy_number,status,reason,created_at")
      .eq("event_id",eventId).order("created_at",{ascending:false}).limit(5000);
    if(error) throw error;
    const rows=data||[];
    const originals=rows.filter(x=>x.print_type==="ORIGINAL"&&x.status==="SUCESSO");
    const reprints=rows.filter(x=>x.print_type==="REIMPRESSAO"&&x.status==="SUCESSO");
    const ids=[...new Set(rows.flatMap(x=>[x.seller_id,x.requested_by]).filter(Boolean))];
    const saleIds=[...new Set(rows.map(x=>x.sale_id).filter(Boolean))];
    const [profilesR,salesR]=await Promise.all([
      ids.length ? supabaseClient.from("profiles").select("id,full_name").in("id",ids) : Promise.resolve({data:[]}),
      saleIds.length ? supabaseClient.from("sales").select("id,order_number").in("id",saleIds) : Promise.resolve({data:[]})
    ]);
    if(profilesR.error) throw profilesR.error;
    let salesRows=salesR.data||[];
    if(salesR.error){
      // order_number pode não existir no banco real: recarrega só por id.
      const fallback=await supabaseClient.from("sales").select("id").in("id",saleIds);
      if(fallback.error) throw fallback.error;
      salesRows=fallback.data||[];
    }
    const names=Object.fromEntries((profilesR.data||[]).map(x=>[x.id,x.full_name||"Usuário"]));
    const orders=Object.fromEntries(salesRows.map(x=>[x.id,x.order_number||x.id]));
    const grouped={};
    reprints.forEach(x=>{(grouped[x.sale_id]||(grouped[x.sale_id]=[])).push(x);});
    const details=Object.entries(grouped).map(([saleId,list])=>{
      const last=list[0];
      return `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><strong>Pedido Nº ${escapeHtml(orders[saleId]||saleId)}</strong><br><small class="muted">Garçom: ${escapeHtml(names[last.seller_id]||"Garçom")} • ${list.length} reimpressão(ões)</small><br><small class="muted">Última: ${new Date(last.created_at).toLocaleString("pt-BR")} • ADM: ${escapeHtml(names[last.requested_by]||"ADM")}</small><br><small class="muted">Motivo: ${escapeHtml(last.reason||"Não informado")}</small><br><button class="ghost small-btn" data-reprint-sale="${saleId}">🖨️ Reimprimir</button></div>`;
    }).join("")||'<div class="muted">Nenhuma reimpressão registrada.</div>';
    host.innerHTML=`<div class="card"><div class="eyebrow">CONTROLE DE IMPRESSÕES</div><div class="grid"><div><strong>${originals.length}</strong><br><small>Impressões originais</small></div><div><strong>${reprints.length}</strong><br><small>Reimpressões</small></div></div><h4>Pedidos reimpressos</h4>${details}</div>`;
    host.querySelectorAll("[data-reprint-sale]").forEach(b=>b.onclick=async()=>{await reprintSaleAsAdmin(b.dataset.reprintSale); await renderPrintAudit(eventId);});
  }catch(err){host.innerHTML=`<div class="card error">Não foi possível carregar a auditoria de impressão: ${escapeHtml(err.message||String(err))}</div>`;}
}

async function openProducts(){
  const content=document.querySelector(".content");
  const oldHtml=content.innerHTML;

  content.innerHTML=`
    <div class="module-head">
      <div>
        <button id="backProducts" class="ghost">← Voltar</button>
        <div class="eyebrow">ADMINISTRAÇÃO</div>
        <h1>Produtos</h1>
        <p class="muted">Cadastre bebidas, preços e disponibilidade para as vendas.</p>
      </div>
      <button id="newProductBtn" class="primary compact">+ Novo produto</button>
    </div>

    <div id="productFormWrap" class="card hidden">
      <h2 id="productFormTitle">Novo produto</h2>
      <form id="productForm">
        <input id="productId" type="hidden">
        <label>Nome do produto
          <input id="productName" required maxlength="120" placeholder="Ex.: Red Bull 250ml">
        </label>
        <label>Categoria
          <input id="productCategory" maxlength="80" placeholder="Ex.: Energético">
        </label>
        <label>Preço de venda
          <input id="productPrice" type="number" min="0" step="0.01" required placeholder="0,00">
        </label>
        <div class="form-actions">
          <button type="button" id="cancelProductForm" class="ghost">Cancelar</button>
          <button type="submit" class="primary compact">Salvar produto</button>
        </div>
        <p id="productFormError" class="error"></p>
      </form>
    </div>

    <div id="productsList" class="list"></div>
  `;

  document.getElementById("backProducts").onclick=()=>{content.innerHTML=oldHtml;rebindDashboardButtons()};
  document.getElementById("newProductBtn").onclick=()=>openProductForm();
  document.getElementById("cancelProductForm").onclick=()=>document.getElementById("productFormWrap").classList.add("hidden");
  document.getElementById("productForm").onsubmit=saveProduct;
  await loadProducts();
}

function openProductForm(product=null){
  const wrap=document.getElementById("productFormWrap");
  wrap.classList.remove("hidden");
  document.getElementById("productFormTitle").textContent=product?"Editar produto":"Novo produto";
  document.getElementById("productId").value=product?.id||"";
  document.getElementById("productName").value=product?.name||"";
  document.getElementById("productCategory").value=product?.category||"";
  document.getElementById("productPrice").value=product?.price??"";
  document.getElementById("productFormError").textContent="";
  document.getElementById("productName").focus();
}

async function loadProducts(){
  const list=document.getElementById("productsList");
  list.innerHTML=`<div class="card muted">Carregando produtos...</div>`;

  const {data,error}=await supabaseClient
    .from("products")
    .select("id,name,category,price,active,created_at,updated_at")
    .order("active",{ascending:false})
    .order("name",{ascending:true});

  if(error){
    list.innerHTML=`<div class="card error">Não foi possível carregar os produtos: ${escapeHtml(error.message)}</div>`;
    return;
  }
  if(!data?.length){
    list.innerHTML=`<div class="card empty">Nenhum produto cadastrado. Toque em <b>+ Novo produto</b>.</div>`;
    return;
  }

  list.innerHTML=data.map(p=>`
    <article class="product-card card">
      <div>
        <div class="event-title">${escapeHtml(p.name)}</div>
        <div class="muted">${p.category?escapeHtml(p.category)+" • ":""}${formatMoney(p.price)}</div>
      </div>
      <div class="product-right">
        <span class="status ${p.active?"aberto":"fechado"}">${p.active?"ATIVO":"INATIVO"}</span>
        <div class="event-actions">
          <button class="ghost small-btn" data-edit-product="${p.id}">Editar</button>
          <button class="${p.active?"danger-btn":"ghost"} small-btn" data-toggle-product="${p.id}" data-active="${p.active}">
            ${p.active?"Desativar":"Ativar"}
          </button>
        </div>
      </div>
    </article>
  `).join("");

  data.forEach(p=>{
    const edit=document.querySelector(`[data-edit-product="${p.id}"]`);
    const toggle=document.querySelector(`[data-toggle-product="${p.id}"]`);
    if(edit) edit.onclick=()=>openProductForm(p);
    if(toggle) toggle.onclick=()=>toggleProduct(p.id,!p.active);
  });
}

async function saveProduct(e){
  e.preventDefault();
  const err=document.getElementById("productFormError");
  err.textContent="";

  const id=document.getElementById("productId").value;
  const payload={
    name:document.getElementById("productName").value.trim(),
    category:document.getElementById("productCategory").value.trim()||null,
    price:Number(document.getElementById("productPrice").value)
  };

  if(!payload.name || !Number.isFinite(payload.price) || payload.price<0){
    err.textContent="Informe nome e preço válidos.";
    return;
  }

  const result=id
    ? await supabaseClient.from("products").update(payload).eq("id",id)
    : await supabaseClient.from("products").insert({...payload,active:true});

  if(result.error){err.textContent=result.error.message;return}

  document.getElementById("productForm").reset();
  document.getElementById("productFormWrap").classList.add("hidden");
  await loadProducts();
}

async function toggleProduct(id,active){
  const {error}=await supabaseClient.from("products").update({active}).eq("id",id);
  if(error){alert("Não foi possível alterar o produto: "+error.message);return}
  await loadProducts();
}

function formatMoney(value){
  return Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
}



async function openEventSellers(){
  const content=document.querySelector(".content");
  const oldHtml=content.innerHTML;

  content.innerHTML=`
    <div class="module-head">
      <div>
        <button id="backSellers" class="ghost">← Voltar</button>
        <div class="eyebrow">ADMINISTRAÇÃO</div>
        <h1>Acessos</h1>
        <p class="muted">Crie e gerencie acessos de garçons e organizações por evento.</p>
      </div>
    </div>

    <div class="card">
      <label>Evento
        <select id="sellerEventSelect" class="select"></select>
      </label>
    </div>

    <div id="sellerAddArea" class="card hidden">
      <h2>Novo acesso para este evento</h2>
      <p class="muted">Escolha se o acesso será de Garçom ou Organização.</p>
      <form id="sellerForm">
        <label>Tipo de acesso
          <select id="sellerAccessType" class="select" required>
            <option value="VENDEDOR">🍹 Garçom</option>
            <option value="ORGANIZACAO">👁️ Organização</option>
          </select>
        </label>
        <label>Nome
          <input id="sellerFullName" required maxlength="100" placeholder="Ex.: João da Silva">
        </label>
        <label>Usuário de acesso
          <input id="sellerUsername" required maxlength="40" autocomplete="off" placeholder="Ex.: joao01">
        </label>
        <label>Senha
          <input id="sellerPassword" type="password" required minlength="6" maxlength="72" autocomplete="new-password" placeholder="Mínimo de 6 caracteres">
        </label>
        <div class="form-actions">
          <button type="submit" class="primary compact">Criar acesso</button>
        </div>
        <p id="sellerFormError" class="error"></p>
      </form>
      <div id="sellerCreated" class="created-box hidden"></div>
    </div>

    <div id="sellersList" class="list"></div>
  `;

  document.getElementById("backSellers").onclick=()=>{
    content.innerHTML=oldHtml;
    rebindDashboardButtons();
  };
  document.getElementById("sellerEventSelect").onchange=loadEventSellers;
  document.getElementById("sellerForm").onsubmit=addSellerToEvent;

  await loadSellerEvents();
}

async function loadSellerEvents(){
  const select=document.getElementById("sellerEventSelect");
  const {data,error}=await supabaseClient.from("events")
    .select("id,name,event_date,status")
    .order("event_date",{ascending:false});

  if(error){
    select.innerHTML=`<option>Erro ao carregar eventos</option>`;
    return;
  }
  if(!data?.length){
    select.innerHTML=`<option value="">Nenhum evento cadastrado</option>`;
    document.getElementById("sellerAddArea").classList.add("hidden");
    document.getElementById("sellersList").innerHTML=`<div class="card empty">Crie um evento primeiro.</div>`;
    return;
  }

  select.innerHTML=data.map(e=>`<option value="${e.id}">${escapeHtml(e.name)} • ${formatDate(e.event_date)} • ${escapeHtml(e.status)}</option>`).join("");
  document.getElementById("sellerAddArea").classList.remove("hidden");
  await loadEventSellers();
}

async function loadEventSellers(){
  const eventId=document.getElementById("sellerEventSelect").value;
  const list=document.getElementById("sellersList");
  if(!eventId){list.innerHTML="";return;}

  const [{data:sellers,error:sellerError},{data:orgs,error:orgError}] = await Promise.all([
    supabaseClient.from("event_sellers")
      .select("id,user_id,active,created_at,profiles(full_name)")
      .eq("event_id",eventId)
      .order("created_at",{ascending:true}),
    supabaseClient.from("event_access")
      .select("id,user_id,active,created_at,profiles(full_name)")
      .eq("event_id",eventId)
      .order("created_at",{ascending:true})
  ]);

  if(sellerError || orgError){
    const message=sellerError?.message || orgError?.message || "Erro ao carregar acessos.";
    list.innerHTML=`<div class="card error">Não foi possível carregar os acessos: ${escapeHtml(message)}</div>`;
    return;
  }

  const rows=[
    ...(sellers||[]).map(s=>({...s,accessType:"VENDEDOR"})),
    ...(orgs||[]).map(s=>({...s,accessType:"ORGANIZACAO"}))
  ].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));

  if(!rows.length){
    list.innerHTML=`<div class="card empty">Nenhum acesso vinculado a este evento.</div>`;
    return;
  }

  list.innerHTML=rows.map(s=>{
    const isOrg=s.accessType==="ORGANIZACAO";
    return `
      <article class="product-card card">
        <div>
          <div class="event-title">${isOrg?"👁️":"🍹"} ${escapeHtml(s.profiles?.full_name||"Usuário")}</div>
          <div class="muted">${isOrg?"Organização":"Garçom"} • Vínculo ${s.active?"ativo":"inativo"}</div>
        </div>
        <div class="product-right">
          <span class="status ${s.active?"aberto":"fechado"}">${s.active?"ATIVO":"INATIVO"}</span>
          <button class="${s.active?"danger-btn":"ghost"} small-btn"
            data-toggle-access="${s.id}"
            data-access-type="${s.accessType}"
            data-active="${s.active}">
            ${s.active?"Desativar":"Ativar"}
          </button>
        </div>
      </article>
    `;
  }).join("");

  rows.forEach(s=>{
    const b=document.querySelector(`[data-toggle-access="${s.id}"]`);
    if(b){
      b.onclick=()=>toggleEventAccess(s.id,!s.active,s.accessType);
    }
  });
}

async function addSellerToEvent(e){
  e.preventDefault();
  const err=document.getElementById("sellerFormError");
  const createdBox=document.getElementById("sellerCreated");
  err.textContent="";
  createdBox.classList.add("hidden");

  const eventId=document.getElementById("sellerEventSelect").value;
  const accessType=document.getElementById("sellerAccessType").value;
  const fullName=document.getElementById("sellerFullName").value.trim();
  const username=document.getElementById("sellerUsername").value.trim().toLowerCase();
  const password=document.getElementById("sellerPassword").value;

  if(!eventId||!fullName||!username||!password){err.textContent="Preencha todos os campos.";return;}
  if(!["VENDEDOR","ORGANIZACAO"].includes(accessType)){err.textContent="Escolha um tipo de acesso válido.";return;}
  if(!/^[a-z0-9._-]{3,40}$/.test(username)){err.textContent="Usuário inválido. Use 3 a 40 caracteres: letras, números, ponto, hífen ou sublinhado.";return;}
  if(password.length<6){err.textContent="A senha precisa ter pelo menos 6 caracteres.";return;}

  const {data:{session}}=await supabaseClient.auth.getSession();
  if(!session){err.textContent="Sua sessão expirou. Entre novamente como ADM.";return;}

  const { data: result, error: functionError } = await supabaseClient.functions.invoke(
    "create-event-seller",
    {
      body: {
        event_id:eventId,
        full_name:fullName,
        username,
        password,
        access_type:accessType
      }
    }
  );

  if(functionError){
    let message=functionError.message||"Não foi possível criar o acesso.";
    try{
      if(functionError.context){
        const body=await functionError.context.json();
        if(body?.error) message=body.error;
      }
    }catch{}
    err.textContent=message;
    return;
  }

  if(!result||result.error){
    err.textContent=result?.error||"Não foi possível criar o acesso.";
    return;
  }

  document.getElementById("sellerForm").reset();
  const label=accessType==="ORGANIZACAO"?"Organização":"Garçom";
  createdBox.innerHTML=`<strong>${label} criado com sucesso.</strong><br>Usuário: <b>${escapeHtml(result.username)}</b><br><span class="muted">Guarde a senha informada por você. Ela não será exibida novamente.</span>`;
  createdBox.classList.remove("hidden");
  await loadEventSellers();
}

async function toggleEventAccess(id,active,type){
  const table=type==="ORGANIZACAO"?"event_access":"event_sellers";
  const {error}=await supabaseClient.from(table).update({active}).eq("id",id);
  if(error){alert("Não foi possível alterar o acesso: "+error.message);return}
  await loadEventSellers();
}



/* =========================================================
   MÓDULO DE ESTOQUE
   ========================================================= */

async function openStock(){
  const content=document.querySelector(".content");
  const oldHtml=content.innerHTML;

  content.innerHTML=`
    <div class="module-head">
      <div>
        <button id="backStock" class="ghost">← Voltar</button>
        <div class="eyebrow">ADMINISTRAÇÃO</div>
        <h1>Estoque</h1>
        <p class="muted">Controle o estoque de cada produto por evento.</p>
      </div>
    </div>

    <div class="card">
      <label>Evento
        <select id="stockEventSelect" class="select"></select>
      </label>
      <div id="stockEventStatus" class="muted" style="margin-top:8px"></div>
    </div>

    <div id="stockMoveArea" class="card hidden">
      <h2>Registrar movimentação</h2>
      <p class="muted">Use ENTRADA para colocar mercadoria no evento. PERDA, QUEBRA e CONSUMO INTERNO retiram do estoque.</p>
      <form id="stockForm">
        <label>Produto
          <select id="stockProductSelect" class="select" required></select>
        </label>
        <label>Tipo de movimentação
          <select id="stockMovementType" class="select" required>
            <option value="ENTRADA">Entrada</option>
            <option value="PERDA">Perda</option>
            <option value="QUEBRA">Quebra</option>
            <option value="CONSUMO_INTERNO">Consumo interno</option>
            <option value="AJUSTE">Ajuste</option>
          </select>
        </label>
        <label>Quantidade
          <input id="stockQuantity" type="number" min="1" step="1" value="1" inputmode="numeric" required>
        </label>
        <div id="stockAdjustmentDirectionWrap" class="hidden">
          <label>Direção do ajuste
            <select id="stockAdjustmentDirection" class="select">
              <option value="1">Adicionar ao estoque</option>
              <option value="-1">Retirar do estoque</option>
            </select>
          </label>
        </div>
        <label>Motivo / observação
          <input id="stockReason" maxlength="200" placeholder="Ex.: Entrada de mercadoria do fornecedor">
        </label>
        <div class="form-actions">
          <button type="submit" class="primary compact">Registrar movimentação</button>
        </div>
        <p id="stockFormError" class="error"></p>
      </form>
    </div>

    <div class="card">
      <h2>Estoque atual</h2>
      <div id="stockList" class="list"><div class="muted">Carregando...</div></div>
    </div>

    <div class="card">
      <h2>Últimas movimentações</h2>
      <div id="stockHistory" class="list"><div class="muted">Carregando...</div></div>
    </div>
  `;

  document.getElementById("backStock").onclick=()=>{
    content.innerHTML=oldHtml;
    rebindDashboardButtons();
  };
  document.getElementById("stockEventSelect").onchange=loadStockForSelectedEvent;
  document.getElementById("stockForm").onsubmit=registerStockMovement;
  document.getElementById("stockMovementType").onchange=()=>{
    document.getElementById("stockAdjustmentDirectionWrap").classList.toggle(
      "hidden", document.getElementById("stockMovementType").value !== "AJUSTE"
    );
  };

  await loadStockEvents();
}

async function loadStockEvents(){
  const select=document.getElementById("stockEventSelect");
  const {data,error}=await supabaseClient.from("events")
    .select("id,name,event_date,status")
    .order("event_date",{ascending:false});

  if(error){
    select.innerHTML=`<option value="">Erro ao carregar eventos</option>`;
    document.getElementById("stockList").innerHTML=`<div class="card error">${escapeHtml(error.message)}</div>`;
    return;
  }

  if(!data?.length){
    select.innerHTML=`<option value="">Nenhum evento cadastrado</option>`;
    document.getElementById("stockMoveArea").classList.add("hidden");
    document.getElementById("stockList").innerHTML=`<div class="empty muted">Crie um evento primeiro.</div>`;
    document.getElementById("stockHistory").innerHTML=`<div class="empty muted">Nenhuma movimentação.</div>`;
    return;
  }

  select.innerHTML=data.map(e=>
    `<option value="${e.id}">${escapeHtml(e.name)} • ${formatDate(e.event_date)} • ${escapeHtml(e.status)}</option>`
  ).join("");
  await loadStockForSelectedEvent();
}

async function loadStockForSelectedEvent(){
  const eventId=document.getElementById("stockEventSelect")?.value;
  if(!eventId) return;

  const eventText=document.getElementById("stockEventSelect").selectedOptions[0]?.textContent || "";
  const eventStatus=eventText.split("•").pop()?.trim() || "";
  document.getElementById("stockEventStatus").textContent =
    eventStatus === "ABERTO" ? "Evento aberto para movimentações." : "Evento fechado/cancelado: movimentações estão bloqueadas.";

  document.getElementById("stockMoveArea").classList.toggle("hidden", eventStatus !== "ABERTO");

  await Promise.all([loadStockProducts(eventId), loadStockList(eventId), loadStockHistory(eventId)]);
}

async function loadStockProducts(eventId){
  const select=document.getElementById("stockProductSelect");
  const {data,error}=await supabaseClient.from("products")
    .select("id,name,category,price,active")
    .eq("active",true)
    .order("name",{ascending:true});

  if(error){
    select.innerHTML=`<option value="">Erro ao carregar produtos</option>`;
    return;
  }

  if(!data?.length){
    select.innerHTML=`<option value="">Nenhum produto ativo cadastrado</option>`;
    return;
  }

  select.innerHTML=`<option value="">Selecione um produto</option>`+
    data.map(p=>`<option value="${p.id}">${escapeHtml(p.name)}${p.category?" • "+escapeHtml(p.category):""}</option>`).join("");
}

async function loadStockList(eventId){
  const list=document.getElementById("stockList");
  list.innerHTML=`<div class="muted">Carregando estoque...</div>`;

  const [{data:products,error:productsError},{data:stocks,error:stocksError}]=await Promise.all([
    supabaseClient.from("products").select("id,name,category,active").order("name",{ascending:true}),
    supabaseClient.from("event_stock").select("product_id,current_quantity").eq("event_id",eventId)
  ]);

  if(productsError || stocksError){
    list.innerHTML=`<div class="error">Não foi possível carregar o estoque: ${escapeHtml((productsError||stocksError).message)}</div>`;
    return;
  }

  const stockMap=new Map((stocks||[]).map(s=>[s.product_id,Number(s.current_quantity||0)]));
  const activeProducts=(products||[]).filter(p=>p.active);

  if(!activeProducts.length){
    list.innerHTML=`<div class="empty muted">Nenhum produto ativo cadastrado.</div>`;
    return;
  }

  list.innerHTML=activeProducts.map(p=>{
    const qty=stockMap.has(p.id)?stockMap.get(p.id):0;
    return `<article class="product-card card">
      <div>
        <div class="event-title">${escapeHtml(p.name)}</div>
        <div class="muted">${p.category?escapeHtml(p.category):"Produto"}</div>
      </div>
      <div class="product-right">
        <strong style="font-size:24px">${qty}</strong>
        <span class="muted">un.</span>
      </div>
    </article>`;
  }).join("");

}

async function loadStockHistory(eventId){
  const list=document.getElementById("stockHistory");
  list.innerHTML=`<div class="muted">Carregando histórico...</div>`;

  const {data,error}=await supabaseClient.from("stock_movements")
    .select("id,product_id,movement_type,quantity,reason,created_at,products(name)")
    .eq("event_id",eventId)
    .order("created_at",{ascending:false})
    .limit(50);

  if(error){
    list.innerHTML=`<div class="error">Não foi possível carregar o histórico: ${escapeHtml(error.message)}</div>`;
    return;
  }
  if(!data?.length){
    list.innerHTML=`<div class="empty muted">Nenhuma movimentação registrada neste evento.</div>`;
    return;
  }

  list.innerHTML=data.map(m=>{
    const typeLabel={
      ENTRADA:"Entrada",PERDA:"Perda",QUEBRA:"Quebra",CONSUMO_INTERNO:"Consumo interno",AJUSTE:"Ajuste",VENDA:"Venda"
    }[m.movement_type] || m.movement_type;
    const sign=(m.movement_type==="ENTRADA" || m.movement_type==="AJUSTE")?"":"−";
    return `<article class="card">
      <div style="display:flex;justify-content:space-between;gap:12px">
        <div>
          <div class="event-title">${escapeHtml(m.products?.name || "Produto")}</div>
          <div class="muted">${escapeHtml(typeLabel)}${m.reason?" • "+escapeHtml(m.reason):""}</div>
        </div>
        <strong>${sign}${Math.abs(Number(m.quantity||0))}</strong>
      </div>
      <div class="muted" style="margin-top:8px">${new Date(m.created_at).toLocaleString("pt-BR")}</div>
    </article>`;
  }).join("");
}

async function registerStockMovement(e){
  e.preventDefault();
  const err=document.getElementById("stockFormError");
  err.textContent="";

  const eventId=document.getElementById("stockEventSelect").value;
  const productId=document.getElementById("stockProductSelect").value;
  const movementType=document.getElementById("stockMovementType").value;
  const quantity=Number(document.getElementById("stockQuantity").value);
  const reason=document.getElementById("stockReason").value.trim() || null;

  if(!eventId || !productId){err.textContent="Selecione evento e produto.";return;}
  if(!Number.isInteger(quantity) || quantity<1){err.textContent="Informe uma quantidade inteira maior que zero.";return;}

  let delta=quantity;
  if(["PERDA","QUEBRA","CONSUMO_INTERNO"].includes(movementType)) delta=-quantity;
  if(movementType==="AJUSTE") delta=quantity*Number(document.getElementById("stockAdjustmentDirection").value);

  const button=document.querySelector("#stockForm button[type=submit]");
  button.disabled=true;
  button.textContent="Registrando...";

  const {data,error}=await supabaseClient.rpc("adjust_event_stock",{
    p_event_id:eventId,
    p_product_id:productId,
    p_delta:delta,
    p_movement_type:movementType,
    p_reason:reason
  });

  button.disabled=false;
  button.textContent="Registrar movimentação";

  if(error){
    err.textContent=error.message || "Não foi possível registrar a movimentação.";
    return;
  }

  document.getElementById("stockForm").reset();
  document.getElementById("stockQuantity").value="1";
  document.getElementById("stockAdjustmentDirection").value="1";
  document.getElementById("stockAdjustmentDirectionWrap").classList.add("hidden");
  alert(`Movimentação registrada. Estoque atual: ${Number(data)} unidade(s).`);
  await Promise.all([loadStockList(eventId),loadStockHistory(eventId)]);
}

/* =========================================================
   MÓDULO DE VENDAS
   ========================================================= */

let saleState = {
  event: null,
  products: [],
  cart: [],
  search: "",
  category: "TODOS",
  stockByProduct: {},
  pendingMutationId: null,
  submissionBlocked: false,
  stockLoaded: false
};

async function getSellerEvent(){
  const { data: { user } } = await supabaseClient.auth.getUser();
  if(!user) return { error: { message: "Sessão expirada. Faça login novamente." } };

  const { data, error } = await supabaseClient
    .from("event_sellers")
    .select("event_id,active,events(id,name,event_date,status)")
    .eq("user_id", user.id)
    .eq("active", true);

  if(error) return { error };

  const activeLinks = (data || []).filter(x => x.events);
  if(!activeLinks.length){
    return { error: { message: "Você não está vinculado a nenhum evento ativo." } };
  }

  const openLinks = activeLinks.filter(x => x.events.status === "ABERTO");
  if(!openLinks.length){
    const anyClosed = activeLinks.some(x => isEventClosed(x.events));
    return { error: { message: anyClosed ? "Seu evento foi encerrado. Somente o ADM acessa eventos fechados." : "Seu evento não está aberto para vendas." } };
  }

  // v50 prep: respeita o evento selecionado no painel inicial quando ele
  // está entre os abertos vinculados; senão mantém o 1º aberto (compat).
  const selectedId = getSelectedEventId();
  const chosen = selectedId ? openLinks.find(x => x.events.id === selectedId) : null;
  const event=(chosen || openLinks[0]).events;
  const now=new Date();
  const [{data:periods,error:periodError},{data:access,error:accessError}]=await Promise.all([
    supabaseClient.from("event_operating_periods").select("id,period_start,period_end").eq("event_id",event.id),
    supabaseClient.from("event_seller_period_access").select("period_id,released_at,closed_at").eq("event_id",event.id).eq("seller_id",user.id)
  ]);
  if(periodError || accessError) return { error: { message: "Não foi possível verificar a liberação do período. Atualize a tela ou procure o ADM." } };
  const accessByPeriod=new Map((access||[]).map(a=>[a.period_id,a]));
  const released=(periods||[]).some(p=>{
    const a=accessByPeriod.get(p.id);
    return a?.released_at && !a.closed_at && now>=new Date(p.period_start) && now<new Date(p.period_end);
  });
  if(!released) return { error: { message: "Você não está liberado para vender neste período. Confirme o horário/período com o ADM." } };
  return { event, periodVerified:true };
}

async function openNewSale(){
  const content = document.querySelector(".content");
  const oldHtml = content.innerHTML;

  content.innerHTML = `
    <div class="module-head">
      <div>
        <button id="backSale" class="ghost">← Voltar</button>
        <div class="eyebrow">VENDAS</div>
        <h1>Nova venda</h1>
      </div>
    </div>

    <div class="card hero-event">
      <div class="eyebrow">EVENTO ATUAL</div>
      <div class="event-name" id="saleEventName">Carregando...</div>
      <p id="saleEventInfo" class="muted" style="margin:4px 0 10px">Carregando evento...</p>
      <span id="saleReleasePill" class="release-pill blocked"><span class="dot"></span><span>Verificando liberação...</span></span>
    </div>

    <div class="sale-tools">
      <input id="saleSearch" class="sale-search" type="search" placeholder="🔎 Buscar produto..." autocomplete="off">
      <div id="saleCategoryChips" class="chip-row"></div>
    </div>

    <div id="saleProductGrid" class="sale-grid" style="margin-top:10px"></div>
    <p id="saleFormError" class="error"></p>

    <div class="card" style="margin-top:12px">
      <label>Produto selecionado
        <select id="saleProductSelect" class="select">
          <option value="">Toque em um produto na grade acima</option>
        </select>
      </label>
      <label>Quantidade
        <input id="saleQty" type="number" min="1" step="1" value="1" inputmode="numeric">
      </label>
      <button id="addSaleItem" class="primary compact" type="button">+ Adicionar ao pedido</button>
    </div>

    <div class="card">
      <h2>Pedido</h2>
      <div id="saleCart" class="list"></div>

      <div style="display:flex;justify-content:space-between;gap:15px;align-items:center;margin-top:18px;padding-top:15px;border-top:1px solid var(--line)">
        <strong>Total</strong>
        <strong id="saleTotal" style="font-size:22px;color:var(--accent)">R$ 0,00</strong>
      </div>

      <label style="display:flex;gap:8px;align-items:center;margin-top:12px">
        <input id="splitPaymentToggle" type="checkbox">
        💳 Dividir pagamento entre vários clientes
      </label>
      <p class="split-hint">Pagamento único é o caminho comum — dividir é opcional, logo acima.</p>

      <div id="singlePaymentArea">
        <label>Forma de pagamento
          <select id="salePayment" class="select">
            <option value="PIX">⚡ PIX</option>
            <option value="DINHEIRO">💵 Dinheiro</option>
            <option value="DEBITO">💳 Débito</option>
            <option value="CREDITO">💳 Crédito</option>
          </select>
        </label>
      </div>

      <div id="splitPaymentArea" class="hidden" style="margin-top:12px">
        <div id="splitPaymentsList"></div>
        <button id="addSplitPaymentBtn" class="ghost compact" type="button">+ Adicionar pagamento</button>
        <div id="splitPaymentSummary" class="card" style="margin-top:10px;padding:10px"></div>
      </div>

      <button id="confirmSale" class="primary" type="button">Confirmar venda</button>
      <p id="saleSubmitStatus" class="success sale-submit-status" role="status" aria-live="polite"></p>
      <p id="saleSubmitError" class="error"></p>
    </div>

    <div id="saleCartBar" class="cart-bar hidden">
      <div class="cart-bar-info">
        <div id="saleCartBarItems" class="cart-bar-items">0 item(ns) no pedido</div>
        <div id="saleCartBarTotal" class="cart-bar-total">R$ 0,00</div>
      </div>
      <button id="saleCartBarConfirm" class="primary" type="button">Confirmar</button>
    </div>
  `;

  document.getElementById("backSale").onclick = () => {
    document.body.classList.remove("sale-page-has-cartbar");
    content.innerHTML = oldHtml;
    rebindDashboardButtons();
  };

  document.getElementById("addSaleItem").onclick = addItemToSale;
  document.getElementById("confirmSale").onclick = confirmSale;
  document.getElementById("saleCartBarConfirm").onclick = confirmSale;

  document.getElementById("splitPaymentToggle").addEventListener("change", toggleSplitPaymentUI);
  document.getElementById("addSplitPaymentBtn").addEventListener("click", addSplitPaymentRow);

  resetSaleState();
  renderSplitPayments();
  syncSaleConfirmButtons();

  const eventResult = await getSellerEvent();
  // Se a sessão caiu durante o await (ex.: token inválido -> SIGNED_OUT ->
  // showLogin), o HTML da venda já foi destruído pelo clearSessionUi.
  // Sair sem escrever em nós mortos; o login já mostra a tela de entrada.
  const saleGridNode = document.getElementById("saleProductGrid");
  if(!saleGridNode || !document.contains(saleGridNode)){
    if(!document.getElementById("loginScreen")?.classList.contains("hidden")){
      loginError.textContent = "Sessão expirada. Faça login novamente.";
    }
    return;
  }
  if(eventResult.error){
    const heroName=document.getElementById("saleEventName"); if(heroName) heroName.textContent="Evento não carregado";
    const infoEl=document.getElementById("saleEventInfo"); if(infoEl) infoEl.textContent = eventResult.error.message;
    const blockedPill=document.getElementById("saleReleasePill");
    if(blockedPill){
      blockedPill.classList.add("blocked");
      const pillText=blockedPill.querySelector("span:last-child");
      if(pillText) pillText.textContent="Período não liberado para venda";
    }
    const formErr=document.getElementById("saleFormError"); if(formErr) formErr.textContent = eventResult.error.message;
    const addBtn=document.getElementById("addSaleItem"); if(addBtn) addBtn.disabled = true;
    const confirmBtn=document.getElementById("confirmSale"); if(confirmBtn) confirmBtn.disabled = true;
    const barConfirmBtn=document.getElementById("saleCartBarConfirm"); if(barConfirmBtn) barConfirmBtn.disabled = true;
    return;
  }

  saleState.event = eventResult.event;
  const saleNameEl=document.getElementById("saleEventName"); if(saleNameEl) saleNameEl.textContent = eventResult.event.name;
  const saleInfoEl=document.getElementById("saleEventInfo");
  if(saleInfoEl) saleInfoEl.textContent =
    `${eventResult.event.name} • ${formatDate(eventResult.event.event_date)}`;
  const pill=document.getElementById("saleReleasePill");
  if(pill){ pill.classList.remove("blocked"); pill.querySelector("span:last-child").textContent="Período atual liberado para venda"; }

  document.getElementById("saleSearch")?.addEventListener("input",e=>{ saleState.search=e.target.value.trim().toLowerCase(); renderSaleProductGrid(); });
  subscribeEventRealtime(eventResult.event.id);
  await loadSaleProducts();
  renderSaleCart();
}

async function loadSaleProducts(){
  const select = document.getElementById("saleProductSelect");
  const { data, error } = await supabaseClient
    .from("products")
    .select("id,name,category,price,active")
    .eq("active", true)
    .order("name", { ascending: true });

  // Mesma proteção do openNewSale: se o DOM da venda sumiu durante o await
  // (sessão expirada -> login), não escrever em nós mortos.
  if(!select || !document.contains(select)) return;
  if(error){
    select.innerHTML = `<option value="">Erro ao carregar produtos</option>`;
    const formErr=document.getElementById("saleFormError");
    if(formErr) formErr.textContent = "Não foi possível carregar os produtos: " + error.message;
    return;
  }

  saleState.products = data || [];

  saleState.stockLoaded=false;
  if(saleState.event?.id){
    const {data:stockData,error:stockError}=await supabaseClient.from("event_stock").select("product_id,current_quantity,minimum_quantity").eq("event_id",saleState.event.id);
    if(!document.contains(document.getElementById("saleProductGrid"))) return;
    if(stockError){
      saleState.stockByProduct={};
      const formErr=document.getElementById("saleFormError");
      if(formErr) formErr.textContent="Não foi possível confirmar o estoque. Atualize a tela antes de registrar a venda.";
    } else {
      saleState.stockByProduct=Object.fromEntries((stockData||[]).map(x=>[x.product_id,{current:Number(x.current_quantity),minimum:Number(x.minimum_quantity)}]));
      saleState.stockLoaded=true;
    }
  }
  if(!document.contains(select)) return;
  renderSaleCategoryChips();
  renderSaleProductGrid();

  if(!saleState.products.length){
    select.innerHTML = `<option value="">Nenhum produto ativo cadastrado</option>`;
    return;
  }

  select.innerHTML =
    `<option value="">Selecione um produto</option>` +
    saleState.products.map(p =>
      `<option value="${p.id}">${escapeHtml(p.name)} • ${formatMoney(p.price)}</option>`
    ).join("");
}


function saleFilteredProducts(){
  const q=(saleState.search||"").toLowerCase();
  return (saleState.products||[]).filter(p=>{
    if(saleState.category!=="TODOS" && (p.category||"")!==saleState.category) return false;
    if(q && !String(p.name||"").toLowerCase().includes(q)) return false;
    return true;
  });
}
function renderSaleCategoryChips(){
  const host=document.getElementById("saleCategoryChips");
  if(!host) return;
  const cats=["TODOS",...new Set((saleState.products||[]).map(p=>p.category).filter(Boolean))];
  host.innerHTML=cats.map(c=>`<button type="button" class="chip ${saleState.category===c?'active':''}" data-sale-cat="${escapeHtml(c)}">${categoryEmoji(c)?`${categoryEmoji(c)} `:""}${escapeHtml(c)}</button>`).join("");
  host.querySelectorAll("[data-sale-cat]").forEach(b=>b.onclick=()=>{ saleState.category=b.dataset.saleCat; renderSaleCategoryChips(); renderSaleProductGrid(); });
}
/* Mapa oficial de emojis (mock C-Clara): sempre ao lado de nome+preço,
   nunca carregando informação sozinho. Categorias/pagamento seguem texto. */
function categoryEmoji(c){
  const t=String(c||"").toLowerCase();
  if(t==="todos") return "🍽️";
  if(/bebida/.test(t)) return "🍺";
  if(/drink|coquetel/.test(t)) return "🍹";
  if(/lanche|petisco/.test(t)) return "🍟";
  return "";
}
function paymentEmoji(m){
  const t=String(m||"").toUpperCase();
  if(t==="PIX") return "⚡";
  if(t==="CREDITO"||t==="DEBITO") return "💳";
  if(t==="DINHEIRO") return "💵";
  return "";
}
/* Emoji do tile derivado no front por palavra-chave (nome/categoria).
   Só tempero visual: nunca carrega informação sozinho (estoque,
   liberado/bloqueado e pagamento seguem escritos em texto). */
function productEmoji(p){
  const t=`${p.name||""} ${p.category||""}`.toLowerCase();
  if(/espumante|prosecco|champagne/.test(t)) return "🍾";
  if(/cervej|beer|chopp/.test(t)) return "🍺";
  if(/energ[eé]tico|red ?bull|monster/.test(t)) return "⚡";
  if(/martini/.test(t)) return "🍸";
  if(/destilad|whisk|vodka|rum|tequila|cacha[çc]a/.test(t)) return "🥃";
  if(/gin|drink|coquetel|mojito|caipir/.test(t)) return "🍹";
  if(/vinho/.test(t)) return "🍷";
  if(/suco|nectar|natural/.test(t)) return "🧃";
  if(/refrigerante|guaran|cola|coca|pepsi|fanta|soda|limonada/.test(t)) return "🥤";
  if(/lim[ãa]o|lemon/.test(t)) return "🍋";
  if(/fritas|batata/.test(t)) return "🍟";
  if(/hot.?dog|cachorro/.test(t)) return "🌭";
  if(/hamb[uú]rguer|burger/.test(t)) return "🍔";
  if(/pizza/.test(t)) return "🍕";
  if(/petisco|amendoim|espetinho|tapioca|salagad|pastel|por[çc][ãa]o/.test(t)) return "🥜";
  if(/queijo/.test(t)) return "🧀";
  if(/doce|chocolate|brigadeiro/.test(t)) return "🍫";
  if(/sorvete|gelado|a[çc]a[ií]/.test(t)) return "🍦";
  if(/caf[eé]|expresso/.test(t)) return "☕";
  if(/água|agua/.test(t)) return "💧";
  return "🍹";
}
function renderSaleProductGrid(){
  const grid=document.getElementById("saleProductGrid");
  if(!grid) return;
  const list=saleFilteredProducts();
  if(!list.length){ grid.innerHTML=`<div class="card muted" style="grid-column:1/-1">Nenhum produto encontrado.</div>`; return; }
  grid.innerHTML=list.map(p=>{
    const st=saleState.stockByProduct[p.id];
    const current=st?st.current:null;
    const minimum=st?st.minimum:0;
    const inCart=saleState.cart.find(i=>i.product_id===p.id);
    const qty=inCart?inCart.quantity:0;
    const out=current!==null && current<=0;
    const low=current!==null && !out && current<=Math.max(minimum,5);
    return `<button type="button" class="prod-tile ${qty?'selected':''} ${out?'out':''} ${low?'low':''}" data-sale-tile="${escapeHtml(p.id)}" ${out?"disabled":""}>
      ${qty?`<span class="prod-qty">${qty}</span>`:""}
      <span class="prod-icon" aria-hidden="true">${productEmoji(p)}</span>
      <span class="prod-name">${escapeHtml(p.name)}</span>
      ${p.category?`<span class="prod-cat">${escapeHtml(p.category)}</span>`:""}
      <span class="prod-price">${formatMoney(p.price)}</span>
      <span class="prod-stock">${current===null?"estoque n/d":out?"esgotado":low?`baixo: ${current} un.`:`estoque: ${current} un.`}</span>
    </button>`;
  }).join("");
  grid.querySelectorAll("[data-sale-tile]").forEach(b=>b.onclick=()=>{
    const sel=document.getElementById("saleProductSelect");
    if(sel) sel.value=b.dataset.saleTile;
    const q=document.getElementById("saleQty");
    if(q) q.value="1";
    addItemToSale();
  });
}
function renderCartBar(){
  const bar=document.getElementById("saleCartBar");
  const totalEl=document.getElementById("saleCartBarTotal");
  const itemsEl=document.getElementById("saleCartBarItems");
  if(!bar||!totalEl||!itemsEl) return;
  const total=getSaleTotal();
  const count=saleState.cart.reduce((a,i)=>a+Number(i.quantity||0),0);
  totalEl.textContent=formatMoney(total);
  itemsEl.textContent=`${count} item(ns) no pedido`;
  bar.classList.toggle("hidden",!saleState.cart.length);
  document.body.classList.toggle("sale-page-has-cartbar",saleState.cart.length>0);
  syncSaleConfirmButtons();
}

function syncSaleConfirmButtons(){
  const hasItems = saleState.cart.length > 0;
  const confirmBtn = document.getElementById("confirmSale");
  const barBtn = document.getElementById("saleCartBarConfirm");
  if(confirmBtn && !confirmBtn.classList.contains("btn-loading")){
    confirmBtn.disabled = !hasItems || saleState.submissionBlocked;
    confirmBtn.classList.toggle("is-empty-cart", !hasItems);
    confirmBtn.setAttribute("aria-disabled", String(!hasItems || saleState.submissionBlocked));
  }
  if(barBtn && !barBtn.classList.contains("btn-loading")){
    barBtn.disabled = !hasItems || saleState.submissionBlocked;
    barBtn.classList.toggle("is-empty-cart", !hasItems);
    barBtn.setAttribute("aria-disabled", String(!hasItems || saleState.submissionBlocked));
  }
}

async function refreshSaleStockAfterSale(state, grid){
  try{
    const result=await withTimeout(
      supabaseClient.from("event_stock").select("product_id,current_quantity,minimum_quantity").eq("event_id",state.event.id),
      8000,"Atualizar estoque"
    );
    if(saleState!==state || document.getElementById("saleProductGrid")!==grid) return;
    if(result.error) throw result.error;
    state.stockByProduct=Object.fromEntries((result.data||[]).map(x=>[x.product_id,{current:Number(x.current_quantity),minimum:Number(x.minimum_quantity)}]));
    state.stockLoaded=true;
    renderSaleProductGrid();
  }catch(err){
    if(saleState!==state || document.getElementById("saleProductGrid")!==grid) return;
    console.warn("refresh stock after sale:",err);
    const formError=document.getElementById("saleFormError");
    if(formError) formError.textContent="Venda registrada. Não foi possível atualizar o estoque. Atualize a tela antes de registrar outra venda.";
  }
}

function addItemToSale(){
  const error = document.getElementById("saleFormError");
  error.textContent = "";

  const productId = document.getElementById("saleProductSelect").value;
  const qty = Number(document.getElementById("saleQty").value);

  if(!productId){
    error.textContent = "Selecione um produto.";
    return;
  }

  if(!Number.isInteger(qty) || qty < 1){
    error.textContent = "Informe uma quantidade válida.";
    return;
  }

  const product = saleState.products.find(p => p.id === productId);
  if(!product){
    error.textContent = "Produto não encontrado.";
    return;
  }

  const existing = saleState.cart.find(i => i.product_id === productId);

  if(existing){
    existing.quantity += qty;
  } else {
    saleState.cart.push({
      product_id: product.id,
      name: product.name,
      price: Number(product.price),
      quantity: qty
    });
  }

  document.getElementById("saleProductSelect").value = "";
  document.getElementById("saleQty").value = "1";
  renderSaleCart();
}

function removeSaleItem(productId){
  saleState.cart = saleState.cart.filter(i => i.product_id !== productId);
  renderSaleCart();
}

function changeSaleQty(productId, delta){
  const item = saleState.cart.find(i => i.product_id === productId);
  if(!item) return;

  item.quantity += delta;
  if(item.quantity <= 0){
    removeSaleItem(productId);
    return;
  }

  renderSaleCart();
}

function renderSaleCart(){
  const cart = document.getElementById("saleCart");
  const totalEl = document.getElementById("saleTotal");
  if(!cart || !totalEl) return;

  if(!saleState.cart.length){
    cart.innerHTML = `<div class="empty muted">Nenhum item adicionado ao pedido.</div>`;
    totalEl.textContent = formatMoney(0);
    renderSaleProductGrid();
    renderCartBar();
    return;
  }

  cart.innerHTML = saleState.cart.map(item => `
    <article class="product-card card">
      <div>
        <div class="event-title">${escapeHtml(item.name)}</div>
        <div class="muted">${item.quantity} × ${formatMoney(item.price)}</div>
        <div style="margin-top:5px;font-weight:800">${formatMoney(item.quantity * item.price)}</div>
      </div>
      <div class="product-right">
        <span class="qty-stepper">
          <button class="ghost" type="button" data-minus-sale="${escapeHtml(item.product_id)}" aria-label="Diminuir quantidade">−</button>
          <span class="qty-val">${item.quantity}</span>
          <button class="ghost" type="button" data-plus-sale="${escapeHtml(item.product_id)}" aria-label="Aumentar quantidade">+</button>
        </span>
        <button class="danger-btn small-btn" type="button"
          data-remove-sale="${escapeHtml(item.product_id)}">Remover</button>
      </div>
    </article>
  `).join("");

  const total = saleState.cart.reduce(
    (sum, item) => sum + (item.quantity * item.price), 0
  );

  totalEl.textContent = formatMoney(total);
  renderSaleProductGrid();
  renderCartBar();

  saleState.cart.forEach(item => {
    const minus = document.querySelector(`[data-minus-sale="${item.product_id}"]`);
    const plus = document.querySelector(`[data-plus-sale="${item.product_id}"]`);
    const remove = document.querySelector(`[data-remove-sale="${item.product_id}"]`);

    if(minus) minus.onclick = () => changeSaleQty(item.product_id, -1);
    if(plus) plus.onclick = () => changeSaleQty(item.product_id, 1);
    if(remove) remove.onclick = () => removeSaleItem(item.product_id);
  });
}

function getSaleTotal() {
  return saleState.cart.reduce((sum,item) => sum + (item.quantity * item.price), 0);
}

function toggleSplitPaymentUI() {
  const split=!!document.getElementById("splitPaymentToggle")?.checked;
  document.getElementById("singlePaymentArea")?.classList.toggle("hidden", split);
  document.getElementById("splitPaymentArea")?.classList.toggle("hidden", !split);
  if(split && !saleState.splitPayments.length) addSplitPaymentRow();
  renderSplitPayments();
}

function addSplitPaymentRow() {
  saleState.splitPayments.push({method:"PIX",amount:""});
  renderSplitPayments();
}

function removeSplitPaymentRow(index) {
  saleState.splitPayments.splice(index,1);
  renderSplitPayments();
}

function renderSplitPayments() {
  const list=document.getElementById("splitPaymentsList");
  const summary=document.getElementById("splitPaymentSummary");
  if(!list || !summary) return;

  list.innerHTML=saleState.splitPayments.map((p,i)=>`
    <div class="card" style="margin:8px 0;padding:10px">
      <div class="grid">
        <label>Forma
          <select data-split-method="${i}" class="select">
            <option value="PIX" ${p.method==="PIX"?"selected":""}>⚡ PIX</option>
            <option value="DINHEIRO" ${p.method==="DINHEIRO"?"selected":""}>💵 Dinheiro</option>
            <option value="DEBITO" ${p.method==="DEBITO"?"selected":""}>💳 Débito</option>
            <option value="CREDITO" ${p.method==="CREDITO"?"selected":""}>💳 Crédito</option>
          </select>
        </label>
        <label>Valor
          <input data-split-amount="${i}" type="number" min="0" step="0.01" inputmode="decimal"
                 value="${escapeHtml(String(p.amount||""))}" placeholder="0,00">
        </label>
      </div>
      <button type="button" class="ghost small-btn" data-split-remove="${i}">Remover</button>
    </div>
  `).join("") || '<div class="muted">Adicione um pagamento.</div>';

  list.querySelectorAll("[data-split-method]").forEach(el=>{
    el.addEventListener("change",()=>{
      saleState.splitPayments[Number(el.dataset.splitMethod)].method=el.value;
      renderSplitPayments();
    });
  });
  list.querySelectorAll("[data-split-amount]").forEach(el=>{
    el.addEventListener("input",()=>{
      saleState.splitPayments[Number(el.dataset.splitAmount)].amount=el.value;
      renderSplitPaymentSummary();
    });
  });
  list.querySelectorAll("[data-split-remove]").forEach(el=>{
    el.addEventListener("click",()=>removeSplitPaymentRow(Number(el.dataset.splitRemove)));
  });
  renderSplitPaymentSummary();
}

function renderSplitPaymentSummary() {
  const summary=document.getElementById("splitPaymentSummary");
  if(!summary) return;
  const total=getSaleTotal();
  const received=saleState.splitPayments.reduce((a,p)=>a+Number(String(p.amount).replace(",",".")||0),0);
  const diff=Number((total-received).toFixed(2));
  let text;
  if(Math.abs(diff)<0.005) text=`<strong>Recebido: ${formatMoney(received)}</strong><br><span class="success-check" aria-hidden="true"></span> Pagamento completo`;
  else if(diff>0) text=`<strong>Recebido: ${formatMoney(received)}</strong><br>⚠️ Falta ${formatMoney(diff)}`;
  else text=`<strong>Recebido: ${formatMoney(received)}</strong><br>⚠️ Excedente de ${formatMoney(Math.abs(diff))}`;
  summary.innerHTML=`<div>Venda: <strong>${formatMoney(total)}</strong></div>${text}`;
}

function newClientMutationId(){
  if(window.crypto?.randomUUID) return window.crypto.randomUUID();
  const b=new Uint8Array(16);
  window.crypto.getRandomValues(b);
  b[6]=(b[6]&0x0f)|0x40;
  b[8]=(b[8]&0x3f)|0x80;
  const h=[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}

async function confirmSale(){
  const error = document.getElementById("saleSubmitError");
  error.textContent = "";
  const statusEl = document.getElementById("saleSubmitStatus");
  if(statusEl) statusEl.textContent = "";

  // Clique duplo simultâneo na MESMA tentativa: o 2º clique nem chega
  // à RPC (a chave também protege retry sequencial; ver abaixo).
  if(saleState.saleSubmitting) return;

  if(saleState.submissionBlocked){
    error.textContent = "O resultado da tentativa anterior é incerto. Não reenvie nesta sessão; confira Minhas vendas e peça ao ADM para verificar o evento antes de qualquer nova tentativa.";
    return;
  }

  if(!saleState.event){
    error.textContent = "Evento não encontrado.";
    return;
  }

  if(!saleState.cart.length){
    error.textContent = "Adicione pelo menos um produto ao pedido.";
    return;
  }

  if(!saleState.stockLoaded){
    error.textContent = "Estoque desconhecido ou indisponível. Atualize a tela e confirme o estoque antes de registrar a venda.";
    return;
  }

  const split=!!document.getElementById("splitPaymentToggle")?.checked;
  const total=getSaleTotal();
  let payments;

  if(split){
    payments=saleState.splitPayments
      .map(p=>({method:p.method,amount:Number(String(p.amount).replace(",","."))||0}))
      .filter(p=>p.amount>0);

    const paid=payments.reduce((a,p)=>a+p.amount,0);
    if(!payments.length){
      error.textContent="Adicione pelo menos um pagamento.";
      return;
    }
    if(Math.abs(Number((paid-total).toFixed(2)))>0.005){
      error.textContent=`A soma dos pagamentos (${formatMoney(paid)}) deve ser igual ao total da venda (${formatMoney(total)}).`;
      return;
    }
  } else {
    payments=[{method:document.getElementById("salePayment").value,amount:Number(total.toFixed(2))}];
  }

  const button = document.getElementById("confirmSale");
  const barButton = document.getElementById("saleCartBarConfirm");

  button.disabled = true;
  button.classList.add("btn-loading");
  button.textContent = "Registrando venda...";
  if(barButton){ barButton.disabled=true; barButton.classList.add("btn-loading"); barButton.textContent="Enviando..."; }

  // Idempotência 08A (contrato Seção 5): uma chave por tentativa de
  // carrinho. Gerada só no 1º envio; clique duplo, retry e erro ambíguo
  // da mesma tentativa REUTILIZAM a chave (o servidor devolve a venda
  // já gravada, sem 2ª baixa). Limpa só após sucesso confirmado.
  if(!saleState.pendingMutationId) saleState.pendingMutationId = newClientMutationId();
  const mutationId = saleState.pendingMutationId;
  saleState.saleSubmitting = true;

  try{
    const items = saleState.cart.map(item => ({
      product_id: item.product_id,
      quantity: item.quantity
    }));

    // create_sale_split (migration 08A): p_client_mutation_id DEFAULT NULL
    // no servidor; com a chave, duplicidade devolve a MESMA venda (uuid),
    // tratada abaixo como sucesso normal.
    const rpcResult = await supabaseClient.rpc(
      "create_sale_split",
      {
        p_event_id: saleState.event.id,
        p_items: items,
        p_payments: payments,
        p_client_mutation_id: mutationId
      }
    );
    const rpcError = rpcResult.error;
    const data = rpcResult.data;

    if(rpcError){
      console.error("create_sale:", rpcError);
      const message=String(rpcError.message||"");
      const ambiguous=/network|fetch|timeout|timed out|aborted|abort|gateway|502|503|504|connection|offline/i.test(message);
      if(ambiguous){
        // Erro ambíguo: a venda PODE ter gravado. NÃO trava a sessão:
        // a chave fica guardada e o retry (mesmo carrinho) reenvia com a
        // MESMA chave — se já gravou, o servidor devolve a venda sem
        // duplicar baixa/audit. Sem retry, nada muda no banco.
        error.textContent="A confirmação não teve resposta confiável. Toque em Confirmar venda novamente para verificar com segurança — se já registrou, não duplica.";
      } else {
        error.textContent = rpcError.message || "Não foi possível registrar a venda.";
        // Sentry (R5): só 5xx/timeout inesperado vira evento — sem payload,
        // sem valor de venda, sem nome de garçom. 4xx de negócio segue só na tela.
        try{
          const st = Number(rpcError.status || rpcError.code || 0);
          if(st >= 500) window.__VE_SENTRY__ && window.__VE_SENTRY__.captureNamed && window.__VE_SENTRY__.captureNamed("create_sale_5xx", "sale", saleState.event && saleState.event.id);
        }catch(e){}
      }
      if(ambiguous){
        try{ window.__VE_SENTRY__ && window.__VE_SENTRY__.captureNamed && window.__VE_SENTRY__.captureNamed("create_sale_timeout", "sale", saleState.event && saleState.event.id); }catch(e){}
      }
      return;
    }

    const saleId = typeof data === "string" ? data : data?.id;

    // A venda já foi gravada. A atualização do estoque e a impressão
    // não podem atrasar a confirmação nem a reabilitação dos botões.
    // Sucesso (criação OU devolução de duplicidade, mesmo uuid): limpa
    // a chave — próximo carrinho é tentativa nova, chave nova.
    saleState.pendingMutationId = null;
    saleState.cart = [];
    saleState.splitPayments = [];
    saleState.stockLoaded = false;
    saleState.stockByProduct = {};
    renderSaleCart();
    renderSplitPayments();
    if(statusEl) statusEl.innerHTML = `<span class="success-check" aria-hidden="true"></span> Venda registrada com sucesso! Pedido registrado.`;
    error.textContent = "";
    refreshSaleStockAfterSale(saleState,document.getElementById("saleProductGrid"));
    if(saleId && window.currentProfileRole==="VENDEDOR"){
      printSaleOriginal(saleId).then(printed=>{
        if(printed===false || printed==="AUDIT_FAILED_AFTER_PRINT"){
          console.warn("printSaleOriginal background failed:",printed);
        }
      }).catch(err=>{
        console.warn("printSaleOriginal background:",err);
      });
    }

  } finally {
    saleState.saleSubmitting = false;
    button.disabled = saleState.submissionBlocked || !saleState.cart.length;
    button.classList.remove("btn-loading");
    button.textContent = "Confirmar venda";
    const barButton2 = document.getElementById("saleCartBarConfirm");
    if(barButton2){ barButton2.disabled=saleState.submissionBlocked || !saleState.cart.length; barButton2.classList.remove("btn-loading"); barButton2.textContent="Confirmar"; }
    syncSaleConfirmButtons();
  }
}

async function openMySales(){
  const content = document.querySelector(".content");
  const oldHtml = content.innerHTML;

  content.innerHTML = `
    <div class="module-head">
      <div>
        <button id="backMySales" class="ghost">← Voltar</button>
        <div class="eyebrow">VENDAS</div>
        <h1>Minhas vendas</h1>
        <p class="muted">Consulta somente leitura das vendas registradas pelo seu usuário. Nenhuma alteração ou cancelamento é permitido.</p>
      </div>
    </div>
    <div id="mySalesDailyControls"></div>
    <div id="mySalesDailyArea"></div>
    <div id="mySalesPeriodClose" class="card">
      <div class="eyebrow">PERÍODO ATUAL</div>
      <div id="mySalesPeriodStatus" class="muted" style="margin:8px 0 12px">Verificando sua liberação...</div>
      <button id="closeMySellerPeriodBtn" class="period-close-btn" type="button" disabled>Fechar meu período</button>
      <p id="closeMySellerPeriodStatus" class="success" role="status" aria-live="polite"></p>
      <p id="closeMySellerPeriodError" class="error"></p>
    </div>
    <div id="mySalesList" class="list">
      <div class="card muted">Carregando vendas...</div>
    </div>
  `;

  document.getElementById("backMySales").onclick = () => {
    content.innerHTML = oldHtml;
    rebindDashboardButtons();
  };

  document.getElementById("closeMySellerPeriodBtn")?.addEventListener("click", closeMySellerPeriod);
  await loadMySales();
}

let mySellerCurrentPeriodId = null;
async function loadMySellerPeriodStatus(user){
  const statusEl = document.getElementById("mySalesPeriodStatus");
  const buttonEl = document.getElementById("closeMySellerPeriodBtn");
  const successEl = document.getElementById("closeMySellerPeriodStatus");
  const errorEl = document.getElementById("closeMySellerPeriodError");
  if(!statusEl || !buttonEl) return;
  mySellerCurrentPeriodId = null;
  buttonEl.disabled = true;
  if(successEl) successEl.textContent = "";
  if(errorEl) errorEl.textContent = "";

  const fresh = await getFreshSellerCurrentPeriod(user);
  if(fresh.error){
    statusEl.textContent = fresh.errorMessage;
    return;
  }
  mySellerCurrentPeriodId = fresh.periodId;
  statusEl.textContent = fresh.statusText;
  buttonEl.disabled = false;
}

async function getFreshSellerCurrentPeriod(user){
  const checkedAt = new Date();
  const { data: sellerEvents, error: sellerError } = await supabaseClient
    .from("event_sellers")
    .select("event_id,events(id,name,status)")
    .eq("user_id", user.id)
    .eq("active", true);
  if(sellerError){
    return { error: true, errorMessage: "Não foi possível verificar sua liberação no período." };
  }
  const openLink = (sellerEvents || []).find(x => x.events?.status === "ABERTO");
  if(!openLink){
    return { error: true, errorMessage: "Período encerrado ou indisponível para fechamento." };
  }

  // v50: período do evento selecionado no painel quando ele está entre
  // os abertos vinculados; senão mantém o 1º aberto (compat).
  const selectedId = getSelectedEventId();
  const chosenLink = selectedId ? (sellerEvents || []).find(x => x.event_id === selectedId && x.events?.status === "ABERTO") : null;
  const eventId = (chosenLink || openLink).event_id;
  const [{ data: periods, error: periodError }, { data: access, error: accessError }] = await Promise.all([
    supabaseClient.from("event_operating_periods").select("id,period_start,period_end").eq("event_id", eventId),
    supabaseClient.from("event_seller_period_access").select("period_id,released_at,closed_at").eq("event_id", eventId).eq("seller_id", user.id)
  ]);
  if(periodError || accessError){
    return { error: true, errorMessage: "Não foi possível verificar sua liberação no período." };
  }
  const accessByPeriod = new Map((access || []).map(a => [a.period_id, a]));
  const currentPeriod = (periods || []).find(p => {
    const a = accessByPeriod.get(p.id);
    return a?.released_at && !a.closed_at && checkedAt >= new Date(p.period_start) && checkedAt < new Date(p.period_end);
  });
  if(!currentPeriod){
    return { error: true, errorMessage: "Seu período não está liberado no momento." };
  }
  return {
    error: false,
    periodId: currentPeriod.id,
    statusText: `Liberado para vender em ${openLink.events.name || "evento atual"}.`
  };
}

async function closeMySellerPeriod(){
  const buttonEl = document.getElementById("closeMySellerPeriodBtn");
  const statusEl = document.getElementById("mySalesPeriodStatus");
  const successEl = document.getElementById("closeMySellerPeriodStatus");
  const errorEl = document.getElementById("closeMySellerPeriodError");
  if(!buttonEl || !mySellerCurrentPeriodId) return;
  buttonEl.disabled = true;
  if(successEl) successEl.textContent = "";
  if(errorEl) errorEl.textContent = "";
  try{
    const { data: { user } } = await supabaseClient.auth.getUser();
    if(!user) throw new Error("Sessão expirada. Faça login novamente.");
    const fresh = await getFreshSellerCurrentPeriod(user);
    if(fresh.error || fresh.periodId !== mySellerCurrentPeriodId){
      mySellerCurrentPeriodId = null;
      if(statusEl) statusEl.textContent = fresh.errorMessage || "Seu período não está liberado no momento.";
      if(buttonEl) buttonEl.disabled = true;
      return;
    }
    if(!confirm("Fechar seu período atual? Você não poderá realizar novas vendas neste período.")){
      buttonEl.disabled = false;
      return;
    }
    const freshAfterConfirm = await getFreshSellerCurrentPeriod(user);
    if(freshAfterConfirm.error || freshAfterConfirm.periodId !== mySellerCurrentPeriodId){
      mySellerCurrentPeriodId = null;
      if(statusEl) statusEl.textContent = freshAfterConfirm.errorMessage || "Seu período não está liberado no momento.";
      if(buttonEl) buttonEl.disabled = true;
      return;
    }
    const { error } = await supabaseClient.rpc("close_seller_period", {
      p_period_id: freshAfterConfirm.periodId,
      p_seller_id: user.id
    });
    if(error) throw error;
    mySellerCurrentPeriodId = null;
    if(statusEl) statusEl.textContent = "Período fechado. Você não poderá vender neste período.";
    if(successEl) successEl.textContent = "Período fechado com sucesso.";
    if(buttonEl) buttonEl.disabled = true;
  }catch(err){
    if(errorEl) errorEl.textContent = err?.message || "Não foi possível fechar seu período.";
    if(buttonEl && document.contains(buttonEl)) buttonEl.disabled = !mySellerCurrentPeriodId;
  }
}

async function loadMySales(){
  const list = document.getElementById("mySalesList");

  const { data: { user } } = await supabaseClient.auth.getUser();
  if(!user){
    list.innerHTML = `<div class="card error">Sessão expirada.</div>`;
    return;
  }

  // Consulta diária separada, sem somar dias diferentes.
  const {data: sellerEvents} = await supabaseClient
    .from("event_sellers")
    .select("event_id,events(id,name,status)")
    .eq("user_id", user.id)
    .eq("active", true);

  if(sellerEvents?.length) {
    // v50: relatório diário do evento selecionado no painel; sem seleção
    // válida, mantém o 1º vínculo (compat).
    const selectedId = getSelectedEventId();
    const chosen = selectedId ? sellerEvents.find(x => x.event_id === selectedId) : null;
    const eventId = (chosen || sellerEvents[0]).event_id;
    setupDailyReport(eventId,"mySalesDailyControls",user.id,true);
  }
  await loadMySellerPeriodStatus(user);

  let salesQuery = supabaseClient
    .from("sales")
    .select(`
      id,order_number,event_id,total,status,created_at,cancelled_at,
      events(name),
      sale_items(
        quantity,
        unit_price,
        products(name)
      ),
      payments(method,amount)
    `)
    .eq("seller_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  // v50: lista filtrada pelo evento selecionado quando há vínculo nele.
  const selectedForSales = getSelectedEventId();
  if(selectedForSales && sellerEvents?.some(x => x.event_id === selectedForSales)){
    salesQuery = salesQuery.eq("event_id", selectedForSales);
  }
  const { data, error } = await salesQuery;

  if(error){
    list.innerHTML =
      `<div class="card error">Não foi possível carregar suas vendas: ${escapeHtml(error.message)}</div>`;
    return;
  }

  if(!data?.length){
    list.innerHTML = `<div class="card empty">Nenhuma venda registrada ainda.</div>`;
    return;
  }

  list.innerHTML = data.map(sale => {
    const items = (sale.sale_items || [])
      .map(i => `${i.quantity}× ${escapeHtml(i.products?.name || "Produto")}`)
      .join(" • ");

    const paymentParts = (sale.payments || []).filter(p => p && Number(p.amount) > 0);
    const paymentsText = paymentParts.length
      ? paymentParts.map(p => `${reportPaymentLabel(p.method)} ${formatMoney(Number(p.amount || 0))}`).join(" • ")
      : "Pagamento";
    const status = sale.status || "CONFIRMADA";

    return `
      <article class="card">
        <div style="display:flex;justify-content:space-between;gap:12px">
          <div>
            <div class="event-title">Pedido Nº ${escapeHtml(sale.order_number || sale.id)} • ${escapeHtml(sale.events?.name || "Evento")}</div>
            <div class="muted">${new Date(sale.created_at).toLocaleString("pt-BR")}</div>
          </div>
          <span class="status ${status === "CONFIRMADA" ? "aberto" : "cancelado"}">
            ${escapeHtml(status)}
          </span>
        </div>
        <div class="muted" style="margin-top:10px">${items || "Sem itens"}</div>
        <div style="display:flex;justify-content:space-between;margin-top:12px">
          <span>${escapeHtml(paymentsText)}</span>
          <strong>${formatMoney(sale.total)}</strong>
        </div>
        ${status==="CONFIRMADA" ? `<button class="ghost small-btn" style="margin-top:10px" disabled title="Não repetir sem verificar com o ADM">🖨️ Impressão: verificar com ADM</button>` : ""}
      </article>
    `;
  }).join("");
}




/* =========================================================
   RELATÓRIO FINAL DO EVENTO | ADM
   ========================================================= */

function reportPaymentLabel(method){
  return ({PIX:"PIX",DINHEIRO:"Dinheiro",DEBITO:"Débito",CREDITO:"Crédito"})[method] || method || "Outro";
}

function reportMovementLabel(type){
  return ({
    ENTRADA:"Entrada",
    VENDA:"Venda",
    PERDA:"Perda",
    QUEBRA:"Quebra",
    CONSUMO_INTERNO:"Consumo interno",
    AJUSTE:"Ajuste"
  })[type] || type || "Movimentação";
}

async function openReports(){
  const content=document.querySelector(".content");
  const oldHtml=content.innerHTML;

  content.innerHTML=`
    <div class="module-head">
      <div>
        <button id="backReports" class="ghost">← Voltar</button>
        <div class="eyebrow">ADMINISTRAÇÃO</div>
        <h1>Relatório do evento</h1>
        <p class="muted">Fechamento, vendas, pagamentos e conferência do estoque.</p>
      </div>
      <button id="printReportBtn" class="primary compact" disabled>🖨️ Imprimir</button>
    </div>

    <div class="card">
      <label>Selecionar evento
        <select id="reportEventSelect" class="select">
          <option value="">Carregando eventos...</option>
        </select>
      </label>
      <p id="reportStatus" class="muted" style="margin-bottom:0"></p>
    </div>

    <div id="reportDailyControls"></div>
    <div id="reportDailyArea"></div>
    <div id="eventOperationsControls"></div>
    <div id="reportArea">
      <div class="card muted">Selecione um evento para gerar o relatório.</div>
    </div>
    <div id="printAuditArea"></div>
  `;

  document.getElementById("backReports").onclick=()=>{
    content.innerHTML=oldHtml;
    rebindDashboardButtons();
  };
  document.getElementById("reportEventSelect").onchange=loadEventReport;
  document.getElementById("printReportBtn").onclick=()=>{ const r=document.getElementById("reportArea"); window.VersatillePrinter.printDocument("Relatório completo do evento",r?.innerHTML||""); };

  await loadReportEvents();
}

async function loadReportEvents(){
  const select=document.getElementById("reportEventSelect");
  const {data,error}=await supabaseClient
    .from("events")
    .select("id,name,event_date,status")
    .order("event_date",{ascending:false})
    .order("created_at",{ascending:false});

  if(error){
    select.innerHTML=`<option value="">Erro ao carregar eventos</option>`;
    document.getElementById("reportArea").innerHTML=`<div class="card error">Não foi possível carregar os eventos: ${escapeHtml(error.message)}</div>`;
    return;
  }
  if(!data?.length){
    select.innerHTML=`<option value="">Nenhum evento cadastrado</option>`;
    return;
  }

  select.innerHTML=`<option value="">Selecione um evento</option>`+
    data.map(e=>`<option value="${e.id}">${escapeHtml(e.name)} • ${formatDate(e.event_date)} • ${escapeHtml(e.status)}</option>`).join("");
}

async function loadEventReport(){
  const eventId=document.getElementById("reportEventSelect")?.value;
  const area=document.getElementById("reportArea");
  const printBtn=document.getElementById("printReportBtn");
  const statusEl=document.getElementById("reportStatus");
  printBtn.disabled=true;
  if(!eventId){
    area.innerHTML=`<div class="card muted">Selecione um evento para gerar o relatório.</div>`;
    statusEl.textContent="";
    return;
  }

  area.innerHTML=`<div class="card muted">Gerando relatório...</div>`;

  const eventPromise=supabaseClient.from("events")
    .select("id,name,event_date,location,status,created_at,closed_at")
    .eq("id",eventId).single();
  const salesPromise=supabaseClient.from("sales")
    .select("id,seller_id,total,status,created_at,cancelled_at,sale_items(quantity,unit_price,products(name)),payments(method,amount)")
    .eq("event_id",eventId)
    .order("created_at",{ascending:false})
    .limit(5000);
  const stockPromise=supabaseClient.from("event_stock")
    .select("product_id,initial_quantity,current_quantity,minimum_quantity,products(name,active)")
    .eq("event_id",eventId);
  const movementsPromise=supabaseClient.from("stock_movements")
    .select("product_id,user_id,movement_type,quantity,reason,created_at,products(name)")
    .eq("event_id",eventId)
    .order("created_at",{ascending:true})
    .limit(5000);
  const sellerNamesPromise=supabaseClient.rpc("get_event_seller_names",{p_event_id:eventId});

  const [eventR,salesR,stockR,movementsR,sellerNamesR]=await Promise.all([
    eventPromise,salesPromise,stockPromise,movementsPromise,sellerNamesPromise
  ]);
  const firstError=[eventR,salesR,stockR,movementsR,sellerNamesR].find(r=>r.error);
  if(firstError){
    area.innerHTML=`<div class="card error">Não foi possível gerar o relatório: ${escapeHtml(firstError.error.message)}</div>`;
    statusEl.textContent="";
    return;
  }

  const event=eventR.data;
  window.currentAdminEventId=eventId;
  loadEventOperationsControls(eventId,"eventOperationsControls");
  setupDailyReport(eventId,"reportDailyControls",null,false);
  const sales=salesR.data||[];
  const stock=stockR.data||[];
  const movements=movementsR.data||[];
  const sellerNames={};
  (sellerNamesR.data||[]).forEach(p=>sellerNames[p.user_id]=p.full_name||"Garçom");

  const confirmed=sales.filter(s=>s.status==="CONFIRMADA");
  const cancelled=sales.filter(s=>s.status==="CANCELADA");
  const revenue=confirmed.reduce((sum,s)=>sum+Number(s.total||0),0);
  const averageTicket=confirmed.length ? revenue/confirmed.length : 0;

  const sellerTotals={};
  const paymentTotals={};
  const productTotals={};
  confirmed.forEach(s=>{
    const seller=s.seller_id||"sem-vendedor";
    if(!sellerTotals[seller]) sellerTotals[seller]={sales:0,total:0};
    sellerTotals[seller].sales++;
    sellerTotals[seller].total+=Number(s.total||0);

    (s.payments||[]).forEach(p=>{
      const method=p.method||"OUTRO";
      paymentTotals[method]=(paymentTotals[method]||0)+Number(p.amount||0);
    });
    (s.sale_items||[]).forEach(item=>{
      const name=item.products?.name||"Produto";
      const qty=Number(item.quantity||0);
      const total=qty*Number(item.unit_price||0);
      if(!productTotals[name]) productTotals[name]={qty:0,total:0};
      productTotals[name].qty+=qty;
      productTotals[name].total+=total;
    });
  });

  const movementTotals={ENTRADA:0,VENDA:0,PERDA:0,QUEBRA:0,CONSUMO_INTERNO:0,AJUSTE:0};
  movements.forEach(m=>movementTotals[m.movement_type]=(movementTotals[m.movement_type]||0)+Number(m.quantity||0));

  const moneyRows=(obj, labelFn)=>{
    const rows=Object.entries(obj).sort((a,b)=>{
      const av=typeof a[1]==="object"?a[1].total:a[1];
      const bv=typeof b[1]==="object"?b[1].total:b[1];
      return bv-av;
    });
    return rows.length ? rows.map(([key,value])=>{
      const total=typeof value==="object"?value.total:value;
      const extra=typeof value==="object"?`<small class="muted">${value.sales} venda(s)</small>`:"";
      return `<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)"><span>${escapeHtml(labelFn(key))}<br>${extra}</span><strong>${formatMoney(total)}</strong></div>`;
    }).join("") : `<div class="muted">Nenhum dado disponível.</div>`;
  };

  const productRows=Object.entries(productTotals).sort((a,b)=>b[1].qty-a[1].qty).map(([name,v])=>
    `<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)"><span>${escapeHtml(name)}<br><small class="muted">${v.qty} unidade(s)</small></span><strong>${formatMoney(v.total)}</strong></div>`
  ).join("");

  const stockRows=stock.map(s=>{
    const initial=Number(s.initial_quantity||0);
    const current=Number(s.current_quantity||0);
    const minimum=Number(s.minimum_quantity||0);
    const productName=s.products?.name||"Produto";
    const productMovements=movements.filter(m=>m.product_id===s.product_id);
    const sold=productMovements.filter(m=>m.movement_type==="VENDA").reduce((a,m)=>a+Number(m.quantity||0),0);
    const loss=productMovements.filter(m=>["PERDA","QUEBRA","CONSUMO_INTERNO"].includes(m.movement_type)).reduce((a,m)=>a+Number(m.quantity||0),0);
    const entryMovements=productMovements.filter(m=>m.movement_type==="ENTRADA").slice().sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
    // O primeiro ENTRADA normalmente é o carregamento inicial que já está
    // contabilizado em event_stock.initial_quantity. Não podemos somá-lo duas vezes.
    let initializationEntryIndex=-1;
    if(initial>0 && entryMovements.length && Number(entryMovements[0].quantity||0)===initial){
      initializationEntryIndex=0;
    }
    const additionalEntries=entryMovements.reduce((a,m,i)=>a+(i===initializationEntryIndex?0:Number(m.quantity||0)),0);
    const expected=initial+additionalEntries-sold-loss;
    const adjustment=current-expected;
    return `<div style="padding:12px 0;border-bottom:1px solid var(--line)">
      <div style="display:flex;justify-content:space-between;gap:12px"><strong>${escapeHtml(productName)}${current<=minimum?" ⚠️":""}</strong><strong>${current} un.</strong></div>
      <div class="muted">Inicial: ${initial} • Entradas adicionais: +${additionalEntries} • Vendidas: -${sold} • Perdas/quebras/consumo: -${loss}</div>
      <div class="muted">Saldo calculado: ${expected} • Diferença para o estoque atual: ${adjustment>=0?"+":""}${adjustment}</div>
    </div>`;
  }).join("");

  const movementRows=movements.slice().reverse().slice(0,120).map(m=>
    `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line)"><span><strong>${escapeHtml(reportMovementLabel(m.movement_type))}</strong><br><small class="muted">${escapeHtml(m.products?.name||"Produto")} • ${new Date(m.created_at).toLocaleString("pt-BR")}${m.reason?" • "+escapeHtml(m.reason):""}</small></span><strong>${Number(m.quantity||0)}</strong></div>`
  ).join("");

  const sellerRows=Object.entries(sellerTotals).sort((a,b)=>b[1].total-a[1].total).map(([id,v])=>
    `<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)"><span>${escapeHtml(sellerNames[id]||"Garçom") }<br><small class="muted">${v.sales} venda(s)</small></span><strong>${formatMoney(v.total)}</strong></div>`
  ).join("");

  const closedText=event.status==="FECHADO" && event.closed_at
    ? `Fechado em ${new Date(event.closed_at).toLocaleString("pt-BR")}`
    : event.status==="ABERTO" ? "Evento ainda aberto" : `Status: ${event.status}`;

  subscribeEventRealtime(eventId);
  statusEl.textContent=closedText;
  area.innerHTML=`
    <div class="card" id="printableReport">
      <div class="eyebrow">RELATÓRIO DO EVENTO</div>
      <h2>${escapeHtml(event.name)}</h2>
      <div class="muted">${formatDate(event.event_date)}${event.location?" • "+escapeHtml(event.location):""} • ${escapeHtml(event.status)}</div>
      <p class="muted">${escapeHtml(closedText)}</p>

      <div class="grid">
        <div class="card"><div class="eyebrow">FATURAMENTO</div><h2>${formatMoney(revenue)}</h2><div class="muted">vendas confirmadas</div></div>
        <div class="card"><div class="eyebrow">VENDAS</div><h2>${confirmed.length}</h2><div class="muted">confirmadas</div></div>
        <div class="card"><div class="eyebrow">TICKET MÉDIO</div><h2>${formatMoney(averageTicket)}</h2><div class="muted">por venda</div></div>
        <div class="card"><div class="eyebrow">CANCELADAS</div><h2>${cancelled.length}</h2><div class="muted">vendas</div></div>
      </div>

      <div class="card"><div class="eyebrow">VENDAS POR GARÇOM</div>${sellerRows||`<div class="muted">Nenhuma venda confirmada.</div>`}</div>
      <div class="card"><div class="eyebrow">FORMAS DE PAGAMENTO</div>${moneyRows(paymentTotals,reportPaymentLabel)}</div>
      <div class="card"><div class="eyebrow">PRODUTOS VENDIDOS</div>${productRows||`<div class="muted">Nenhum produto vendido.</div>`}</div>

      <div class="card">
        <div class="eyebrow">MOVIMENTAÇÃO DE ESTOQUE</div>
        <div class="grid">
          <div><strong>Entradas</strong><br>${movementTotals.ENTRADA}</div>
          <div><strong>Vendas</strong><br>${movementTotals.VENDA}</div>
          <div><strong>Perdas</strong><br>${movementTotals.PERDA}</div>
          <div><strong>Quebras</strong><br>${movementTotals.QUEBRA}</div>
          <div><strong>Consumo interno</strong><br>${movementTotals.CONSUMO_INTERNO}</div>
          <div><strong>Ajustes</strong><br>${movementTotals.AJUSTE}</div>
        </div>
      </div>

      <div class="card"><div class="eyebrow">CONFERÊNCIA DO ESTOQUE</div>${stockRows||`<div class="muted">Nenhum estoque registrado.</div>`}</div>
      <div class="card"><div class="eyebrow">MOVIMENTAÇÕES RECENTES</div>${movementRows||`<div class="muted">Nenhuma movimentação.</div>`}</div>
    </div>
  `;
  printBtn.disabled=false;
  await renderPrintAudit(eventId);
}

/* =========================================================
   PAINEL DA ORGANIZAÇÃO | SOMENTE LEITURA
   ========================================================= */

let organizationState = {
  events: [],
  eventId: null
};

function orgPaymentLabel(method){
  return ({
    PIX: "PIX",
    DINHEIRO: "Dinheiro",
    DEBITO: "Débito",
    CREDITO: "Crédito"
  })[method] || method || "Outro";
}

function orgMovementSign(type){
  return type === "ENTRADA" ? "+" : "-";
}

async function openOrganizationDashboard(){
  const content = document.querySelector(".content");
  const oldHtml = content.innerHTML;

  content.innerHTML = `
    <div class="module-head">
      <div>
        <button id="backOrganization" class="ghost">← Voltar</button>
        <div class="eyebrow">ORGANIZAÇÃO</div>
        <h1>Painel do evento</h1>
        <p class="muted">Acompanhamento completo em modo somente leitura.</p>
      </div>
    </div>

    <div class="card">
      <label>Evento autorizado
        <select id="organizationEventSelect" class="select">
          <option value="">Carregando...</option>
        </select>
      </label>
      <button id="organizationRefresh" class="ghost" type="button">↻ Atualizar dados</button>
    </div>

    <div id="organizationDailyControls"></div>
    <div id="organizationDashboardList" class="list">
      <div class="card muted">Carregando...</div>
    </div>
  `;

  document.getElementById("backOrganization").onclick = () => {
    content.innerHTML = oldHtml;
    rebindDashboardButtons();
  };
  document.getElementById("organizationEventSelect").onchange = async (e) => {
    organizationState.eventId = e.target.value;
    await loadOrganizationEventData();
  };
  document.getElementById("organizationRefresh").onclick = loadOrganizationEventData;

  await loadOrganizationEvents();
}

async function loadOrganizationEvents(){
  const select = document.getElementById("organizationEventSelect");
  const list = document.getElementById("organizationDashboardList");
  if(!select || !list) return;

  let data, error;
  try{
    const userId = (await withTimeout(supabaseClient.auth.getUser(), 8000, "Identificar usuário")).data.user?.id;
    const result = await withTimeout(
      supabaseClient
        .from("event_access")
        .select("event_id,active,events(id,name,event_date,location,status)")
        .eq("user_id", userId)
        .eq("active", true),
      10000, "Carregar eventos"
    );
    data = result.data; error = result.error;
  }catch(err){
    data = null; error = err;
  }

  if(error){
    select.innerHTML = `<option value="">Erro</option>`;
    list.innerHTML = `<div class="card error">Não foi possível carregar os eventos: ${escapeHtml(error.message || "tempo esgotado")}. Toque em "Atualizar dados" para tentar de novo.</div>`;
    return;
  }

  const rows = (data || []).filter(row => row.events);
  organizationState.events = rows.map(row => row.events);

  if(!rows.length){
    select.innerHTML = `<option value="">Nenhum evento autorizado</option>`;
    list.innerHTML = `<div class="card empty">Nenhum evento está vinculado a este acesso.</div>`;
    return;
  }

  select.innerHTML = rows.map(row => {
    const e = row.events;
    return `<option value="${e.id}">${escapeHtml(e.name)} • ${formatDate(e.event_date)}</option>`;
  }).join("");

  organizationState.eventId = rows[0].events.id;
  select.value = organizationState.eventId;
  await loadOrganizationEventData();
}

async function loadOrganizationEventData(){
  const eventId = organizationState.eventId || document.getElementById("organizationEventSelect")?.value;
  const list = document.getElementById("organizationDashboardList");
  if(!list || !eventId) return;

  list.innerHTML = `<div class="card muted">Atualizando dados do evento...</div>`;

  const eventPromise = supabaseClient
    .from("events")
    .select("id,name,event_date,location,status")
    .eq("id", eventId)
    .single();

  const salesPromise = supabaseClient
    .from("sales")
    .select(`
      id,seller_id,total,status,created_at,cancelled_at,
      sale_items(quantity,unit_price,products(name)),
      payments(method,amount)
    `)
    .eq("event_id", eventId)
    .order("created_at", {ascending:false})
    .limit(1000);

  const stockPromise = supabaseClient
    .from("event_stock")
    .select("product_id,initial_quantity,current_quantity,minimum_quantity,products(name,active)")
    .eq("event_id", eventId);

  const movementsPromise = supabaseClient
    .from("stock_movements")
    .select("product_id,user_id,movement_type,quantity,reason,created_at,products(name)")
    .eq("event_id", eventId)
    .order("created_at", {ascending:false})
    .limit(300);

  const sellersPromise = supabaseClient
    .from("event_sellers")
    .select("user_id,active")
    .eq("event_id", eventId);

  const sellerNamesPromise = supabaseClient.rpc("get_event_seller_names", {
    p_event_id: eventId
  });

  let results;
  try{
    results = await withTimeout(
      Promise.all([eventPromise,salesPromise,stockPromise,movementsPromise,sellersPromise,sellerNamesPromise]),
      12000, "Carregar dados do painel"
    );
  }catch(err){
    if(document.getElementById("organizationDashboardList") === list){
      list.innerHTML = `<div class="card error">Não foi possível carregar o painel: ${escapeHtml(err.message || "tempo esgotado")}. Toque em "Atualizar dados" para tentar de novo.</div>`;
    }
    return;
  }
  const [eventR, salesR, stockR, movementsR, sellersR, sellerNamesR] = results;

  const firstError = [eventR,salesR,stockR,movementsR,sellersR,sellerNamesR].find(r => r.error);
  if(firstError){
    list.innerHTML =
      `<div class="card error">Não foi possível carregar o painel: ${escapeHtml(firstError.error.message)}. Toque em "Atualizar dados" para tentar de novo.</div>`;
    return;
  }

  const event = eventR.data;
  const sales = salesR.data || [];
  const stock = stockR.data || [];
  const movements = movementsR.data || [];
  const sellers = sellersR.data || [];
  const sellerProfiles = sellerNamesR.data || [];

  const sellerNames = {};
  sellerProfiles.forEach(p => {
    sellerNames[p.user_id] = p.full_name || `Garçom ${String(p.user_id || "").slice(0,8)}`;
  });
  sellers.forEach(s => {
    if (!sellerNames[s.user_id]) {
      sellerNames[s.user_id] = `Garçom ${String(s.user_id || "").slice(0,8)}`;
    }
  });

  const confirmed = sales.filter(s => s.status !== "CANCELADA");
  const cancelled = sales.filter(s => s.status === "CANCELADA");
  const revenue = confirmed.reduce((sum,s) => sum + Number(s.total || 0), 0);

  const sellerTotals = {};
  const paymentTotals = {};
  const productTotals = {};

  confirmed.forEach(s => {
    const seller = s.seller_id || "sem-vendedor";
    sellerTotals[seller] = (sellerTotals[seller] || 0) + Number(s.total || 0);

    (s.payments || []).forEach(p => {
      const method = p.method || "OUTRO";
      paymentTotals[method] = (paymentTotals[method] || 0) + Number(p.amount || 0);
    });

    (s.sale_items || []).forEach(item => {
      const productName = item.products?.name || "Produto";
      const qty = Number(item.quantity || 0);
      const total = qty * Number(item.unit_price || 0);
      if(!productTotals[productName]) productTotals[productName] = {qty:0,total:0};
      productTotals[productName].qty += qty;
      productTotals[productName].total += total;
    });
  });

  const lowStock = stock.filter(s =>
    Number(s.current_quantity || 0) <= Number(s.minimum_quantity || 0)
  );

  const rankRows = (obj, labelFn) => {
    const entries = Object.entries(obj).sort((a,b) => b[1] - a[1]);
    if(!entries.length) return `<div class="muted">Nenhum dado disponível.</div>`;
    return entries.map(([key,value]) => `
      <div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)">
        <span>${escapeHtml(labelFn(key))}</span>
        <strong>${formatMoney(value)}</strong>
      </div>
    `).join("");
  };

  const productRows = Object.entries(productTotals)
    .sort((a,b) => b[1].qty - a[1].qty)
    .map(([name,value]) => `
      <div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)">
        <span>${escapeHtml(name)}<br><small class="muted">${value.qty} unidade(s)</small></span>
        <strong>${formatMoney(value.total)}</strong>
      </div>
    `).join("");

  const stockRows = stock.map(s => {
    const current = Number(s.current_quantity || 0);
    const minimum = Number(s.minimum_quantity || 0);
    return `
      <div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)">
        <span>${escapeHtml(s.products?.name || "Produto")}${current <= minimum ? " ⚠️" : ""}
          <br><small class="muted">Inicial: ${Number(s.initial_quantity || 0)} • Mínimo: ${minimum}</small>
        </span>
        <strong>${current}</strong>
      </div>
    `;
  }).join("");

  const movementRows = movements.slice(0,80).map(m => `
    <div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div style="display:flex;justify-content:space-between;gap:12px">
        <strong>${escapeHtml(m.movement_type || "")}</strong>
        <strong>${orgMovementSign(m.movement_type)}${Number(m.quantity || 0)}</strong>
      </div>
      <div class="muted">${escapeHtml(m.products?.name || "Produto")} • ${new Date(m.created_at).toLocaleString("pt-BR")}${m.reason ? " • " + escapeHtml(m.reason) : ""}</div>
    </div>
  `).join("");

  list.innerHTML = `
    <div class="card">
      <div class="eyebrow">EVENTO</div>
      <h2>${escapeHtml(event?.name || "Evento")}</h2>
      <div class="muted">${formatDate(event?.event_date)}${event?.location ? " • " + escapeHtml(event.location) : ""} • ${escapeHtml(event?.status || "")}</div>
    </div>

    <div class="grid">
      <div class="card"><div class="eyebrow">VENDAS</div><h2>${confirmed.length}</h2><div class="muted">confirmadas</div></div>
      <div class="card"><div class="eyebrow">FATURAMENTO</div><h2>${formatMoney(revenue)}</h2><div class="muted">vendas confirmadas</div></div>
      <div class="card"><div class="eyebrow">ESTOQUE</div><h2>${stock.length}</h2><div class="muted">produtos no evento</div></div>
      <div class="card"><div class="eyebrow">CANCELADAS</div><h2>${cancelled.length}</h2><div class="muted">vendas</div></div>
    </div>

    <div class="card">
      <div class="eyebrow">VENDAS POR GARÇOM</div>
      ${rankRows(sellerTotals, id => sellerNames[id] || `Garçom ${String(id).slice(0,8)}`)}
    </div>

    <div class="card">
      <div class="eyebrow">FORMAS DE PAGAMENTO</div>
      ${rankRows(paymentTotals, id => orgPaymentLabel(id))}
    </div>

    <div class="card">
      <div class="eyebrow">PRODUTOS VENDIDOS</div>
      ${productRows || `<div class="muted">Nenhum produto vendido.</div>`}
    </div>

    <div class="card">
      <div class="eyebrow">ESTOQUE ATUAL</div>
      ${stockRows || `<div class="muted">Nenhum estoque cadastrado.</div>`}
      ${lowStock.length ? `<p class="error" style="margin-bottom:0">⚠️ ${lowStock.length} produto(s) estão no mínimo ou abaixo.</p>` : ""}
    </div>

    <div class="card">
      <div class="eyebrow">MOVIMENTAÇÕES RECENTES</div>
      ${movementRows || `<div class="muted">Nenhuma movimentação registrada.</div>`}
    </div>

    <div class="card status-box">
      <span class="dot" style="background:#55d98a"></span>
      <span>Acesso de Organização: somente leitura. Este painel não possui ações de alteração, exclusão ou criação.</span>
    </div>
  `;
  subscribeEventRealtime(eventId);
  await setupDailyReport(eventId,"organizationDailyControls",null,false);
}


// ===== RELATÓRIO DIÁRIO INTEGRADO =====
function dailyDateKeyFromLocalDate(d) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;
}
function dailyBRDate(key) {
  const [y,m,d] = String(key||"").split("-");
  return y && m && d ? `${d}/${m}/${y}` : key || "";
}
function dailyLocalRange(key) {
  const [y,m,d] = key.split("-").map(Number);
  return {
    start: new Date(y,m-1,d,0,0,0,0).toISOString(),
    end: new Date(y,m-1,d+1,0,0,0,0).toISOString()
  };
}
function dailyMethodLabel(v) {
  return ({PIX:"PIX",DINHEIRO:"Dinheiro",DEBITO:"Débito",CREDITO:"Crédito"})[v] || v || "Outro";
}
async function dailyLoad(eventId, dayKey, sellerId=null) {
  const r = dailyLocalRange(dayKey);
  let q = supabaseClient.from("sales")
    .select("id,seller_id,total,status,created_at,sale_items(quantity,unit_price,products(name)),payments(method,amount)")
    .eq("event_id",eventId).gte("created_at",r.start).lt("created_at",r.end)
    .order("created_at",{ascending:false}).limit(5000);
  if(sellerId) q=q.eq("seller_id",sellerId);
  const [salesR,movR] = await Promise.all([
    q,
    supabaseClient.from("stock_movements")
      .select("movement_type,quantity,created_at,products(name)")
      .eq("event_id",eventId).gte("created_at",r.start).lt("created_at",r.end)
      .order("created_at",{ascending:false}).limit(5000)
  ]);
  if(salesR.error) throw salesR.error;
  if(movR.error) throw movR.error;
  return {sales:salesR.data||[], movements:movR.data||[]};
}
function dailyRender(data, names, sellerMode) {
  const sales=data.sales, movements=data.movements;
  const confirmed=sales.filter(s=>s.status==="CONFIRMADA");
  const cancelled=sales.filter(s=>s.status==="CANCELADA");
  const revenue=confirmed.reduce((a,s)=>a+Number(s.total||0),0);
  const payments={}, products={}, sellers={};
  confirmed.forEach(s=>{
    const name=names[s.seller_id]||"Garçom";
    sellers[name]=(sellers[name]||0)+Number(s.total||0);
    (s.payments||[]).forEach(p=>payments[p.method]=(payments[p.method]||0)+Number(p.amount||0));
    (s.sale_items||[]).forEach(i=>{
      const n=i.products?.name||"Produto";
      products[n]=(products[n]||0)+Number(i.quantity||0);
    });
  });
  const movTotals={};
  movements.forEach(m=>movTotals[m.movement_type]=(movTotals[m.movement_type]||0)+Number(m.quantity||0));
  const esc = s => escapeHtml(String(s));
  const list = sales.length ? sales.map(s=>`
    <div class="card" style="margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;gap:10px">
        <strong>${esc(new Date(s.created_at).toLocaleString("pt-BR"))}</strong>
        <strong>${formatMoney(Number(s.total)||0)}</strong>
      </div>
      <div class="muted">${esc(names[s.seller_id]||"Garçom")} • ${esc(s.status||"CONFIRMADA")}</div>
    </div>`).join("") : '<div class="muted">Nenhuma venda neste dia.</div>';

  const rows=(obj, money=false)=>Object.entries(obj).map(([k,v])=>
    `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line)">
      <span>${esc(k)}</span><strong>${money?formatMoney(v):v}</strong>
    </div>`).join("") || '<div class="muted">Nenhum dado.</div>';

  return `
    <div class="card">
      <div class="eyebrow">FECHAMENTO DIÁRIO</div>
      <h2>${formatMoney(revenue)}</h2>
      <div class="muted">Faturamento do dia</div>
      <div class="grid" style="margin-top:12px">
        <div><strong>${confirmed.length}</strong><br><small>Confirmadas</small></div>
        <div><strong>${cancelled.length}</strong><br><small>Canceladas</small></div>
        <div><strong>${confirmed.length?formatMoney(revenue/confirmed.length):formatMoney(0)}</strong><br><small>Ticket médio</small></div>
      </div>
    </div>
    ${sellerMode ? "" : `<div class="card"><div class="eyebrow">VENDAS POR GARÇOM</div>${rows(sellers,true)}</div>
    <div class="card"><div class="eyebrow">PAGAMENTOS DO DIA</div>${rows(Object.fromEntries(Object.entries(payments).map(([k,v])=>[dailyMethodLabel(k),v])),true)}</div>
    <div class="card"><div class="eyebrow">PRODUTOS DO DIA</div>${rows(products,false)}</div>
    <div class="card"><div class="eyebrow">MOVIMENTAÇÕES DO DIA</div>${rows(Object.fromEntries(Object.entries(movTotals).map(([k,v])=>[reportMovementLabel(k),v])),false)}</div>`}
    <div class="card"><div class="eyebrow">VENDAS DO DIA • DATA E HORA</div>${list}</div>`;
}
async function dailyAvailableDays(eventId, sellerId=null) {
  let q=supabaseClient.from("sales").select("created_at").eq("event_id",eventId).order("created_at",{ascending:true}).limit(5000);
  if(sellerId) q=q.eq("seller_id",sellerId);
  const {data,error}=await q;
  if(error) throw error;
  return [...new Set((data||[]).map(x=>dailyDateKeyFromLocalDate(x.created_at)))].sort();
}
async function setupDailyReport(eventId, targetId, sellerId=null, sellerMode=false) {
  const target=document.getElementById(targetId);
  if(!target) return;
  try {
    const days=await dailyAvailableDays(eventId,sellerId);
    const today=dailyDateKeyFromLocalDate(new Date());
    if(!days.includes(today)) days.push(today);
    days.sort();
    target.innerHTML=`
      <div class="card">
        <div class="eyebrow">CONSULTA POR DIA</div>
        ${(!sellerMode && ["ADM","ORGANIZACAO"].includes(window.currentProfileRole)) ? `<button id="${targetId}PrintBtn" class="ghost small-btn" style="margin-bottom:10px">🖨️ Imprimir resumo do dia</button>` : ""}
        <label>Data
          <select id="${targetId}Date" class="select">
            ${days.map(d=>`<option value="${d}" ${d===today?"selected":""}>${dailyBRDate(d)}</option>`).join("")}
          </select>
        </label>
      </div>
      <div id="${targetId}Content"></div>`;
    const sel=document.getElementById(targetId+"Date");
    const render=async()=>{
      const out=document.getElementById(targetId+"Content");
      out.innerHTML='<div class="card muted">Carregando dia...</div>';
      try{
        const [data,nr]=await Promise.all([
          dailyLoad(eventId,sel.value,sellerId),
          sellerMode ? Promise.resolve({data:[]}) : supabaseClient.rpc("get_event_seller_names",{p_event_id:eventId})
        ]);
        const names={};
        (nr.data||[]).forEach(x=>names[x.user_id]=x.full_name||"Garçom");
        if(sellerMode && sellerId) names[sellerId]="Minhas vendas";
        out.innerHTML=dailyRender(data,names,sellerMode);
      }catch(err){out.innerHTML=`<div class="card error">${escapeHtml(err.message||String(err))}</div>`;}
    };
    sel.addEventListener("change",render);
    document.getElementById(targetId+"PrintBtn")?.addEventListener("click",()=>{ const c=document.getElementById(targetId+"Content"); window.VersatillePrinter.printDocument("Resumo diário",c?.innerHTML||""); });
    await render();
  } catch(err) {
    target.innerHTML=`<div class="card error">${escapeHtml(err.message||String(err))}</div>`;
  }
}


/* ===== PWA / INSTALAÇÃO ===== */
(function setupPWA() {
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById("installAppBtn");
  const helpCard = document.getElementById("installHelpCard");
  const helpText = document.getElementById("installHelpText");

  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
  }

  function showInstallHelp(message) {
    if (!helpCard) return;
    helpCard.classList.remove("hidden");
    if (helpText && message) helpText.textContent = message;
  }

  function showInstallButton() {
    if (installBtn && !isStandalone()) installBtn.classList.remove("hidden");
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        const registration = await navigator.serviceWorker.register(
          "./service-worker.js?v=46",
          { scope: "./" }
        );
        console.log("Versatille PWA: Service Worker registrado.", registration.scope);
        if (registration.waiting) registration.waiting.postMessage({ type: "SKIP_WAITING" });
      } catch (err) {
        console.error("Versatille PWA: falha ao registrar Service Worker:", err);
      }
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    showInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (installBtn) installBtn.classList.add("hidden");
    if (helpCard) helpCard.classList.add("hidden");
  });

  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        try {
          await deferredInstallPrompt.userChoice;
        } catch (_) {}
        deferredInstallPrompt = null;
        installBtn.classList.add("hidden");
        return;
      }

      // Browser doesn't expose a prompt. Give the correct manual path instead
      // of making the button appear broken.
      const isiOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      if (isiOS) {
        showInstallHelp("No iPhone/iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.");
      } else {
        showInstallHelp("No Android/Chrome: abra o menu ⋮ do navegador e toque em “Instalar aplicativo” ou “Adicionar à tela inicial”.");
      }
    });
  }

  if (isStandalone()) {
    if (installBtn) installBtn.classList.add("hidden");
    if (helpCard) helpCard.classList.add("hidden");
  }
})();

/* ===== KPIs DO ADM (resumo primeiro; dados reais do banco) ===== */
async function loadAdmKpis(){
  const host=document.getElementById("admKpis");
  if(!host || window.currentProfileRole!=="ADM") return;
  const todayKey=dailyDateKeyFromLocalDate(new Date());
  const r=dailyLocalRange(todayKey);
  const [salesR,stockR]=await Promise.all([
    supabaseClient.from("sales").select("id,total,status,created_at").gte("created_at",r.start).lt("created_at",r.end).limit(5000),
    supabaseClient.from("event_stock").select("product_id,current_quantity,minimum_quantity").limit(5000)
  ]);
  if(salesR.error || stockR.error){ host.innerHTML=`<div class="card error">Não foi possível carregar os indicadores de hoje. Verifique a conexão/permissões.</div>`; return; }
  const truncated=(salesR.data||[]).length>=5000 || (stockR.data||[]).length>=5000;
  const confirmed=(salesR.data||[]).filter(x=>x.status==="CONFIRMADA");
  const revenue=confirmed.reduce((a,x)=>a+Number(x.total||0),0);
  const low=(stockR.data||[]).filter(x=>Number(x.current_quantity||0)<=Number(x.minimum_quantity||0)).length;
  host.innerHTML=`<div class="kpi-row">
    <div class="kpi-card"><div class="eyebrow">FATURAMENTO HOJE</div><div class="kpi-value">${formatMoney(revenue)}</div><div class="kpi-sub">vendas confirmadas de hoje${truncated?" (parcial: limite atingido)":""}</div></div>
    <div class="kpi-card"><div class="eyebrow">VENDAS HOJE</div><div class="kpi-value">${confirmed.length}</div><div class="kpi-sub">confirmadas${truncated?" (parcial)":""}</div></div>
    <div class="kpi-card ${low?'alert':''}"><div class="eyebrow">ESTOQUE BAIXO</div><div class="kpi-value">${low}</div><div class="kpi-sub">produto(s) no mínimo ou abaixo${truncated?" (parcial)":""}</div></div>
  </div>`;
}

/* ===== Navegacao inferior (ligada as telas existentes) ===== */
function renderBottomNav(activeSection){
  const nav=document.getElementById("bottomNav");
  if(!nav) return;
  const role=window.currentProfileRole;
  let items=[];
  if(role==="ADM") items=[["events","🎪","Eventos"],["products","🍹","Produtos"],["stock","📦","Estoque"],["users","👥","Acessos"],["reports","📊","Relatórios"]];
  else if(role==="VENDEDOR") items=[["sale","🛒","Nova venda"],["mySales","🧾","Minhas vendas"]];
  else if(role==="ORGANIZACAO") items=[["organizationDashboard","👁️","Painel"]];
  nav.innerHTML=items.map(([sec,icon,label])=>`<button type="button" data-bottom-nav="${escapeHtml(sec)}" class="${activeSection===sec?'active':''}"><span class="bn-icon">${icon}</span><span>${escapeHtml(label)}</span></button>`).join("");
  nav.classList.toggle("visible",items.length>0);
  document.body.classList.toggle("has-bottom-nav",items.length>0);
  nav.querySelectorAll("[data-bottom-nav]").forEach(b=>b.onclick=()=>handleDashboardSection(b.dataset.bottomNav));
}

/* ===== Realtime por evento (postgres_changes) =====
   A verdade é o Postgres/RPC; o realtime é só notificação para refazer
   o fetch. Sem policy de SELECT (RLS), os eventos simplesmente não chegam.
   Pré-requisito no banco: tabelas na publication supabase_realtime
   (ver SQL_PROPOSTO_REVISAO/02_REALTIME_E_IDEMPOTENCIA_PROPOSTO.sql). */
let versatilleRealtimeChannel=null;
function subscribeEventRealtime(eventId){
  unsubscribeEventRealtime();
  if(!eventId || !supabaseClient?.channel) return;
  try{
    // Garante o token da sessão neste socket (login/refresh já chamam setAuth;
    // aqui cobre subscribe feito antes do auth state ou após troca de perfil).
    supabaseClient.auth?.getSession?.().then(({data})=>{
      const token=data?.session?.access_token;
      if(token) return supabaseClient.realtime?.setAuth?.(token);
    }).catch(err=>console.warn("Realtime setAuth (subscribe):",err));
    versatilleRealtimeChannel=supabaseClient
      .channel(`versatille-event-${eventId}`)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"sales",filter:`event_id=eq.${eventId}`},()=>{ refreshCurrentModule(); })
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"sales",filter:`event_id=eq.${eventId}`},()=>{ refreshCurrentModule(); })
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"event_stock",filter:`event_id=eq.${eventId}`},()=>{ refreshCurrentModule(); })
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"event_stock",filter:`event_id=eq.${eventId}`},()=>{ refreshCurrentModule(); })
      .subscribe();
  }catch(err){ console.warn("Realtime indisponivel nesta sessao:",err); versatilleRealtimeChannel=null; }
}
function unsubscribeEventRealtime(){
  if(versatilleRealtimeChannel && supabaseClient?.removeChannel){
    try{ supabaseClient.removeChannel(versatilleRealtimeChannel); }catch{}
  }
  versatilleRealtimeChannel=null;
}
async function refreshCurrentModule(){
  // Refaz a leitura da tela atual sem perder o rascunho da venda do garçom:
  // na Nova venda, só o estoque é renovado (grade), carrinho fica intacto.
  const section=window.__versatilleCurrentSection;
  if(!section) return;
  if(section==="sale"){ await refreshSaleStockFromRealtime(); return; }
  if(section==="reports" && document.getElementById("reportEventSelect")?.value) await loadEventReport();
  else if(section==="stock") await loadStockForSelectedEvent();
  else if(section==="mySales") await loadMySales();
  else if(section==="organizationDashboard") await loadOrganizationEventData();
  if(window.currentProfileRole==="ADM") loadAdmKpis();
}

let saleStockRefreshInFlight=null;
async function refreshSaleStockFromRealtime(){
  // Estoque da grade na sessão do garçom: atualiza números sem tocar no
  // carrinho/rascunho. Guarda por referência de estado e de nó da grade
  // (mesma proteção do refresh pós-venda) e coalesce disparos em rajada.
  const state=saleState;
  const grid=document.getElementById("saleProductGrid");
  if(!state?.event?.id || !grid || !supabaseClient) return;
  if(saleStockRefreshInFlight) return saleStockRefreshInFlight;
  saleStockRefreshInFlight=(async()=>{
    try{
      const result=await withTimeout(
        supabaseClient.from("event_stock").select("product_id,current_quantity,minimum_quantity").eq("event_id",state.event.id),
        8000,"Atualizar estoque"
      );
      if(saleState!==state || document.getElementById("saleProductGrid")!==grid) return;
      if(result.error) throw result.error;
      state.stockByProduct=Object.fromEntries((result.data||[]).map(x=>[x.product_id,{current:Number(x.current_quantity),minimum:Number(x.minimum_quantity)}]));
      state.stockLoaded=true;
      renderSaleProductGrid();
    }catch(err){
      if(saleState!==state || document.getElementById("saleProductGrid")!==grid) return;
      console.warn("refresh stock realtime:",err);
      const formError=document.getElementById("saleFormError");
      if(formError) formError.textContent="Estoque atualizado em outra sessão. Atualize a tela antes de registrar a venda.";
    }finally{
      saleStockRefreshInFlight=null;
    }
  })();
  return saleStockRefreshInFlight;
}

/* ===== ACERTO ADM (FRONT, local — BACK-ACERTO pendente de validação) =====
   Entrada só pelo card "Acerto" em #admArea (data-section="settlement");
   allowlist ADM em sectionAllowedForRole + dispatcher. Garçom/organização
   não veem o card e o allowlist barra qualquer chamada direta.
   Sem 6º item na navegação inferior (ADM segue com 5 itens).

   Contrato REAL do BACK-ACERTO (validado pela Sol; migration
   20261229205528 aplicada — 5 tabelas settlement ADM-only + RPCs):
   - settlement_team(event_id, user_id, machine_serial nullable, is_leader,
     active) UNIQUE(event_id,user_id), máx. 1 líder ativo/evento (índice
     parcial). ADM lê/grava direto (RLS is_admin); garçom/org sem acesso.
   - settlement_configs(event_id PK, waiter_percent=8, leader_percent=2,
     leader_tiers jsonb 2000/3000/5000=20/30/50). Default criado sob demanda
     no close se ausente. Front lê a config (fallback = default) e a prévia
     usa os mesmos percentuais/faixas — sem tela de config.
   - RPC create_settlement_entry(p_event_id,p_seller_id,p_entry_type,
     p_amount,p_reason,p_client_mutation_id): append-only, idempotente por
     (event,seller,client_mutation_id) — 1 id por envio do Anotar (espírito
     08A). AJUSTE exige reason e valor ≠ 0; demais > 0. Recusa pós-fechamento.
   - RPC create_settlement_payment(p_event_id,p_seller_id,
     p_beneficiary_type,p_amount,p_method,p_paid_at,p_notes,
     p_client_mutation_id): beneficiário ORGANIZACAO/LIDER, método PIX/
     DINHEIRO, valor > 0, idempotente, recusa pós-fechamento.
   - RPC close_settlement(p_event_id,p_seller_id) → settlement_closures:
     snapshot imutável por garçom/evento (config+inputs+payments snapshots);
     recusa evento FECHADO/CANCELADO e acerto já fechado. NÃO fecha o evento
     (isso segue sendo close_event na tela de Eventos).
   - RPC get_settlement_waiter_receipt(p_event_id,p_seller_id) só ADM:
     valores abertos do snapshot + machine_serial. Comprovante do garçom
     fechado sai daqui (nunca do cálculo local).
   - RPC get_settlement_organization_report(p_event_id): whitelist SEM
     coluna do líder (commission_label_10pct = 8% arredondado + 2%). Fonte
     do comprovante da organização quando o acerto está fechado.
   AJUSTE compensatório entra só como registro no snapshot (inputs_snapshot)
   — SEM efeito na fórmula do repasse (correção de valor = tipo certo ou
   novo pagamento, antes de fechar). Venda/cartão NÃO são digitados: vêm de
   sales/payments CONFIRMADAS (cartão = CRÉDITO+DÉBITO+PIX do sistema +
   VOUCHER manual; premissa PIX registrada no backend).
   Aritmética da prévia espelha o backend: comissão garçom % arredondada p/
   real inteiro; líder % com centavos; paga = maior faixa com
   min_net_sales <= venda líquida (não cumulativa); repasse/falta com
   sinal, sem clamp. Impressora de venda fora de escopo: comprovante usa
   html-to-image empacotado (vendor/) com fallback printDocument. */
const SETTLEMENT_PENDING_MSG = "Backend do Acerto indisponível no momento (RPCs de acerto não responderam). Nada foi gravado — tente de novo em instantes; se persistir, avise o suporte.";
const SETTLEMENT_CONFIG_DEFAULT = {waiter_percent:8, leader_percent:2, leader_tiers:[{min_net_sales:2000,amount:20},{min_net_sales:3000,amount:30},{min_net_sales:5000,amount:50}]};
const SETTLEMENT_KINDS = [
  ["ESTORNO","Estorno"],
  ["VOUCHER","Voucher"],
  ["ADIANTAMENTO","Adiantamento"],
  ["CONSUMO","Consumo"],
  ["AJUSTE","Ajuste (+/−)"]
];
const SETTLEMENT_STATE = {
  eventId:null, event:null, sellers:[], teamBySeller:{}, leaderId:null,
  entriesBySeller:{}, paymentsBySeller:{}, closuresBySeller:{}, config:null,
  backendOk:false, backendChecked:false,
  annotateSellerId:null, annotateBatchId:null, annotateSending:false,
  paySellerId:null, payBatchId:null, paySending:false,
  closeSellerId:null, closeSending:false,
  closed:false, loadedAt:null
};
function settlementIsBackendMissingError(error){
  if(!error) return false;
  const code=String(error.code||"");
  const msg=String(error.message||"");
  return code==="PGRST202" || code==="PGRST205" || code==="42P01" || code==="PGRST204" ||
    /Could not find the (table|function)/i.test(msg) ||
    (/settlement_(team|entries|payments|closures|configs)/i.test(msg) && /does not exist|Could not find/i.test(msg));
}
function settlementMoneyToCents(v){
  const n=Number(v);
  if(!Number.isFinite(n)) return 0;
  return Math.round(n*100);
}
function settlementNewUuid(){
  if(globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b=new Uint8Array(16);
  try{ (globalThis.crypto||window.crypto)?.getRandomValues?.(b); }catch(e){}
  b[6]=(b[6]&0x0f)|0x40; b[8]=(b[8]&0x3f)|0x80;
  const h=[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
function settlementCentsToMoney(cents){
  return formatMoney(Number(cents||0)/100);
}
function settlementParseExpression(raw){
  /* Parser de expressões manuais tipo "2450+3678": aceita +, -, vírgula/ponto
     como separador decimal pt-BR, espaços. Rejeita qualquer outra coisa.
     Retorna centavos inteiros (signed) ou null se inválida/vazia. */
  const s=String(raw??"").trim();
  if(!s) return null;
  if(!/^[0-9.,+\-\s]+$/.test(s)) return null;
  const compact=s.replace(/\s+/g,"");
  if(!/[0-9]/.test(compact)) return null;
  const terms=compact.match(/[+-]?[^+-]+/g);
  if(!terms || terms.join("")!==compact) return null;
  let totalCents=0;
  for(const term of terms){
    let t=term;
    let sign=1;
    if(t.startsWith("+")){ t=t.slice(1); }
    else if(t.startsWith("-")){ sign=-1; t=t.slice(1); }
    if(!t || !/^[0-9][0-9.,]*$/.test(t)) return null;
    let normalized;
    const lastComma=t.lastIndexOf(",");
    const lastDot=t.lastIndexOf(".");
    if(lastComma>-1 && lastDot>-1){
      const decSep=lastComma>lastDot?",":".";
      const thouSep=decSep===","?".":",";
      const clean=t.split(thouSep).join("");
      const parts=clean.split(decSep);
      if(parts.length!==2 || !/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return null;
      normalized=`${parts[0]}.${parts[1].padEnd(2,"0")}`;
    } else if(lastComma>-1){
      const parts=t.split(",");
      if(parts.length!==2 || !/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return null;
      normalized=`${parts[0]}.${parts[1].padEnd(2,"0")}`;
    } else if(lastDot>-1){
      const parts=t.split(".");
      if(parts.length===2 && /^\d{1,2}$/.test(parts[1])){
        normalized=`${parts[0]}.${parts[1].padEnd(2,"0")}`;
      } else if(parts.every(p=>/^\d+$/.test(p)) && parts.length>1){
        normalized=parts.join("");
      } else return null;
    } else {
      if(!/^\d+$/.test(t)) return null;
      normalized=t;
    }
    const value=Number(normalized);
    if(!Number.isFinite(value) || value<0) return null;
    totalCents+=sign*Math.round(value*100);
  }
  if(!Number.isFinite(totalCents)) return null;
  return totalCents;
}
function settlementRound2(cents){
  return Math.round(Number(cents||0))/100;
}
function settlementFeeForNet(netCents){
  const net=Number(netCents||0)/100;
  const tiers=SETTLEMENT_STATE.config?.leader_tiers||SETTLEMENT_CONFIG_DEFAULT.leader_tiers;
  let best=0;
  (Array.isArray(tiers)?tiers:[]).forEach(t=>{
    const min=Number(t?.min_net_sales);
    const amt=Number(t?.amount);
    if(Number.isFinite(min)&&Number.isFinite(amt)&&net>=min&&amt>best) best=amt;
  });
  return Math.round(best*100);
}
function settlementCompute(sellerId){
  const st=SETTLEMENT_STATE;
  const sys=st.systemBySeller?.[sellerId] || {grossCents:0,creditCents:0,debitCents:0,pixCents:0,cashCents:0,cardCents:0,salesCount:0};
  const manual={ESTORNO:0,VOUCHER:0,ADIANTAMENTO:0,CONSUMO:0,AJUSTE:0};
  (st.entriesBySeller?.[sellerId]||[]).forEach(e=>{
    const kind=String(e.entry_type||e.kind||"").toUpperCase();
    if(kind in manual) manual[kind]+=settlementMoneyToCents(e.amount);
  });
  const grossCents=Math.round(sys.grossCents||0);
  const estornoCents=Math.round(manual.ESTORNO||0);
  const netCents=grossCents-estornoCents;
  const voucherCents=Math.round(manual.VOUCHER||0);
  const cardCents=Math.round(sys.cardCents||0)+voucherCents;
  const cfg=SETTLEMENT_STATE.config||SETTLEMENT_CONFIG_DEFAULT;
  const waiterPctRaw=Number(cfg.waiter_percent);
  const leaderPctRaw=Number(cfg.leader_percent);
  const waiterPct=Number.isFinite(waiterPctRaw)?waiterPctRaw:8;
  const leaderPct=Number.isFinite(leaderPctRaw)?leaderPctRaw:2;
  const waiterCommissionCentsReal=Math.round((netCents/100)*(waiterPct/100))*100;
  const leaderCommissionCents=Math.round(netCents*(leaderPct/100));
  const feeCents=settlementFeeForNet(netCents);
  const advanceCents=Math.round(manual.ADIANTAMENTO||0);
  const consumptionCents=Math.round(manual.CONSUMO||0);
  const adjustmentCents=Math.round(manual.AJUSTE||0);
  const commissionTotalCents=waiterCommissionCentsReal+leaderCommissionCents;
  const orgTransferCents=netCents-cardCents-commissionTotalCents+advanceCents+consumptionCents;
  const leaderTransferCents=leaderCommissionCents+feeCents;
  const totalToDeliverCents=orgTransferCents+leaderTransferCents;
  let orgPaidCashCents=0, orgPaidPixCents=0, leaderPaidCents=0;
  (st.paymentsBySeller?.[sellerId]||[]).forEach(p=>{
    const amt=settlementMoneyToCents(p.amount);
    if(p.beneficiary_type==="ORGANIZACAO"){
      if(p.method==="PIX") orgPaidPixCents+=amt; else orgPaidCashCents+=amt;
    } else if(p.beneficiary_type==="LIDER"){
      leaderPaidCents+=amt;
    }
  });
  const orgPaidCents=orgPaidCashCents+orgPaidPixCents;
  const orgShortfallCents=orgTransferCents-orgPaidCents;
  const leaderShortfallCents=leaderTransferCents-leaderPaidCents;
  return {
    sellerId, grossCents, estornoCents, netCents,
    creditCents:Math.round(sys.creditCents||0), debitCents:Math.round(sys.debitCents||0),
    pixCents:Math.round(sys.pixCents||0), cashCents:Math.round(sys.cashCents||0),
    voucherCents, cardCents,
    waiterCommissionCents:waiterCommissionCentsReal,
    leaderCommissionCents, feeCents,
    advanceCents, consumptionCents, adjustmentCents, waiterPercent:waiterPct, leaderPercent:leaderPct,
    commissionTotalCents, orgTransferCents, leaderTransferCents, totalToDeliverCents,
    orgPaidCashCents, orgPaidPixCents, orgPaidCents, orgShortfallCents,
    leaderPaidCents, leaderShortfallCents,
    leaderStatus:leaderShortfallCents===0?"PAGO":"PENDENTE",
    salesCount:sys.salesCount||0,
    closed:!!st.closuresBySeller?.[sellerId],
    closure:st.closuresBySeller?.[sellerId]||null
  };
}
function settlementRow(label,valueCents,strong){
  return `<div class="settlement-line${strong?" settlement-line-strong":""}"><span>${escapeHtml(label)}</span><strong>${settlementCentsToMoney(valueCents)}</strong></div>`;
}
function settlementReceiptHtml(kind,calc,sellerName,machineSerial,eventName,eventDateStr){
  const machine=machineSerial?String(machineSerial):"não informada";
  const head=`<div class="settlement-receipt-head"><div class="eyebrow">VERSATILLE EVENTOS · ACERTO</div><div><strong>Evento:</strong> ${escapeHtml(eventName||"—")}</div><div><strong>Data:</strong> ${escapeHtml(eventDateStr||"—")}</div><div><strong>Garçom:</strong> ${escapeHtml(sellerName||"—")}</div><div><strong>Máquina nº:</strong> ${escapeHtml(machine)}</div></div>`;
  const annotations=`<div class="settlement-receipt-section"><div class="eyebrow">ANOTAÇÕES</div>${settlementRow("Venda total (bruta)",calc.grossCents)}${settlementRow("Estorno",calc.estornoCents)}${settlementRow("Crédito",calc.creditCents)}${settlementRow("Débito",calc.debitCents)}${settlementRow("PIX (sistema)",calc.pixCents)}${settlementRow("Voucher",calc.voucherCents)}</div>`;
  const signGarcom=`<div class="settlement-sign"><span>Assinatura do garçom</span><div class="settlement-sign-line"></div></div>`;
  const signLider=`<div class="settlement-sign"><span>Assinatura do líder</span><div class="settlement-sign-line"></div></div>`;
  if(kind==="garcom"){
    return `<div class="settlement-receipt">${head}${annotations}<div class="settlement-receipt-section"><div class="eyebrow">RESUMO</div>${settlementRow("Venda bruta",calc.grossCents)}${settlementRow("Estorno",calc.estornoCents)}${settlementRow("VENDA (líquida)",calc.netCents,true)}${settlementRow("Cartão/máquina",calc.cardCents)}${settlementRow(`Sua comissão (${calc.waiterPercent||8}%)`,calc.waiterCommissionCents)}${settlementRow(`Comissão do líder (${calc.leaderPercent||2}%)`,calc.leaderCommissionCents)}${settlementRow("Paga do líder",calc.feeCents)}${settlementRow("Adiantamento",calc.advanceCents)}${settlementRow("Consumo",calc.consumptionCents)}${calc.adjustmentCents?settlementRow("Ajuste (registro, sem efeito no repasse)",calc.adjustmentCents):""}${settlementRow("Parte da organização",calc.orgTransferCents)}${settlementRow("Parte do líder",calc.leaderTransferCents)}${settlementRow("TOTAL A ENTREGAR",calc.totalToDeliverCents,true)}</div><div class="settlement-receipt-section"><div class="eyebrow">PAGAMENTOS</div>${settlementRow("Organização · dinheiro",calc.orgPaidCashCents)}${settlementRow("Organização · PIX",calc.orgPaidPixCents)}${settlementRow("Organização · falta",calc.orgShortfallCents,true)}${settlementRow("Líder",calc.leaderPaidCents)}<div class="settlement-line"><span>Líder · situação</span><strong>${escapeHtml(calc.leaderStatus)}</strong></div></div>${signGarcom}</div>`;
  }
  if(kind==="organizacao"){
    /* Por construção: nenhum campo de líder entra neste objeto. */
    return `<div class="settlement-receipt">${head}${annotations}<div class="settlement-receipt-section"><div class="eyebrow">RESUMO</div>${settlementRow("Venda bruta",calc.grossCents)}${settlementRow("Estorno",calc.estornoCents)}${settlementRow("VENDA (líquida)",calc.netCents,true)}${settlementRow("Crédito",calc.creditCents)}${settlementRow("Débito",calc.debitCents)}${settlementRow("Cartão/máquina",calc.cardCents)}<div class="settlement-line"><span>Comissão do garçom (10%)</span><strong>${settlementCentsToMoney(calc.commissionTotalCents)}</strong></div>${settlementRow("Adiantamento",calc.advanceCents)}${settlementRow("Consumo",calc.consumptionCents)}${settlementRow("REPASSE ORGANIZAÇÃO",calc.orgTransferCents,true)}</div><div class="settlement-receipt-section"><div class="eyebrow">PAGAMENTO DO REPASSE</div>${settlementRow("Dinheiro",calc.orgPaidCashCents)}${settlementRow("PIX",calc.orgPaidPixCents)}${settlementRow("Falta",calc.orgShortfallCents,true)}</div>${signGarcom}</div>`;
  }
  if(kind==="lider"){
    return `<div class="settlement-receipt">${head}<div class="settlement-receipt-section"><div class="eyebrow">RESUMO DO LÍDER</div>${settlementRow("VENDA (líquida do garçom)",calc.netCents)}${settlementRow("2% Líder",calc.leaderCommissionCents)}${settlementRow("Paga",calc.feeCents)}${settlementRow("REPASSE DO LÍDER",calc.leaderTransferCents,true)}<div class="settlement-line"><span>Recebido</span><strong>${settlementCentsToMoney(calc.leaderPaidCents)}</strong></div><div class="settlement-line"><span>Situação</span><strong>${escapeHtml(calc.leaderStatus)}</strong></div></div>${signLider}</div>`;
  }
  return "";
}
function settlementGeneralReportHtml(){
  const st=SETTLEMENT_STATE;
  const rows=st.sellers.map(s=>{
    const c=settlementCompute(s.user_id);
    return `<div class="settlement-line"><span><strong>${escapeHtml(s.name)}</strong><br><small class="muted">Venda ${settlementCentsToMoney(c.netCents)} · Cartão ${settlementCentsToMoney(c.cardCents)} · Comissão (10%) ${settlementCentsToMoney(c.commissionTotalCents)} · Adiant. ${settlementCentsToMoney(c.advanceCents)} · Consumo ${settlementCentsToMoney(c.consumptionCents)}</small></span><span style="text-align:right"><strong>${settlementCentsToMoney(c.orgTransferCents)}</strong><br><small class="muted">Repassado ${settlementCentsToMoney(c.orgPaidCents)} · Falta ${settlementCentsToMoney(c.orgShortfallCents)}</small></span></div>`;
  }).join("")||`<div class="muted">Nenhum garçom vinculado.</div>`;
  const totals=st.sellers.reduce((acc,s)=>{
    const c=settlementCompute(s.user_id);
    acc.net+=c.netCents; acc.card+=c.cardCents; acc.commission+=c.commissionTotalCents;
    acc.advance+=c.advanceCents; acc.consumption+=c.consumptionCents;
    acc.org+=c.orgTransferCents; acc.paid+=c.orgPaidCents; acc.shortfall+=c.orgShortfallCents;
    return acc;
  },{net:0,card:0,commission:0,advance:0,consumption:0,org:0,paid:0,shortfall:0});
  return `<div class="settlement-receipt"><div class="settlement-receipt-head"><div class="eyebrow">VERSATILLE EVENTOS · RELATÓRIO GERAL</div><div><strong>Evento:</strong> ${escapeHtml(st.event?.name||"—")}</div><div><strong>Data:</strong> ${escapeHtml(st.event?formatDate(st.event.event_date):"—")}</div></div><div class="settlement-receipt-section"><div class="eyebrow">POR GARÇOM (SEM DADOS DO LÍDER)</div>${rows}</div><div class="settlement-receipt-section"><div class="eyebrow">TOTAL GERAL DO EVENTO</div>${settlementRow("Venda total",totals.net,true)}${settlementRow("Cartão/máquina",totals.card)}${settlementRow("Comissão do garçom (10%)",totals.commission)}${settlementRow("Adiantamento",totals.advance)}${settlementRow("Consumo",totals.consumption)}${settlementRow("Repasse à organização",totals.org,true)}${settlementRow("Repassado",totals.paid)}${settlementRow("Falta repassar",totals.shortfall,true)}</div></div>`;
}
async function settlementGeneratePng(node,title){
  const lib=window.htmlToImage;
  if(lib?.toPng){
    try{
      const dataUrl=await lib.toPng(node,{cacheBust:true,pixelRatio:2});
      const a=document.createElement("a");
      a.href=dataUrl;
      a.download=`${String(title||"comprovante-acerto").replace(/[^\w\-]+/g,"-")}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      return {ok:true,via:"png"};
    }catch(e){ /* cai para o fallback honesto abaixo */ }
  }
  try{
    const ok=window.VersatillePrinter?.printDocument?.(title,node?.outerHTML||"");
    if(ok) return {ok:true,via:"printDocument",note:"PNG não gerou neste aparelho; aberto para imprimir/salvar pelo navegador."};
  }catch(e){}
  return {ok:false,via:"none",note:"Não foi possível gerar o PNG nem abrir a impressão neste aparelho. Tire um print da tela ou tente em outro aparelho."};
}
function settlementShowPendingBackend(){
  const el=document.getElementById("settlementBackendBanner");
  if(el){ el.classList.remove("hidden"); el.textContent=SETTLEMENT_PENDING_MSG; }
  const note=document.getElementById("settlementStatus");
  if(note) note.textContent=SETTLEMENT_PENDING_MSG;
}
async function settlementLoadTeamAndEntries(eventId){
  const st=SETTLEMENT_STATE;
  st.backendChecked=false; st.backendOk=false;
  const [teamR,entriesR,paymentsR,closuresR,configR]=await Promise.all([
    supabaseClient.from("settlement_team").select("event_id,user_id,machine_serial,is_leader,active").eq("event_id",eventId),
    supabaseClient.from("settlement_entries").select("id,event_id,seller_id,entry_type,amount,reason,client_mutation_id,created_by,created_at").eq("event_id",eventId).order("created_at",{ascending:true}),
    supabaseClient.from("settlement_payments").select("id,event_id,seller_id,beneficiary_type,amount,method,paid_at,paid_by,notes,client_mutation_id,created_at").eq("event_id",eventId).order("created_at",{ascending:true}),
    supabaseClient.from("settlement_closures").select("id,event_id,seller_id,config_snapshot,inputs_snapshot,net_sales,card_total,voucher_total,waiter_commission,leader_commission,leader_bonus,org_transfer,leader_transfer,total_waiter,payments_snapshot,closed_by,closed_at").eq("event_id",eventId),
    supabaseClient.from("settlement_configs").select("event_id,waiter_percent,leader_percent,leader_tiers").eq("event_id",eventId).maybeSingle()
  ]);
  const core=[teamR,entriesR,paymentsR,closuresR];
  const missing=core.find(r=>r.error && settlementIsBackendMissingError(r.error));
  const otherError=core.find(r=>r.error && !settlementIsBackendMissingError(r.error));
  st.backendChecked=true;
  if(missing){
    st.backendOk=false;
    st.teamBySeller={}; st.entriesBySeller={}; st.paymentsBySeller={}; st.closuresBySeller={}; st.leaderId=null; st.config=null;
    settlementShowPendingBackend();
    return {ok:false,missing:true};
  }
  if(otherError){
    st.backendOk=false;
    const el=document.getElementById("settlementStatus");
    if(el) el.textContent=`Não foi possível carregar o Acerto: ${otherError.error.message}`;
    return {ok:false,error:otherError.error};
  }
  st.backendOk=true;
  st.config=(!configR.error&&configR.data)?configR.data:null;
  st.teamBySeller={};
  (teamR.data||[]).forEach(r=>{ st.teamBySeller[r.user_id]=r; });
  st.leaderId=(teamR.data||[]).find(r=>r.is_leader&&r.active!==false)?.user_id||null;
  st.entriesBySeller={};
  (entriesR.data||[]).forEach(r=>{ (st.entriesBySeller[r.seller_id] ||= []).push(r); });
  st.paymentsBySeller={};
  (paymentsR.data||[]).forEach(r=>{ (st.paymentsBySeller[r.seller_id] ||= []).push(r); });
  st.closuresBySeller={};
  (closuresR.data||[]).forEach(r=>{ st.closuresBySeller[r.seller_id]=r; });
  const banner=document.getElementById("settlementBackendBanner");
  if(banner) banner.classList.add("hidden");
  return {ok:true};
}

async function settlementLoadSystemTotals(eventId){
  const st=SETTLEMENT_STATE;
  const [salesR,sellersR]=await Promise.all([
    supabaseClient.from("sales").select("id,seller_id,total,status,payments(method,amount)").eq("event_id",eventId).limit(5000),
    supabaseClient.from("event_sellers").select("user_id,active,created_at,profiles(full_name)").eq("event_id",eventId).order("created_at",{ascending:true})
  ]);
  if(salesR.error) throw salesR.error;
  if(sellersR.error) throw sellersR.error;
  st.sellers=(sellersR.data||[]).filter(s=>s.active!==false).map(s=>({
    user_id:s.user_id, name:s.profiles?.full_name||`Garçom ${String(s.user_id).slice(0,8)}`
  }));
  const bySeller={};
  const ensure=id=>bySeller[id] ||= {grossCents:0,creditCents:0,debitCents:0,pixCents:0,cashCents:0,cardCents:0,salesCount:0};
  (salesR.data||[]).filter(s=>s.status==="CONFIRMADA").forEach(s=>{
    const b=ensure(s.seller_id||"sem-vendedor");
    b.salesCount++;
    b.grossCents+=Math.round(Number(s.total||0)*100);
    (s.payments||[]).forEach(p=>{
      const amt=Math.round(Number(p.amount||0)*100);
      const m=String(p.method||"").toUpperCase();
      if(m==="CREDITO") b.creditCents+=amt;
      else if(m==="DEBITO") b.debitCents+=amt;
      else if(m==="PIX") b.pixCents+=amt;
      else if(m==="DINHEIRO") b.cashCents+=amt;
    });
  });
  Object.values(bySeller).forEach(b=>{ b.cardCents=b.creditCents+b.debitCents+b.pixCents; });
  st.systemBySeller=bySeller;
  return st.sellers;
}
async function openSettlement(){
  const content=document.querySelector(".content");
  const oldHtml=content.innerHTML;
  const st=SETTLEMENT_STATE;
  st.eventId=null; st.event=null; st.sellers=[]; st.systemBySeller={};
  st.teamBySeller={}; st.entriesBySeller={}; st.paymentsBySeller={}; st.closuresBySeller={}; st.config=null;
  st.leaderId=null; st.backendOk=false; st.backendChecked=false;
  st.annotateSellerId=null; st.annotateBatchId=null; st.annotateSending=false;
  st.paySellerId=null; st.payBatchId=null; st.paySending=false; st.closeSellerId=null; st.closeSending=false; st.closed=false;
  content.innerHTML=`
    <div class="module-head">
      <div>
        <button id="backSettlement" class="ghost">← Voltar</button>
        <div class="eyebrow">ADMINISTRAÇÃO · SOMENTE ADM</div>
        <h1>Acerto</h1>
        <p class="muted">Equipe, anotações manuais e repasse por garçom. Venda e cartão vêm do sistema (sales/payments) — não são digitados aqui.</p>
      </div>
    </div>
    <div id="settlementBackendBanner" class="card error hidden" role="status" aria-live="polite"></div>
    <div class="card">
      <label>Selecionar evento
        <select id="settlementEventSelect" class="select"><option value="">Carregando eventos...</option></select>
      </label>
      <p id="settlementStatus" class="muted" style="margin-bottom:0"></p>
      <p id="settlementError" class="error"></p>
      <p id="settlementSuccess" class="success" role="status" aria-live="polite"></p>
    </div>
    <div id="settlementBody"><div class="card muted">Selecione um evento para começar.</div></div>
  `;
  document.getElementById("backSettlement").onclick=()=>{
    content.innerHTML=oldHtml;
    rebindDashboardButtons();
  };
  document.getElementById("settlementEventSelect").onchange=settlementOnEventChange;
  await settlementLoadEvents();
}
async function settlementLoadEvents(){
  const select=document.getElementById("settlementEventSelect");
  const statusEl=document.getElementById("settlementStatus");
  const {data,error}=await supabaseClient.from("events").select("id,name,event_date,status").order("event_date",{ascending:false}).order("created_at",{ascending:false});
  if(error){
    select.innerHTML=`<option value="">Erro ao carregar eventos</option>`;
    if(statusEl) statusEl.textContent=`Não foi possível carregar os eventos: ${error.message}`;
    return;
  }
  if(!data?.length){
    select.innerHTML=`<option value="">Nenhum evento cadastrado</option>`;
    return;
  }
  select.innerHTML=`<option value="">Selecione um evento</option>`+data.map(e=>`<option value="${e.id}">${escapeHtml(e.name)} • ${formatDate(e.event_date)} • ${escapeHtml(e.status)}</option>`).join("");
}
async function settlementOnEventChange(){
  const eventId=document.getElementById("settlementEventSelect")?.value||"";
  const body=document.getElementById("settlementBody");
  const errEl=document.getElementById("settlementError");
  const okEl=document.getElementById("settlementSuccess");
  const statusEl=document.getElementById("settlementStatus");
  if(errEl) errEl.textContent=""; if(okEl) okEl.textContent="";
  const st=SETTLEMENT_STATE;
  st.eventId=eventId||null; st.annotateBatchId=null; st.payBatchId=null;
  if(!eventId){ body.innerHTML=`<div class="card muted">Selecione um evento para começar.</div>`; if(statusEl) statusEl.textContent=""; return; }
  body.innerHTML=`<div class="card muted">Carregando equipe e vendas do sistema...</div>`;
  try{
    const [evR]=await Promise.all([
      supabaseClient.from("events").select("id,name,event_date,location,status,closed_at").eq("id",eventId).single()
    ]);
    if(evR.error) throw evR.error;
    st.event=evR.data;
    st.closed=evR.data.status!=="ABERTO";
    await settlementLoadSystemTotals(eventId);
    await settlementLoadTeamAndEntries(eventId);
    st.loadedAt=new Date().toISOString();
    settlementRenderBody();
    if(statusEl) statusEl.textContent=st.closed?`Evento ${st.event.status} — somente leitura: lançamentos e pagamentos do acerto congelados.`:`Evento aberto.`;
  }catch(e){
    body.innerHTML=`<div class="card error">Não foi possível carregar o Acerto: ${escapeHtml(e.message||String(e))}</div>`;
  }
}
function settlementSellerOptions(selectedId,placeholder){
  const st=SETTLEMENT_STATE;
  return `<option value="">${escapeHtml(placeholder||"Selecione o garçom")}</option>`+st.sellers.map(s=>`<option value="${escapeHtml(s.user_id)}" ${selectedId===s.user_id?"selected":""}>${escapeHtml(s.name)}${st.leaderId===s.user_id?" · líder":""}</option>`).join("");
}
function settlementLeaderGainsHtml(){
  const st=SETTLEMENT_STATE;
  const leaderName=st.leaderId?(st.sellers.find(s=>s.user_id===st.leaderId)?.name||""):"líder do evento";
  const rows=st.sellers.map(s=>{
    const c=settlementCompute(s.user_id);
    const leaderCents=c.closed&&c.closure?settlementMoneyToCents(c.closure.leader_commission):c.leaderCommissionCents;
    const feeCents=c.closed&&c.closure?settlementMoneyToCents(c.closure.leader_bonus):c.feeCents;
    const transferCents=leaderCents+feeCents;
    const paidCents=c.closed&&c.closure?settlementMoneyToCents(c.closure.payments_snapshot?.lider?.paid):c.leaderPaidCents;
    const shortfallCents=transferCents-paidCents;
    return {seller:s, leaderCents, feeCents, transferCents, paidCents, shortfallCents, closed:c.closed};
  });
  const body=rows.map(r=>`<div class="settlement-line"><span><strong>${escapeHtml(r.seller.name)}</strong>${r.closed?` <span class="status aberto">FECHADO</span>`:""}<br><small class="muted">${r.closed?"Snapshot":"Prévia"} · 2% ${settlementCentsToMoney(r.leaderCents)} · Paga ${settlementCentsToMoney(r.feeCents)} · Recebido ${settlementCentsToMoney(r.paidCents)} · Falta ${settlementCentsToMoney(r.shortfallCents)}</small></span><strong>${settlementCentsToMoney(r.transferCents)}</strong></div>`).join("")||`<div class="muted">Nenhum garçom vinculado.</div>`;
  const tot=rows.reduce((a,r)=>({leader:a.leader+r.leaderCents, fee:a.fee+r.feeCents, transfer:a.transfer+r.transferCents, paid:a.paid+r.paidCents, shortfall:a.shortfall+r.shortfallCents}),{leader:0,fee:0,transfer:0,paid:0,shortfall:0});
  return `<div class="settlement-receipt"><div class="settlement-receipt-head"><div class="eyebrow">VERSATILLE EVENTOS · GANHOS DO LÍDER (SOMENTE ADM)</div><div><strong>Evento:</strong> ${escapeHtml(st.event?.name||"—")}</div><div><strong>Data:</strong> ${escapeHtml(st.event?formatDate(st.event.event_date):"—")}</div><div><strong>Líder:</strong> ${escapeHtml(leaderName)}</div></div><div class="settlement-receipt-section"><div class="eyebrow">POR GARÇOM (2% + PAGA)</div>${body}</div><div class="settlement-receipt-section"><div class="eyebrow">TOTAL DO LÍDER NO EVENTO</div>${settlementRow("Comissões 2% (todos os garçons)",tot.leader)}${settlementRow("Pagas (todos os garçons)",tot.fee)}${settlementRow("TOTAL A RECEBER PELO LÍDER",tot.transfer,true)}${settlementRow("Já recebido pelo líder",tot.paid)}${settlementRow("Falta ao líder",tot.shortfall,true)}</div></div>`;
}
function settlementRenderBody(){
  const body=document.getElementById("settlementBody");
  if(!body) return;
  const st=SETTLEMENT_STATE;
  const dis=st.closed||!st.backendOk;
  const teamRows=st.sellers.map(s=>{
    const t=st.teamBySeller[s.user_id]||{};
    const isLeader=st.leaderId===s.user_id;
    return `<article class="product-card card">
      <div>
        <div class="event-title">🍹 ${escapeHtml(s.name)}${isLeader?' <span class="status aberto">LÍDER</span>':""}</div>
        <div class="muted">Série da máquina e líder: só o ADM edita.</div>
        <label style="margin-top:8px">Série da máquina
          <input id="settlementSerial-${escapeHtml(s.user_id)}" type="text" maxlength="60" placeholder="não informada" value="${escapeHtml(t.machine_serial||"")}" ${dis?"disabled":""}>
        </label>
        <label style="display:flex;gap:8px;align-items:center;margin-top:8px">
          <input id="settlementLeader-${escapeHtml(s.user_id)}" type="checkbox" ${isLeader?"checked":""} ${dis?"disabled":""}> Líder deste evento (recebe 2% + paga)
        </label>
      </div>
      <div class="product-right">
        <button class="primary compact" data-settlement-save-team="${escapeHtml(s.user_id)}" ${dis?"disabled":""}>💾 Salvar</button>
      </div>
    </article>`;
  }).join("")||`<div class="card empty">Nenhum garçom ativo vinculado a este evento.</div>`;
  const kindFields=SETTLEMENT_KINDS.map(([kind,label])=>`
    <label>${escapeHtml(label)} <span class="muted">(ex.: 2450+3678)</span>
      <input id="settlementNote-${kind}" type="text" inputmode="text" autocomplete="off" placeholder="0,00" ${dis?"disabled":""}>
    </label>
    <div id="settlementPreview-${kind}" class="muted" style="margin:-4px 0 8px"></div>`).join("");
  body.innerHTML=`
    <div class="card">
      <div class="eyebrow">1 · EQUIPE DO EVENTO</div>
      <h2>Equipe</h2>
      <p class="muted">Garçons do evento. Série da máquina e líder por evento — editáveis só pelo ADM. Máquina vazia = “não informada” no comprovante (estado válido).</p>
      <div class="list">${teamRows}</div>
      <p id="settlementTeamError" class="error"></p>
      <p id="settlementTeamSuccess" class="success" role="status" aria-live="polite"></p>
    </div>
    <div class="card">
      <div class="eyebrow">2 · ANOTAR (MANUAL)</div>
      <h2>Anotar</h2>
      <p class="muted">Só o que o sistema não enxerga. Venda/cartão NÃO são digitados — vêm de sales/payments. Aceita soma tipo <strong>2450+3678</strong>; valor inválido é rejeitado antes de enviar. <strong>Ajuste</strong> é só registro/correção compensatória com motivo (entra no histórico, <strong>não muda o repasse</strong> — correção de valor vai no tipo certo ou como novo pagamento, antes de fechar).</p>
      <label>Garçom do evento
        <select id="settlementAnnotateSeller" class="select" ${dis?"disabled":""}>${settlementSellerOptions(st.annotateSellerId,"Selecione o garçom")}</select>
      </label>
      <div id="settlementAnnotateFields" class="hidden">
        ${kindFields}
        <label>Observação (opcional)
          <input id="settlementAnnotateNote" type="text" maxlength="200" placeholder="Motivo/origem da anotação" ${dis?"disabled":""}>
        </label>
        <div class="form-actions">
          <button id="settlementAnnotateSend" class="primary" type="button" ${dis?"disabled":""}>📝 Enviar anotação</button>
        </div>
        <p id="settlementAnnotateError" class="error"></p>
        <p id="settlementAnnotateSuccess" class="success" role="status" aria-live="polite"></p>
        <div id="settlementAnnotateHistory"></div>
      </div>
    </div>
    <div class="card">
      <div class="eyebrow">3 · ACERTO POR GARÇOM</div>
      <h2>Acerto</h2>
      <p class="muted">Um garçom por vez: sistema + manuais, correção compensatória com motivo, pagamento do repasse (dinheiro/PIX) por beneficiário. Falta com sinal — nunca cortada em zero.</p>
      <label>Garçom
        <select id="settlementPaySeller" class="select" ${dis?"disabled":""}>${settlementSellerOptions(st.paySellerId,"Selecione o garçom")}</select>
      </label>
      <div id="settlementPayArea"></div>
    </div>
    <div class="card">
      <div class="eyebrow">4 · RELATÓRIO GERAL (SEM LÍDER)</div>
      <h2>Relatório geral</h2>
      <p class="muted">Por garçom + total geral. Não contém 2%, paga nem repasse do líder.</p>
      <div id="settlementGeneralArea">${settlementGeneralReportHtml()}</div>
      <div class="form-actions">
        <button id="settlementGeneralPng" class="ghost" type="button">🖼️ Gerar PNG do relatório</button>
        <button id="settlementGeneralPrint" class="ghost" type="button">🖨️ Imprimir relatório</button>
      </div>
      <p id="settlementGeneralStatus" class="success" role="status" aria-live="polite"></p>
    </div>
    <div class="card">
      <div class="eyebrow">5 · GANHOS DO LÍDER (SOMENTE ADM)</div>
      <h2>Ganhos do líder</h2>
      <p class="muted">Soma de 2% + paga por garçom e o total do evento. Visível só para o ADM — nunca aparece para garçom nem organização.</p>
      <div id="settlementLeaderGainsArea">${settlementLeaderGainsHtml()}</div>
      <div class="form-actions">
        <button id="settlementLeaderGainsPng" class="ghost" type="button">🖼️ Gerar PNG dos ganhos</button>
        <button id="settlementLeaderGainsPrint" class="ghost" type="button">🖨️ Imprimir ganhos</button>
      </div>
      <p id="settlementLeaderGainsStatus" class="success" role="status" aria-live="polite"></p>
    </div>
    <div class="card">
      <div class="eyebrow">6 · FECHAR ACERTO DO GARÇOM</div>
      <h2>Fechar acerto</h2>
      <p class="muted">Congela o snapshot do acerto deste garçom (<strong>close_settlement</strong>): depois disso não entram lançamentos nem pagamentos para ele. O fechamento do <strong>evento</strong> continua na tela de Eventos (<strong>close_event</strong>) — este botão não fecha o evento.</p>
      <label>Garçom
        <select id="settlementCloseSeller" class="select" ${dis?"disabled":""}>${settlementSellerOptions(st.closeSellerId,"Selecione o garçom")}</select>
      </label>
      <div id="settlementCloseArea"></div>
      <div class="form-actions">
        <button id="settlementCloseSellerBtn" class="danger-btn" type="button" ${dis?"disabled":""}>🔒 Fechar acerto deste garçom</button>
      </div>
      <p id="settlementCloseError" class="error"></p>
      <p id="settlementCloseSuccess" class="success" role="status" aria-live="polite"></p>
    </div>
  `;
  body.querySelectorAll("[data-settlement-save-team]").forEach(b=>{
    b.onclick=()=>settlementSaveTeam(b.dataset.settlementSaveTeam);
  });
  const annotateSelect=document.getElementById("settlementAnnotateSeller");
  if(annotateSelect){
    annotateSelect.onchange=()=>{
      st.annotateSellerId=annotateSelect.value||null;
      st.annotateBatchId=null;
      settlementRenderAnnotateHistory();
      document.getElementById("settlementAnnotateFields")?.classList.toggle("hidden",!st.annotateSellerId);
    };
    if(st.annotateSellerId) document.getElementById("settlementAnnotateFields")?.classList.remove("hidden");
  }
  SETTLEMENT_KINDS.forEach(([kind])=>{
    const input=document.getElementById(`settlementNote-${kind}`);
    if(input) input.addEventListener("input",()=>settlementUpdateAnnotatePreview(kind));
  });
  document.getElementById("settlementAnnotateSend")?.addEventListener("click",settlementSendAnnotation);
  const paySelect=document.getElementById("settlementPaySeller");
  if(paySelect){
    paySelect.onchange=()=>{
      st.paySellerId=paySelect.value||null;
      st.payBatchId=null;
      settlementRenderPayArea();
    };
  }
  document.getElementById("settlementGeneralPng")?.addEventListener("click",async()=>{
    const node=document.querySelector("#settlementGeneralArea .settlement-receipt");
    const statusEl=document.getElementById("settlementGeneralStatus");
    if(!node){ if(statusEl) statusEl.textContent="Selecione um evento primeiro."; return; }
    const r=await settlementGeneratePng(node,`relatorio-geral-${st.event?.name||"evento"}`);
    if(statusEl) statusEl.textContent=r.ok?`Relatório ${r.via==="png"?"gerado em PNG":"aberto para impressão"}.${r.note?" "+r.note:""}`:(r.note||"Não foi possível gerar.");
  });
  document.getElementById("settlementLeaderGainsPng")?.addEventListener("click",async()=>{
    const node=document.querySelector("#settlementLeaderGainsArea .settlement-receipt");
    const statusEl=document.getElementById("settlementLeaderGainsStatus");
    if(!node){ if(statusEl) statusEl.textContent="Selecione um evento primeiro."; return; }
    const r=await settlementGeneratePng(node,`ganhos-lider-${st.event?.name||"evento"}`);
    if(statusEl) statusEl.textContent=r.ok?`Ganhos do líder ${r.via==="png"?"gerados em PNG":"abertos para impressão"}.${r.note?" "+r.note:""}`:(r.note||"Não foi possível gerar.");
  });
  document.getElementById("settlementLeaderGainsPrint")?.addEventListener("click",()=>{
    const node=document.querySelector("#settlementLeaderGainsArea .settlement-receipt");
    const statusEl=document.getElementById("settlementLeaderGainsStatus");
    const ok=window.VersatillePrinter?.printDocument?.("Ganhos do líder (somente ADM)",node?.outerHTML||"");
    if(statusEl) statusEl.textContent=ok?"Ganhos do líder abertos para impressão.":"Não foi possível abrir a impressão neste aparelho.";
  });
  document.getElementById("settlementGeneralPrint")?.addEventListener("click",()=>{
    const node=document.querySelector("#settlementGeneralArea .settlement-receipt");
    const statusEl=document.getElementById("settlementGeneralStatus");
    const ok=window.VersatillePrinter?.printDocument?.("Relatório geral do acerto",node?.outerHTML||"");
    if(statusEl) statusEl.textContent=ok?"Relatório aberto para impressão.":"Não foi possível abrir a impressão neste aparelho.";
  });
  const closeSelect=document.getElementById("settlementCloseSeller");
  if(closeSelect){
    closeSelect.onchange=()=>{
      st.closeSellerId=closeSelect.value||null;
      settlementRenderCloseArea();
    };
  }
  document.getElementById("settlementCloseSellerBtn")?.addEventListener("click",settlementCloseSellerAcerto);
  settlementRenderAnnotateHistory();
  settlementRenderPayArea();
  settlementRenderCloseArea();
}
function settlementUpdateAnnotatePreview(kind){
  const input=document.getElementById(`settlementNote-${kind}`);
  const preview=document.getElementById(`settlementPreview-${kind}`);
  if(!input||!preview) return;
  const raw=input.value.trim();
  if(!raw){ preview.textContent=""; preview.className="muted"; return; }
  const cents=settlementParseExpression(raw);
  if(cents===null){
    preview.textContent="Valor inválido — confira a expressão (ex.: 2450+3678).";
    preview.className="error";
    return;
  }
  if(kind!=="AJUSTE" && cents<0){
    preview.textContent="Valor inválido — só Ajuste pode ser negativo.";
    preview.className="error";
    return;
  }
  preview.textContent=`Total: ${settlementCentsToMoney(cents)}`;
  preview.className="muted";
}
function settlementRenderAnnotateHistory(){
  const area=document.getElementById("settlementAnnotateHistory");
  if(!area) return;
  const st=SETTLEMENT_STATE;
  const sellerId=st.annotateSellerId;
  if(!sellerId){ area.innerHTML=""; return; }
  const entries=st.entriesBySeller?.[sellerId]||[];
  const totals={ESTORNO:0,VOUCHER:0,ADIANTAMENTO:0,CONSUMO:0,AJUSTE:0};
  entries.forEach(e=>{ const k=String(e.entry_type||e.kind||"").toUpperCase(); if(k in totals) totals[k]+=settlementMoneyToCents(e.amount); });
  const rows=entries.slice().reverse().map(e=>{ const k=String(e.entry_type||e.kind||"").toUpperCase(); const label=SETTLEMENT_KINDS.find(x=>x[0]===k)?.[1]||k; const reason=e.reason||e.note||""; return `<div class="settlement-line"><span>${escapeHtml(label)} · ${e.created_at?new Date(e.created_at).toLocaleString("pt-BR"):""}${reason?`<br><small class="muted">${escapeHtml(reason)}</small>`:""}${k==="AJUSTE"?`<br><small class="muted">registro — sem efeito no repasse</small>`:""}</span><strong>${settlementCentsToMoney(settlementMoneyToCents(e.amount))}</strong></div>`; }).join("");
  area.innerHTML=`<div class="eyebrow" style="margin-top:12px">LANÇAMENTOS MANUAIS DESTE GARÇOM</div>${SETTLEMENT_KINDS.map(([k,label])=>settlementRow(label,totals[k])).join("")}${rows||`<div class="muted">Nenhum lançamento manual ainda.</div>`}`;
}
async function settlementSaveTeam(sellerId){
  const st=SETTLEMENT_STATE;
  const errEl=document.getElementById("settlementTeamError");
  const okEl=document.getElementById("settlementTeamSuccess");
  if(errEl) errEl.textContent=""; if(okEl) okEl.textContent="";
  if(st.closed){ if(errEl) errEl.textContent="Evento fechado — equipe congelada."; return; }
  if(!st.backendOk){ settlementShowPendingBackend(); return; }
  const serialEl=document.getElementById(`settlementSerial-${sellerId}`);
  const leaderEl=document.getElementById(`settlementLeader-${sellerId}`);
  const serial=(serialEl?.value||"").trim()||null;
  const isLeader=!!leaderEl?.checked;
  if(isLeader && st.leaderId && st.leaderId!==sellerId){
    if(errEl) errEl.textContent="Já existe um líder neste evento. Desmarque o líder atual antes de marcar outro.";
    return;
  }
  if(st.closuresBySeller?.[sellerId]){
    if(errEl) errEl.textContent="Acerto deste garçom já fechado — equipe congelada para ele.";
    return;
  }
  const row={event_id:st.eventId,user_id:sellerId,machine_serial:serial,is_leader:isLeader,active:true};
  const {error}=await supabaseClient.from("settlement_team").upsert(row,{onConflict:"event_id,user_id"});
  if(error){
    if(settlementIsBackendMissingError(error)){ st.backendOk=false; settlementShowPendingBackend(); settlementRenderBody(); return; }
    if(/one_leader|duplicate key/i.test(String(error.message||""))){ if(errEl) errEl.textContent="Já existe um líder ativo neste evento. Desmarque o líder atual antes de marcar outro."; return; }
    if(errEl) errEl.textContent=error.message;
    return;
  }
  await settlementLoadTeamAndEntries(st.eventId);
  settlementRenderBody();
  const ok2=document.getElementById("settlementTeamSuccess");
  if(ok2) ok2.textContent="Equipe salva.";
}
async function settlementSendAnnotation(){
  const st=SETTLEMENT_STATE;
  const errEl=document.getElementById("settlementAnnotateError");
  const okEl=document.getElementById("settlementAnnotateSuccess");
  if(errEl) errEl.textContent=""; if(okEl) okEl.textContent="";
  if(st.closed){ if(errEl) errEl.textContent="Evento fechado — anotações congeladas."; return; }
  if(!st.backendOk){ settlementShowPendingBackend(); return; }
  if(st.annotateSending) return;
  const sellerId=st.annotateSellerId;
  if(!sellerId){ if(errEl) errEl.textContent="Selecione o garçom do evento."; return; }
  const note=(document.getElementById("settlementAnnotateNote")?.value||"").trim().slice(0,200);
  const lines=[];
  for(const [kind] of SETTLEMENT_KINDS){
    const raw=(document.getElementById(`settlementNote-${kind}`)?.value||"").trim();
    if(!raw) continue;
    const cents=settlementParseExpression(raw);
    if(cents===null){ if(errEl) errEl.textContent=`Valor inválido em ${kind} — confira a expressão (ex.: 2450+3678). Nada foi enviado.`; return; }
    if(kind!=="AJUSTE" && cents<0){ if(errEl) errEl.textContent=`Valor inválido em ${kind} — só Ajuste pode ser negativo. Nada foi enviado.`; return; }
    if(cents===0){
      if(kind==="AJUSTE"){ if(errEl) errEl.textContent="Ajuste precisa ser diferente de zero. Nada foi enviado."; return; }
      continue;
    }
    lines.push({kind,cents});
  }
  if(!lines.length){ if(errEl) errEl.textContent="Preencha ao menos um campo manual para enviar."; return; }
  if(st.closuresBySeller?.[sellerId]){ if(errEl) errEl.textContent="Acerto deste garçom já fechado — lançamentos congelados."; return; }
  if(lines.some(l=>l.kind==="AJUSTE") && !note){ if(errEl) errEl.textContent="Ajuste compensatório exige motivo. Nada foi enviado."; return; }
  if(!st.annotateBatchId) st.annotateBatchId=settlementNewUuid();
  const batchId=st.annotateBatchId;
  const btn=document.getElementById("settlementAnnotateSend");
  st.annotateSending=true;
  if(btn){ btn.disabled=true; btn.textContent="Enviando..."; }
  try{
    for(const l of lines){
      const {error}=await supabaseClient.rpc("create_settlement_entry",{
        p_event_id:st.eventId, p_seller_id:sellerId, p_entry_type:l.kind,
        p_amount:l.cents/100, p_reason:note||null, p_client_mutation_id:batchId
      });
      if(error) throw error;
    }
    st.annotateBatchId=null;
    SETTLEMENT_KINDS.forEach(([kind])=>{
      const i=document.getElementById(`settlementNote-${kind}`); if(i) i.value="";
      settlementUpdateAnnotatePreview(kind);
    });
    const noteEl=document.getElementById("settlementAnnotateNote"); if(noteEl) noteEl.value="";
    await settlementLoadTeamAndEntries(st.eventId);
    settlementRenderAnnotateHistory();
    settlementRenderPayArea();
    settlementRenderCloseArea();
    const gen=document.getElementById("settlementGeneralArea");
    if(gen) gen.innerHTML=settlementGeneralReportHtml();
    const gains=document.getElementById("settlementLeaderGainsArea");
    if(gains) gains.innerHTML=settlementLeaderGainsHtml();
    if(okEl) okEl.textContent="Anotação enviada com sucesso.";
  }catch(error){
    if(settlementIsBackendMissingError(error)){ st.backendOk=false; settlementShowPendingBackend(); settlementRenderBody(); return; }
    if(errEl) errEl.textContent=`Não foi possível enviar: ${error.message} Toque em Enviar de novo para tentar com segurança — o mesmo envio (client_mutation_id) é reutilizado e não duplica.`;
  }finally{
    st.annotateSending=false;
    const b2=document.getElementById("settlementAnnotateSend");
    if(b2){ b2.disabled=false; b2.textContent="📝 Enviar anotação"; }
  }
}
async function settlementReceiptForKind(kind,calc,sellerName,machineSerial){
  const st=SETTLEMENT_STATE;
  const eventName=st.event?.name||"";
  const eventDateStr=st.event?formatDate(st.event.event_date):"";
  const sellerId=calc.sellerId;
  if(kind==="garcom"&&calc.closed){
    try{
      const {data,error}=await supabaseClient.rpc("get_settlement_waiter_receipt",{p_event_id:st.eventId,p_seller_id:sellerId});
      const r=Array.isArray(data)?data[0]:data;
      if(!error&&r){
        const snap={
          grossCents:calc.grossCents, estornoCents:calc.estornoCents,
          creditCents:calc.creditCents, debitCents:calc.debitCents, pixCents:calc.pixCents,
          voucherCents:settlementMoneyToCents(r.voucher_total??calc.closure?.voucher_total),
          netCents:settlementMoneyToCents(r.net_sales),
          cardCents:settlementMoneyToCents(r.card_total),
          waiterCommissionCents:settlementMoneyToCents(r.waiter_commission),
          leaderCommissionCents:settlementMoneyToCents(r.leader_commission),
          feeCents:settlementMoneyToCents(r.leader_bonus),
          waiterPercent:calc.waiterPercent, leaderPercent:calc.leaderPercent,
          advanceCents:calc.advanceCents, consumptionCents:calc.consumptionCents, adjustmentCents:calc.adjustmentCents,
          commissionTotalCents:settlementMoneyToCents(r.waiter_commission)+settlementMoneyToCents(r.leader_commission),
          orgTransferCents:settlementMoneyToCents(r.org_transfer),
          leaderTransferCents:settlementMoneyToCents(r.leader_transfer),
          totalToDeliverCents:settlementMoneyToCents(r.total_waiter),
          orgPaidCashCents:calc.orgPaidCashCents, orgPaidPixCents:calc.orgPaidPixCents,
          orgPaidCents:settlementMoneyToCents(r.org_paid),
          orgShortfallCents:settlementMoneyToCents(r.org_shortfall),
          leaderPaidCents:settlementMoneyToCents(r.leader_paid),
          leaderShortfallCents:settlementMoneyToCents(r.leader_shortfall),
          leaderStatus:settlementMoneyToCents(r.leader_shortfall)===0?"PAGO":"PENDENTE"
        };
        return settlementReceiptHtml("garcom",snap,r.seller_name||sellerName,r.machine_serial||machineSerial,eventName,eventDateStr);
      }
    }catch(e){}
  }
  if(kind==="organizacao"&&calc.closed){
    try{
      const {data,error}=await supabaseClient.rpc("get_settlement_organization_report",{p_event_id:st.eventId});
      const rows=Array.isArray(data)?data:[];
      const r=rows.find(x=>String(x.seller_id)===String(sellerId));
      if(!error&&r){
        const snap={
          grossCents:calc.grossCents, estornoCents:calc.estornoCents,
          creditCents:settlementMoneyToCents(r.credit_amount), debitCents:settlementMoneyToCents(r.debit_amount),
          pixCents:settlementMoneyToCents(r.pix_amount), voucherCents:settlementMoneyToCents(r.voucher_amount),
          netCents:settlementMoneyToCents(r.net_sales), cardCents:settlementMoneyToCents(r.card_total),
          commissionTotalCents:settlementMoneyToCents(r.commission_label_10pct),
          advanceCents:settlementMoneyToCents(r.advance_amount), consumptionCents:settlementMoneyToCents(r.consumption_amount),
          adjustmentCents:0,
          orgTransferCents:settlementMoneyToCents(r.org_transfer),
          orgPaidCashCents:calc.orgPaidCashCents, orgPaidPixCents:calc.orgPaidPixCents,
          orgPaidCents:settlementMoneyToCents(r.org_paid), orgShortfallCents:settlementMoneyToCents(r.org_shortfall)
        };
        return settlementReceiptHtml("organizacao",snap,r.seller_name||sellerName,machineSerial,eventName,eventDateStr);
      }
    }catch(e){}
  }
  if(kind==="lider"&&calc.closed&&calc.closure){
    const snap={...calc,
      leaderCommissionCents:settlementMoneyToCents(calc.closure.leader_commission),
      feeCents:settlementMoneyToCents(calc.closure.leader_bonus),
      leaderTransferCents:settlementMoneyToCents(calc.closure.leader_transfer),
      leaderPaidCents:settlementMoneyToCents(calc.closure.payments_snapshot?.lider?.paid),
      leaderShortfallCents:settlementMoneyToCents(calc.closure.payments_snapshot?.lider?.shortfall)};
    snap.leaderStatus=snap.leaderShortfallCents===0?"PAGO":"PENDENTE";
    return settlementReceiptHtml("lider",snap,sellerName,machineSerial,eventName,eventDateStr);
  }
  return settlementReceiptHtml(kind,calc,sellerName,machineSerial,eventName,eventDateStr);
}
function settlementRenderPayArea(){
  const area=document.getElementById("settlementPayArea");
  if(!area) return;
  const st=SETTLEMENT_STATE;
  const sellerId=st.paySellerId;
  if(!sellerId){ area.innerHTML=`<div class="muted">Selecione um garçom para ver o acerto dele.</div>`; return; }
  const seller=st.sellers.find(s=>s.user_id===sellerId);
  const calc=settlementCompute(sellerId);
  const machine=st.teamBySeller[sellerId]?.machine_serial||"";
  const leaderName=st.leaderId?(st.sellers.find(s=>s.user_id===st.leaderId)?.name||""):"";
  const sellerClosed=!!st.closuresBySeller?.[sellerId];
  const dis=st.closed||!st.backendOk||sellerClosed;
  const payments=(st.paymentsBySeller?.[sellerId]||[]).slice().reverse().map(p=>{
    const when=p.paid_at||p.created_at;
    return `<div class="settlement-line"><span>${p.beneficiary_type==="LIDER"?"Líder":"Organização"} · ${escapeHtml(p.method)}<br><small class="muted">${when?new Date(when).toLocaleString("pt-BR"):""}${p.notes?` · ${escapeHtml(p.notes)}`:""}</small></span><strong>${settlementCentsToMoney(settlementMoneyToCents(p.amount))}</strong></div>`;
  }).join("");
  area.innerHTML=`
    ${sellerClosed?`<div class="card" style="margin-bottom:12px"><strong>Acerto fechado</strong> <span class="muted">— snapshot congelado${calc.closure?.closed_at?` em ${new Date(calc.closure.closed_at).toLocaleString("pt-BR")}`:""}. Lançamentos e pagamentos deste garçom estão travados; os comprovantes abaixo vêm do snapshot.</span></div>`:""}
    <div class="settlement-detail">
      <div class="eyebrow">SISTEMA (SALES/PAYMENTS)</div>
      ${settlementRow("Venda bruta do sistema",calc.grossCents)}
      ${settlementRow("Crédito",calc.creditCents)}
      ${settlementRow("Débito",calc.debitCents)}
      ${settlementRow("PIX do sistema",calc.pixCents)}
      <div class="eyebrow" style="margin-top:10px">MANUAL</div>
      ${settlementRow("Estorno",calc.estornoCents)}
      ${settlementRow("Voucher",calc.voucherCents)}
      ${settlementRow("Adiantamento",calc.advanceCents)}
      ${settlementRow("Consumo",calc.consumptionCents)}
      ${settlementRow("Ajuste (registro, sem efeito no repasse)",calc.adjustmentCents)}
      <div class="eyebrow" style="margin-top:10px">CÁLCULO</div>
      ${settlementRow("VENDA (líquida)",calc.netCents,true)}
      ${settlementRow("Cartão/máquina",calc.cardCents)}
      ${settlementRow(`Comissão garçom ${calc.waiterPercent}% (real inteiro)`,calc.waiterCommissionCents)}
      ${settlementRow(`Comissão líder ${calc.leaderPercent}%`,calc.leaderCommissionCents)}
      ${settlementRow("Paga do líder",calc.feeCents)}
      ${settlementRow("Repasse organização",calc.orgTransferCents,true)}
      ${settlementRow("Repasse líder",calc.leaderTransferCents,true)}
      ${settlementRow("TOTAL A ENTREGAR",calc.totalToDeliverCents,true)}
      ${settlementRow("Organização já paga (dinheiro+PIX)",calc.orgPaidCents)}
      ${settlementRow("Organização · falta (com sinal)",calc.orgShortfallCents,true)}
      ${settlementRow("Líder já recebido",calc.leaderPaidCents)}
      <div class="settlement-line"><span>Líder · situação</span><strong>${escapeHtml(calc.leaderStatus)}${leaderName?` (${escapeHtml(leaderName)})`:""}</strong></div>
      <div class="muted" style="margin-top:6px">Máquina nº: ${escapeHtml(machine||"não informada")} · Comissão “10%” da organização = 8% arredondado + 2% = ${settlementCentsToMoney(calc.commissionTotalCents)} (nunca 10% fixo).</div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="eyebrow">PAGAMENTO DO REPASSE</div>
      <p class="muted">Um pagamento por vez, por beneficiário (PIX/dinheiro). Correção = novo pagamento compensatório com motivo (não edita o anterior).</p>
      <div class="grid">
        <label>Beneficiário
          <select id="settlementPayBeneficiary" class="select" ${dis?"disabled":""}>
            <option value="ORGANIZACAO">Organização</option>
            <option value="LIDER">Líder</option>
          </select>
        </label>
        <label>Forma
          <select id="settlementPayMethod" class="select" ${dis?"disabled":""}>
            <option value="DINHEIRO">Dinheiro</option>
            <option value="PIX">PIX</option>
          </select>
        </label>
      </div>
      <label>Valor (ex.: 830+640,19)
        <input id="settlementPayAmount" type="text" inputmode="text" autocomplete="off" placeholder="0,00" ${dis?"disabled":""}>
      </label>
      <div id="settlementPayPreview" class="muted" style="margin:-4px 0 8px"></div>
      <label>Motivo (obrigatório só para correção compensatória)
        <input id="settlementPayNote" type="text" maxlength="200" placeholder="Ex.: correção — PIX lançado a mais" ${dis?"disabled":""}>
      </label>
      <div class="form-actions">
        <button id="settlementPaySend" class="primary compact" type="button" ${dis?"disabled":""}>💵 Registrar pagamento</button>
      </div>
      <p id="settlementPayError" class="error"></p>
      <p id="settlementPaySuccess" class="success" role="status" aria-live="polite"></p>
      <div class="eyebrow" style="margin-top:10px">PAGAMENTOS DESTE GARÇOM</div>
      ${payments||`<div class="muted">Nenhum pagamento registrado.</div>`}
    </div>
    <div class="card" style="margin-top:12px">
      <div class="eyebrow">COMPROVANTES (IMAGEM)</div>
      <p class="muted">Gerados do cálculo acima. O da organização não contém nenhum campo do líder — por construção, não só visualmente.</p>
      <div class="form-actions" style="flex-wrap:wrap">
        <button class="ghost small-btn" type="button" data-settlement-receipt="garcom">🖼️ Garçom (PNG)</button>
        <button class="ghost small-btn" type="button" data-settlement-receipt="organizacao">🖼️ Organização (PNG)</button>
        <button class="ghost small-btn" type="button" data-settlement-receipt="lider">🖼️ Líder (PNG)</button>
        <button class="ghost small-btn" type="button" data-settlement-receipt-print="garcom">🖨️ Garçom</button>
        <button class="ghost small-btn" type="button" data-settlement-receipt-print="organizacao">🖨️ Organização</button>
        <button class="ghost small-btn" type="button" data-settlement-receipt-print="lider">🖨️ Líder</button>
      </div>
      <p id="settlementReceiptStatus" class="success" role="status" aria-live="polite"></p>
      <div id="settlementReceiptPreview" style="margin-top:10px"></div>
    </div>
  `;
  const amtInput=document.getElementById("settlementPayAmount");
  if(amtInput) amtInput.addEventListener("input",()=>{
    const preview=document.getElementById("settlementPayPreview");
    if(!preview) return;
    const raw=amtInput.value.trim();
    if(!raw){ preview.textContent=""; return; }
    const cents=settlementParseExpression(raw);
    preview.textContent=cents===null?"Valor inválido — confira a expressão.":`Total: ${settlementCentsToMoney(cents)}`;
    preview.className=cents===null?"error":"muted";
  });
  document.getElementById("settlementPaySend")?.addEventListener("click",settlementSendPayment);
  area.querySelectorAll("[data-settlement-receipt]").forEach(b=>{
    b.onclick=async()=>{
      const kind=b.dataset.settlementReceipt;
      const preview=document.getElementById("settlementReceiptPreview");
      const statusEl=document.getElementById("settlementReceiptStatus");
      const html=await settlementReceiptForKind(kind,calc,seller?.name||"Garçom",machine);
      if(preview) preview.innerHTML=html;
      const node=preview?.firstElementChild;
      if(!node) return;
      const r=await settlementGeneratePng(node,`acerto-${kind}-${seller?.name||"garcom"}`);
      if(statusEl) statusEl.textContent=r.ok?`Comprovante ${kind} ${r.via==="png"?"gerado em PNG":"aberto para impressão"}.${r.note?" "+r.note:""}`:(r.note||"Não foi possível gerar o comprovante.");
    };
  });
  area.querySelectorAll("[data-settlement-receipt-print]").forEach(b=>{
    b.onclick=async()=>{
      const kind=b.dataset.settlementReceiptPrint;
      const statusEl=document.getElementById("settlementReceiptStatus");
      const html=await settlementReceiptForKind(kind,calc,seller?.name||"Garçom",machine);
      const ok=window.VersatillePrinter?.printDocument?.(`Acerto ${kind}`,html);
      if(statusEl) statusEl.textContent=ok?"Comprovante aberto para impressão.":"Não foi possível abrir a impressão neste aparelho.";
    };
  });
}
async function settlementSendPayment(){
  const st=SETTLEMENT_STATE;
  const errEl=document.getElementById("settlementPayError");
  const okEl=document.getElementById("settlementPaySuccess");
  if(errEl) errEl.textContent=""; if(okEl) okEl.textContent="";
  if(st.closed){ if(errEl) errEl.textContent="Evento fechado — pagamentos congelados."; return; }
  if(!st.backendOk){ settlementShowPendingBackend(); return; }
  if(st.paySending) return;
  const sellerId=st.paySellerId;
  if(!sellerId){ if(errEl) errEl.textContent="Selecione o garçom."; return; }
  const beneficiary=document.getElementById("settlementPayBeneficiary")?.value||"ORGANIZACAO";
  const method=document.getElementById("settlementPayMethod")?.value||"DINHEIRO";
  const note=(document.getElementById("settlementPayNote")?.value||"").trim().slice(0,200);
  const raw=(document.getElementById("settlementPayAmount")?.value||"").trim();
  const cents=settlementParseExpression(raw);
  if(cents===null || cents<=0){ if(errEl) errEl.textContent="Informe um valor válido maior que zero (ex.: 830+640,19). Nada foi registrado."; return; }
  if(st.closuresBySeller?.[sellerId]){ if(errEl) errEl.textContent="Acerto deste garçom já fechado — pagamentos congelados."; return; }
  if(!st.payBatchId) st.payBatchId=settlementNewUuid();
  const batchId=st.payBatchId;
  const btn=document.getElementById("settlementPaySend");
  st.paySending=true;
  if(btn){ btn.disabled=true; btn.textContent="Registrando..."; }
  try{
    const {error}=await supabaseClient.rpc("create_settlement_payment",{
      p_event_id:st.eventId, p_seller_id:sellerId, p_beneficiary_type:beneficiary,
      p_amount:cents/100, p_method:method, p_paid_at:new Date().toISOString(),
      p_notes:note||null, p_client_mutation_id:batchId
    });
    if(error) throw error;
    st.payBatchId=null;
    const amtEl=document.getElementById("settlementPayAmount"); if(amtEl) amtEl.value="";
    const prev=document.getElementById("settlementPayPreview"); if(prev) prev.textContent="";
    const noteEl=document.getElementById("settlementPayNote"); if(noteEl) noteEl.value="";
    await settlementLoadTeamAndEntries(st.eventId);
    settlementRenderPayArea();
    settlementRenderCloseArea();
    const gen=document.getElementById("settlementGeneralArea");
    if(gen) gen.innerHTML=settlementGeneralReportHtml();
    const gains=document.getElementById("settlementLeaderGainsArea");
    if(gains) gains.innerHTML=settlementLeaderGainsHtml();
    if(okEl) okEl.textContent="Pagamento registrado.";
  }catch(error){
    if(settlementIsBackendMissingError(error)){ st.backendOk=false; settlementShowPendingBackend(); settlementRenderBody(); return; }
    if(errEl) errEl.textContent=`Não foi possível registrar: ${error.message} Toque em Registrar de novo para tentar com segurança — o mesmo envio (client_mutation_id) é reutilizado e não duplica.`;
  }finally{
    st.paySending=false;
    const b2=document.getElementById("settlementPaySend");
    if(b2){ b2.disabled=false; b2.textContent="💵 Registrar pagamento"; }
  }
}
function settlementRenderCloseArea(){
  const area=document.getElementById("settlementCloseArea");
  if(!area) return;
  const st=SETTLEMENT_STATE;
  const sellerId=st.closeSellerId;
  if(!sellerId){ area.innerHTML=`<div class="muted">Selecione um garçom para fechar o acerto dele.</div>`; return; }
  const calc=settlementCompute(sellerId);
  if(calc.closed){
    area.innerHTML=`<div class="settlement-detail"><div class="eyebrow">ACERTO FECHADO</div>${settlementRow("Venda (líquida)",calc.netCents)}${settlementRow("Repasse organização",calc.orgTransferCents)}${settlementRow("Repasse líder",calc.leaderTransferCents)}${settlementRow("Organização · falta",calc.orgShortfallCents)}<div class="muted" style="margin-top:6px">Snapshot congelado${calc.closure?.closed_at?` em ${new Date(calc.closure.closed_at).toLocaleString("pt-BR")}`:""}. Lançamentos e pagamentos travados para este garçom.</div></div>`;
    return;
  }
  area.innerHTML=`<div class="settlement-detail"><div class="eyebrow">PRÉVIA DO FECHAMENTO</div>${settlementRow("Venda (líquida)",calc.netCents)}${settlementRow("Repasse organização",calc.orgTransferCents,true)}${settlementRow("Repasse líder",calc.leaderTransferCents,true)}${settlementRow("Organização · falta",calc.orgShortfallCents,true)}<div class="muted" style="margin-top:6px">Ao fechar, o backend tira o snapshot com a config do evento (${calc.waiterPercent}%/${calc.leaderPercent}%/faixas) e trava este garçom. O fechamento do evento continua na tela de Eventos.</div></div>`;
}
async function settlementCloseSellerAcerto(){
  const st=SETTLEMENT_STATE;
  const errEl=document.getElementById("settlementCloseError");
  const okEl=document.getElementById("settlementCloseSuccess");
  if(errEl) errEl.textContent=""; if(okEl) okEl.textContent="";
  if(st.closeSending) return;
  const sellerId=st.closeSellerId;
  if(!sellerId){ if(errEl) errEl.textContent="Selecione o garçom."; return; }
  if(!st.backendOk){ settlementShowPendingBackend(); return; }
  if(st.closuresBySeller?.[sellerId]){ if(errEl) errEl.textContent="Acerto deste garçom já fechado."; return; }
  const seller=st.sellers.find(s=>s.user_id===sellerId);
  if(!confirm(`Fechar o acerto de ${seller?.name||"garçom"}?\n\nO snapshot fica congelado: não entram mais lançamentos nem pagamentos para ele neste evento. O evento em si continua aberto até ser fechado na tela de Eventos.`)) return;
  const btn=document.getElementById("settlementCloseSellerBtn");
  st.closeSending=true;
  if(btn){ btn.disabled=true; btn.textContent="Fechando..."; }
  try{
    const {data,error}=await supabaseClient.rpc("close_settlement",{p_event_id:st.eventId,p_seller_id:sellerId});
    if(error) throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(row) st.closuresBySeller[sellerId]=row;
    await settlementLoadTeamAndEntries(st.eventId);
    settlementRenderBody();
    const ok2=document.getElementById("settlementCloseSuccess");
    if(ok2) ok2.textContent="Acerto fechado e congelado para este garçom.";
  }catch(error){
    if(settlementIsBackendMissingError(error)){ st.backendOk=false; settlementShowPendingBackend(); settlementRenderBody(); return; }
    if(errEl) errEl.textContent=error.message||String(error);
  }finally{
    st.closeSending=false;
    const b2=document.getElementById("settlementCloseSellerBtn");
    if(b2){ b2.disabled=false; b2.textContent="🔒 Fechar acerto deste garçom"; }
  }
}

init();
