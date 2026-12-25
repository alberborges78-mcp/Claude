let index=0,timer,items=[],previous='',originX
const land=document.querySelector('#land'),nav=land.querySelector('nav'),frame=document.querySelector('#frame')
function show(i){
 clearTimeout(timer)
 const outgoing=frame.querySelector('video')
 if(outgoing){outgoing.onended=null;outgoing.pause()}
 if(!items.length){frame.replaceChildren();return}
 index=(i+items.length)%items.length
 const item=items[index],node=document.createElement(item.video?'video':'img')
 const next=()=>show(index+1)
 if(item.video){
   node.muted=true;node.defaultMuted=true;node.autoplay=true;node.playsInline=true
   node.preload='metadata'
   if(items.length===1)node.loop=true
   else node.onended=next
 }else{
   node.alt='Mídia do evento '+(index+1)
   if(items.length>1)timer=setTimeout(next,5000)
 }
 node.src=item.src
 frame.replaceChildren(node)
 if(item.video)node.play().catch(()=>{node.controls=true})
 for(const [j,b] of nav.querySelectorAll('button').entries())b.setAttribute('aria-pressed',j===index)
}
land.addEventListener('touchstart',e=>originX=e.touches[0].clientX,{passive:true})
land.addEventListener('touchcancel',()=>{originX=undefined})
land.addEventListener('touchend',e=>{
 const dx=e.changedTouches[0].clientX-originX
 originX=undefined
 if(items.length>1&&Math.abs(dx)>42)show(index+(dx<0?1:-1))
},{passive:true})
export function carousel(e){
 const next=JSON.stringify([e.slides,e.logo])
 if(previous===next)return
 previous=next
 const logo=document.querySelector('#brand')
 logo.hidden=!e.logo
 if(e.logo)logo.src=e.logo
 else logo.removeAttribute('src')
 items=e.slides
 land.classList.toggle('custom',!!items.length)
 nav.replaceChildren()
 if(items.length>1)items.forEach((item,i)=>{
   const b=document.createElement('button')
   b.setAttribute('aria-label','Mídia '+(i+1))
   b.onclick=()=>show(i)
   nav.append(b)
 })
 show(0)
}
