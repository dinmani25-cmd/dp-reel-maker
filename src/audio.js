export async function denoiseBuffer(buf,ctx){
  const sr=buf.sampleRate,oc=new OfflineAudioContext(1,buf.length,sr),s=oc.createBufferSource();s.buffer=buf;
  const hp=oc.createBiquadFilter(),lp=oc.createBiquadFilter();hp.type='highpass';hp.frequency.value=100;lp.type='lowpass';lp.frequency.value=7500;
  s.connect(hp);hp.connect(lp);lp.connect(oc.destination);s.start();
  const d=(await oc.startRendering()).getChannelData(0).slice(),win=Math.round(sr*.02),n=Math.floor(d.length/win),rms=new Float32Array(n);
  for(let k=0;k<n;k++){let q=0;for(let j=0;j<win;j++){const x=d[k*win+j];q+=x*x}rms[k]=Math.sqrt(q/win)}
  const sorted=Array.from(rms).sort((a,b)=>a-b),floor=sorted[Math.floor(n*.15)]||0,thr=Math.max(floor*2.8,.004);
  const aA=1-Math.exp(-1/(sr*.005)),aR=1-Math.exp(-1/(sr*.08));let g=0,hold=0,peak=0;
  for(let k=0;k<n;k++){
    if(rms[k]>thr)hold=10;else if(hold>0)hold--;
    const t=hold>0?1:.015;
    for(let j=0;j<win;j++){g+=(t-g)*(t>g?aA:aR);const i=k*win+j;d[i]*=g;const a=Math.abs(d[i]);if(a>peak)peak=a}
  }
  const k2=peak>0?Math.min(6,.9/peak):1;for(let i=0;i<d.length;i++)d[i]*=k2;
  const out=ctx.createBuffer(1,d.length,sr);out.copyToChannel(d,0);return out;
}

