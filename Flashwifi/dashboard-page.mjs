import { costPanel, costScript } from "./starlink-ui.mjs";

export function adminSidebar(page) {
  const tabs = [["overview", "Visão geral"], ["clients", "Clientes e acessos"], ["sales", "Vendas e financeiro"]];
  const links = tabs.map(([id, label]) => page !== "dashboard"
    ? `<a ${page === "events" ? 'class="admin-link" ' : ""}href="/admin/#${id}">${label}</a>`
    : `<button${id === "overview" ? ' class="active"' : ""} data-tab="${id}">${label}</button>`).join("");
  const current = page === "plans" ? ' class="active" aria-current="page"' : ' class="admin-link"';
  return `<aside><div class="brand">FLASH<span> WIFI</span></div><nav aria-label="Navegação">${links}<a${current} href="/admin/plans">Editar planos</a><!--EVENTS_ADMIN_LINK--></nav></aside>`;
}

export const ADMIN_STYLES = `:root{color-scheme:dark;--bg:#080e19;--panel:#101a29;--border:#223046;--muted:#91a2bb;--cyan:#63e5ed;--orange:#ffab4d}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:#ecf3fc;font:16px 'DM Sans',system-ui}button,input,select{font:inherit;color:inherit}button,a,select{cursor:pointer}button,select,input{background:#152238;border:1px solid var(--border);border-radius:9px;padding:10px 13px}button:hover,a:hover{border-color:var(--cyan);color:var(--cyan)}.shell{display:grid;grid-template-columns:230px 1fr;min-height:100vh}aside{border-right:1px solid var(--border);padding:30px 20px;background:#0b1320}.brand{font-size:25px;font-weight:800;letter-spacing:-1px;color:#ffb445}.brand span{color:var(--cyan)}.sub{font-size:13px;color:var(--muted);margin-top:5px}nav{display:grid;gap:7px;margin-top:44px}nav button{text-align:left;border:0;background:transparent;padding:13px}nav button.active{background:#18343e;color:var(--cyan)}aside footer{margin-top:70px;font-size:13px;color:var(--muted);line-height:1.8}.demo{background:#2b251c;color:#ffc577;padding:10px 26px;border-bottom:1px solid #4a3927;font-size:14px}main{padding:30px clamp(18px,3vw,44px);max-width:1600px;margin:auto;width:100%}header{display:flex;justify-content:space-between;gap:18px;align-items:center;margin-bottom:26px}h1{font-size:29px;letter-spacing:-1px;margin:0 0 5px}p{color:var(--muted);margin:0;line-height:1.6}h2{font-size:18px;margin:0}small{color:var(--muted)}.tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.primary{background:var(--cyan);color:#082029;font-weight:700;border-color:var(--cyan)}.status{display:flex;justify-content:space-between;gap:15px;align-items:center;border:1px solid #254341;background:linear-gradient(110deg,#102c2e,#101a29 65%);border-radius:12px;padding:17px 21px;margin-bottom:22px}.led{display:inline-block;width:8px;height:8px;border-radius:50%;background:#76e7a3;margin-right:8px}.mono{font-family:'Space Mono',monospace;font-size:13px}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:15px}.card,.panel{background:var(--panel);border:1px solid var(--border);border-radius:12px}.card{padding:20px}.label{font-size:14px;color:var(--muted)}.number{font-size:31px;font-weight:700;margin:10px 0;letter-spacing:-1px}.hint{font-size:13px;color:var(--muted)}.green{color:#7de7ad}.cyan{color:var(--cyan)}.orange{color:var(--orange)}.grid{display:grid;grid-template-columns:1.65fr 1fr;gap:17px;margin-top:20px}.panel{padding:22px;min-width:0}.panel-head{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:23px}.chart{height:190px;display:flex;align-items:end;gap:9px;padding:18px 4px 0;border-bottom:1px solid var(--border);background:repeating-linear-gradient(to top,transparent 0,transparent 46px,#ffffff08 47px)}.bar{flex:1;position:relative;background:linear-gradient(to top,#237d8b,#69e6e8);border-radius:5px 5px 0 0;min-height:8px}.bar:hover{filter:brightness(1.2)}.bar span{display:none;position:absolute;bottom:100%;font-size:12px;white-space:nowrap;background:#24344b;padding:5px;border-radius:5px}.bar:hover span{display:block}.axis{display:flex;justify-content:space-between;color:var(--muted);font-size:12px;margin-top:10px}.legend{display:flex;gap:25px;margin-top:20px;font-size:14px}.split{display:grid;grid-template-columns:1fr 1fr;gap:15px}.big{font-size:26px;font-weight:700;margin:8px 0}.meter{height:7px;background:#243044;border-radius:10px;overflow:hidden;margin-top:13px}.meter i{display:block;height:100%;background:var(--cyan)}.stats{display:flex;justify-content:space-between;padding-top:18px;margin-top:18px;border-top:1px solid var(--border);font-size:14px}.table-panel{margin-top:20px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;white-space:nowrap;text-align:left;font-size:14px}th{color:var(--muted);font-size:13px;font-weight:500;padding:13px 12px;background:#0c1523}td{padding:16px 12px;border-bottom:1px solid #ffffff09}.device strong{display:block;font-weight:600}.device small{display:block;font-size:12px;margin-top:4px}.badge{font-size:12px;border:1px solid #2b5850;border-radius:6px;padding:4px 7px;color:#8ce6b8;background:#18352e}.badge.pending{color:#ffca7c;background:#362b1d;border-color:#655132}.table-foot{display:flex;justify-content:space-between;align-items:center;margin-top:18px;font-size:13px;color:var(--muted)}.payments{display:grid;gap:14px}.payment{display:flex;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid #ffffff0a}.payment strong{font-size:14px}.payment small{display:block;margin-top:5px;font-size:12px}.right{text-align:right}.plan{margin:20px 0}.plan-label{display:flex;justify-content:space-between;font-size:14px}.note{font-size:12px;line-height:1.7;color:var(--muted);margin-top:20px}section[hidden]{display:none}input{min-width:0}.metric-title{display:flex;gap:6px;align-items:center}.bottom{display:flex;justify-content:space-between;margin-top:25px;color:var(--muted);font-size:12px}
@media(min-width:1500px){.number{font-size:38px}}@media(max-width:1100px){.shell{grid-template-columns:180px 1fr}.cards{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}aside{padding:25px 12px}.tools input{width:150px}}@media(max-width:700px){.shell{display:block}aside{padding:18px;border:0;border-bottom:1px solid var(--border)}.brand{font-size:23px}nav{display:flex;overflow:auto;margin-top:17px;gap:5px}nav button{white-space:nowrap;padding:9px 12px;font-size:14px}aside footer,.sub{display:none}main{padding:22px 15px}header{display:block}.tools{margin-top:15px}h1{font-size:25px}.status{display:block;padding:16px}.status>div+div{margin-top:10px}.cards{gap:10px}.card{padding:15px}.number{font-size:25px}.label{font-size:13px}.panel{padding:17px}.panel-head{flex-wrap:wrap}.demo{padding:10px 16px;font-size:12px}.table-foot{gap:10px}.bottom{display:block;line-height:1.8}.status .mono{font-size:12px}.tools input{width:145px}}
.line-wrap{display:flex;gap:10px;height:200px}.yaxis{width:24px;display:flex;flex-direction:column;justify-content:space-between;color:var(--muted);font-size:12px;padding-bottom:3px}.network-chart{flex:1;min-width:0;background:repeating-linear-gradient(to top,transparent 0,transparent 61px,#ffffff09 62px);border-bottom:1px solid var(--border)}.network-chart svg{display:block;width:100%;height:100%}.ap-details{margin-top:25px;padding-top:20px;border-top:1px solid var(--border)}#period{display:none}body.finance #period{display:block}@media(max-width:700px){.ap-details{grid-template-columns:1fr}.line-wrap{height:160px}.legend{flex-wrap:wrap;gap:10px}}
[hidden]{display:none!important}.admin-link{display:block;color:var(--cyan);padding:12px;text-decoration:none}.axis span{white-space:nowrap}.chart{gap:3px}.chart .bar{min-width:0;flex:1}.panel{min-width:0}#assets{margin-bottom:20px}#network-note,#sales-note{min-height:1.5em}

#overview { display: grid; gap: 20px; }
#overview .cards { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
#overview .card {
  --accent: #8eafff;
  --tint: #1d2c53;
  position: relative;
  min-width: 0;
  border-top: 3px solid var(--accent);
  background: linear-gradient(135deg, var(--tint), var(--panel) 74%);
  display: grid;
  align-content: start;
  gap: 10px;
}
#overview .card.online { --accent: #7de7ad; --tint: #15372f; }
#overview .card.download { --accent: #63e5ed; --tint: #123844; }
#overview .card.upload { --accent: #ffab4d; --tint: #382a24; }
.metric-top { display: flex; align-items: center; gap: 10px; }
.metric-icon {
  color: var(--accent);
  flex: 0 0 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  background: #080e1966;
  font-size: 20px;
}
#overview .card .number { color: var(--accent); font-variant-numeric: tabular-nums; margin: 0; }
#overview .card .hint { line-height: 1.45; }
#assets { margin: 0; }
.asset-state { display: inline-flex; align-items: center; gap: 7px; border-radius: 999px; padding: 5px 9px; font-size: 12px; font-weight: 700; }
.asset-state::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.asset-state.active { color: #8cf0b6; background: #17352b; }
.asset-state.inactive { color: #ffa4a9; background: #3e222d; }
.asset-state.unknown { color: #f4cb83; background: #392f25; }
.asset-detail { display: grid; justify-items: start; gap: 5px; white-space: normal; min-width: 190px; }
.asset-detail small { overflow-wrap: anywhere; }
.asset-detail button { padding: 5px 8px; font-size: 12px; }
#asset-dialog { width: min(430px, 90vw); padding: 22px; background: var(--panel); color: inherit; border: 1px solid var(--border); border-radius: 12px; }
#asset-dialog form, #asset-dialog label { display: grid; gap: 10px; }
#asset-dialog::backdrop { background: #080e19ba; }
@media (max-width: 1250px) { #overview .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 440px) {
  #overview .cards { gap: 10px; }
  #overview .card { padding: 13px; }
  #overview .card .number { font-size: 24px; }
  .metric-top { align-items: flex-start; gap: 7px; }
  .metric-icon { flex-basis: 25px; height: 25px; font-size: 16px; }
}
.manual-filters{margin-bottom:15px}.manual-filters label{display:grid;gap:4px;font-size:13px;color:var(--muted)}.manual-filters input{max-width:100%}.manual-filters .primary{align-self:end}.manual-pagination{display:flex;align-items:center;justify-content:center;gap:10px;width:fit-content;max-width:100%;margin:16px 0 0 auto;padding:6px;background:#155154;border-radius:12px}.manual-pagination button{background:#12454a}.manual-pagination button:disabled{opacity:.45;cursor:default}.manual-pagination output{white-space:nowrap;font-size:13px}.manual-delete{color:#ffc0c6}
.manual-filters .manual-check{display:flex;align-items:center;gap:.45rem;min-height:38px}
.manual-filters button{align-self:end}
#manual-delete-all:disabled{opacity:.45;cursor:default}
#manual-rows tr:nth-child(odd){background:#1a2a40}
#manual-rows tr:nth-child(even){background:#122036}
#manual-rows td{padding:6px 10px}
#manual-rows button{padding:4px 9px;font-size:.85rem}
#manual-rows .manual-delete{padding:3px 7px;font-size:.75rem;border-radius:6px}

/* Starlink financial module */
#sl-panel .cards{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:18px 0 24px}
#sl-panel .card{border:1px solid var(--line,#263445);border-radius:15px;padding:18px 20px;background:linear-gradient(145deg,rgba(24,43,64,.82),rgba(12,24,38,.96));box-shadow:0 8px 24px rgba(0,0,0,.12);min-height:112px}
#sl-panel .card .label{font-size:12px;letter-spacing:.045em;text-transform:uppercase;color:var(--muted,#9aabba)}
#sl-panel .card .big{font-size:clamp(22px,2vw,29px);font-weight:750;letter-spacing:-.035em;margin-top:12px;color:var(--text,#f3f7fb)}
#sl-panel .card small{display:block;margin-top:7px;color:var(--muted,#9aabba);line-height:1.4}
#sl-panel .sl-result{margin-top:20px;padding:24px;border:1px solid rgba(65,160,220,.25);border-radius:18px;background:linear-gradient(135deg,rgba(18,43,66,.96),rgba(12,25,40,.98));}
#sl-panel .sl-result-head{display:flex;justify-content:space-between;align-items:center;gap:22px}
#sl-panel .sl-eyebrow{font-size:10px;font-weight:800;letter-spacing:.14em;color:#65c8f4}
#sl-panel .sl-result h2{margin:6px 0}
#sl-panel .sl-result-head>div:first-child small{color:var(--muted,#a4b4c3)}
#sl-panel .sl-total{min-width:245px;padding:16px 20px;border-radius:14px;background:linear-gradient(135deg,rgba(16,113,151,.28),rgba(15,70,105,.32));border:1px solid rgba(81,192,239,.35)}
#sl-panel .sl-total span,#sl-panel .sl-total small{display:block;color:#b9d9e9;font-size:12px}
#sl-panel .sl-total strong{display:block;font-size:clamp(28px,3vw,38px);line-height:1.25;color:#75d5ff;letter-spacing:-.04em;margin:4px 0}
#sl-panel .sl-breakdown{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:22px}
#sl-panel .sl-metric{padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(160,190,215,.11)}
#sl-panel .sl-metric span{display:block;font-size:12px;color:#aabac9;margin-bottom:8px}
#sl-panel .sl-metric strong{font-size:18px;color:#f0f5f9;font-weight:700}
#sl-panel .sl-metric.sl-profit strong{color:#74d9a4}
#sl-panel .sl-disclaimer{display:block;margin-top:14px;color:#94a8b9;font-size:11px}
#sl-panel .sl-expense-panel{margin-top:16px;padding:22px;border-radius:16px}
#sl-panel .sl-expense-form{align-items:end;gap:12px;margin:14px 0 18px}
#sl-panel .sl-expense-form label{flex:1;min-width:150px}
#sl-panel .sl-expense-form button{min-height:42px;white-space:nowrap}
#sl-panel .sl-expense-table{width:100%}
#sl-panel .sl-expense-table tbody tr:nth-child(even){background:rgba(145,170,195,.045)}
#sl-panel .sl-expense-table td:last-child{width:120px}
#sl-panel .sl-expense-table button{padding:6px 10px;border-radius:8px;border:1px solid rgba(230,100,100,.3);color:#ff9c9c;background:rgba(190,55,55,.09);font-size:12px}
@media(max-width:900px){#sl-panel .cards{grid-template-columns:repeat(2,minmax(0,1fr))}#sl-panel .sl-breakdown{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){#sl-panel .sl-result-head{align-items:stretch;flex-direction:column}#sl-panel .sl-total{min-width:0}#sl-panel .sl-breakdown{grid-template-columns:1fr 1fr}#sl-panel .sl-expense-form{display:grid;grid-template-columns:1fr 1fr}}


/* Starlink financial module */
#sl-panel .cards{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:18px 0 24px}
#sl-panel .card{border:1px solid var(--line,#263445);border-radius:15px;padding:18px 20px;background:linear-gradient(145deg,rgba(24,43,64,.82),rgba(12,24,38,.96));box-shadow:0 8px 24px rgba(0,0,0,.12);min-height:112px}
#sl-panel .card .label{font-size:12px;letter-spacing:.045em;text-transform:uppercase;color:var(--muted,#9aabba)}
#sl-panel .card .big{font-size:clamp(22px,2vw,29px);font-weight:750;letter-spacing:-.035em;margin-top:12px;color:var(--text,#f3f7fb)}
#sl-panel .card small{display:block;margin-top:7px;color:var(--muted,#9aabba);line-height:1.4}
#sl-panel .sl-result{margin-top:20px;padding:24px;border:1px solid rgba(65,160,220,.25);border-radius:18px;background:linear-gradient(135deg,rgba(18,43,66,.96),rgba(12,25,40,.98));}
#sl-panel .sl-result-head{display:flex;justify-content:space-between;align-items:center;gap:22px}
#sl-panel .sl-eyebrow{font-size:10px;font-weight:800;letter-spacing:.14em;color:#65c8f4}
#sl-panel .sl-result h2{margin:6px 0}
#sl-panel .sl-result-head>div:first-child small{color:var(--muted,#a4b4c3)}
#sl-panel .sl-total{min-width:245px;padding:16px 20px;border-radius:14px;background:linear-gradient(135deg,rgba(16,113,151,.28),rgba(15,70,105,.32));border:1px solid rgba(81,192,239,.35)}
#sl-panel .sl-total span,#sl-panel .sl-total small{display:block;color:#b9d9e9;font-size:12px}
#sl-panel .sl-total strong{display:block;font-size:clamp(28px,3vw,38px);line-height:1.25;color:#75d5ff;letter-spacing:-.04em;margin:4px 0}
#sl-panel .sl-breakdown{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:22px}
#sl-panel .sl-metric{padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(160,190,215,.11)}
#sl-panel .sl-metric span{display:block;font-size:12px;color:#aabac9;margin-bottom:8px}
#sl-panel .sl-metric strong{font-size:18px;color:#f0f5f9;font-weight:700}
#sl-panel .sl-metric.sl-profit strong{color:#74d9a4}
#sl-panel .sl-disclaimer{display:block;margin-top:14px;color:#94a8b9;font-size:11px}
#sl-panel .sl-expense-panel{margin-top:16px;padding:22px;border-radius:16px}
#sl-panel .sl-expense-form{align-items:end;gap:12px;margin:14px 0 18px}
#sl-panel .sl-expense-form label{flex:1;min-width:150px}
#sl-panel .sl-expense-form button{min-height:42px;white-space:nowrap}
#sl-panel .sl-expense-table{width:100%}
#sl-panel .sl-expense-table tbody tr:nth-child(even){background:rgba(145,170,195,.045)}
#sl-panel .sl-expense-table td:last-child{width:120px}
#sl-panel .sl-expense-table button{padding:6px 10px;border-radius:8px;border:1px solid rgba(230,100,100,.3);color:#ff9c9c;background:rgba(190,55,55,.09);font-size:12px}
@media(max-width:900px){#sl-panel .cards{grid-template-columns:repeat(2,minmax(0,1fr))}#sl-panel .sl-breakdown{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){#sl-panel .sl-result-head{align-items:stretch;flex-direction:column}#sl-panel .sl-total{min-width:0}#sl-panel .sl-breakdown{grid-template-columns:1fr 1fr}#sl-panel .sl-expense-form{display:grid;grid-template-columns:1fr 1fr}}


#sl-panel .sl-calendar-wrap{margin-top:22px;padding-top:20px;border-top:1px solid rgba(160,190,215,.14)}
#sl-panel .sl-calendar-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:14px}
#sl-panel .sl-calendar-heading h3{margin:5px 0;font-size:17px}
#sl-panel .sl-calendar-heading small{color:#9fb1c1}
#sl-panel .sl-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:#aabac9}
#sl-panel .sl-legend span{display:flex;align-items:center;gap:5px}
#sl-panel .sl-dot{width:8px;height:8px;border-radius:50%;display:inline-block}
#sl-panel .sl-dot-red{background:#e05c5c}#sl-panel .sl-dot-orange{background:#e8a13d}#sl-panel .sl-dot-green{background:#3fbd7a}
#sl-panel .sl-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px}
#sl-panel .sl-day-blank{min-height:1px}
#sl-panel .sl-day{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;padding:9px 3px;border:1px solid rgba(160,190,215,.13);border-radius:10px;color:#eaf2f8;cursor:pointer}
#sl-panel .sl-day strong{font-size:13px}
#sl-panel .sl-day span{font-size:11px;font-weight:700;white-space:nowrap}
#sl-panel .sl-day small{font-size:9px;color:#b7c7d4;white-space:nowrap}
#sl-panel .sl-day-red{background:linear-gradient(145deg,rgba(225,65,75,.38),rgba(130,32,43,.32));border-color:rgba(255,105,115,.72);box-shadow:0 5px 14px rgba(225,55,70,.28),inset 0 1px 0 rgba(255,190,195,.18)}
#sl-panel .sl-day-orange{background:linear-gradient(145deg,rgba(245,145,35,.38),rgba(150,78,18,.32));border-color:rgba(255,170,75,.75);box-shadow:0 5px 14px rgba(245,135,25,.27),inset 0 1px 0 rgba(255,220,175,.18)}
#sl-panel .sl-day-green{background:linear-gradient(145deg,rgba(25,170,110,.38),rgba(12,95,70,.34));border-color:rgba(65,215,155,.72);box-shadow:0 5px 14px rgba(25,185,120,.26),inset 0 1px 0 rgba(175,255,220,.16)}
#sl-panel .sl-day.selected{outline:2px solid #54c7f2;outline-offset:1px;filter:brightness(1.16);box-shadow:0 0 0 2px rgba(84,199,242,.20),0 7px 18px rgba(0,0,0,.28)}
#sl-panel .sl-calendar-selected{margin-top:12px;padding:11px 14px;border-radius:10px;background:rgba(40,132,174,.12);color:#c6e5f3;font-size:12px}
@media(max-width:600px){
#sl-panel .sl-calendar-heading{align-items:flex-start;flex-direction:column}
#sl-panel .sl-calendar-grid{grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;width:100%;min-width:0}
#sl-panel .sl-day,#sl-panel .sl-weekday{min-width:0;max-width:100%;overflow:hidden}
#sl-panel .sl-day{padding:7px 1px;gap:3px;border-radius:7px}
#sl-panel .sl-day strong{font-size:11px;line-height:1.1}
#sl-panel .sl-day span{font-size:clamp(6px,2.1vw,9px);line-height:1.15;white-space:normal;overflow-wrap:anywhere;word-break:break-word;max-width:100%;letter-spacing:-.25px}
#sl-panel .sl-day small{font-size:clamp(6px,1.9vw,8px);line-height:1.1;white-space:normal;overflow-wrap:anywhere;max-width:100%}
#sl-panel .sl-weekday{font-size:9px;padding:4px 0}
}
@media(max-width:380px){
#sl-panel .sl-calendar-grid{gap:2px}
#sl-panel .sl-day{padding:6px 0}
#sl-panel .sl-day span{font-size:6.5px;letter-spacing:-.35px}
#sl-panel .sl-day small{font-size:6px}
}

\n#sl-panel .sl-weekday{padding:5px 0;text-align:center;color:#8fa4b5;font-size:10px;font-weight:700}\n
`;

