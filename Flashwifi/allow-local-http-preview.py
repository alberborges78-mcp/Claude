from pathlib import Path
p=Path('worker.js')
s=p.read_text(encoding='utf-8')
old='  if (protocol !== "https:" || typeof env.FLASH_ADMIN_PASSWORD !== "string" ||'
new='  const localHttpPreview = env.LOCAL_PREVIEW === "true" && protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);\n  if ((protocol !== "https:" && !localHttpPreview) || typeof env.FLASH_ADMIN_PASSWORD !== "string" ||'
assert s.count(old)==1,s.count(old)
backup=Path('worker.js.before-local-http-preview')
if not backup.exists(): backup.write_text(s,encoding='utf-8')
p.write_text(s.replace(old,new),encoding='utf-8')
print('HTTP allowed only for loopback when LOCAL_PREVIEW=true.')
