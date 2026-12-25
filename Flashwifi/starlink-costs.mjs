const DAY=86400000;
export function validDate(s){return typeof s==="string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s && s>="2000-01-01" && s<="2099-12-31";}
export function quote(date,monthly,standby=3600,credit=false,closing=21){
 if(!validDate(date)||!Number.isInteger(closing)||closing<1||closing>28)throw Error("invalid_date");
 const d=new Date(date), y=d.getUTCFullYear(), m=d.getUTCMonth();
 const start=Date.UTC(y,m-(d.getUTCDate()<closing?1:0),closing);
 const end=Date.UTC(y,m+(d.getUTCDate()>=closing?1:0),closing);
 const days=(end-d.getTime())/DAY, length=(end-start)/DAY;
 return {start_date:new Date(start).toISOString().slice(0,10),end_date:new Date(end).toISOString().slice(0,10),days,length,estimate_cents:Math.round(Math.max(0,monthly-(credit?standby:0))*days/length)};
}
const integer=(v,min=0,max=100000000)=>Number.isInteger(v)&&v>=min&&v<=max;
export async function costsAdmin(request,db,url,json){
 const settings=await db.prepare("SELECT * FROM starlink_settings WHERE id=1").first();
 if(request.method==="GET"){
 const date=url.searchParams.get("date")||new Date(Date.now()-10800000).toISOString().slice(0,10);
 if(!validDate(date))return json({error:"invalid_date"},400);
 const q=quote(date,settings.monthly_cents,settings.standby_cents,!!settings.credit,settings.closing_day);
 const [cycles,expenses,revenue]=await Promise.all([
 db.prepare("SELECT * FROM starlink_cycles ORDER BY start_date DESC LIMIT 120").all(),
 db.prepare("SELECT * FROM operational_expenses WHERE expense_date>=? AND expense_date<? ORDER BY expense_date DESC").bind(q.start_date,q.end_date).all(),
 db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS revenue FROM payments WHERE status='confirmed' AND confirmed_at>=? AND confirmed_at<?").bind(q.start_date+" 03:00:00",q.end_date+" 03:00:00").first()]);
 return json({settings,quote:q,cycles:cycles.results,expenses:expenses.results,revenue:revenue.revenue});
 }
 if(request.method!=="POST")return json({error:"method"},405);
 if(request.headers.get("Origin")!==url.origin)return json({error:"origin"},403);
 let b;try{b=await request.json()}catch{return json({error:"invalid_json"},400)}
 if(!b||typeof b!=="object")return json({error:"invalid"},400);
 if(b.action==="settings"){
 if(!integer(b.monthly_cents,1)||!integer(b.standby_cents)||!integer(b.target_cents,1)||!integer(b.closing_day,1,28)||![0,1].includes(b.credit))return json({error:"invalid_settings"},400);
 await db.prepare("UPDATE starlink_settings SET monthly_cents=?,standby_cents=?,closing_day=?,credit=?,target_cents=? WHERE id=1").bind(b.monthly_cents,b.standby_cents,b.closing_day,b.credit,b.target_cents).run();
 }else if(b.action==="activate"){
 if(!validDate(b.date)||!settings.monthly_cents)return json({error:"invalid_activation"},400);
 const q=quote(b.date,settings.monthly_cents,settings.standby_cents,!!settings.credit,settings.closing_day);
 await db.prepare("INSERT OR IGNORE INTO starlink_cycles(start_date,activation_date,end_date,monthly_cents,standby_cents,credit,estimate_cents) VALUES(?,?,?,?,?,?,?)").bind(q.start_date,b.date,q.end_date,settings.monthly_cents,settings.standby_cents,settings.credit,q.estimate_cents).run();
 }else if(b.action==="pause"||b.action==="actual"){
 if(!validDate(b.start_date))return json({error:"invalid_cycle"},400);
 const c=await db.prepare("SELECT * FROM starlink_cycles WHERE start_date=?").bind(b.start_date).first();
 if(!c)return json({error:"cycle_not_found"},404);
 if(b.action==="pause"){
 if(!validDate(b.date)||b.date<c.activation_date||b.date>=c.end_date)return json({error:"invalid_pause"},400);
 await db.prepare("UPDATE starlink_cycles SET pause_date=? WHERE start_date=?").bind(b.date,b.start_date).run();
 }else{
 if(!integer(b.amount_cents))return json({error:"invalid_amount"},400);
 await db.prepare("UPDATE starlink_cycles SET actual_cents=? WHERE start_date=?").bind(b.amount_cents,b.start_date).run();
 }
 }else if(b.action==="delete_expense"){
 if(typeof b.id!=="string"||!b.id.trim()||b.id.length>80)return json({error:"invalid_expense_id"},400);
 const result=await db.prepare("DELETE FROM operational_expenses WHERE id=?").bind(b.id).run();
 if(!result.meta?.changes)return json({error:"expense_not_found"},404);
 }else if(b.action==="expense"){
 if(!validDate(b.date)||typeof b.description!=="string"||!b.description.trim()||b.description.length>160||!integer(b.amount_cents,1))return json({error:"invalid_expense"},400);
 await db.prepare("INSERT INTO operational_expenses(id,expense_date,description,amount_cents) VALUES(?,?,?,?)").bind(crypto.randomUUID(),b.date,b.description.trim(),b.amount_cents).run();
 }else return json({error:"invalid_action"},400);
 return json({ok:true});
}
