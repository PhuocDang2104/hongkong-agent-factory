import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Copy, Download, MousePointer2, Play, Puzzle, ScanSearch, X } from 'lucide-react'
import { CopyDemo, type Tool } from './CopyDemo'
import { files } from '../mirror/bridge'
import { studioOrigin } from '../origins'
import { guidePreview } from '../deployment'
import developer from '../recorder/learn/chrome/developer-mode-en.png'
import unpacked from '../recorder/learn/chrome/load-unpacked-en.png'
import './extensions.css'

const extensions = 'chrome://extensions'

// Production packages are specific to the requesting Studio origin.
const hk = guidePreview ? studioOrigin : ''
const tools={
  mirror:{name:'Mirror',label:'Find repeated tasks',icon:ScanSearch,url:hk+files.chrome},
  recorder:{name:'Skill Recorder',label:'Record steps to replay',icon:MousePointer2,url:hk+'/downloads/atoms-recorder.zip'},
}
export type ExtensionPanel=Tool|'both'
function InstallSteps({tool,close}:{
  tool:Tool; close:()=>void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [copy,setCopy] = useState<'idle'|'done'|'manual'>('idle')
  const mirror = tool==='mirror'
  const name = mirror ? 'Mirror' : 'Skill Recorder'
  useLayoutEffect(()=>{
    const panel = dialog.current!
    panel.showModal()
    window.addEventListener('popstate',close)
    return ()=>{
      window.removeEventListener('popstate',close)
      panel.close()
    }
  },[close])
  async function copyAddress(){
    try { await navigator.clipboard.writeText(extensions); setCopy('done') }
    catch { setCopy('manual') }
  }
  return <dialog className="mw-install" ref={dialog} aria-labelledby="install-heading"
    onCancel={e=>{e.preventDefault();e.stopPropagation();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="mw-inside">
      <div className="mw-product"><Puzzle/>Chrome {mirror?'120':'116'}+ · Desktop
        <button aria-label="Close instructions" onClick={close}><X/></button>
      </div>
      <h2 id="install-heading">Set up {name}</h2>
      <p className="mw-local">Use this extension with ATOMS Hong Kong.</p>
      <details>
        <summary>{mirror?'What does Mirror see?':'What does Skill Recorder save?'}</summary>
        {mirror ? <>
          <p>You start and stop each session. Website access lets Mirror spot repeated steps across tabs.</p>
          <p>Actions, links and file, sheet and column names stay in Chrome. Mirror skips screenshots, typed text and copied values.</p>
          <p>Requesting AI analysis shares totals. Sending a suggested prompt can also share names and links. The optional desktop helper tracks app usage and time.</p>
        </> : <>
          <p>The extension saves clicks, selections and fixed field values in your browser. Use sample data and check the destination tab before replay.</p>
          <p>To explain a task without the extension, upload a video instead.</p>
        </>}
      </details>
      <ol>
        <li><b>Get the ZIP file</b>
          <p>{mirror ? 'Keep the file zipped.' : 'Unzip it and keep the folder.'}</p>
          <a href={tools[tool].url} download className="tc-link">Download {name}</a>
        </li>
        <li><b>Open Chrome’s Extensions page</b>
          <p>Paste this into a new tab. Turn on <strong>Developer mode</strong>.</p>
          <div className="mw-address">
            <code>{extensions}</code>
            <button onClick={copyAddress}>{copy==='done'?<><Check/>Copied</>:<><Copy/>Copy</>}</button>
          </div>
          {copy==='manual' && <small role="status">Select the address above and copy it manually.</small>}
          <img src={developer} alt="Developer mode switch at the top right of Chrome’s Extensions page"/>
        </li>
        <li><b>{mirror?'Drop the ZIP onto that page':'Choose Load unpacked'}</b>
          {!mirror && <img src={unpacked} alt="Load unpacked on the left of the toolbar"/>}
          <p>{mirror?'Return to Mirror setup and choose when to start recording.'
            :'Select the unzipped folder. Return to ATOMS to check the connection.'}</p>
        </li>
      </ol>
      <div className="mw-actions">
        <button onClick={close}>Back to extensions</button>
      </div>
    </div>
  </dialog>
}

export function Extensions({entry,close}:{entry:ExtensionPanel;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [instructions,install]=useState<Tool>()
  const [watch,preview]=useState<Tool|undefined>(entry==='both'?undefined:entry)
  useLayoutEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    return ()=>modal.close()
  },[])
  useLayoutEffect(()=>{
    if(watch && !instructions) dialog.current?.querySelector('.cp-story')?.scrollIntoView({block:'nearest'})
  },[watch,instructions])
  return <dialog className="tour-card tour-files" ref={dialog} aria-labelledby="tc-files-title"
    onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();close()}}>
    <h2 id="tc-files-title">Chrome extensions</h2>
    <p>Optional tools for ATOMS Hong Kong.</p>
    <button className="tc-close" onClick={close} aria-label="Close extensions"><X/></button>
    {(['mirror','recorder'] as const).map(id=>{
      const {name,label,icon:Icon,url}=tools[id]
      return <div className="tc-item" key={id}>
        <div className="tc-line">
          <Icon aria-hidden="true"/>
          <div><b>{name}</b><span>{label}</span></div>
          <a className="tc-download" aria-label={'Download '+name} href={url} download>
            <Download/><span>Download</span>
          </a>
        </div>
        <div className="tc-options">
          <button aria-label={(watch===id?'Hide ':'Watch ')+name+' example'} aria-expanded={watch===id}
            onClick={()=>preview(watch===id?undefined:id)}><Play/>{watch===id?'Hide example':'Watch example'}</button>
          <button aria-label={'How to install '+name} onClick={()=>install(id)}>How to install</button>
        </div>
        {watch===id && !instructions && <CopyDemo tool={id}/>}
      </div>
    })}
    <button className="tc-blue" onClick={close}>Done</button>
    {instructions && <InstallSteps tool={instructions} close={()=>install(undefined)}/>}
  </dialog>
}
