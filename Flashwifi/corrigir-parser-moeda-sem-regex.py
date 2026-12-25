from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
start=s.index('const slParseBRL=value=>{')
end=s.index('\n};',start)+3
new='''const slParseBRL=value=>{
 let raw=String(value??"").trim().replaceAll("R$","").replaceAll(" ","");
 if(!raw)return NaN;
 if(raw.includes(",")&&raw.includes("."))raw=raw.split(".").join("").replace(",",".");
 else if(raw.includes(","))raw=raw.replace(",",".");
 const parts=raw.split(".");
 if(parts.length>2||!parts[0]||parts.some((part,i)=>i>0&&(!part||part.length>2)))return NaN;
 if(parts.some(part=>[...part].some(ch=>ch<"0"||ch>"9")))return NaN;
 const n=Number(raw);
 return Number.isFinite(n)?Math.round(n*100):NaN;
};'''
s=s[:start]+new+s[end:]
p.write_text(s,encoding='utf-8')
print('BRL parser replaced without regex backslash escapes.')
