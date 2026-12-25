from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old='const estimatedCycleCost=c?(c.standby_cents+c.estimate_cents):unresolved?null:s.standby_cents;'
new='const estimatedCycleCost=c?(c.standby_cents+c.estimate_cents):unresolved?null:(q.estimate_cents+s.standby_cents);'
assert s.count(old)==1,s.count(old)
p.write_text(s.replace(old,new),encoding='utf-8')
print('Projected payable now uses selected activation date estimate plus standby.')
