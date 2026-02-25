import { useState, useEffect, useRef, useCallback } from "react";

// ─── Constants ────────────────────────────────────────────────────────────────
const BUFFER_CAP = 20;
const PRIO = { Hospital:1, Factory:2, Home:3, EVStation:4 };
const C = {
  Hospital:"#ff4d6d", Factory:"#ff9f1c", Home:"#2ec4b6", EVStation:"#a78bfa",
  Solar:"#fbbf24", Wind:"#34d399", Grid:"#60a5fa",
};
const ICONS = { Hospital:"🏥", Factory:"🏭", Home:"🏠", EVStation:"⚡", Solar:"☀️", Wind:"🌬️", Grid:"🔌" };
const PLABEL = ["CRITICAL","HIGH","NORMAL","LOW"];
function rnd(a,b){return Math.random()*(b-a)+a;}
function lerp(a,b,t){return a+(b-a)*t;}

// ─── Theme ────────────────────────────────────────────────────────────────────
const T = {
  bg:"#000000", card:"#0c0c0c", border:"#1f1f1f",
  surface:"#141414", text:"#f0f0f0", sub:"#555", muted:"#333",
};

// ─── NAV PAGES ────────────────────────────────────────────────────────────────
const PAGES = [
  { id:"overview",  label:"Overview",      icon:"⚡" },
  { id:"flow",      label:"Flow Map",      icon:"〜" },
  { id:"consumers", label:"Consumers",     icon:"📊" },
  { id:"citymap",   label:"City Map",      icon:"🗺️" },
  { id:"log",       label:"Event Log",     icon:"📋" },
];

// ─── Simulation ───────────────────────────────────────────────────────────────
function useSim(speed) {
  const [cycle,setCycle]=useState(0);
  const [running,setRunning]=useState(false);
  const [sources,setSources]=useState({Solar:50,Wind:40,Grid:100});
  const [buffer,setBuffer]=useState([]);
  const [metrics,setMetrics]=useState({
    Hospital:{tokens:0,kw:0,wait:0,active:false,denied:0},
    Factory:{tokens:0,kw:0,wait:0,active:false,denied:0},
    Home:{tokens:0,kw:0,wait:0,active:false,denied:0},
    EVStation:{tokens:0,kw:0,wait:0,active:false,denied:0},
  });
  const [alloc,setAlloc]=useState({Hospital:35,Factory:30,Home:25,EVStation:10});
  const [particles,setParticles]=useState([]);
  const [scarce,setScarce]=useState(false);
  const [rwState,setRwState]=useState("idle");
  const [activeSrc,setActiveSrc]=useState(null);
  const [log,setLog]=useState([]);
  const [cityPwr,setCityPwr]=useState({Hospital:80,Factory:80,Home:80,EVStation:80});
  const idR=useRef(0); const uid=()=>idR.current++;
  const tickR=useRef(null);

  const spawn=useCallback((from,to,color)=>{
    const id=uid();
    setParticles(p=>[...p,{id,from,to,color,t:0}]);
    setTimeout(()=>setParticles(p=>p.filter(x=>x.id!==id)),950);
  },[]);

  useEffect(()=>{
    if(!running)return;
    const r=setInterval(()=>setParticles(p=>p.map(x=>({...x,t:Math.min(1,x.t+0.032)})).filter(x=>x.t<1)),30);
    return()=>clearInterval(r);
  },[running]);

  const tickRef=useRef(null);
  const runCycle=useCallback((c)=>{
    setCycle(c+1);
    setRwState("writing");
    const solar=rnd(20,100),wind=rnd(10,70),grid=rnd(80,120),total=solar+wind+grid;
    setSources({Solar:solar,Wind:wind,Grid:grid});
    setScarce(total<150);
    ["Solar","Wind","Grid"].forEach((s,i)=>setTimeout(()=>{setActiveSrc(s);spawn(s,"buf",C[s]);setTimeout(()=>setActiveSrc(null),280);},i*100));
    setTimeout(()=>setRwState("reading"),360);
    setTimeout(()=>setRwState("idle"),720);
    let hS,fS,hoS,evS;
    if(total<100){hS=.50;fS=.25;hoS=.20;evS=.05;}
    else if(total<200){hS=.35;fS=.30;hoS=.25;evS=.10;}
    else{hS=.25;fS=.30;hoS=.30;evS=.15;}
    setAlloc({Hospital:Math.round(hS*100),Factory:Math.round(fS*100),Home:Math.round(hoS*100),EVStation:Math.round(evS*100)});
    const toks=[];
    [{s:"Hospital",sh:hS},{s:"Factory",sh:fS},{s:"Home",sh:hoS},{s:"EVStation",sh:evS}].forEach(({s,sh})=>{
      const n=Math.max(1,Math.floor(sh*total/20));
      for(let i=0;i<n;i++) toks.push({id:uid(),sector:s,priority:PRIO[s],kw:20});
    });
    setBuffer(p=>[...p,...toks].sort((a,b)=>a.priority-b.priority).slice(0,BUFFER_CAP));
    ["Hospital","Factory","Home","EVStation"].forEach((s,idx)=>{
      setTimeout(()=>{
        const wait=Math.round(rnd(20,idx*160+50));
        setBuffer(prev=>{
          const maxP=PRIO[s],ti=prev.findIndex(t=>t.priority<=maxP);
          if(ti===-1){
            setMetrics(m=>({...m,[s]:{...m[s],denied:m[s].denied+1}}));
            setLog(l=>[{id:uid(),s,type:"denied",kw:0,wait,pri:maxP,time:new Date().toLocaleTimeString("en-US",{hour12:false})},...l].slice(0,30));
            setCityPwr(cp=>({...cp,[s]:Math.max(10,cp[s]-12)}));
            return prev;
          }
          const tok=prev[ti];const nx=[...prev];nx.splice(ti,1);
          spawn("buf",s,C[s]);
          setMetrics(m=>({...m,[s]:{tokens:m[s].tokens+1,kw:m[s].kw+20,wait:m[s].wait+wait,active:true,denied:m[s].denied}}));
          setTimeout(()=>setMetrics(m=>({...m,[s]:{...m[s],active:false}})),560);
          setLog(l=>[{id:uid(),s,type:"ok",kw:tok.kw,wait,pri:tok.priority,time:new Date().toLocaleTimeString("en-US",{hour12:false})},...l].slice(0,30));
          setCityPwr(cp=>({...cp,[s]:Math.min(100,cp[s]+9)}));
          return nx;
        });
      },490+idx*195);
    });
  },[spawn]);

  useEffect(()=>{
    if(!running){clearInterval(tickRef.current);return;}
    let c=cycle;runCycle(c);
    tickRef.current=setInterval(()=>{runCycle(c);c++;},speed);
    return()=>clearInterval(tickRef.current);
  },[running,speed]);

  const reset=()=>{
    setRunning(false);setCycle(0);setSources({Solar:50,Wind:40,Grid:100});
    setBuffer([]);setParticles([]);setLog([]);
    setMetrics({Hospital:{tokens:0,kw:0,wait:0,active:false,denied:0},Factory:{tokens:0,kw:0,wait:0,active:false,denied:0},Home:{tokens:0,kw:0,wait:0,active:false,denied:0},EVStation:{tokens:0,kw:0,wait:0,active:false,denied:0}});
    setAlloc({Hospital:35,Factory:30,Home:25,EVStation:10});
    setScarce(false);setRwState("idle");setActiveSrc(null);
    setCityPwr({Hospital:80,Factory:80,Home:80,EVStation:80});
  };
  const totalKw=Object.values(metrics).reduce((s,m)=>s+m.kw,0);
  const totalSrc=sources.Solar+sources.Wind+sources.Grid;
  const eff=totalSrc>0?Math.round(totalKw/totalSrc*100):0;
  return{cycle,running,setRunning,sources,buffer,metrics,alloc,particles,scarce,rwState,activeSrc,log,cityPwr,reset,totalKw,totalSrc,eff};
}

