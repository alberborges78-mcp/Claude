export const costPanel = `<article class="panel table-panel" id="sl-panel">
<div class="panel-head"><div><h2>Custos operacionais | Starlink</h2><small>Estimativas por ciclo de faturamento, sem alterar sua assinatura.</small></div></div>
<section class="sl-calendar-wrap"><div class="sl-calendar-heading"><div><span class="sl-eyebrow">PLANEJAMENTO DO CICLO</span><h3>Calendário de melhores datas para ativar</h3><small>Selecione um dia para simular o custo e o ponto de equilíbrio.</small></div><div class="sl-legend"><span><i class="sl-dot sl-dot-red"></i> Vermelho</span><span><i class="sl-dot sl-dot-orange"></i> Laranja</span><span><i class="sl-dot sl-dot-green"></i> Verde</span></div></div><div class="sl-calendar-grid" id="sl-calendar"></div><div class="sl-calendar-selected" id="sl-calendar-selected">Selecione uma data no calendário.</div></section>
<form id="sl-settings" class="tools manual-filters"><label>Plano Viagem (R$)<input id="sl-monthly" type="text" inputmode="decimal" autocomplete="off" placeholder="600,00" required></label><label>Modo de espera (R$)<input id="sl-standby" type="text" inputmode="decimal" autocomplete="off" placeholder="36,00" required></label><label>Fechamento<input id="sl-closing" type="number" min="1" max="28" required></label><label>Valor por acesso (R$)<input id="sl-target" type="text" inputmode="decimal" autocomplete="off" placeholder="5,00" required></label><label class="manual-check"><input id="sl-credit" type="checkbox"> Abatimento proporcional (se confirmado)</label><button class="primary" id="sl-save-settings" type="button">Salvar configurações</button></form>
<div class="tools manual-filters"><label>Data da ativação / simulação<input id="sl-date" type="date"></label><button id="sl-activate" type="button">Registrar ativação</button></div>
<div class="cards"><div class="card"><div class="label">Custo adicional estimado</div><div class="big cyan" id="sl-estimate">—</div><small id="sl-days"></small></div><div class="card"><div class="label">Próximo fechamento</div><div class="big" id="sl-end">—</div><small id="sl-alert"></small></div><div class="card"><div class="label">Custo diário adicional</div><div class="big" id="sl-daily">—</div></div><div class="card"><div class="label">Meta mínima de acessos</div><div class="big orange" id="sl-goal">—</div></div></div>
<section class="panel sl-result"><div class="sl-result-head"><div><span class="sl-eyebrow">PREVISÃO FINANCEIRA</span><h2>Resultado do ciclo selecionado</h2><small>Valores estimados com base nos registros deste ciclo.</small></div><div class="sl-total"><span>Valor aproximado a pagar</span><strong id="sl-payable">—</strong><small id="sl-payable-note">Estimativa Starlink + despesas</small></div></div><div class="sl-breakdown"><div class="sl-metric"><span>Receita Pix confirmada</span><strong id="sl-revenue">—</strong></div><div class="sl-metric"><span>Custo estimado Starlink + espera</span><strong id="sl-cost">—</strong></div><div class="sl-metric"><span>Valor real da fatura</span><strong id="sl-actual">Não informado</strong></div><div class="sl-metric"><span>Despesas adicionais</span><strong id="sl-other">—</strong></div><div class="sl-metric sl-profit"><span>Resultado operacional estimado</span><strong id="sl-profit">—</strong></div></div><small class="sl-disclaimer">Estimativa, não representa cobrança confirmada. Não inclui tributos ou custos ainda não registrados.</small></section><section class="panel sl-expense-panel"><div class="panel-head"><div><h2>Despesas do ciclo</h2><small>Adicione ou remova lançamentos operacionais.</small></div></div><form id="sl-expense" class="tools manual-filters sl-expense-form"><label>Data<input type="date" id="sl-exp-date" required></label><label>Descrição<input id="sl-desc" maxlength="160" placeholder="Ex.: combustível, energia" required></label><label>Valor (R$)<input id="sl-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" required></label><button class="primary" type="submit">＋ Adicionar</button></form><div class="scroll"><table class="sl-expense-table"><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Ação</th></tr></thead><tbody id="sl-expenses"></tbody></table></div></section>
<p id="sl-status" role="status" class="note"></p><h2>Histórico de ciclos</h2><div class="scroll"><table><thead><tr><th>Ciclo</th><th>Ativação</th><th>Pausa solicitada</th><th>Estimativa adicional</th><th>Total real cobrado</th><th>Ações</th></tr></thead><tbody id="sl-cycles"></tbody></table></div></article>`;
export const costScript = `
const slToday=()=>new Date(Date.now()-10800000).toISOString().slice(0,10);
const slDate=s=>s?s.split("-").reverse().join("/"):"—";
const slParseBRL=value=>{
 let raw=String(value??"").trim().replaceAll("R$","").replaceAll(" ","");
 if(!raw)return NaN;
 if(raw.includes(",")&&raw.includes("."))raw=raw.split(".").join("").replace(",",".");
 else if(raw.includes(","))raw=raw.replace(",",".");
 const parts=raw.split(".");
 if(parts.length>2||!parts[0]||parts.some((part,i)=>i>0&&(!part||part.length>2)))return NaN;
 if(parts.some(part=>[...part].some(ch=>ch<"0"||ch>"9")))return NaN;
 const n=Number(raw);
 return Number.isFinite(n)?Math.round(n*100):NaN;
};
const slFormatBRL=cents=>(Number(cents)/100).toFixed(2).replace(".",",");
const slCents=id=>slParseBRL(byId(id).value);
const slBindDecimal=id=>{
 const el=byId(id);
 el.addEventListener("blur",()=>{const cents=slParseBRL(el.value);if(Number.isFinite(cents))el.value=slFormatBRL(cents);});
};
let slLoaded=false,slSeq=0,slBusy=false;
const slDirty=new Set();
["sl-monthly","sl-standby","sl-closing","sl-target","sl-credit"].forEach(id=>{
 const el=byId(id);
 el.addEventListener(el.type==="checkbox"||el.type==="number"?"change":"input",()=>slDirty.add(id));
});
byId("sl-date").value=slToday();byId("sl-exp-date").value=slToday();
["sl-monthly","sl-standby","sl-target","sl-amount"].forEach(slBindDecimal);
async function slLoad(){
 const seq=++slSeq;
 try{
 const response=await fetch("/admin/api/starlink-costs?date="+encodeURIComponent(byId("sl-date").value),{cache:"no-store"});
 if(!response.ok)throw Error();
 const {settings:s,quote:q,cycles,expenses,revenue}=await response.json();
 if(seq!==slSeq)return;
 if(!slDirty.has("sl-monthly"))byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";
 if(!slDirty.has("sl-standby"))byId("sl-standby").value=slFormatBRL(s.standby_cents);
 if(!slDirty.has("sl-closing"))byId("sl-closing").value=s.closing_day;
 if(!slDirty.has("sl-target"))byId("sl-target").value=slFormatBRL(s.target_cents);
 if(!slDirty.has("sl-credit"))byId("sl-credit").checked=!!s.credit;
 slLoaded=true;
 const c=cycles.find(x=>x.start_date===q.start_date);
 const previous=cycles.find(x=>x.end_date===q.start_date&&!x.pause_date);
 const unresolved=!c&&!!previous;
 const estimatedCycleCost=c?(c.standby_cents+c.estimate_cents):unresolved?null:(q.estimate_cents+s.standby_cents);
 const actualCycleCost=c?.actual_cents??null;
 const cost=actualCycleCost??estimatedCycleCost;
 const other=expenses.reduce((a,b)=>a+b.amount_cents,0);
 const enteredTarget=slCents("sl-target");
 const targetCents=Number.isInteger(enteredTarget)&&enteredTarget>0?enteredTarget:s.target_cents;
 const accessesFor=cents=>targetCents>0?Math.ceil(Math.max(0,cents)/targetCents):0;
 const alert=new Date(Date.parse(q.end_date)-86400000).toISOString().slice(0,10);
 update("sl-estimate",s.monthly_cents?money(q.estimate_cents):"Configure o plano");
 update("sl-days",q.days+" de "+q.length+" dias do ciclo");
 update("sl-end",slDate(q.end_date));update("sl-alert","Pausar até "+slDate(alert)+", 18h (margem preventiva)");
 update("sl-daily",s.monthly_cents?money(q.estimate_cents/q.days):"—");
 const cal=byId("sl-calendar");cal.replaceChildren();
 const cycleStart=new Date(q.start_date+"T00:00:00Z"),cycleEnd=new Date(q.end_date+"T00:00:00Z");
 const weekday=cycleStart.getUTCDay();
 ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].forEach(label=>{const head=document.createElement("div");head.className="sl-weekday";head.textContent=label;cal.append(head);});
 for(let i=0;i<weekday;i++){const blank=document.createElement("div");blank.className="sl-day-blank";cal.append(blank);}
 const totalDays=Math.round((cycleEnd-cycleStart)/86400000);
 for(let i=0;i<totalDays;i++){
  const dt=new Date(cycleStart.getTime()+i*86400000),iso=dt.toISOString().slice(0,10);
  const remaining=Math.max(0,(cycleEnd-dt)/86400000);
  const base=Math.max(0,s.monthly_cents-(s.credit?s.standby_cents:0));
  const proratedCents=Math.round(base*remaining/totalDays);
  const cents=(iso===byId("sl-date").value&&cost!==null?cost:proratedCents+s.standby_cents)+other;
  const accesses=accessesFor(cents);
  const dom=dt.getUTCDate();
  const level=(dom>=21||dom<=4)?"red":(dom<=14?"orange":"green");
  const cell=document.createElement("button");cell.type="button";cell.className="sl-day sl-day-"+level+(iso===byId("sl-date").value?" selected":"");
  const num=document.createElement("strong");num.textContent=String(dt.getUTCDate());
  const val=document.createElement("span");val.textContent=money(cents);
  const qty=document.createElement("small");qty.textContent=accesses+" acessos";
  cell.append(num,val,qty);
  cell.title="Ativar em "+slDate(iso)+" · "+money(cents)+" · "+accesses+" acessos para empatar";
  cell.onclick=()=>{byId("sl-date").value=iso;slLoad();};
  cal.append(cell);
 }
 const selectedCost=(cost===null?q.estimate_cents+s.standby_cents:cost)+other,selectedAccess=accessesFor(selectedCost);
 update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · valor aproximado a pagar "+money(selectedCost)+" · acesso a "+money(targetCents)+" · ponto de equilíbrio "+selectedAccess+" acessos.");

 update("sl-goal",s.monthly_cents?selectedAccess+" acessos":"—");
 update("sl-revenue",money(revenue));update("sl-cost",estimatedCycleCost===null?"A conferir":money(estimatedCycleCost));update("sl-actual",actualCycleCost===null?"Não informado":money(actualCycleCost));update("sl-other",money(other));update("sl-profit",cost===null?"Pendente de conferência":money(revenue-cost-other));update("sl-payable",cost===null?"A conferir":money(cost+other));update("sl-payable-note",actualCycleCost!==null?"Cobrança real informada + despesas":"Estimativa Starlink + espera + despesas registradas");
 tableRows("sl-expenses",expenses.map(e=>{const action=actionButton("− Remover",()=>{if(confirm("Remover esta despesa: "+e.description+"?"))slPost({action:"delete_expense",id:e.id});});return [slDate(e.expense_date),e.description,money(e.amount_cents),action];}),4,"Sem despesas no ciclo");
 tableRows("sl-cycles",cycles.map(c=>{const actions=document.createElement("div");actions.className="tools";
 actions.append(actionButton("Pausa",()=>{const iso=slToday();const initial=iso.split("-").reverse().join("/");const d=prompt("Data da solicitação de pausa (DD/MM/AAAA)",initial);if(d){const parts=d.trim().split("/");if(parts.length!==3||parts[0].length!==2||parts[1].length!==2||parts[2].length!==4||parts.some(x=>!/^\\d+$/.test(x))){update("sl-status","Use o formato DD/MM/AAAA.");return;}const normalized=parts[2]+"-"+parts[1]+"-"+parts[0];const check=new Date(normalized+"T00:00:00Z");if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,10)!==normalized){update("sl-status","Data inválida. Confira dia, mês e ano.");return;}slPost({action:"pause",start_date:c.start_date,date:normalized});}}),actionButton("Valor real",()=>{const v=prompt("Total cobrado no ciclo em reais (incluindo espera, se houver)","");if(v!==null&&v.trim()&&Number.isFinite(Number(v.replace(",","."))))slPost({action:"actual",start_date:c.start_date,amount_cents:Math.round(Number(v.replace(",","."))*100)});}));
 return [slDate(c.start_date)+" a "+slDate(c.end_date),slDate(c.activation_date),slDate(c.pause_date),money(c.estimate_cents),c.actual_cents===null?"—":money(c.actual_cents),actions];}),6,"Nenhum ciclo registrado");
 }catch{if(seq===slSeq){update("sl-status","Não foi possível consultar os custos. Confira o banco local.");}}
}
async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}if(body.action==="settings"){const verify=await fetch("/admin/api/starlink-costs?date="+encodeURIComponent(byId("sl-date").value),{cache:"no-store"});if(!verify.ok)throw Error("Salvou, mas não foi possível confirmar a leitura da API (HTTP "+verify.status+").");const saved=await verify.json();const v=saved.settings;if(v.monthly_cents!==body.monthly_cents||v.standby_cents!==body.standby_cents||v.closing_day!==body.closing_day||v.target_cents!==body.target_cents||v.credit!==body.credit)throw Error("A API não confirmou os valores enviados. Acesso: "+slFormatBRL(v.target_cents)+"; enviado: "+slFormatBRL(body.target_cents)+".");slDirty.clear();}slLoaded=false;await slLoad();update("sl-status",body.action==="settings"?"Configurações salvas e conferidas com os valores retornados pelo banco.":"Registro salvo.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}
byId("sl-settings").addEventListener("submit",e=>{e.preventDefault();byId("sl-save-settings").click();});
byId("sl-save-settings").onclick=async()=>{
 const monthly=slCents("sl-monthly"),standby=slCents("sl-standby"),target=slCents("sl-target"),closing=Number(byId("sl-closing").value);
 const bad=[["Plano Viagem",monthly,1,100000000],["Modo de espera",standby,0,100000000],["Valor por acesso",target,1,100000000]].find(([,v,min,max])=>!Number.isInteger(v)||v<min||v>max);
 if(bad||!Number.isInteger(closing)||closing<1||closing>28){update("sl-status",bad?"Valor inválido em "+bad[0]+": "+byId(bad[0]==="Plano Viagem"?"sl-monthly":bad[0]==="Modo de espera"?"sl-standby":"sl-target").value+". Use 600,00 ou 5,00.":"Dia de fechamento inválido.");return;}
 ["sl-monthly","sl-standby","sl-target"].forEach(id=>byId(id).value=slFormatBRL(slCents(id)));
 await slPost({action:"settings",monthly_cents:monthly,standby_cents:standby,closing_day:closing,target_cents:target,credit:byId("sl-credit").checked?1:0});
};
byId("sl-date").onchange=slLoad;
let slTargetTimer=null;
byId("sl-target").addEventListener("input",()=>{clearTimeout(slTargetTimer);slTargetTimer=setTimeout(slLoad,400);});
byId("sl-activate").onclick=()=>{if(confirm("Registrar a ativação informada? Isso não altera o plano na Starlink."))slPost({action:"activate",date:byId("sl-date").value});};
byId("sl-expense").onsubmit=e=>{
 e.preventDefault();const amount=slCents("sl-amount");
 if(!Number.isInteger(amount)||amount<1||amount>100000000){update("sl-status","Informe um valor válido, por exemplo 34,50.");return;}
 byId("sl-amount").value=slFormatBRL(amount);
 slPost({action:"expense",date:byId("sl-exp-date").value,description:byId("sl-desc").value,amount_cents:amount});
};
slLoad();setInterval(slLoad,60000);
`;
