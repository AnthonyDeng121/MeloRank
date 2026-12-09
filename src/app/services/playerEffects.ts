import { useState } from 'react';
export const frequencies = [31,62,125,250,500,1000,2000,4000,8000,16000];
export const recommended = [10,6,-3,2,-2,1,-3,3,7,10];
export type Effects = { enabled: boolean; bands: number[]; bass: number; reverb: number; fidelity: number; surround: number; dynamics: number; balance: number };
export const defaults: Effects = { enabled:false, bands:frequencies.map(()=>0), bass:0,reverb:0,fidelity:0,surround:0,dynamics:0,balance:0 };
let graph: ReturnType<typeof createGraph> | undefined;
function createGraph(audio: HTMLAudioElement) {
 const ctx = new AudioContext(); const source = ctx.createMediaElementSource(audio);
 const input = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), convolver = ctx.createConvolver(), pan = ctx.createStereoPanner(), compressor = ctx.createDynamicsCompressor();
 const filters = frequencies.map(f=>{ const n=ctx.createBiquadFilter(); n.type='peaking'; n.frequency.value=f; n.Q.value=1.4; return n; });
 const delay=ctx.createDelay(.1), space=ctx.createGain(); delay.delayTime.value=.025;
 const bass=ctx.createBiquadFilter(); bass.type='lowshelf'; bass.frequency.value=100;
 const high=ctx.createBiquadFilter(); high.type='highshelf'; high.frequency.value=6000;
 const buffer=ctx.createBuffer(2,ctx.sampleRate*1.5,ctx.sampleRate);
 for(let c=0;c<2;c++){const data=buffer.getChannelData(c);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,3);}
 convolver.buffer=buffer;
 source.connect(input); let tail: AudioNode=input; for(const node of [...filters,bass,high,compressor,pan]){tail.connect(node);tail=node;}
 const limiter=ctx.createDynamicsCompressor(); limiter.threshold.value=-1; limiter.knee.value=0; limiter.ratio.value=20; limiter.attack.value=.003; limiter.release.value=.1; limiter.connect(ctx.destination);
 tail.connect(delay).connect(space).connect(limiter);
 tail.connect(dry).connect(limiter);tail.connect(convolver).connect(wet).connect(limiter);
 return {limiter,space,ctx,filters,bass,high,compressor,pan,input,dry,wet};
}
export function applyEffects(audio: HTMLAudioElement, settings: Effects) {
 if(!graph && !settings.enabled)return;
 graph ||= createGraph(audio); const g=graph, on=settings.enabled;
 const set=(param:AudioParam,value:number)=>param.setTargetAtTime(value,g.ctx.currentTime,0.025);
 g.filters.forEach((n,i)=>set(n.gain,on?settings.bands[i]:0));
 set(g.bass.gain,on?settings.bass*0.12:0);set(g.high.gain,on?settings.fidelity*0.06:0);
 // Keep unity input gain; the output limiter handles peaks after all effects are mixed.
 set(g.input.gain,1);
 set(g.limiter.ratio,on?20:1);
 set(g.space.gain,on?settings.surround/100*.25:0);
 set(g.wet.gain,on?settings.reverb/100*.5:0);set(g.dry.gain,1);
 set(g.pan.pan,on?settings.balance/100:0);set(g.compressor.threshold,on?-24*settings.dynamics/100:0);set(g.compressor.ratio,on?1+settings.dynamics/100*7:1);
 void g.ctx.resume();
}
export function useEffectSettings(){return useState<Effects>(()=>{try{const s=JSON.parse(localStorage.getItem('melorank-effects')||'null');return s && Array.isArray(s.bands)&&s.bands.length===10?{...defaults,...s,enabled:false}:defaults;}catch{return defaults;}});}