export const DASHBOARD_HTML = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flash WiFi · Painel administrativo</title>
<style>
${ADMIN_STYLES}</style>
<div class="shell">${adminSidebar("dashboard")}
<main><header><div><h1 id="title">Visão geral</h1></div><div class="tools">
<select id="period" aria-label="Período"><option value="today">Hoje</option><option value="week">Últimos 7 dias</option></select><button id="refresh">Atualizar</button></div></header>
<section id="overview">
<div class="cards">
<article class="card"><div class="metric-top"><span class="metric-icon" aria-hidden="true">◎</span><div class="label">Clientes no hotspot</div></div><div class="number" id="device-count">—</div><div class="hint" id="access-summary"></div></article>
<article class="card online"><div class="metric-top"><span class="metric-icon" aria-hidden="true">◉</span><div class="label">Pontos de acesso</div></div><div class="number" id="ap-count">—</div><div class="hint">APs detectados pela RB</div></article>
<article class="card download"><div class="metric-top"><span class="metric-icon" aria-hidden="true">↓</span><div class="label">Download hoje</div></div><div class="number" id="download">—</div><div class="hint">Volume recebido</div></article>
<article class="card upload"><div class="metric-top"><span class="metric-icon" aria-hidden="true">↑</span><div class="label">Upload hoje</div></div><div class="number" id="upload">—</div><div class="hint">Volume enviado</div></article>
</div>
<article class="panel"><div class="panel-head"><div><h2>Uso da conexão</h2><small>Tráfego nas portas da rede de clientes · últimos 15 minutos</small></div></div>
<div class="line-wrap"><div class="yaxis" id="network-scale"></div><div class="network-chart"><svg id="traffic" viewBox="0 0 720 190" preserveAspectRatio="none" role="img" aria-label="Velocidade real de download e upload em Mbps"></svg></div></div>
<div class="axis"><span>15 min atrás</span><span>10 min atrás</span><span>5 min atrás</span><span>Agora</span></div>
<div class="legend"><span class="cyan" id="download-rate">Download</span><span class="orange" id="upload-rate">Upload</span></div><p class="note" id="network-note" role="status"></p></article>
<article class="panel table-panel" id="assets">
<div class="panel-head"><div><h2>Ativos da rede</h2><small id="heartbeat" role="status">Aguardando telemetria da RB</small></div></div>
<div class="scroll"><table><thead><tr><th>Ativo</th><th>Estado</th><th>IP de gerenciamento</th><th>Detalhes</th></tr></thead><tbody id="asset-rows"></tbody></table></div>
</article>
<dialog id="asset-dialog" aria-labelledby="asset-title">
<form id="asset-form">
<h2 id="asset-title">Editar nome</h2><p id="asset-reference"></p>
<label>Nome do ativo<input id="asset-name" maxlength="80" autocomplete="off" placeholder="Ex.: AP da recepção"></label>
<small>Deixe em branco para usar apenas o nome técnico.</small>
<p id="asset-result" role="status"></p>
<div class="tools"><button id="asset-cancel" type="button">Cancelar</button><button id="asset-save" class="primary" type="submit">Salvar</button></div>
</form>
</dialog>
</section>
<section id="clients" hidden><article class="panel table-panel">
<div class="panel-head"><div><h2>Dispositivos vistos no MikroTik</h2><small id="client-note" role="status"></small></div><div class="tools"><input id="search" aria-label="Buscar dispositivo" placeholder="Buscar nome ou IP"><select id="access-filter" aria-label="Tipo de acesso"><option value="">Todos</option><option value="paid">Autorizado</option><option value="trial">Cortesia</option><option value="portal">No portal</option></select></div></div>
<div class="scroll"><table><thead><tr><th>Dispositivo</th><th>IP</th><th>Acesso</th><th>Tempo restante</th><th>Download</th><th>Upload</th><th>Ações</th></tr></thead><tbody id="client-rows"></tbody></table></div>
</article>
<article class="panel table-panel"><div class="panel-head"><h2>Acessos manuais</h2><small id="manual-note" role="status"></small></div>
<form id="manual-search" class="tools manual-filters">
<label>Data <input id="manual-date" type="date"></label>
<label>Hora <input id="manual-time" type="time"></label>
<label>Dispositivo <input id="manual-query" type="search" maxlength="100" placeholder="Nome ou IP"></label>
<label class="manual-check"><input id="manual-show-all" type="checkbox"> Mostrar todos</label>
<button type="submit" class="primary">Pesquisar</button>
<label class="manual-check"><input id="manual-select-all" type="checkbox"> Selecionar todos</label>
<button id="manual-delete-all" class="manual-delete" type="button" disabled>Excluir tudo</button>
</form>
<p id="manual-feedback" role="status"></p>
<div class="scroll"><table><thead><tr><th>Solicitado em</th><th>Dispositivo</th><th>Duração</th><th>Motivo</th><th>Operador</th><th>Estado</th><th>Ações</th></tr></thead><tbody id="manual-rows"></tbody></table></div>
<div class="manual-pagination" aria-label="Páginas de acessos manuais">
<button id="manual-prev" type="button" disabled>‹ Anterior</button>
<output id="manual-page" aria-live="polite">Página 1 de 1</output>
<button id="manual-next" type="button" disabled>Próxima ›</button>
</div></article>
<dialog id="manual-dialog" aria-labelledby="manual-title" style="max-width: min(440px, 92vw); background: var(--panel); color: inherit; border: 1px solid var(--border); border-radius: 12px; padding: 24px">
<form id="manual-form">
<h2 id="manual-title">Liberar acesso</h2><p id="manual-device"></p>
<div id="manual-fields" style="display: grid; gap: 12px; margin-top: 16px">
<label>Duração <select id="manual-duration"><option value="10">10 minutos</option><option value="60">1 hora</option><option value="custom">Personalizada</option></select></label>
<label id="manual-custom-field" hidden>Minutos <input id="manual-custom" type="number" min="1" max="1440" step="1" value="30"></label>
<label>Motivo (opcional) <input id="manual-reason" maxlength="120" placeholder="Cortesia, teste técnico…"></label>
</div>
<p class="note" id="manual-result" role="status"></p><div class="tools"><button id="manual-cancel" type="button">Cancelar</button><button id="manual-submit" type="submit" class="primary">Liberar</button></div>
</form></dialog>
</section>
<section id="sales" hidden><p class="note" id="sales-note" role="status"></p><div class="cards">
<article class="card"><div class="label">Recebido em Pix</div><div class="number" id="revenue">—</div></article>
<article class="card"><div class="label">Vendas confirmadas</div><div class="number" id="sales-count">—</div></article>
<article class="card"><div class="label">Ticket médio</div><div class="number" id="ticket">—</div></article>
</div><article class="panel"><div class="panel-head"><h2 id="sales-chart-title">Vendas ao longo do dia</h2><a class="admin-link" id="export" href="/admin/exports/sales.csv">Exportar vendas CSV</a></div><div class="chart" id="chart" role="img" aria-label="Valor recebido por período"></div><div class="axis" id="sales-axis"></div></article>
<div class="grid"><article class="panel table-panel"><h2>Últimos pagamentos</h2><div class="scroll"><table><thead><tr><th>Plano</th><th>Horário</th><th>Valor</th></tr></thead><tbody id="payments"></tbody></table></div></article>
<article class="panel table-panel"><h2>Planos mais vendidos</h2><div class="scroll"><table><thead><tr><th>Plano</th><th>Vendas</th></tr></thead><tbody id="top-plans"></tbody></table></div></article></div>${costPanel}</section>
</main></div>
<script nonce="DASHBOARD_NONCE">
const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const mb = bytes => Number.isFinite(bytes) ? number.format(bytes / 1000000) + " MB" : "—";
const money = cents => currency.format(cents / 100);
const update = (id, value) => { byId(id).textContent = value; };
const date = epoch => dateTime.format(epoch * 1000);
const statusLabel = { paid: "Autorizado", trial: "Cortesia", portal: "No portal" };
let currentTab = "overview";
let latestOverview = null;
let refreshing = false;
let salesRequest = 0;