// ─── Flow map helpers ─────────────────────────────────────────────────────────
const ND={Solar:{x:80,y:80},Wind:{x:80,y:220},Grid:{x:80,y:360},buf:{x:370,y:220},Hospital:{x:650,y:60},Factory:{x:650,y:165},Home:{x:650,y:275},EVStation:{x:650,y:385}};
const RT={Solar:{f:ND.Solar,t:ND.buf,c:{x:225,y:80}},Wind:{f:ND.Wind,t:ND.buf,c:{x:225,y:220}},Grid:{f:ND.Grid,t:ND.buf,c:{x:225,y:360}},Hospital:{f:ND.buf,t:ND.Hospital,c:{x:510,y:60}},Factory:{f:ND.buf,t:ND.Factory,c:{x:510,y:165}},Home:{f:ND.buf,t:ND.Home,c:{x:510,y:275}},EVStation:{f:ND.buf,t:ND.EVStation,c:{x:510,y:385}}};
function bp(r,t){const{f,t:to,c}=r;return{x:lerp(lerp(f.x,c.x,t),lerp(c.x,to.x,t),t),y:lerp(lerp(f.y,c.y,t),lerp(c.y,to.y,t),t)};}

// ════════════════════════════════════════════════════════════════════
// PAGE 1 — OVERVIEW
// ════════════════════════════════════════════════════════════════════
function OverviewPage({sim, setPage}){
  const {sources,metrics,buffer,alloc,scarce,eff,totalKw,totalSrc,cycle}=sim;
  const cards=[
    {label:"Total Generated",value:`${totalSrc.toFixed(0)} kW`,color:C.Solar,icon:"⚡",desc:"Solar + Wind + Grid"},
    {label:"Buffer Fill",value:`${buffer.length}/${BUFFER_CAP}`,color:C.Home,icon:"🔋",desc:`${Math.round(buffer.length/BUFFER_CAP*100)}% capacity used`},
    {label:"Total Delivered",value:`${totalKw} kW`,color:C.Grid,icon:"📡",desc:"To all consumers"},
    {label:"Efficiency",value:`${eff}%`,color:eff>70?C.Home:eff>40?C.Factory:C.Hospital,icon:"📈",desc:"Delivered / Generated"},
    {label:"Cycles Run",value:cycle,color:"#888",icon:"🔄",desc:"Simulation rounds"},
    {label:"Status",value:scarce?"SCARCE":"NORMAL",color:scarce?C.Factory:C.Home,icon:"🚦",desc:scarce?"Low energy — priority mode":"Adequate supply"},
  ];

  return(
    <div style={{padding:"28px 24px"}}>
      <div style={{marginBottom:28}}>
        <div style={{fontSize:10,color:C.Home,letterSpacing:3,marginBottom:6}}>SMART GRID · OS SIMULATION</div>
        <h1 style={{margin:0,fontSize:28,fontWeight:800,color:T.text,letterSpacing:-1}}>Dashboard Overview</h1>
        <p style={{margin:"8px 0 0",fontSize:13,color:T.sub}}>Real-time energy distribution across all grid sectors</p>
      </div>

      {/* Source bars */}
      <div style={{background:T.card,borderRadius:16,padding:"20px 24px",border:`1px solid ${T.border}`,marginBottom:20}}>
        <div style={{fontSize:10,color:T.sub,letterSpacing:2,marginBottom:14}}>ENERGY SOURCES — READERS-WRITERS LOCK</div>
        {[["Solar",C.Solar,sources.Solar,100],["Wind",C.Wind,sources.Wind,70],["Grid",C.Grid,sources.Grid,120]].map(([name,col,val,max])=>(
          <div key={name} style={{marginBottom:14}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
              <span style={{fontSize:12,color:T.text}}>{ICONS[name]} {name}</span>
              <span style={{fontSize:12,color:col,fontFamily:"monospace",fontWeight:700}}>{val.toFixed(1)} kW</span>
            </div>
            <div style={{height:8,background:T.muted,borderRadius:4,overflow:"hidden"}}>
              <div style={{height:"100%",width:`${(val/max)*100}%`,background:col,borderRadius:4,boxShadow:`0 0 8px ${col}66`,transition:"width 0.7s ease"}}/>
            </div>
          </div>
        ))}
      </div>

      {/* Stat cards grid */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:20}}>
        {cards.map(({label,value,color,icon,desc})=>(
          <div key={label} style={{background:T.card,borderRadius:14,padding:"18px",border:`1px solid ${T.border}`}}>
            <div style={{fontSize:20,marginBottom:8}}>{icon}</div>
            <div style={{fontSize:22,fontWeight:800,color,marginBottom:3}}>{value}</div>
            <div style={{fontSize:11,color:T.text,fontWeight:600,marginBottom:2}}>{label}</div>
            <div style={{fontSize:10,color:T.sub}}>{desc}</div>
          </div>
        ))}
      </div>

      {/* Quick nav tiles */}
      <div style={{fontSize:10,color:T.sub,letterSpacing:2,marginBottom:12}}>EXPLORE SECTIONS</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:10}}>
        {[
          {id:"flow",icon:"〜",label:"Flow Map",desc:"Watch electricity travel as glowing particles from sources to consumers",color:C.Solar},
          {id:"consumers",icon:"📊",label:"Consumer Cards",desc:"Token allocation, wait times and live status for each sector",color:C.Hospital},
          {id:"citymap",icon:"🗺️",label:"City Map",desc:"Visualize power levels across city zones in real-time",color:C.Home},
          {id:"log",icon:"📋",label:"Event Log",desc:"Every token consumed or denied, timestamped and colour-coded",color:C.EVStation},
        ].map(({id,icon,label,desc,color})=>(
          <div key={id} onClick={()=>setPage(id)} style={{background:T.card,borderRadius:14,padding:"18px",border:`1px solid ${T.border}`,cursor:"pointer",transition:"all 0.2s"}}
            onMouseEnter={e=>{e.currentTarget.style.borderColor=color;e.currentTarget.style.boxShadow=`0 0 20px ${color}22`;}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor=T.border;e.currentTarget.style.boxShadow="none";}}>
            <div style={{fontSize:24,marginBottom:8}}>{icon}</div>
            <div style={{fontSize:13,fontWeight:700,color,marginBottom:4}}>{label}</div>
            <div style={{fontSize:11,color:T.sub,lineHeight:1.5}}>{desc}</div>
            <div style={{marginTop:12,fontSize:10,color,opacity:0.7}}>Tap to open →</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// PAGE 2 — FLOW MAP
// ════════════════════════════════════════════════════════════════════
function FlowPage({sim}){
  const {sources,metrics,alloc,particles,activeSrc,scarce,rwState,buffer}=sim;
  const fill=buffer.length/BUFFER_CAP;
  const rwC=rwState==="writing"?C.Solar:rwState==="reading"?C.Home:"#2a2a2a";

  return(
    <div style={{padding:"28px 24px"}}>
      <div style={{marginBottom:20}}>
        <div style={{fontSize:10,color:C.Solar,letterSpacing:3,marginBottom:6}}>OS CONCEPT · READERS-WRITERS + PRODUCER-CONSUMER</div>
        <h1 style={{margin:0,fontSize:24,fontWeight:800,color:T.text}}>Electricity Flow Map</h1>
        <p style={{margin:"6px 0 0",fontSize:12,color:T.sub}}>Glowing particles show real electricity tokens moving through the grid wires</p>
      </div>

      {/* RW State indicator */}
      <div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"}}>
        {[["IDLE","#2a2a2a"],["WRITING",C.Solar],["READING",C.Home]].map(([s,c])=>(
          <div key={s} style={{padding:"5px 14px",borderRadius:20,background:rwState===s.toLowerCase()?`${c}22`:T.card,border:`1px solid ${rwState===s.toLowerCase()?c:T.border}`,fontSize:9,color:rwState===s.toLowerCase()?c:T.sub,fontFamily:"monospace",letterSpacing:1,transition:"all 0.3s"}}>
            {rwState===s.toLowerCase()&&<span style={{marginRight:5,animation:"blk 0.7s infinite"}}>●</span>}{s}
          </div>
        ))}
        {scarce&&<div style={{padding:"5px 14px",borderRadius:20,background:`${C.Factory}15`,border:`1px solid ${C.Factory}50`,fontSize:9,color:C.Factory,animation:"blk 1s infinite"}}>⚠ SCARCE MODE</div>}
      </div>

      {/* SVG Flow */}
      <div style={{background:T.card,borderRadius:16,padding:"16px",border:`1px solid ${T.border}`,marginBottom:16}}>
        <svg viewBox="0 0 750 470" style={{width:"100%",height:"auto"}}>
          <defs>
            {Object.entries(C).map(([k,c])=>(
              <radialGradient key={k} id={`fg${k}`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={c} stopOpacity="0.9"/>
                <stop offset="100%" stopColor={c} stopOpacity="0"/>
              </radialGradient>
            ))}
            <filter id="fsf"><feGaussianBlur stdDeviation="3"/></filter>
            <filter id="fmf"><feGaussianBlur stdDeviation="6"/></filter>
          </defs>
          <rect width="750" height="470" fill="#080808" rx="10"/>
          {[...Array(14)].map((_,i)=><line key={`v${i}`} x1={i*55} y1={0} x2={i*55} y2={470} stroke="#111" strokeWidth="1"/>)}
          {[...Array(9)].map((_,i)=><line key={`h${i}`} x1={0} y1={i*55} x2={750} y2={i*55} stroke="#111" strokeWidth="1"/>)}

          {/* Wires */}
          {Object.entries(RT).map(([k,r])=>{
            const col=C[k]||"#fff";
            return(
              <g key={k}>
                <path d={`M${r.f.x},${r.f.y} Q${r.c.x},${r.c.y} ${r.t.x},${r.t.y}`} fill="none" stroke={col} strokeWidth="8" strokeOpacity="0.07" filter="url(#fsf)"/>
                <path d={`M${r.f.x},${r.f.y} Q${r.c.x},${r.c.y} ${r.t.x},${r.t.y}`} fill="none" stroke={col} strokeWidth="1.5" strokeOpacity="0.25" strokeDasharray="6 8"/>
              </g>
            );
          })}

          {/* Particles */}
          {particles.map(p=>{
            const rk=p.from==="buf"?p.to:p.from;
            const route=RT[rk];if(!route)return null;
            const pos=bp(route,p.t);
            const sz=7+(1-p.t)*4;
            const op=p.t<0.1?p.t*10:p.t>0.85?(1-p.t)*6.7:1;
            return(
              <g key={p.id}>
                <circle cx={pos.x} cy={pos.y} r={sz*3} fill={p.color} opacity={op*0.2} filter="url(#fsf)"/>
                <circle cx={pos.x} cy={pos.y} r={sz*0.8} fill={p.color} opacity={op} style={{filter:`drop-shadow(0 0 ${sz+2}px ${p.color})`}}/>
                {[.07,.14,.21].map((o,i)=>{const tp=bp(route,Math.max(0,p.t-o));return <circle key={i} cx={tp.x} cy={tp.y} r={sz*0.35*(1-i*0.3)} fill={p.color} opacity={op*(0.4-i*0.13)}/>;})}</g>
            );
          })}

          {/* Sources */}
          {["Solar","Wind","Grid"].map(s=>{
            const nd=ND[s],v=sources[s]||0,col=C[s];
            const pct=s==="Solar"?v/100:s==="Wind"?v/70:v/120;
            const act=activeSrc===s;
            return(
              <g key={s}>
                {act&&<circle cx={nd.x} cy={nd.y} r={42} fill="none" stroke={col} strokeWidth="1.5" opacity="0.5" style={{animation:"pgR 0.6s ease-out"}}/>}
                <circle cx={nd.x} cy={nd.y} r={30} fill="#050505" stroke={col} strokeWidth={act?2.5:1.5} style={{filter:act?`drop-shadow(0 0 10px ${col})`:"none"}}/>
                <circle cx={nd.x} cy={nd.y} r={24} fill="none" stroke={col} strokeWidth="5"
                  strokeDasharray={`${pct*150} 150`} strokeLinecap="round"
                  transform={`rotate(-90 ${nd.x} ${nd.y})`}
                  style={{transition:"stroke-dasharray 0.7s ease"}}/>
                <text x={nd.x} y={nd.y+6} textAnchor="middle" fontSize="15">{ICONS[s]}</text>
                <text x={nd.x} y={nd.y+47} textAnchor="middle" fill={col} fontSize="9" fontFamily="monospace" fontWeight="700">{s}</text>
                <text x={nd.x} y={nd.y+59} textAnchor="middle" fill="#666" fontSize="9" fontFamily="monospace">{v.toFixed(0)}kW</text>
              </g>
            );
          })}

          {/* Buffer */}
          {(()=>{
            const nd=ND.buf;
            return(
              <g>
                <circle cx={nd.x} cy={nd.y} r={52} fill="#030303" stroke={rwC} strokeWidth="1.5" style={{transition:"stroke 0.3s",filter:`drop-shadow(0 0 8px ${rwC}55)`}}/>
                <circle cx={nd.x} cy={nd.y} r={48} fill="none" stroke="#1c1c1c" strokeWidth="6"/>
                <circle cx={nd.x} cy={nd.y} r={48} fill="none" stroke={scarce?C.Factory:C.Home} strokeWidth="6"
                  strokeDasharray={`${fill*301} 301`} strokeLinecap="round"
                  transform={`rotate(-90 ${nd.x} ${nd.y})`}
                  style={{transition:"stroke-dasharray 0.5s ease,stroke 0.3s",filter:`drop-shadow(0 0 10px ${scarce?C.Factory:C.Home}88)`}}/>
                {[...Array(BUFFER_CAP)].map((_,i)=>{
                  const ang=(i/BUFFER_CAP)*2*Math.PI-Math.PI/2;
                  const tx=nd.x+30*Math.cos(ang),ty=nd.y+30*Math.sin(ang);
                  const tok=buffer[i];
                  return <circle key={i} cx={tx} cy={ty} r={4.5} fill={tok?C[tok.sector]:"#1c1c1c"} opacity={tok?1:0.4} style={{transition:"fill 0.3s",filter:tok?`drop-shadow(0 0 4px ${C[tok.sector]})`:"none"}}/>;
                })}
                <text x={nd.x} y={nd.y-8} textAnchor="middle" fill="#444" fontSize="8" fontFamily="monospace" letterSpacing="1">BUFFER</text>
                <text x={nd.x} y={nd.y+8} textAnchor="middle" fill={scarce?C.Factory:C.Home} fontSize="14" fontFamily="monospace" fontWeight="700">{buffer.length}/{BUFFER_CAP}</text>
                <text x={nd.x} y={nd.y+22} textAnchor="middle" fill={rwC} fontSize="7" fontFamily="monospace">{rwState.toUpperCase()}</text>
              </g>
            );
          })()}

          {/* Consumers */}
          {["Hospital","Factory","Home","EVStation"].map((s,idx)=>{
            const nd=ND[s],m=metrics[s],col=C[s],act=m.active,a=alloc[s]||0;
            return(
              <g key={s}>
                {act&&<circle cx={nd.x} cy={nd.y} r={52} fill={col} opacity="0.07" filter="url(#fmf)" style={{animation:"pgF 0.5s ease-out"}}/>}
                <circle cx={nd.x} cy={nd.y} r={32} fill="#050505" stroke={col} strokeWidth={act?2.5:1.5} strokeOpacity={act?1:0.4} style={{transition:"all 0.3s",filter:act?`drop-shadow(0 0 12px ${col})`:"none"}}/>
                <circle cx={nd.x} cy={nd.y} r={26} fill="none" stroke={col} strokeWidth="5"
                  strokeDasharray={`${(a/100)*163} 163`} strokeLinecap="round"
                  transform={`rotate(-90 ${nd.x} ${nd.y})`} opacity="0.9"
                  style={{transition:"stroke-dasharray 0.8s ease"}}/>
                <text x={nd.x} y={nd.y+7} textAnchor="middle" fontSize="17">{ICONS[s]}</text>
                <circle cx={nd.x+24} cy={nd.y-24} r={11} fill={col}/>
                <text x={nd.x+24} y={nd.y-20} textAnchor="middle" fill="#000" fontSize="9" fontWeight="700" fontFamily="monospace">P{idx+1}</text>
                <text x={nd.x} y={nd.y+52} textAnchor="middle" fill={col} fontSize="9" fontFamily="monospace" fontWeight="700">{s==="EVStation"?"EV":s.toUpperCase()}</text>
                <text x={nd.x} y={nd.y+64} textAnchor="middle" fill="#444" fontSize="8" fontFamily="monospace">{a}% · {m.tokens}tok</text>
                {act&&<text x={nd.x} y={nd.y+76} textAnchor="middle" fill={col} fontSize="8" fontFamily="monospace" style={{animation:"blk 0.5s infinite"}}>⚡ LIVE</text>}
              </g>
            );
          })}
          {[["SOURCES",80],["BUFFER",370],["CONSUMERS",650]].map(([l,x])=>(
            <text key={l} x={x} y={20} textAnchor="middle" fill="#252525" fontSize="8" fontFamily="monospace" letterSpacing="3">{l}</text>
          ))}
        </svg>
      </div>

      {/* Colour legend */}
      <div style={{background:T.card,borderRadius:12,padding:"14px 16px",border:`1px solid ${T.border}`}}>
        <div style={{fontSize:9,color:T.sub,letterSpacing:2,marginBottom:10}}>PARTICLE COLOUR GUIDE</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:10}}>
          {[["Solar → Buffer",C.Solar],["Wind → Buffer",C.Wind],["Grid → Buffer",C.Grid],["→ Hospital P1",C.Hospital],["→ Factory P2",C.Factory],["→ Home P3",C.Home],["→ EV Station P4",C.EVStation]].map(([l,c])=>(
            <div key={l} style={{display:"flex",alignItems:"center",gap:6,fontSize:10,color:"#777"}}>
              <div style={{width:10,height:10,borderRadius:"50%",background:c,boxShadow:`0 0 6px ${c}`}}/>
              {l}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// PAGE 3 — CONSUMERS
// ════════════════════════════════════════════════════════════════════
function ConsumersPage({sim}){
  const {metrics,alloc,buffer,scarce}=sim;
  return(
    <div style={{padding:"28px 24px"}}>
      <div style={{marginBottom:24}}>
        <div style={{fontSize:10,color:C.Hospital,letterSpacing:3,marginBottom:6}}>OS CONCEPT · PRIORITY SCHEDULING</div>
        <h1 style={{margin:0,fontSize:24,fontWeight:800,color:T.text}}>Consumer Status</h1>
        <p style={{margin:"6px 0 0",fontSize:12,color:T.sub}}>Each consumer pulls tokens from the buffer based on priority. P1 always gets served first.</p>
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        {["Hospital","Factory","Home","EVStation"].map((s,idx)=>{
          const m=metrics[s],col=C[s],act=m.active;
          const avg=m.tokens>0?Math.round(m.wait/m.tokens):0;
          const myToks=buffer.filter(t=>t.sector===s);
          const a=alloc[s]||0;
          return(
            <div key={s} style={{background:T.card,borderRadius:16,padding:"20px 22px",border:`1.5px solid ${act?col:T.border}`,boxShadow:act?`0 0 28px ${col}33`:"none",transition:"all 0.3s",position:"relative",overflow:"hidden"}}>
              {act&&<div style={{position:"absolute",top:0,left:0,right:0,height:3,background:`linear-gradient(90deg,transparent,${col},transparent)`,animation:"shim 0.7s ease"}}/>}

              {/* Header */}
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16}}>
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <div style={{width:48,height:48,borderRadius:14,background:`${col}18`,border:`1.5px solid ${col}35`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24}}>{ICONS[s]}</div>
                  <div>
                    <div style={{fontSize:16,fontWeight:700,color:T.text}}>{s==="EVStation"?"EV Station":s}</div>
                    <div style={{fontSize:11,color:T.sub,marginTop:2}}>{PLABEL[idx]} Priority</div>
                  </div>
                </div>
                <div style={{display:"flex",gap:8,alignItems:"center"}}>
                  {act&&<div style={{fontSize:10,color:col,animation:"blk 0.5s infinite",fontWeight:600}}>⚡ RECEIVING POWER</div>}
                  <div style={{background:`${col}18`,border:`1px solid ${col}40`,borderRadius:20,padding:"4px 14px",fontSize:11,color:col,fontWeight:700,fontFamily:"monospace"}}>P{idx+1}</div>
                </div>
              </div>

              {/* Allocation bar */}
              <div style={{marginBottom:16}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
                  <span style={{fontSize:11,color:T.sub}}>Power Allocation</span>
                  <span style={{fontSize:12,color:col,fontWeight:700,fontFamily:"monospace"}}>{a}%</span>
                </div>
                <div style={{height:8,background:T.muted,borderRadius:4,overflow:"hidden"}}>
                  <div style={{height:"100%",width:`${a}%`,background:col,borderRadius:4,boxShadow:`0 0 10px ${col}66`,transition:"width 0.8s ease"}}/>
                </div>
              </div>

              {/* Stats */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:14}}>
                {[["Tokens Consumed",m.tokens,col],["Total Energy",`${m.kw} kW`,col],["Avg Wait",`${avg} ms`,T.sub],["Denied",m.denied,m.denied>0?C.Hospital:T.sub]].map(([k,v,c])=>(
                  <div key={k} style={{background:T.surface,borderRadius:10,padding:"12px 8px",textAlign:"center",border:`1px solid ${T.border}`}}>
                    <div style={{fontSize:16,fontWeight:800,color:c,marginBottom:3}}>{v}</div>
                    <div style={{fontSize:9,color:T.sub}}>{k}</div>
                  </div>
                ))}
              </div>

              {/* Token slots */}
              <div>
                <div style={{fontSize:9,color:T.sub,letterSpacing:1,marginBottom:8}}>TOKENS CURRENTLY IN BUFFER ({myToks.length})</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:4,minHeight:18}}>
                  {myToks.length===0
                    ?<span style={{fontSize:10,color:T.muted}}>No tokens — buffer empty for this sector</span>
                    :myToks.slice(0,16).map((t,i)=>(
                      <div key={t.id} style={{width:16,height:16,borderRadius:4,background:col,opacity:0.85,boxShadow:`0 0 5px ${col}88`}}/>
                    ))
                  }
                  {myToks.length>16&&<span style={{fontSize:10,color:col,fontFamily:"monospace"}}>+{myToks.length-16}</span>}
                </div>
              </div>

              {scarce&&idx>1&&<div style={{marginTop:12,display:"inline-block",fontSize:10,color:C.Factory,background:`${C.Factory}0d`,border:`1px solid ${C.Factory}30`,borderRadius:8,padding:"4px 10px"}}>⚠ Allocation reduced in scarce mode</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// PAGE 4 — CITY MAP
// ════════════════════════════════════════════════════════════════════
function CityPage({sim}){
  const {cityPwr,metrics,scarce,alloc}=sim;
  const act={Hospital:metrics.Hospital.active,Factory:metrics.Factory.active,Home:metrics.Home.active,EVStation:metrics.EVStation.active};
  const zones={
    Hospital:{x:55,y:38,w:130,h:100,rx:12,label:"HOSPITAL DISTRICT",sub:"Critical Infrastructure"},
    Factory:{x:268,y:28,w:195,h:112,rx:8,label:"INDUSTRIAL ZONE",sub:"Manufacturing Hub"},
    Home:{x:28,y:182,w:228,h:105,rx:14,label:"RESIDENTIAL AREA",sub:"Homes & Apartments"},
    EVStation:{x:310,y:182,w:158,h:105,rx:10,label:"EV CHARGING HUB",sub:"Transport Network"},
  };
  const sub={x:195,y:158};
  const ctr={Hospital:{x:120,y:88},Factory:{x:366,y:84},Home:{x:142,y:234},EVStation:{x:389,y:234}};

  return(
    <div style={{padding:"28px 24px"}}>
      <div style={{marginBottom:20}}>
        <div style={{fontSize:10,color:C.Home,letterSpacing:3,marginBottom:6}}>OS CONCEPT · PRIORITY SCHEDULING IN ACTION</div>
        <h1 style={{margin:0,fontSize:24,fontWeight:800,color:T.text}}>City Distribution Map</h1>
        <p style={{margin:"6px 0 0",fontSize:12,color:T.sub}}>Each zone lights up when receiving power. The power bar shows current energy level.</p>
      </div>

      {scarce&&<div style={{marginBottom:14,padding:"10px 16px",background:`${C.Factory}10`,border:`1px solid ${C.Factory}40`,borderRadius:10,fontSize:11,color:C.Factory,fontWeight:600}}>⚠ Scarce Mode Active — Hospital (P1) gets 50% allocation, EV Station (P4) gets only 5%</div>}

      <div style={{background:T.card,borderRadius:16,border:`1px solid ${T.border}`,overflow:"hidden",marginBottom:16}}>
        <svg viewBox="0 0 530 330" style={{width:"100%",height:"auto"}}>
          <defs>
            <filter id="cg1"><feGaussianBlur stdDeviation="4"/></filter>
            <filter id="cg2"><feGaussianBlur stdDeviation="8"/></filter>
            <pattern id="cbld" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse">
              <rect x="1" y="4" width="4" height="8" fill="#181818" opacity="0.8"/>
              <rect x="7" y="2" width="4" height="10" fill="#181818" opacity="0.8"/>
            </pattern>
            <pattern id="chom" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
              <polygon points="7,1 13,7 1,7" fill="#181818" opacity="0.6"/>
              <rect x="3" y="7" width="8" height="7" fill="#181818" opacity="0.6"/>
            </pattern>
          </defs>
          <rect width="530" height="330" fill="#080808"/>
          {[...Array(10)].map((_,i)=><line key={`v${i}`} x1={i*57} y1={0} x2={i*57} y2={330} stroke="#111" strokeWidth="1"/>)}
          {[...Array(7)].map((_,i)=><line key={`h${i}`} x1={0} y1={i*55} x2={530} y2={i*55} stroke="#111" strokeWidth="1"/>)}
          {/* Roads */}
          <line x1={192} y1={0} x2={192} y2={330} stroke="#181818" strokeWidth="9"/>
          <line x1={0} y1={152} x2={530} y2={152} stroke="#181818" strokeWidth="9"/>
          <line x1={192} y1={0} x2={192} y2={330} stroke="#222" strokeWidth="1.5" strokeDasharray="7 5"/>
          <line x1={0} y1={152} x2={530} y2={152} stroke="#222" strokeWidth="1.5" strokeDasharray="7 5"/>
          {/* Power lines */}
          {Object.entries(ctr).map(([s,z])=>{
            const col=C[s],a=act[s];
            return(
              <g key={s}>
                <line x1={sub.x} y1={sub.y} x2={z.x} y2={z.y} stroke={col} strokeWidth="6" strokeOpacity="0.08" filter="url(#cg1)"/>
                <line x1={sub.x} y1={sub.y} x2={z.x} y2={z.y} stroke={col} strokeWidth={a?2.5:1} strokeOpacity={a?0.9:0.18} strokeDasharray={a?"none":"4 5"} style={{transition:"all 0.3s"}}/>
                {a&&<circle r="5" fill={col} style={{filter:`drop-shadow(0 0 8px ${col})`}}>
                  <animateMotion dur="0.55s" repeatCount="1" path={`M${sub.x},${sub.y} L${z.x},${z.y}`}/>
                </circle>}
              </g>
            );
          })}
          {/* Zones */}
          {Object.entries(zones).map(([s,z])=>{
            const col=C[s],pwr=cityPwr[s]||80,a=act[s];
            const pwrCol=pwr>70?col:pwr>40?C.Factory:"#ff4d6d";
            const op=0.08+(pwr/100)*0.22;
            return(
              <g key={s}>
                {a&&<rect x={z.x-8} y={z.y-8} width={z.w+16} height={z.h+16} rx={z.rx+4} fill={col} opacity="0.1" filter="url(#cg2)" style={{animation:"pgF 0.6s ease-out"}}/>}
                <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={z.rx} fill={col} fillOpacity={op} stroke={col} strokeWidth={a?2:1} strokeOpacity={a?0.9:0.3} style={{transition:"all 0.4s",filter:a?`drop-shadow(0 0 14px ${col}77)`:"none"}}/>
                <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={z.rx} fill={s==="Home"?"url(#chom)":"url(#cbld)"} fillOpacity="0.45"/>
                <rect x={z.x+5} y={z.y+z.h-11} width={z.w-10} height={5} rx={2} fill="#060606" fillOpacity="0.85"/>
                <rect x={z.x+5} y={z.y+z.h-11} width={(z.w-10)*(pwr/100)} height={5} rx={2} fill={pwrCol} style={{transition:"width 0.6s ease",filter:`drop-shadow(0 0 4px ${pwrCol})`}}/>
                <text x={z.x+z.w/2} y={z.y+18} textAnchor="middle" fill={col} fontSize="8" fontFamily="monospace" fontWeight="700">{z.label}</text>
                <text x={z.x+z.w/2} y={z.y+29} textAnchor="middle" fill={col} fontSize="6" fontFamily="monospace" opacity="0.55">{z.sub}</text>
                <rect x={z.x+5} y={z.y+36} width={26} height={13} rx={4} fill={col} fillOpacity="0.9"/>
                <text x={z.x+18} y={z.y+46} textAnchor="middle" fill="#000" fontSize="8" fontFamily="monospace" fontWeight="700">P{["Hospital","Factory","Home","EVStation"].indexOf(s)+1}</text>
                <text x={z.x+z.w-5} y={z.y+46} textAnchor="end" fill={pwrCol} fontSize="10" fontFamily="monospace" fontWeight="700">{Math.round(pwr)}%</text>
                {a&&<>
                  <circle cx={z.x+z.w-9} cy={z.y+10} r={5} fill={col} style={{animation:"plsA 0.6s infinite"}}/>
                  <text x={z.x+z.w/2} y={z.y+z.h-18} textAnchor="middle" fill={col} fontSize="8" fontFamily="monospace" style={{animation:"blk 0.5s infinite"}}>⚡ RECEIVING POWER</text>
                </>}
                {pwr<40&&!a&&<text x={z.x+z.w/2} y={z.y+z.h-18} textAnchor="middle" fill="#ff4d6d" fontSize="8" fontFamily="monospace" style={{animation:"blk 1.2s infinite"}}>⚠ LOW POWER</text>}
              </g>
            );
          })}
          {/* Substation */}
          <circle cx={sub.x} cy={sub.y} r={22} fill="#080808" stroke={C.Home} strokeWidth="2" style={{filter:"drop-shadow(0 0 10px #2ec4b688)"}}/>
          <text x={sub.x} y={sub.y+5} textAnchor="middle" fill={C.Home} fontSize="12">⚡</text>
          <text x={sub.x} y={sub.y+35} textAnchor="middle" fill={C.Home} fontSize="7" fontFamily="monospace">SUBSTATION</text>
        </svg>
      </div>

      {/* Power level cards */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
        {["Hospital","Factory","Home","EVStation"].map((s,i)=>{
          const pwr=cityPwr[s]||80,col=C[s];
          const pwrCol=pwr>70?col:pwr>40?C.Factory:"#ff4d6d";
          return(
            <div key={s} style={{background:T.card,borderRadius:12,padding:"14px",border:`1px solid ${T.border}`}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
                <span style={{fontSize:16}}>{ICONS[s]}</span>
                <span style={{fontSize:9,color:col,fontFamily:"monospace",fontWeight:700}}>P{i+1}</span>
              </div>
              <div style={{fontSize:18,fontWeight:800,color:pwrCol,marginBottom:3}}>{Math.round(pwr)}%</div>
              <div style={{fontSize:10,color:T.sub,marginBottom:8}}>{s==="EVStation"?"EV Station":s}</div>
              <div style={{height:5,background:T.muted,borderRadius:3,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${pwr}%`,background:pwrCol,borderRadius:3,transition:"width 0.6s ease"}}/>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// PAGE 5 — EVENT LOG
// ════════════════════════════════════════════════════════════════════
function LogPage({sim}){
  const {log,metrics,cycle}=sim;
  const totOk=log.filter(e=>e.type==="ok").length;
  const totDenied=log.filter(e=>e.type==="denied").length;
  return(
    <div style={{padding:"28px 24px"}}>
      <div style={{marginBottom:20}}>
        <div style={{fontSize:10,color:C.EVStation,letterSpacing:3,marginBottom:6}}>OS CONCEPT · MUTUAL EXCLUSION + SEMAPHORES</div>
        <h1 style={{margin:0,fontSize:24,fontWeight:800,color:T.text}}>Event Log</h1>
        <p style={{margin:"6px 0 0",fontSize:12,color:T.sub}}>Every token consumed or denied — shows the producer-consumer synchronization in action</p>
      </div>

      {/* Summary pills */}
      <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:18}}>
        {[["Total Events",log.length,"#888"],["Successful",totOk,C.Home],["Denied",totDenied,C.Hospital],["Cycles",cycle,C.EVStation]].map(([l,v,c])=>(
          <div key={l} style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 16px",textAlign:"center",minWidth:90}}>
            <div style={{fontSize:20,fontWeight:800,color:c}}>{v}</div>
            <div style={{fontSize:9,color:T.sub,marginTop:2}}>{l}</div>
          </div>
        ))}
      </div>

      {/* Per-sector mini stats */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:18}}>
        {["Hospital","Factory","Home","EVStation"].map((s,i)=>{
          const m=metrics[s],col=C[s];
          return(
            <div key={s} style={{background:T.card,borderRadius:12,padding:"12px",border:`1px solid ${T.border}`}}>
              <div style={{fontSize:14,marginBottom:6}}>{ICONS[s]}</div>
              <div style={{fontSize:11,color:col,fontWeight:700,marginBottom:4}}>{s==="EVStation"?"EV":s}</div>
              <div style={{fontSize:12,fontWeight:700,color:T.text}}>{m.tokens}</div>
              <div style={{fontSize:9,color:T.sub,marginBottom:3}}>tokens</div>
              {m.denied>0&&<div style={{fontSize:9,color:C.Hospital}}>⚠ {m.denied} denied</div>}
            </div>
          );
        })}
      </div>

      {/* Full log */}
      <div style={{background:T.card,borderRadius:14,border:`1px solid ${T.border}`,overflow:"hidden"}}>
        <div style={{padding:"12px 18px",borderBottom:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{width:7,height:7,borderRadius:"50%",background:C.Home,animation:"plsA 1.5s infinite"}}/>
            <span style={{fontSize:10,color:T.sub,letterSpacing:2}}>LIVE EVENT STREAM</span>
          </div>
          <span style={{fontSize:9,color:T.muted}}>{log.length} entries</span>
        </div>
        <div style={{maxHeight:"55vh",overflowY:"auto"}}>
          {log.length===0&&<div style={{textAlign:"center",color:T.muted,fontSize:12,padding:"40px 0"}}>Start the simulation to see events appear here</div>}
          {log.map(e=>{
            const col=C[e.s],ok=e.type==="ok";
            return(
              <div key={e.id} style={{padding:"10px 18px",display:"flex",alignItems:"center",gap:10,borderBottom:`1px solid ${T.muted}`,borderLeft:`3px solid ${ok?col:"#ff4d6d"}`}}>
                <span style={{fontSize:9,color:T.sub,fontFamily:"monospace",minWidth:64,flexShrink:0}}>{e.time}</span>
                <span style={{fontSize:14,flexShrink:0}}>{ICONS[e.s]}</span>
                <div style={{flex:1}}>
                  <div style={{fontSize:11,color:ok?col:"#ff4d6d",fontWeight:600}}>
                    {ok?`P${e.pri} ${e.s} received ${e.kw}kW`:`${e.s} — DENIED (no token available)`}
                  </div>
                  <div style={{fontSize:9,color:T.sub,marginTop:2}}>
                    {ok?`Wait time: ${e.wait}ms`:`Priority ${e.pri} · no matching token in buffer`}
                  </div>
                </div>
                <div style={{flexShrink:0,padding:"2px 8px",borderRadius:20,background:`${ok?col:"#ff4d6d"}18`,fontSize:9,color:ok?col:"#ff4d6d",fontFamily:"monospace"}}>{ok?"OK":"DENIED"}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// ROOT APP — Navigation Shell
// ════════════════════════════════════════════════════════════════════
export default function SmartGrid(){
  const [page,setPage]=useState("overview");
  const [speed,setSpeed]=useState(2000);
  const sim=useSim(speed);

  return(
    <div style={{minHeight:"100vh",background:T.bg,color:T.text,fontFamily:"'DM Sans',system-ui,sans-serif",display:"flex",flexDirection:"column"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap');
        @keyframes pgR{0%{opacity:0.8}100%{transform:scale(1.6);opacity:0}}
        @keyframes pgF{0%{opacity:0.9}100%{opacity:0}}
        @keyframes blk{0%,100%{opacity:1}50%{opacity:0.1}}
        @keyframes plsA{0%,100%{opacity:1}50%{opacity:0.3}}
        @keyframes shim{0%{opacity:0}50%{opacity:1}100%{opacity:0}}
        ::-webkit-scrollbar{width:4px} ::-webkit-scrollbar-thumb{background:#222;border-radius:4px}
      `}</style>

      {/* ── Top Nav Bar ── */}
      <div style={{background:T.card,borderBottom:`1px solid ${T.border}`,padding:"0 20px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,height:56,position:"sticky",top:0,zIndex:100}}>
        {/* Logo */}
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:30,height:30,borderRadius:8,background:`${C.Home}22`,border:`1px solid ${C.Home}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>⚡</div>
          <div>
            <div style={{fontSize:12,fontWeight:700,color:T.text,lineHeight:1}}>Smart Grid</div>
            <div style={{fontSize:9,color:T.sub}}>OS Simulation</div>
          </div>
        </div>

        {/* Page tabs */}
        <div style={{display:"flex",gap:2}}>
          {PAGES.map(p=>(
            <button key={p.id} onClick={()=>setPage(p.id)} style={{
              padding:"6px 14px",borderRadius:8,border:"none",cursor:"pointer",
              background:page===p.id?`${C.Home}18`:"transparent",
              color:page===p.id?C.Home:T.sub,
              fontSize:11,fontWeight:page===p.id?700:400,
              fontFamily:"inherit",transition:"all 0.15s",
              borderBottom:page===p.id?`2px solid ${C.Home}`:"2px solid transparent",
            }}>{p.icon} {p.label}</button>
          ))}
        </div>

        {/* Controls */}
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <div style={{fontSize:10,color:T.sub,marginRight:4}}>Cycle <span style={{color:T.text,fontWeight:700}}>{sim.cycle}</span></div>
          {[["Slow",2500],["Normal",2000],["Fast",1000]].map(([l,v])=>(
            <button key={l} onClick={()=>setSpeed(v)} style={{padding:"4px 8px",borderRadius:6,border:`1px solid ${speed===v?C.Home:T.border}`,background:speed===v?`${C.Home}15`:"transparent",color:speed===v?C.Home:T.sub,fontSize:9,cursor:"pointer",fontFamily:"inherit"}}>{l}</button>
          ))}
          <button onClick={()=>sim.setRunning(r=>!r)} style={{padding:"6px 16px",borderRadius:8,border:"none",cursor:"pointer",background:sim.running?"#ff4d6d":C.Home,color:"#000",fontSize:11,fontWeight:700,fontFamily:"inherit",boxShadow:sim.running?"0 0 12px #ff4d6d44":`0 0 12px ${C.Home}44`,transition:"all 0.2s"}}>
            {sim.running?"⏸ Pause":"▶ Start"}
          </button>
          <button onClick={sim.reset} style={{padding:"6px 10px",borderRadius:8,border:`1px solid ${T.border}`,background:"transparent",color:T.sub,fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>↺</button>
        </div>
      </div>

      {/* ── Page Content ── */}
      <div style={{flex:1,overflowY:"auto",maxWidth:900,width:"100%",margin:"0 auto",alignSelf:"stretch"}}>
        {page==="overview"  && <OverviewPage  sim={sim} setPage={setPage}/>}
        {page==="flow"      && <FlowPage      sim={sim}/>}
        {page==="consumers" && <ConsumersPage sim={sim}/>}
        {page==="citymap"   && <CityPage      sim={sim}/>}
        {page==="log"       && <LogPage       sim={sim}/>}
      </div>

      {/* ── Bottom Tab Bar (mobile-style) ── */}
      <div style={{background:T.card,borderTop:`1px solid ${T.border}`,display:"flex",flexShrink:0}}>
        {PAGES.map(p=>(
          <button key={p.id} onClick={()=>setPage(p.id)} style={{
            flex:1,padding:"10px 4px",border:"none",cursor:"pointer",
            background:page===p.id?`${C.Home}12`:"transparent",
            color:page===p.id?C.Home:T.sub,
            fontSize:9,fontFamily:"inherit",
            borderTop:page===p.id?`2px solid ${C.Home}`:"2px solid transparent",
            transition:"all 0.15s",display:"flex",flexDirection:"column",alignItems:"center",gap:2
          }}>
            <span style={{fontSize:16}}>{p.icon}</span>
            <span style={{fontWeight:page===p.id?700:400}}>{p.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
