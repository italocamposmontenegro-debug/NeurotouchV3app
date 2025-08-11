(function(){
'use strict';
const $ = (s)=>document.querySelector(s);
const nowISO = ()=>new Date().toISOString();
const logs=[]; const log=(task,metric,val,unit,params={})=>logs.push({ts:nowISO(),task,metric,val,unit,params});

// Permission & live scope
let havePerm=false, Hz=0;
const hzEl=$('#hz'), accEl=$('#acc'), gyroEl=$('#gyro'), permState=$('#permState');
const scope=$('#scope'), sctx=scope.getContext('2d'); let sData=[];
function resize(){ if(scope){ [scope.width,scope.height]=[scope.clientWidth,180]; } } resize(); addEventListener('resize',resize);
const toneEl=$('#tone'); const beep=()=>{ try{ toneEl.currentTime=0; toneEl.play().catch(()=>{});}catch(e){} };

$('#btnPerm')?.addEventListener('click', async ()=>{
  try{
    if(typeof DeviceMotionEvent!=='undefined' && typeof DeviceMotionEvent.requestPermission==='function'){
      const st=await DeviceMotionEvent.requestPermission(); havePerm=(st==='granted');
    } else { havePerm=true; }
  }catch(e){ havePerm=false; }
  permState.textContent='Estado: '+(havePerm?'concedido':'denegado');
});

let lastT=performance.now(), nSamp=0, bucketT=performance.now();
window.addEventListener('devicemotion',(e)=>{
  if(!havePerm || !scope) return;
  const a=e.accelerationIncludingGravity||e.acceleration||{x:0,y:0,z:0};
  const g=e.rotationRate||{alpha:0,beta:0,gamma:0};
  const t=performance.now(); const dt=(t-lastT)/1000; lastT=t; nSamp++;
  if(t-bucketT>1000){ Hz = nSamp/((t-bucketT)/1000); nSamp=0; bucketT=t; if(hzEl) hzEl.textContent=Hz.toFixed(1)+' Hz'; }
  const mag=Math.sqrt((a.x||0)**2+(a.y||0)**2+(a.z||0)**2);
  if(accEl) accEl.textContent=`${(a.x||0).toFixed(2)}, ${(a.y||0).toFixed(2)}, ${(a.z||0).toFixed(2)}`;
  if(gyroEl) gyroEl.textContent=`β ${(g.beta||0).toFixed(1)}, γ ${(g.gamma||0).toFixed(1)}`;
  sData.push(mag); if(sData.length>512) sData.shift();
  sctx.clearRect(0,0,scope.width,scope.height);
  sctx.beginPath(); for(let i=0;i<sData.length;i++){ const x=i*(scope.width/512); const y=scope.height*0.5 - (sData[i]*8); sctx.lineTo(x,y); }
  sctx.strokeStyle='#2a5bd7'; sctx.lineWidth=2; sctx.stroke();
},{passive:true});

// ---------- TEMBLOR ----------
const trPlot=$('#trPlot'); const trctx=trPlot? trPlot.getContext('2d') : null;
function trResize(){ if(trPlot){ [trPlot.width,trPlot.height]=[trPlot.clientWidth,180]; } } trResize(); addEventListener('resize',trResize);
let trRun=false, trBuf=[], trHz=50;
function bpFilterFactory(fs){ const HP=2, LP=15; const a_hp=Math.exp(-2*Math.PI*HP/fs); const a_lp=Math.exp(-2*Math.PI*LP/fs); let yhp=0, ylp=0; return (x)=>{ yhp = a_hp*yhp + (1-a_hp)*x; const y = x - yhp; ylp = a_lp*ylp + (1-a_lp)*y; return ylp; }; }
function estimatePeakFreq(samples, fs){ let crossings=0; for(let i=1;i<samples.length;i++){ if( (samples[i-1]<=0 && samples[i]>0) || (samples[i-1]>=0 && samples[i]<0) ) crossings++; } const T=samples.length/fs; return crossings/(2*T); }
function relPowerBand(raw, bp){ const m=raw.reduce((a,b)=>a+b,0)/raw.length; const vt=raw.reduce((a,b)=>a+(b-m)*(b-m),0)/raw.length; const mb=bp.reduce((a,b)=>a+b,0)/bp.length; const vb=bp.reduce((a,b)=>a+(b-mb)*(b-mb),0)/bp.length; return vt>0? 100*vb/vt : 0; }

$('#trStart')?.addEventListener('click', ()=>{
  if(!havePerm){ alert('Primero otorga permiso en la pestaña Permiso.'); return; }
  trRun=true; $('#trStart').disabled=true; $('#trStop').disabled=false; trBuf=[]; trHz=(Hz||50);
});
$('#trStop')?.addEventListener('click', ()=>{ trRun=false; $('#trStart').disabled=false; $('#trStop').disabled=true; });

window.addEventListener('devicemotion',(e)=>{
  if(!trRun || !trctx) return;
  const a=e.accelerationIncludingGravity||e.acceleration||{x:0,y:0,z:0};
  const mag=Math.sqrt((a.x||0)**2+(a.y||0)**2+(a.z||0)**2);
  trBuf.push(mag); if(trBuf.length>trHz*10) trBuf.shift();
  trctx.clearRect(0,0,trPlot.width,trPlot.height);
  trctx.beginPath(); for(let i=0;i<trBuf.length;i++){ const x=i*(trPlot.width/Math.max(1,trBuf.length-1)); const y=trPlot.height*0.5 - trBuf[i]*8; trctx.lineTo(x,y); }
  trctx.strokeStyle='#3db10f'; trctx.lineWidth=2; trctx.stroke();
},{passive:true});

setInterval(()=>{
  if(!trRun || trBuf.length<Math.max(16, trHz*2)) return;
  const fs=trHz||50; const bp=bpFilterFactory(fs); const band = trBuf.map(bp);
  const f0 = estimatePeakFreq(band.slice(-Math.min(band.length, fs*3)), fs);
  const pRel = relPowerBand(trBuf, band);
  const mb=band.reduce((a,b)=>a+b,0)/band.length; const vb=band.reduce((a,b)=>a+(b-mb)*(b-mb),0)/band.length;
  $('#trFp').textContent = (isFinite(f0)? f0.toFixed(2):'—')+' Hz';
  $('#trPow').textContent = (isFinite(pRel)? pRel.toFixed(1):'—')+' %';
  $('#trVar').textContent = isFinite(vb)? vb.toFixed(3):'—';
  log('tremor','freq_pico_hz', Number((isFinite(f0)? f0:0).toFixed(3)),'Hz',{});
  log('tremor','potencia_3_12_pct', Number((isFinite(pRel)? pRel:0).toFixed(2)),'%',{});
  log('tremor','var_intra_bloque', Number((isFinite(vb)? vb:0).toFixed(5)),'u2',{});
}, 900);

// ---------- AMPLITUD–VELOCIDAD ----------
const amPlot=$('#amPlot'); const amctx=amPlot? amPlot.getContext('2d') : null;
function amResize(){ if(amPlot){ [amPlot.width,amPlot.height]=[amPlot.clientWidth,180]; } } amResize(); addEventListener('resize',amResize);
let amRun=false, angle=0, lastTime=null, vpkList=[], rangeList=[], lastSign=0, cycStartAngle=null, cycVpk=0;
function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }

$('#amStart')?.addEventListener('click', ()=>{ if(!havePerm){ alert('Primero otorga permiso en la pestaña Permiso.'); return; } amRun=true; $('#amStart').disabled=true; $('#amStop').disabled=false; angle=0; lastTime=null; vpkList=[]; rangeList=[]; lastSign=0; cycStartAngle=null; cycVpk=0; });
$('#amStop')?.addEventListener('click', ()=>{ amRun=false; $('#amStart').disabled=false; $('#amStop').disabled=true; });

window.addEventListener('devicemotion',(e)=>{
  if(!amRun || !amctx) return;
  const g=e.rotationRate||{beta:0,gamma:0};
  const axis=$('#amAxis').value; const dps=(axis==='beta'?(g.beta||0):(g.gamma||0));
  const t=performance.now(); const dt= lastTime? (t-lastTime)/1000 : 0; lastTime=t;
  angle += dps*dt; angle = clamp(angle,-720,720);
  const thr = parseFloat($('#amThresh').value||'30'); const sign = Math.abs(dps) >= thr ? (dps>0? 1:-1) : 0;
  if(sign!=0){ cycVpk = Math.max(cycVpk, Math.abs(dps)); }
  if(lastSign==0 && sign!=0){ cycStartAngle = angle; }
  if(lastSign!=0 && sign==0 && cycStartAngle!=null){
    const r = Math.abs(angle - cycStartAngle);
    rangeList.push(r); vpkList.push(cycVpk); cycStartAngle=null; cycVpk=0;
    if(rangeList.length>40){ rangeList.shift(); vpkList.shift(); }
    const meanR = rangeList.reduce((a,b)=>a+b,0)/rangeList.length;
    const sdR = Math.sqrt(rangeList.reduce((a,b)=>a+(b-meanR)*(b-meanR),0)/Math.max(1,rangeList.length-1));
    const cv = meanR>0? (100*sdR/meanR):0;
    $('#amRange').textContent = meanR? meanR.toFixed(1)+' °':'—';
    $('#amVpk').textContent = vpkList.length? (vpkList.reduce((a,b)=>a+b,0)/vpkList.length).toFixed(0)+' °/s':'—';
    $('#amCV').textContent = isFinite(cv)? cv.toFixed(1)+' %':'—';
    log('amplitud','rango_deg', Number((meanR||0).toFixed(3)),'deg',{});
    log('amplitud','vel_pico_med_deg_s', Number(((vpkList.reduce((a,b)=>a+b,0)/Math.max(1,vpkList.length))||0).toFixed(2)),'deg/s',{});
    log('amplitud','cv_rango_pct', Number((cv||0).toFixed(2)),'%',{});
  }
  lastSign=sign;

  if(!window.__amData){ window.__amData={ang:[],spd:[]}; }
  const D=window.__amData; D.ang.push(angle); D.spd.push(dps);
  if(D.ang.length>512){ D.ang.shift(); D.spd.shift(); }
  amctx.clearRect(0,0,amPlot.width,amPlot.height);
  amctx.beginPath(); for(let i=0;i<D.ang.length;i++){ const x=i*(amPlot.width/512); const y=amPlot.height*0.5 - D.ang[i]; amctx.lineTo(x,y); }
  amctx.strokeStyle='#2a5bd7'; amctx.lineWidth=2; amctx.stroke();
  amctx.beginPath(); for(let i=0;i<D.spd.length;i++){ const x=i*(amPlot.width/512); const y=amPlot.height*0.5 - D.spd[i]*0.5; amctx.lineTo(x,y); }
  amctx.strokeStyle='#3db10f'; amctx.lineWidth=1.5; amctx.stroke();
},{passive:true});

// ---------- RITMO ----------
const rhPlot=$('#rhPlot'); const rhctx=rhPlot? rhPlot.getContext('2d'):null; const rhFlash=$('#rhFlash');
function rhResize(){ if(rhPlot){ [rhPlot.width,rhPlot.height]=[rhPlot.clientWidth,180]; } } rhResize(); addEventListener('resize',rhResize);
let rhRun=false, rhTimer=null, beatTimes=[], moveTimes=[], rhT0=0, rhPeriod=1000;
function nearestBeatDiff(t){ if(beatTimes.length<1) return null; // ms
  // beatTimes are spaced by period; find k nearest
  const last=beatTimes[beatTimes.length-1]; const first=beatTimes[0];
  if(t<first) return t-first;
  const k = Math.round((t-first)/rhPeriod); const b = first + k*rhPeriod; return t-b;
}
function rhythmStats(){
  if(moveTimes.length<3 || beatTimes.length<2) return {mean:null, sd:null, on: null};
  const diffs = moveTimes.map(t=>nearestBeatDiff(t)).filter(x=>x!==null);
  if(!diffs.length) return {mean:null, sd:null, on:null};
  const mean = diffs.reduce((a,b)=>a+b,0)/diffs.length;
  const sd = Math.sqrt(diffs.reduce((a,b)=>a+(b-mean)*(b-mean),0)/diffs.length);
  const on = 100*diffs.filter(d=>Math.abs(d)<=80).length/diffs.length;
  return {mean, sd, on};
}

$('#rhStart')?.addEventListener('click', ()=>{
  if(!havePerm){ alert('Primero otorga permiso en la pestaña Permiso.'); return; }
  rhRun=true; $('#rhStart').disabled=true; $('#rhStop').disabled=false;
  beatTimes=[]; moveTimes=[];
  const bpm = Math.max(30, Math.min(180, parseInt($('#rhBpm').value||'60',10)));
  rhPeriod = 60000/bpm; rhT0=performance.now();
  if(rhTimer) clearInterval(rhTimer);
  rhTimer=setInterval(()=>{
    const t=performance.now(); beatTimes.push(t);
    if(rhFlash){ rhFlash.style.background='#2a5bd7'; setTimeout(()=>rhFlash.style.background='transparent',80); }
    if($('#rhClick').value==='on') beep();
    if(beatTimes.length>1024) beatTimes.shift();
  }, rhPeriod);
});
$('#rhStop')?.addEventListener('click', ()=>{ rhRun=false; $('#rhStart').disabled=false; $('#rhStop').disabled=true; clearInterval(rhTimer); rhTimer=null; });

window.addEventListener('devicemotion',(e)=>{
  if(!rhRun || !rhctx) return;
  const g=e.rotationRate||{beta:0,gamma:0};
  const axis=$('#rhAxis').value; const dps=(axis==='beta'?(g.beta||0):(g.gamma||0));
  const thr = parseFloat($('#rhThresh').value||'25');
  const t=performance.now();
  // peak detection: when |dps| crosses threshold from below -> event
  if(Math.abs(dps)>=thr && Math.abs(dps)<=thr*1.2){ // narrow band to reduce repeats
    moveTimes.push(t); if(moveTimes.length>2048) moveTimes.shift();
    const d = nearestBeatDiff(t); if(d!==null){
      log('ritmo','desfase_ms', Math.round(d),'ms',{bpm:$('#rhBpm').value, axis});
    }
  }
  // draw live: beats vs motion
  rhctx.clearRect(0,0,rhPlot.width,rhPlot.height);
  // draw beats as vertical lines
  rhctx.strokeStyle='#444'; rhctx.beginPath();
  const now=performance.now(); const W=rhPlot.width; const windowMs=4000;
  const left=now-windowMs;
  beatTimes.forEach(bt=>{
    if(bt>=left){ const x = (bt-left)/windowMs*W; rhctx.moveTo(x,0); rhctx.lineTo(x,rhPlot.height); }
  });
  rhctx.lineWidth=1; rhctx.stroke();
  // draw movement events
  rhctx.fillStyle='#3db10f';
  moveTimes.forEach(mt=>{
    if(mt>=left){ const x=(mt-left)/windowMs*W; rhctx.fillRect(x-2,rhPlot.height*0.2,4,rhPlot.height*0.6); }
  });
},{passive:true});

setInterval(()=>{
  if(!rhRun) return;
  const s = rhythmStats();
  $('#rhMean').textContent = (s.mean==null?'—':Math.round(s.mean))+' ms';
  $('#rhSD').textContent   = (s.sd==null?'—':Math.round(s.sd))+' ms';
  $('#rhOn').textContent   = (s.on==null?'—':s.on.toFixed(0))+' %';
  if(s.mean!=null){ log('ritmo','desfase_medio_ms', Math.round(s.mean),'ms',{}); }
  if(s.sd!=null){ log('ritmo','sd_desfase_ms', Math.round(s.sd),'ms',{}); }
  if(s.on!=null){ log('ritmo','porc_onbeat', Number(s.on.toFixed(1)),'%',{}); }
}, 1200);

// ---------- SWAY ----------
const swPlot=$('#swPlot'); const swctx=swPlot? swPlot.getContext('2d'):null;
function swResize(){ if(swPlot){ [swPlot.width,swPlot.height]=[swPlot.clientWidth,180]; } } swResize(); addEventListener('resize',swResize);
let swRun=false, pitch=0, roll=0, lastTS=null, pathLen=0; const SWBUF=[];
function pushSw(p,r){ SWBUF.push({p,r}); if(SWBUF.length>800) SWBUF.shift(); }

$('#swStart')?.addEventListener('click', ()=>{
  if(!havePerm){ alert('Primero otorga permiso en la pestaña Permiso.'); return; }
  swRun=true; $('#swStart').disabled=true; $('#swStop').disabled=false; pitch=0; roll=0; lastTS=null; pathLen=0; SWBUF.length=0;
});
$('#swStop')?.addEventListener('click', ()=>{ swRun=false; $('#swStart').disabled=false; $('#swStop').disabled=true; });

window.addEventListener('devicemotion',(e)=>{
  if(!swRun || !swctx) return;
  const g=e.rotationRate||{beta:0,gamma:0}; // deg/s
  const t=performance.now(); const dt = lastTS? (t-lastTS)/1000 : 0; lastTS=t;
  pitch += (g.beta||0)*dt; roll += (g.gamma||0)*dt;
  pushSw(pitch, roll);
  if(SWBUF.length>1){
    const a=SWBUF[SWBUF.length-2], b=SWBUF[SWBUF.length-1];
    pathLen += Math.hypot(b.p-a.p, b.r-a.r);
  }
  // draw path (2D)
  swctx.clearRect(0,0,swPlot.width,swPlot.height);
  swctx.beginPath();
  for(let i=0;i<SWBUF.length;i++){
    const x = swPlot.width*0.5 + SWBUF[i].r; // roll → x
    const y = swPlot.height*0.5 - SWBUF[i].p; // pitch → y
    if(i===0) swctx.moveTo(x,y); else swctx.lineTo(x,y);
  }
  swctx.strokeStyle='#2a5bd7'; swctx.lineWidth=2; swctx.stroke();
},{passive:true});

setInterval(()=>{
  if(!swRun || SWBUF.length<10) return;
  // RMS
  const mp = SWBUF.reduce((a,b)=>a+b.p,0)/SWBUF.length;
  const mr = SWBUF.reduce((a,b)=>a+b.r,0)/SWBUF.length;
  const rp = Math.sqrt(SWBUF.reduce((a,b)=>a+(b.p-mp)*(b.p-mp),0)/SWBUF.length);
  const rr = Math.sqrt(SWBUF.reduce((a,b)=>a+(b.r-mr)*(b.r-mr),0)/SWBUF.length);
  const rms = Math.hypot(rp, rr);
  // Elliptical area (covariance-based): area ≈ π * sqrt(λ1*λ2) ; approximate with cov matrix determinant
  let sp=0,sr=0,spr=0;
  for(const v of SWBUF){ sp+=(v.p-mp)*(v.p-mp); sr+=(v.r-mr)*(v.r-mr); spr+=(v.p-mp)*(v.r-mr); }
  sp/=SWBUF.length; sr/=SWBUF.length; spr/=SWBUF.length;
  const det = sp*sr - spr*spr; const area = Math.max(0, Math.PI*Math.sqrt(Math.max(0,det)));
  $('#swRms').textContent = rms.toFixed(1)+' °';
  $('#swPath').textContent = pathLen.toFixed(0)+' °';
  $('#swArea').textContent = area.toFixed(1)+' u²';
  log('sway','rms_deg', Number(rms.toFixed(2)),'deg',{});
  log('sway','path_deg', Number(pathLen.toFixed(1)),'deg',{});
  log('sway','area_u2', Number(area.toFixed(2)),'u2',{});
}, 1000);

// ---------- Export CSV ----------
$('#btnExport')?.addEventListener('click', ()=>{
  if(!logs.length){ alert('No hay datos en esta sesión.'); return; }
  const head=['timestamp','tarea','metrica','valor','unidad','params'];
  const rows=logs.map(l=>[l.ts,l.task,l.metric,l.val,l.unit,JSON.stringify(l.params)]);
  const csv=[head.join(','),...rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(','))].join('\n');
  const blob=new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download='neurotouch_v3_full.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),2000);
});
})();