function tableRows(id, data, columns, empty) {
  const body = byId(id);
  if (!data.length) {
    const cell = body.insertRow().insertCell();
    body.replaceChildren(cell.parentElement);
    cell.colSpan = columns;
    cell.textContent = empty;
    return;
  }
  body.replaceChildren(...data.map(row => {
    const tr = document.createElement("tr");
    row.forEach(value => {
      const cell = tr.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? "—";
    });
    return tr;
  }));
}

function renderClients(sample, fresh) {
  const rows = fresh ? sample.clients : [];
  const query = byId("search").value.trim().toLowerCase();
  const filter = byId("access-filter").value;
  const filtered = rows.filter(row => (!filter || row.access === filter) &&
    [row.name, row.ip].some(value => String(value ?? "").toLowerCase().includes(query)));
  update("client-note", fresh ? filtered.length + " exibidos de " + sample.client_count + " vistos no hotspot" : "Aguardando dados recentes da RB");
  tableRows("client-rows", filtered.map(row => {
    const access = openManual(row.client_key);
    let action;
    if (manualReady && access && access.status !== "revoking") {
      action = actionButton("Encerrar acesso", () => openManualDialog(access, true));
    } else if (manualReady && !access && row.access === "portal" && row.client_key) {
      action = actionButton("Liberar acesso", () => openManualDialog(row));
    }
    const remaining = access?.status === "active" ? access.expires_at - Date.now() / 1000 : row.remaining_seconds;
    return [
      row.name || "Dispositivo sem nome", row.ip, manualLabel(access) || statusLabel[row.access],
      remaining > 0 ? Math.ceil(remaining / 60) + " min" : "—",
      mb(row.download_bytes), mb(row.upload_bytes), action
    ];
  }), 7, fresh ? "Nenhum aparelho para este filtro" : "Sem dados recentes");
}

