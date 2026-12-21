import { useEffect, useRef, useState } from 'react'

export default function MobilePreview() {
  const [width,setWidth]=useState(390)
  const [de,setDe]=useState(()=>{
    try { return localStorage.getItem('wedding-lang')!=='en' } catch { return true }
  })
  const frame=useRef<HTMLIFrameElement>(null)
  useEffect(()=>{
    const iframe=frame.current!
    const observer=new MutationObserver(sync)
    function sync(){
      const lang=iframe.contentDocument?.documentElement.lang
      if(lang) setDe(lang==='de')
    }
    function listen(){
      observer.disconnect()
      const root=iframe.contentDocument?.documentElement
      if(root) observer.observe(root,{attributes:true,attributeFilter:['lang']})
      sync()
    }
    iframe.addEventListener('load',listen)
    listen()
    return ()=>{observer.disconnect();iframe.removeEventListener('load',listen)}
  },[])
  const url=new URL(location.href)
  url.searchParams.delete('preview')
  const label=de?'Handyansicht':'Mobile preview'
  return <div className="device-preview">
    <div role="group" aria-label={label}>
      <strong>{label}</strong>
      {[375,390,430,0].map(size=><button key={size} className="btn sm"
        aria-pressed={width===size} onClick={()=>setWidth(size)}>
        {size ? size+' px' : 'Desktop'}
      </button>)}
      <small>{de?'Änderungen gelten im geöffneten Plan.':'Edits apply to the open plan.'}</small>
    </div>
    <iframe ref={frame} title={label} src={url.href} style={{width:width || '100%'}}/>
  </div>
}
