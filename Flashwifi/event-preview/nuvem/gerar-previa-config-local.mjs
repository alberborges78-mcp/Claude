import fs from 'node:fs'
import {eventAdministration,adminEventsPath} from './admin-eventos.mjs'
const handler=eventAdministration({template:fs.readFileSync(new URL('./admin-eventos.html',import.meta.url),'utf8')})
const page=await handler(new Request('https://portal-config.test'+adminEventsPath))
const output={html:await page.text(),headers:Object.fromEntries(page.headers)}
fs.writeFileSync(new URL('../../backups/portal-config-local-1798059058486/admin-preview.json',import.meta.url),JSON.stringify(output))