function renderTraffic(points, now, fresh) {
  const rates = points.map(point => ({
    time: point.sampled_at, seconds: point.seconds,
    download: point.download * 8 / point.seconds / 1000000,
    upload: point.upload * 8 / point.seconds / 1000000
  }));
  const max = Math.max(1, Math.ceil(Math.max(0, ...rates.flatMap(row => [row.download, row.upload])) / 3) * 3);
  byId("network-scale").replaceChildren(...(rates.length ? [max, max * 2 / 3, max / 3, 0] : []).map(value => {
    const tick = document.createElement("span");
    tick.textContent = number.format(value);
    return tick;
  }));
  byId("traffic").replaceChildren(...[["download", "#63e5ed"], ["upload", "#ffab4d"]].map(([key, color]) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const commands = rates.map((row, index) => {
      const x = (row.time - (now - 900)) * 720 / 900;
      const y = 188 - row[key] / max * 185;
      const contiguous = rates[index - 1]?.time === row.time - row.seconds;
      return (contiguous ? "L" : "M") + x + " " + y + (contiguous ? "" : " l0.1 0");
    });
    path.setAttribute("d", commands.join(" "));
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", "3");
    path.setAttribute("stroke-linecap", "round");
    return path;
  }));
  const last = rates.at(-1);
  const recent = fresh && last && now - last.time <= 90;
  update("download-rate", "Download" + (recent ? " · " + number.format(last.download) + " Mbps" : ""));
  update("upload-rate", "Upload" + (recent ? " · " + number.format(last.upload) + " Mbps" : ""));
  update("network-note", rates.length ? "Períodos sem amostras aparecem como lacunas." : "O gráfico precisa de duas medições consecutivas da RB.");
}

