(async function(){
  const TY=__Y__, RAW=__M__, TM=RAW%100, WIN=Math.floor(RAW/100);
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const P=m=>{if(window.Android&&Android.progress)Android.progress(m)};
  const done=(ok,v)=>{ if(window.Android){ ok?Android.result(JSON.stringify(v)):Android.error(String(v)); } return {ok:ok,v:v}; };
  const MON={Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
  const DATE=/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})/;
  const g=async u=>{const r=await fetch(u,{credentials:'include'});if(!r.ok)throw new Error('HTTP '+r.status);return r.text()};
  const txt=n=>(n.textContent||'').replace(/\s+/g,' ').trim();
  const dom=h=>new DOMParser().parseFromString(h,'text/html');
  try{
    if(!/\/interpreter/.test(location.pathname))return done(false,'Nie si prihlásený do Magny.');
    const key=TY*12+TM;
    // 1) list of completed bookings, newest first, 25 per page
    const items=new Map();
    await Promise.all(['complete','cancelled'].map(async tab=>{
    let page=1,stop=false;
    while(!stop&&page<=120){
      P('Magna: zoznam, strana '+page+'…');
      const d=dom(await g('/interpreter/bookings?tab='+tab+'&page='+page));
      const links=[...d.querySelectorAll('a[href]')].filter(a=>/\/bookings\/(\d+)\/view/.test(a.getAttribute('href')));
      if(!links.length)break;
      let newer=0,inMonth=0,older=0;
      links.forEach(a=>{
        const id=a.getAttribute('href').match(/\/bookings\/(\d+)\/view/)[1];
        let n=a,dm=null;
        for(let i=0;i<8&&n&&!dm;i++){n=n.parentElement;if(n)dm=txt(n).match(DATE)}
        if(!dm)return;
        const k=(+dm[3])*12+MON[dm[2]];
        if(k===key){inMonth++;items.set(id,{id:id,tab:tab,d:+dm[1],m:MON[dm[2]],y:+dm[3]})}
        else if(k>key)newer++;else older++;
      });
      if(inMonth===0&&older>0&&newer===0)stop=true;
      if(older>=links.length)stop=true;
      page++;
      await sleep(30);
    }
    }));
    // 2) amounts on each booking page
    const list=[...items.values()];
    let recent=list;
    if(WIN>0){const t0=new Date(),cut=new Date(t0.getFullYear(),t0.getMonth(),t0.getDate()-WIN).getTime();recent=list.filter(it=>new Date(it.y,it.m-1,it.d).getTime()>=cut)}
    const sessions=[],zero=[];let missing=0,i=0;
    const worker=async()=>{
      while(i<recent.length){
        const it=recent[i++];
        try{
          const t=txt(dom(await g('/interpreter/bookings/'+it.id+'/view')).body);
          const pay=t.match(/Payable amount\s*([\d.,]+)\s*GBP/);
          const st=(t.match(/Status\s*(Complete|Cancelled|Scheduled|In progress)/)||[])[1];
          const dm=t.match(/Booking date\/time\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})/);
          const pv=pay?parseFloat(pay[1].replace(/,/g,'')):0;
          const lm=t.match(/Language\s*([A-Za-z]+(?: [A-Za-z]+)*?)\s*\(/);const am=t.match(/Actual duration\s*([\d.]+)\s*minutes/);const dm0=t.match(/(?:^|[^A-Za-z])Duration\s*([\d.]+)\s*minutes/);const mv=am?Math.round(parseFloat(am[1])*100)/100:(st==='Complete'&&dm0?Math.round(parseFloat(dm0[1])*100)/100:0);
          if(pay&&(!st||st==='Complete'||(st==='Cancelled'&&pv>0))){
            const day=dm?{d:+dm[1],m:MON[dm[2]],y:+dm[3]}:it;
            sessions.push({date:String(day.d).padStart(2,'0')+'/'+String(day.m).padStart(2,'0')+'/'+day.y,pay:pv,min:mv,lang:lm?lm[1]:'',noAct:(st==='Complete'&&!am),ref:it.id,cancelled:st==='Cancelled'});
          }else if(st==='Cancelled'||(pay&&pv===0))zero.push(it.id);else if(!pay)missing++;
        }catch(e){missing++}
        P('Magna: '+(sessions.length+zero.length)+' z '+recent.length+' jobov…');
        await sleep(25);
      }
    };
    await Promise.all([1,2,3,4,5,6].map(()=>worker()));
    // 3) monthly statement total (only exists for finished months)
    let total=null;
    try{
      const d=dom(await g('/interpreter/payments'));
      d.querySelectorAll('tr').forEach(tr=>{
        const t=txt(tr),m=t.match(DATE),a=t.match(/([\d,]+\.\d{2})\s*GBP/);
        if(m&&a&&(+m[3])*12+MON[m[2]]===key)total=parseFloat(a[1].replace(/,/g,''));
      });
    }catch(e){}
    return done(true,{y:TY,m:TM,sessions:sessions,total:total,count:list.length-missing,missing:missing,partial:WIN>0,zero:zero,refs:list.map(it=>({id:it.id,c:it.tab==='cancelled'?1:0}))});
  }catch(e){return done(false,'Chyba čítania Magny: '+e);}
})()
