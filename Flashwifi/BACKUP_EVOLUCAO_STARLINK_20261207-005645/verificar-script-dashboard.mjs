import { dashboardPage } from "./dashboard.mjs";
import fs from "node:fs";
const html=dashboardPage("nonce");
const start=html.indexOf("<script");
const body=html.indexOf(">",start)+1;
const end=html.indexOf("</script>",body);
const js=html.slice(body,end);
fs.writeFileSync("dashboard-gerado-check.js",js);
console.log({html:html.length,script:js.length,hasOverview:html.includes('id="overview"'),hasPlans:html.includes('Editar planos'),hasCost:js.includes('slLoad')});