let editingAsset = null;
let assetNames = new Map();
let assetRevision = 0;

function assetBadge(fresh, active, description) {
  const badge = document.createElement("span");
  badge.className = "asset-state " + (fresh ? (active ? "active" : "inactive") : "unknown");
  badge.textContent = fresh ? description : "Sem dados recentes";
  return badge;
}

function assetDetail(key, name, technical, editable) {
  const detail = document.createElement("div");
  detail.className = "asset-detail";
  const alias = assetNames.get(key);
  if (alias) {
    const heading = document.createElement("strong");
    heading.textContent = alias;
    detail.append(heading);
  }
  if (technical) {
    const description = document.createElement("small");
    description.textContent = technical;
    detail.append(description);
  }
  if (editable) {
    const button = actionButton(alias ? "Editar nome" : "Adicionar nome", () => {
      editingAsset = key;
      update("asset-reference", name);
      update("asset-result", "");
      byId("asset-name").value = assetNames.get(key) || "";
      byId("asset-dialog").showModal();
      byId("asset-name").focus();
    });
    button.setAttribute("aria-label", button.textContent + " · " + name);
    detail.append(button);
  }
  return detail;
}

byId("asset-cancel").onclick = () => byId("asset-dialog").close();
byId("asset-dialog").oncancel = event => {
  if (byId("asset-save").disabled) event.preventDefault();
};
byId("asset-form").onsubmit = async event => {
  event.preventDefault();
  const button = byId("asset-save");
  if (!editingAsset || button.disabled) return;
  button.disabled = true;
  byId("asset-cancel").disabled = true;
  try {
    const response = await fetch("/admin/api/asset-names", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: editingAsset, name: byId("asset-name").value.trim() })
    });
    if (!response.ok) throw new Error();
    const { key, name } = await response.json();
    assetRevision++;
    if (latestOverview) {
      const names = new Map((latestOverview.asset_names || []).map(row => [row.key, row.name]));
      names.set(key, name);
      latestOverview.asset_names = Array.from(names, ([key, name]) => ({ key, name }));
      renderOverview(latestOverview);
    }
    byId("asset-dialog").close();
  } catch {
    update("asset-result", "Não foi possível salvar o nome. Tente novamente.");
  } finally {
    button.disabled = false;
    byId("asset-cancel").disabled = false;
  }
};

