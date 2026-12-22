import { useRef, type ReactNode } from 'react'
import { Lightbulb, X } from 'lucide-react'
import { useStore } from '../store'

export default function Ideas({children,title}:{children:(close:()=>void)=>ReactNode;title:string}) {
  const {lang}=useStore()
  const ref=useRef<HTMLDialogElement>(null)
  const close=()=>ref.current?.close()
  return <>
    <button className="btn idea-button" type="button" onClick={()=>ref.current?.showModal()}>
      <Lightbulb size={17}/>{lang==='de'?'Ideen':'Ideas'}
    </button>
    <dialog className="chapter-ideas" aria-label={title} ref={ref}>
      <div className="view-head"><h3>{title}</h3>
        <button className="btn" aria-label={lang==='de'?'Schließen':'Close'} onClick={close}><X size={18}/></button>
      </div>
      {children(close)}
    </dialog>
  </>
}
