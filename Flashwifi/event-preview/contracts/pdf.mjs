// Uma lista de operações por página alimenta tanto a prévia SVG quanto o PDF.
const cp={'–':150,'—':151,'•':149,'“':147,'”':148,'’':146,'…':133,'€':128}
function binaryText(s){
  return Array.from(s,c=>String.fromCharCode(cp[c]??(c.charCodeAt(0)<=255?c.charCodeAt(0):63))).join('').replace(/[()\\]/g,'\\$&')
}
export function encodePDF(pages,images){
  const objects=['','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>','']
  const add=s=>objects.push(s)
  const refs=images.map(img=>{
    const bytes=atob(img.src.split(',')[1])
    return add('<< /Type /XObject /Subtype /Image /Width '+img.w+' /Height '+img.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n'+bytes+'\nendstream')
  })
  const kids=pages.map(ops=>{
    let stream=''
    for(const o of ops){
      const y=842-o.y
      if(o.image!==undefined)stream+='q '+o.w+' 0 0 '+o.h+' '+o.x+' '+(y-o.h)+' cm /Im'+o.image+' Do Q\n'
      else if(o.line)stream+='0.77 0.82 0.87 RG 0.65 w '+o.x+' '+y+' m 551 '+y+' l S\n'
      else stream+='BT '+(o.accent?'0.01 0.34 0.40':'0.08 0.14 0.22')+' rg /F'+(o.bold?2:1)+' '+o.size+' Tf '+o.x+' '+y+' Td ('+binaryText(o.text)+') Tj ET\n'
    }
    const id=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
    return add('<< /Type /Page /Parent 4 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 2 0 R /F2 3 0 R >> /XObject << '+refs.map((r,i)=>'/Im'+i+' '+r+' 0 R').join(' ')+' >> >> /Contents '+id+' 0 R >>')
  })
  objects[0]='<< /Type /Catalog /Pages 4 0 R >>'
  objects[3]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(n=>n+' 0 R').join(' ')+'] >>'
  let out='%PDF-1.4\n',xref='0000000000 65535 f \n'
  objects.forEach((s,i)=>{xref+=String(out.length).padStart(10,'0')+' 00000 n \n';out+=(i+1)+' 0 obj\n'+s+'\nendobj\n'})
  out+='xref\n0 '+(objects.length+1)+'\n'+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF'
  return Uint8Array.from(out,c=>c.charCodeAt(0))
}