function managementIp(key, ip) {
  const isRouter = key === "router";
  if (!isRouter && !key.startsWith("ap:")) return ip;
  if (typeof ip !== "string") return ip;
  const octets = ip.split(".");
  if (octets.length !== 4 || !octets.every(octet =>
    /^[0-9]{1,3}$/.test(octet) && Number(octet) <= 255 && String(Number(octet)) === octet
  )) return ip;

  const link = document.createElement("a");
  link.className = "cyan";
  link.href = (isRouter ? "https://" : "http://") + ip + "/";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = ip;
  return link;
}

function renderOverview(data) {
  const { sample, now, points, totals, asset_names: names } = data;
  const fresh = !!sample && now - sample.sampled_at <= 90;
  const aps = sample?.access_points ?? [{ name: "Grandstream GWN7660E", ip: "10.88.50.250" }];
  const router = sample?.router ?? { name: "FLASH-WIFI", model: "hEX lite", ip: "10.88.10.1" };
  const detected = ap => ap.status === "reachable" || Boolean(ap.link);
  const editable = Array.isArray(names);
  assetNames = new Map((names || []).map(row => [row.key, row.name]));
  const row = (key, label, active, status, ip, technical) => [
    label, assetBadge(fresh, active, status), managementIp(key, ip),
    assetDetail(key, label, technical, editable)
  ];
  const parts = values => values.filter(Boolean).join(" · ");
  update("heartbeat", sample ? "Última leitura em " + date(sample.sampled_at) : "Aguardando telemetria da RB");
  tableRows("asset-rows", [
    row("router", "RB · " + router.name, true, "Ativo", router.ip,
      parts([router.model, router.version, Number.isFinite(router.cpu_percent) ? "CPU " + router.cpu_percent + "%" : ""])),
    ...aps.map(ap => row("ap:" + ap.ip, "AP · " + ap.name, detected(ap),
      ap.status === "reachable" ? "Ativo" : ap.link ? "Detectado · sem ping" : "Inativo", ap.ip,
      parts([ap.link, Number.isInteger(ap.client_count) ? ap.client_count + " associados" : "Associações sem leitura do AP"]))),
    ...(sample?.interfaces ?? []).map(port => row("port:" + port.name, port.name, !!port.running,
      port.running ? "Ativo" : "Inativo", "—", port.comment || "Interface da RB")),
    ...(sample?.neighbors ?? []).map(device => row("neighbor:" + (device.ip || device.name + ":" + device.link),
      device.name, true, "Detectado", device.ip, parts([device.model, device.link])))
  ], 4, "Nenhum ativo");
  update("device-count", fresh ? sample.client_count : "—");
  const count = key => sample.clients.filter(row => row.access === key).length;
  update("access-summary", fresh ? count("paid") + " autorizados · " + count("trial") + " cortesia · " + count("portal") + " no portal" + (sample.client_count > sample.clients.length ? " · lista parcial" : "") : "");
  update("ap-count", fresh ? aps.filter(detected).length + " de " + aps.length : "—");
  update("download", mb(totals?.download));
  update("upload", mb(totals?.upload));
  renderTraffic(points, now, fresh);
  renderClients(sample, fresh);
}

