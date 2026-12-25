import {useState,type ReactNode} from 'react'
import {FileSpreadsheet,Bold,Grid3X3,PaintBucket,Sigma,Italic,Search,Star,Underline,Undo2,Redo2} from 'lucide-react'
import {useLanguage} from '../../language'

export function useSheetStyle(){
  const [scale,zoom]=useState(100)
  const [size,resize]=useState(11)
  const [bold,weight]=useState(false),[italic,slant]=useState(false),[underlined,underline]=useState(false)
  const [starred,star]=useState(false),[grid,lines]=useState(true)
  const [font,choose]=useState('Arial')
  const [menu,display]=useState('')
  const [highlight,paint]=useState(false)
  return {scale,zoom,size,resize,bold,weight,italic,slant,underlined,underline,starred,star,grid,lines,font,choose,menu,display,highlight,paint}
}

type Props={
  style:ReturnType<typeof useSheetStyle>;title:string;name?:string;rename:(text?:string)=>void;saveName:(text:string)=>void
  pause:()=>void;goTo:(id:string)=>void;data:[string,()=>void][];action:ReactNode;extra:ReactNode
  undo:(redo:boolean)=>void;canUndo:boolean;canRedo:boolean
}

export function SheetToolbar({style,title,name,rename,saveName,pause,goTo,data,action,extra,undo,canUndo,canRedo}:Props){
  const {t}=useLanguage()
  const {scale,zoom,size,resize,bold,weight,italic,slant,underlined,underline,starred,star,grid,lines,font,choose,menu,display,highlight,paint}=style
  const menus:[string,[string,()=>void][]][]=[
    [t('Tệp','File'),[[t('Đổi tên','Rename'),()=>document.querySelector<HTMLInputElement>('.sheet-name')?.select()],
      [t('Đánh dấu sao','Star file'),()=>star(!starred)]]],
    [t('Chỉnh sửa','Edit'),[[t('Sửa công thức','Edit formula'),()=>goTo('rule')],
      [t('Đến dòng nhập','Go to input row'),()=>goTo('invoice')]]],
    [t('Xem','View'),[[t('Đường lưới','Gridlines'),()=>lines(!grid)],['100%',()=>zoom(100)]]],
    [t('Định dạng','Format'),[[t('In đậm','Bold'),()=>weight(!bold)],[t('In nghiêng','Italic'),()=>slant(!italic)],
      [t('Gạch chân','Underline'),()=>underline(!underlined)]]],
    [t('Dữ liệu','Data'),data]
  ]
  return <>
    <div className="sheet-top">
      <FileSpreadsheet/>
      <div className="sheet-document">
        <div><input className="sheet-name" aria-label={t('Tên bảng tính','File name')} onFocus={pause} value={title} maxLength={64}
          onChange={e=>rename(e.target.value)} onBlur={()=>{if(name!==undefined)saveName(name.trim());rename(undefined)}}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
          <button title={t('Đánh dấu sao','Star file')} aria-pressed={starred} onClick={()=>star(!starred)}>
            <Star fill={starred?'#fabc04':'none'}/></button></div>
        <nav onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))display('')}}
          onKeyDown={e=>{if(e.key==='Escape')display('')}}>
          {menus.map(([name,items])=><div key={name}>
            <button aria-expanded={menu===name} onClick={()=>{pause();display(menu===name?'':name)}}>{name}</button>
            {menu===name&&<div>{items.map(([text,action])=><button key={text} onClick={()=>{display('');action()}}>{text}</button>)}</div>}
          </div>)}
        </nav>
      </div>
      {action}
      <i className="msg-avatar self">AN</i>
    </div>
    <div className="sheet-tools">
      <button title={t('Hoàn tác','Undo')} onClick={()=>undo(false)} disabled={!canUndo}><Undo2/></button>
      <button title={t('Làm lại','Redo')} onClick={()=>undo(true)} disabled={!canRedo}><Redo2/></button>
      <button title={t('Đến dòng nhập','Go to input row')} onClick={()=>goTo('invoice')}><Search/></button>
      <span/>
      <select aria-label={t('Thu phóng','Zoom')} value={scale} onChange={e=>zoom(+e.target.value)}>
        {[80,90,100,110,125,150].map(v=><option key={v} value={v}>{v}%</option>)}
      </select>
      <span/>
      <select aria-label={t('Phông chữ','Font')} value={font} onChange={e=>choose(e.target.value)}>
        {['Arial','Verdana','Georgia','monospace'].map(v=><option key={v}>{v}</option>)}
      </select>
      <span/>
      <button title={t('Giảm cỡ chữ','Decrease font size')} disabled={size<=8} onClick={()=>resize(size-1)}>−</button>
      <output>{size}</output>
      <button title={t('Tăng cỡ chữ','Increase font size')} disabled={size>=17} onClick={()=>resize(size+1)}>+</button>
      <span/>
      <button title={t('In đậm','Bold')} aria-pressed={bold} onClick={()=>weight(!bold)}><Bold/></button>
      <button title={t('In nghiêng','Italic')} aria-pressed={italic} onClick={()=>slant(!italic)}><Italic/></button>
      <button title={t('Gạch chân','Underline')} aria-pressed={underlined} onClick={()=>underline(!underlined)}><Underline/></button>
      <button title={t('Tô màu','Highlight')} aria-pressed={highlight} onClick={()=>paint(!highlight)}><PaintBucket/></button>
      <span/>
      <button title={t('Đường lưới','Gridlines')} aria-pressed={grid} onClick={()=>lines(!grid)}><Grid3X3/></button>
      <span/>
      <button title={t('Sửa công thức','Edit formula')} onClick={()=>goTo('rule')}><Sigma/></button>
      {extra}
    </div>
  </>
}
