import type {ComponentProps} from 'react'
import {SharedAssistant} from '../SharedAssistant'
import {useLanguage} from '../language'
import {Pip} from '../recorder/workspace/Pip'
import {AgentDialog} from './ReviewAgent'
import './drawer.css'

export function PipButton({open}:{open:()=>void}){
  const {t}=useLanguage()
  const label=t('Mở trợ lý','Open assistant')
  return <button type="button" className="pa-pip-button" onClick={open} title={label}
    aria-haspopup="dialog" aria-label={label}><Pip motion="idle"/></button>
}
export function AssistantDrawer(props:ComponentProps<typeof SharedAssistant>&{close:()=>void}){
  const {t}=useLanguage()
  return <AgentDialog label={t('Trợ lý cá nhân','Personal assistant')} className="pa-drawer" close={props.close}>
    <SharedAssistant {...props}/>
  </AgentDialog>
}