async function refreshOverview() {
  if (refreshing) return;
  refreshing = true;
  const revision = assetRevision;
  try {
    const response = await fetch("/admin/api/overview", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (revision !== assetRevision && latestOverview) data.asset_names = latestOverview.asset_names;
    latestOverview = data;
    renderOverview(data);
  } catch {
    latestOverview = null;
    renderOverview({ sample: null, now: 0, points: [], totals: null });
    update("heartbeat", "Falha ao consultar telemetria");
  } finally {
    refreshing = false;
  }
}

async function refreshSales() {
  const request = ++salesRequest;
  const period = byId("period").value;
  byId("export").href = "/admin/exports/sales.csv?period=" + period;
  update("sales-chart-title", period === "week" ? "Vendas por dia" : "Vendas ao longo do dia");
  update("sales-note", "Consultando pagamentos confirmados…");
  ["revenue", "sales-count", "ticket"].forEach(id => update(id, "—"));
  byId("chart").replaceChildren();
  byId("sales-axis").replaceChildren();
  tableRows("payments", [], 3, "Consultando…");
  tableRows("top-plans", [], 2, "Consultando…");
  try {
    const response = await fetch("/admin/api/sales?period=" + period, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const { totals, series, plans, latest } = await response.json();
    if (request !== salesRequest) return;
    update("revenue", money(totals.revenue));
    update("sales-count", totals.count);
    update("ticket", totals.count ? money(totals.revenue / totals.count) : "—");
    update("sales-note", totals.count ? "Valores brutos recebidos em Pix" : "Nenhum pagamento confirmado no período");
    tableRows("payments", latest.map(row => [row.plan, date(Date.parse(row.confirmed_at.replace(" ", "T") + "Z") / 1000), money(row.amount_cents)]), 3, "Nenhum pagamento no período");
    tableRows("top-plans", plans.map(row => [row.plan, row.count]), 2, "Nenhuma venda no período");
    const labels = period === "today" ? Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0")) :
      Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit"
      }).format(Date.now() - (6 - day) * 86400000));
    const values = new Map(series.map(row => [row.label, row.revenue]));
    const max = Math.max(1, ...values.values());
    byId("chart").replaceChildren(...labels.map(label => {
      const bar = document.createElement("div");
      const value = values.get(label) ?? 0;
      bar.className = "bar";
      bar.style.height = (value ? Math.max(2, value / max * 100) : 0) + "%";
      bar.title = (period === "today" ? label + "h" : label) + " · " + money(value);
      return bar;
    }));
    byId("sales-axis").replaceChildren(...labels.filter((_, index) => period === "week" || index % 4 === 0 || index === 23).map(label => {
      const tick = document.createElement("span");
      tick.textContent = period === "today" ? label + "h" : label;
      return tick;
    }));
  } catch {
    if (request === salesRequest) {
      update("sales-note", "Falha ao consultar as vendas");
      tableRows("payments", [], 3, "Dados indisponíveis");
      tableRows("top-plans", [], 2, "Dados indisponíveis");
    }
  }
}

let manualReady = false;
let manualItems = [];
let manualRequest = null;
let manualLoading = false;
let manualGeneration = 0;
let manualPage = 1;
let manualPages = 1;
let manualFilters = {};
const manualStates = {
  pending: "Aguardando liberação", granting: "Aguardando confirmação da RB", active: "Acesso manual ativo",
  revoking: "Aguardando encerramento", ended: "Encerrado", expired: "Expirado", failed: "Não liberado"
};

function openManual(key) {
  return manualItems.find(item => item.client_key === key &&
    ["pending", "granting", "active", "revoking"].includes(item.status));
}

function manualLabel(item) {
  if (!item) return "";
  if (item.status !== "active") return manualStates[item.status];
  const remaining = Math.max(0, Math.ceil((item.expires_at - Date.now() / 1000) / 60));
  return remaining ? "Acesso manual ativo · " + remaining + " min" : "Prazo encerrado · aguardando RB";
}

function actionButton(label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.onclick = onClick;
  return button;
}

async function deleteManual(item, button) {
  if (!window.confirm("Excluir definitivamente este registro de acesso manual?")) return;
  button.disabled = true;
  update("manual-feedback", "");
  try {
    const response = await fetch("/admin/api/manual-access", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: item.id })
    });
    if (!response.ok) throw new Error();
    update("manual-feedback", "Registro excluído.");
    await refreshManual(true);
  } catch {
    update("manual-feedback", "Não foi possível excluir o registro.");
  } finally {
    button.disabled = false;
  }
}

function manualRowAction(item) {
  if (["pending", "granting", "active"].includes(item.status)) {
    return actionButton("Encerrar acesso", () => openManualDialog(item, true));
  }
  if (!["ended", "expired", "failed"].includes(item.status)) return null;
  const button = actionButton("Excluir", () => deleteManual(item, button));
  button.classList.add("manual-delete");
  return button;
}

