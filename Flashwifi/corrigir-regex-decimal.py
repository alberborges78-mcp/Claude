from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
start=s.index('const slParseBRL=')
end=s.index('const slFormatBRL=',start)
block=s[start:end].replace('\\\\','\\')
s=s[:start]+block+s[end:]
p.write_text(s,encoding='utf-8')
print(block)
