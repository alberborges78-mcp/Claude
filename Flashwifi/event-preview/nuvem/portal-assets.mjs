const MAX_BYTES=153600;
const ALLOWED=new Set(['image/webp','image/jpeg','image/png']);
export function validateAssetMetadata(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Mídia inválida.');
  const {mimeType,sizeBytes,width,height,position}=input;
  if(!ALLOWED.has(mimeType))throw Error('Formato não permitido.');
  if(!Number.isInteger(sizeBytes)||sizeBytes<1||sizeBytes>MAX_BYTES)throw Error('A imagem deve ter até 150 KB.');
  if(width!==960||height!==320)throw Error('A imagem deve ter dimensão 960 × 320.');
  if(!Number.isInteger(position)||position<0||position>2)throw Error('Posição inválida.');
  return {mimeType,sizeBytes,width,height,position};
}
function u24le(b,o){return b[o]|(b[o+1]<<8)|(b[o+2]<<16)}
function jpegSize(b){
  let p=2;
  while(p+4<b.length){
    if(b[p++]!==0xff)continue;
    let marker=b[p++];while(marker===0xff)marker=b[p++];
    if(marker===0xd8||marker===0xd9||marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
    if(p+2>b.length)break;
    const len=(b[p]<<8)|b[p+1];if(len<2||p+len>b.length)break;
    if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
      if(len<7)return null;
      return {height:(b[p+3]<<8)|b[p+4],width:(b[p+5]<<8)|b[p+6]};
    }
    p+=len;
  }
  return null;
}
export function inspectImageBytes(input){
  const b=input instanceof Uint8Array?input:new Uint8Array(input);
  if(b.length<12||b.length>MAX_BYTES)throw Error('Arquivo vazio ou acima de 150 KB.');
  let mimeType,dimensions;
  if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47&&b[4]===0x0d&&b[5]===0x0a&&b[6]===0x1a&&b[7]===0x0a){
    mimeType='image/png';dimensions={width:(b[16]<<24)|(b[17]<<16)|(b[18]<<8)|b[19],height:(b[20]<<24)|(b[21]<<16)|(b[22]<<8)|b[23]};
  }else if(b[0]===0xff&&b[1]===0xd8){mimeType='image/jpeg';dimensions=jpegSize(b);}
  else if(String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'){
    mimeType='image/webp';let p=12;dimensions=null;
    while(p+8<=b.length){
      const kind=String.fromCharCode(...b.slice(p,p+4)),size=b[p+4]|(b[p+5]<<8)|(b[p+6]<<16)|(b[p+7]<<24);
      if(size<0||p+8+size>b.length)break;
      const d=p+8;
      if(kind==='VP8X'&&size>=10)dimensions={width:1+u24le(b,d+4),height:1+u24le(b,d+7)};
      else if(kind==='VP8 '&&size>=10&&b[d+3]===0x9d&&b[d+4]===0x01&&b[d+5]===0x2a)dimensions={width:((b[d+7]<<8)|b[d+6])&0x3fff,height:((b[d+9]<<8)|b[d+8])&0x3fff};
      else if(kind==='VP8L'&&size>=5&&b[d]===0x2f){dimensions={width:1+(((b[d+2]&0x3f)<<8)|b[d+1]),height:1+(((b[d+4]&0x0f)<<10)|(b[d+3]<<2)|((b[d+2]&0xc0)>>6))};}
      if(dimensions)break;p+=8+size+(size&1);
    }
  }else throw Error('O conteúdo não corresponde a PNG, JPEG ou WebP.');
  if(!dimensions||dimensions.width!==960||dimensions.height!==320)throw Error('A imagem precisa ter dimensão real de 960 × 320.');
  return {mimeType,sizeBytes:b.length,width:dimensions.width,height:dimensions.height};
}
export function makeAssetObjectKey(eventId,assetId){
  if(typeof eventId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(eventId))throw Error('Evento inválido.');
  if(typeof assetId!=='string'||!/^[a-f0-9-]{16,64}$/i.test(assetId))throw Error('Identificador de mídia inválido.');
  return 'events/'+eventId+'/'+assetId;
}
export function publicAssetHeaders({mimeType,etag}={}){
  if(!ALLOWED.has(mimeType))throw Error('Formato não permitido.');
  const headers=new Headers({'Content-Type':mimeType,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=31536000, immutable'});
  if(typeof etag==='string'&&etag.length<=256)headers.set('ETag',etag);
  return headers;
}
