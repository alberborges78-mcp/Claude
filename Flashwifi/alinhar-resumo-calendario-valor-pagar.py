from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old=''' const selectedCost=q.estimate_cents+s.standby_cents+other,selectedAccess=accessesFor(selectedCost);'''
new=''' const selectedCost=(cost===null?q.estimate_cents+s.standby_cents:cost)+other,selectedAccess=accessesFor(selectedCost);'''
assert s.count(old)==1
p.write_text(s.replace(old,new),encoding='utf-8')
print('Selected calendar summary now matches the same payable total shown in Financial Forecast, including a real invoice when present.')
