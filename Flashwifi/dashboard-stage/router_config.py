from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
p=ROOT/'iniciar-hotspot-producao.py'
src=p.read_text(encoding='utf-8-sig')
ns={'__file__':str(p),'__name__':'dashboard_config'}
exec(compile(src[:src.index('if not token or not ping(token):')],str(p),'exec'),ns)
a=ns['router']
