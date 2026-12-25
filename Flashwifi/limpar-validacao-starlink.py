from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
line=' const invalid=![["Plano Viagem",monthly,1,100000000],["Modo de espera",standby,0,100000000],["Valor por acesso",target,1,100000000]].find(([,v,min,max])=>Number.isInteger(v)&&v>=min&&v<=max);\n'
assert s.count(line)==1
p.write_text(s.replace(line,''),encoding='utf-8')
print('Removed redundant validation expression.')
