import React, { useState } from 'react';
import { useMusic } from '../contexts/MusicContext';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from './ui/dialog';
import { defaults, frequencies, recommended } from '../services/playerEffects';
import '../../styles/PlayerEffects.css';
export function PlayerEffects(){
 const {effects,setEffects,currentSong}=useMusic();const [open,setOpen]=useState(false);const unavailable=currentSong?.provider==='spotify';
 return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><button className="player-action-button effects-entry">自定义音效{effects.enabled?' · ON':''}</button></DialogTrigger><DialogContent className="effects-dialog"><DialogTitle>自定义音效</DialogTitle><DialogDescription>十段均衡器 · 实时调整听感</DialogDescription>
 <div className="effects-toolbar"><span>{unavailable?'Spotify 播放暂不支持音效处理':'均衡器与音效'}</span><button role="switch" aria-checked={effects.enabled} disabled={unavailable} onClick={()=>setEffects({...effects,enabled:!effects.enabled})} className={effects.enabled?'effects-on':''}>{effects.enabled?'ON':'OFF'}</button></div>
 <div className="effects-bands">{frequencies.map((f,i)=><label key={f}><output>{effects.bands[i]>0?'+':''}{effects.bands[i]} dB</output><input aria-label={`${f} Hz 增益`} type="range" min="-12" max="12" step="1" value={effects.bands[i]} onChange={e=>setEffects({...effects,bands:effects.bands.map((v,j)=>i===j?+e.target.value:v)})}/><span>{f>=1000?`${f/1000}k`:f}</span></label>)}</div>
 <div className="effects-extras">{([['fidelity','高保真度'],['bass','超重低音'],['reverb','混响强度'],['surround','环绕强度'],['dynamics','动态推进'],['balance','声道平衡']] as const).map(([key,label])=><label key={key}><span>{label}<output>{effects[key]}{key==='balance'?'':'%'}</output></span><input aria-label={label} type="range" min={key==='balance'?-100:0} max="100" value={effects[key]} onChange={e=>setEffects({...effects,[key]:+e.target.value})}/></label>)}</div>
 <footer><button onClick={()=>setEffects({...defaults,enabled:effects.enabled})}>重置</button><button className="effects-recommend" disabled={unavailable} onClick={()=>setEffects({...defaults,enabled:true,bands:[...recommended],bass:14,reverb:14})}>站主推荐</button></footer>
 </DialogContent></Dialog>;
}