async function refreshManual(force = false) {
  if (manualLoading && !force) return;
  const generation = ++manualGeneration;
  manualLoading = true;
  try {
    const params = new URLSearchParams({ ...manualFilters, page: manualPage });
    const response = await fetch("/admin/api/manual-access?" + params, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (generation !== manualGeneration) return;
    manualItems = result.open;
    manualPage = result.page;
    manualPages = result.pages;
    manualReady = true;
    update("manual-note", result.total + (result.total === 1 ? " registro" : " registros"));
    update("manual-page", manualFilters.all ? "Todos os acessos" : "Página " + manualPage + " de " + manualPages);
    byId("manual-prev").disabled = manualPage <= 1;
    byId("manual-next").disabled = manualPage >= manualPages;
    tableRows("manual-rows", result.items.map(item => [
      date(item.created_at), (item.name || "Dispositivo sem nome") + " · " + item.ip,
      item.duration / 60 + " min", item.reason || "—",
      item.operator + (item.end_operator ? " · término por " + item.end_operator : ""),
      manualLabel(item) + (item.error === "client_changed_or_account_exists" ? " · aparelho mudou de estado ou já tem acesso" :
        item.error === "router_unavailable" ? " · RB indisponível" : ""),
      manualRowAction(item)
    ]), 7, "Nenhum acesso manual encontrado");
  } catch {
    if (generation !== manualGeneration) return;
    manualReady = false;
    update("manual-note", "Não foi possível consultar os acessos manuais.");
  } finally {
    if (generation === manualGeneration) {
      manualLoading = false;
      filterClients();
    }
  }
}

const manualSelectAll = byId("manual-select-all");
const manualDeleteAll = byId("manual-delete-all");
manualSelectAll.onchange = () => {
  manualDeleteAll.disabled = !manualSelectAll.checked;
};

manualDeleteAll.onclick = async () => {
  if (!manualSelectAll.checked || !window.confirm(
    "Excluir definitivamente todos os registros finalizados, inclusive os fora do filtro atual?"
  )) return;
  manualSelectAll.disabled = true;
  manualDeleteAll.disabled = true;
  update("manual-feedback", "");
  try {
    const response = await fetch("/admin/api/manual-access", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_all", confirm: true })
    });
    if (!response.ok) throw new Error();
    const { deleted } = await response.json();
    update("manual-feedback", deleted === 1 ? "1 registro excluído." : deleted + " registros excluídos.");
    manualSelectAll.checked = false;
    manualPage = 1;
    await refreshManual(true);
  } catch {
    update("manual-feedback", "Não foi possível excluir os registros.");
  } finally {
    manualSelectAll.disabled = false;
    manualDeleteAll.disabled = !manualSelectAll.checked;
  }
};

const manualSearch = byId("manual-search");
const manualShowAll = byId("manual-show-all");
manualShowAll.onchange = () => {
  if (manualShowAll.checked) {
    for (const id of ["manual-date", "manual-time", "manual-query"]) byId(id).value = "";
  }
  manualSearch.requestSubmit();
};

manualSearch.onsubmit = event => {
  event.preventDefault();
  manualFilters = manualShowAll.checked ? { all: "1" } : {
    date: byId("manual-date").value,
    time: byId("manual-time").value,
    search: byId("manual-query").value.trim()
  };
  manualPage = 1;
  update("manual-feedback", "");
  refreshManual(true);
};
byId("manual-prev").onclick = () => {
  if (manualLoading || manualPage <= 1) return;
  manualPage--;
  refreshManual();
};
byId("manual-next").onclick = () => {
  if (manualLoading || manualPage >= manualPages) return;
  manualPage++;
  refreshManual();
};

function openManualDialog(device, end = false) {
  manualRequest = end ? { id: device.id, action: "end" } :
    { id: crypto.randomUUID(), action: "grant", client_key: device.client_key };
  byId("manual-form").reset();
  byId("manual-custom-field").hidden = true;
  byId("manual-fields").hidden = end;
  update("manual-title", end ? "Encerrar acesso" : "Liberar acesso");
  update("manual-submit", end ? "Encerrar" : "Liberar");
  update("manual-device", (device.name || "Dispositivo sem nome") + " · " + device.ip);
  update("manual-result", "");
  byId("manual-dialog").showModal();
}

byId("manual-duration").onchange = () => {
  byId("manual-custom-field").hidden = byId("manual-duration").value !== "custom";
};
byId("manual-cancel").onclick = () => byId("manual-dialog").close();
byId("manual-form").onsubmit = async event => {
  event.preventDefault();
  const button = byId("manual-submit");
  if (button.disabled || !manualRequest) return;
  const payload = { ...manualRequest };
  if (payload.action === "grant") {
    const selected = byId("manual-duration").value;
    const minutes = selected === "custom" ? byId("manual-custom").valueAsNumber : Number(selected);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      update("manual-result", "Informe de 1 a 1440 minutos.");
      return;
    }
    payload.duration = minutes * 60;
    payload.reason = byId("manual-reason").value.trim();
  }
  button.disabled = true;
  update("manual-result", "Enviando solicitação…");
  try {
    const response = await fetch("/admin/api/manual-access", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
    });
    if (response.status === 409) {
      update("manual-result", "A situação do aparelho mudou. Consulte a lista atualizada.");
      await refreshManual();
      await refreshOverview();
      return;
    }
    if (!response.ok) throw new Error();
    byId("manual-dialog").close();
    await refreshManual();
    await refreshOverview();
  } catch {
    update("manual-result", "Falha ao confirmar a solicitação. Tente novamente.");
  } finally {
    button.disabled = false;
  }
};
setInterval(() => {
  if (currentTab === "clients" && !document.hidden) refreshManual();
}, 5000);

function refreshCurrent() {
  if (currentTab === "sales") refreshSales();
  else {
    refreshOverview();
    if (currentTab === "clients") refreshManual();
  }
}
document.querySelectorAll("[data-tab]").forEach(button => {
  button.onclick = () => {
    currentTab = button.dataset.tab;
    document.body.classList.toggle("finance", currentTab === "sales");
    document.querySelectorAll("[data-tab]").forEach(item => item.classList.toggle("active", item === button));
    ["overview", "clients", "sales"].forEach(id => { byId(id).hidden = id !== currentTab; });
    update("title", button.textContent);
    refreshCurrent();
  };
});
byId("refresh").onclick = refreshCurrent;
byId("period").onchange = refreshSales;
function filterClients() {
  const sample = latestOverview?.sample;
  renderClients(sample, !!sample && Date.now() / 1000 - sample.sampled_at <= 90);
}
byId("search").oninput = filterClients;
byId("access-filter").onchange = filterClients;
renderOverview({ sample: null, now: 0, points: [], totals: null });
const initialTab = location.hash.slice(1);
const target = [...document.querySelectorAll("[data-tab]")].find(button => button.dataset.tab === initialTab);
if (target && initialTab !== "overview") target.click();
else refreshOverview();
setInterval(() => { if (currentTab !== "sales" && !document.hidden) refreshOverview(); }, 30000);
${costScript}
</script>
</html>`;
