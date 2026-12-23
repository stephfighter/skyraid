// Rendering only. Every clock is derived from combat time, including the trails.
(() => {
  'use strict';
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const { floor,round,min,max,sin,cos,PI } = Math;
  const histories = new WeakMap();
  const colors = {
    k:'#19172f', s:'#343047', d:'#4d4156', m:'#756274', h:'#a0898a',
    a:'#682735', b:'#ad3230', c:'#ee4622', d1:'#ff791e', e:'#ffb026',
    f:'#ffea66', w:'#fffacf', i:'#6891ae', j:'#b8e4ed'
  };
  function tile(width,height) {
    const canvas=document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    return canvas;
  }
  function stamp(rows) {
    const canvas=tile(rows[0].length,rows.length);
    const c=canvas.getContext('2d');
    rows.forEach((row,y)=>{
      for(let x=0;x<row.length;x++) {
        if(row[x]==='.') continue;
        c.fillStyle=colors[row[x]];
        c.fillRect(x,y,1,1);
      }
    });
    return canvas;
  }

  // Dense soot, cooling ash and a torn fuel line, drawn at native resolution.
  let soot, ash, flame, shrapnel;
  function sprites() {
    soot=stamp([
      '.....mmm......',
      '...mmhhmdd....',
      '..dmhhmmmdd...',
      '.mmdmmdddsdm..',
      'mmmdmddssddmd.',
      'mddsdsssddssd.',
      'ddsdsddsssssk.',
      '.dsddssskskk..',
      '..dsdssskk....',
      '...sskkk......'
    ]);
    ash=stamp([
      '....hh.....',
      '...hmmmh...',
      '.hhmmmmmh..',
      'hmmmdmddmm.',
      'mmdddddddh.',
      '.dddddsdd..',
      '..dsdss....',
      '...ss......'
    ]);
    flame=[
      stamp(['....c..bc..','.....cceeec','..ccceffwwf','bbceefwwwwf','..c..cefff.','.......cc..']),
      stamp(['..c.....c....','....bc.ceec..','..b.cceefwwe.','...cceffwwwfe','cceeeeefwwwf.','..cb..ceefec.','........bc...']),
      stamp(['.........c....','.....c.cefc...','..ccceeeffwe..','...bcceffwwwe.','cbccceeffwwwf.','...c..ceeeefc.','.....bc..cc...'])
    ];
    shrapnel=[
      stamp(['..jjik','.jiisk','kiddk.','kskk..']),
      stamp(['..ik.','.jjik','.iisk','kssk.','kk...']),
      stamp(['.kk...', 'kdsjk.', '.kssjk','..kikk']),
      stamp(['kkk..','kisk.','.kjik','..kik','...k.'])
    ];
  }
  function blit(c,img,x,y,size,alpha=1) {
    if(alpha<=0 || size<1) return;
    const h=max(1,round(size*img.height/img.width));
    c.globalAlpha=min(1,alpha);
    c.drawImage(img,round(x-size/2),round(y-h/2),size,h);
    c.globalAlpha=1;
  }
  function fire(c,x,y,dir,t,level,reduced) {
    const fi=reduced ? 1 : floor(t*17)%3;
    const img=flame[fi];
    const w=round(img.width*level);
    c.save();
    c.translate(round(x),round(y));
    if(dir>0) c.scale(-1,1);
    c.fillStyle='rgba(255,87,28,.26)';
    c.fillRect(-w+1,-3,w+4,7);
    blit(c,img,-w/2+2,0,w);
    if(!reduced) {
      for(let j=0;j<3;j++){
        const d=(t*4+j*.34)%1;
        const px=round(-w*.36-d*level*23),py=round(sin(t*22+j*4)*d*5);
        c.fillStyle=d<.33?colors.w:d<.64?colors.e:colors.c;
        c.fillRect(px,py,d>.75?1:3,1);
      }
    }
    c.restore();
  }

  // Trail samples use a fixed cadence, interpolating the aircraft's path on
  // slower displays. Samples stay in world space when a burning jet banks.
  function damage(c,g,reduced) {
    let history=histories.get(g);
    if(!history || history.t>g.t){
      history={t:g.t,sites:new WeakMap(),puffs:[]};
      histories.set(g,history);
    }
    const puffs=history.puffs;
    function emitter(unit,slot,x,y,dir,scale) {
      const fraction=unit.hp/unit.maxHp;
      if(!(fraction<.6 && fraction>0)) return;
      const severe=fraction<.30;
      const t=g.t;
      if(reduced) {
        blit(c,soot,x+dir*11,y-3,round(10*scale),.63);
        if(severe) fire(c,x,y,dir,t,scale,true);
        return;
      }
      let sites=history.sites.get(unit);
      if(!sites){ sites=[]; history.sites.set(unit,sites); }
      let prev=sites[slot];
      if(!prev || t-prev.t>.18) prev=sites[slot]={t,x,y,next:t};
      const spacing=severe?.041:.076;
      while(prev.next<=t) {
        const f=(prev.next-prev.t)/(t-prev.t || 1);
        const seed=prev.next*89+slot;
        puffs.push({
          t:prev.next, x:prev.x+(x-prev.x)*f, y:prev.y+(y-prev.y)*f,
          seed,dx:dir*(71+sin(seed)*11),dy:-16+11*cos(seed),severe,scale
        });
        prev.next+=spacing;
      }
      prev.t=t;prev.x=x;prev.y=y;
      if(severe) fire(c,x,y,dir,t+slot,scale,false);
      else if((t*3+slot)%1<.28) fire(c,x,y,dir,t+slot,scale*.56,false);
    }
    if(reduced) puffs.length=0;
    let live=0;
    for(const p of puffs) {
      const age=g.t-p.t, f=age/(p.severe?.58:.42);
      if(f>=1) continue;
      puffs[live++]=p;
      const x=p.x+p.dx*age,y=p.y+p.dy*age-16*age*age+1.6*sin(p.seed);
      const size=round((5+f*10)*p.scale);
      blit(c,p.severe?soot:ash,x,y,size,(1-f*f)*(p.severe?.91:.73));
      if(p.severe && f<.52) {
        c.fillStyle=age<.13?colors.e:colors.c;
        c.fillRect(round(x+2*sin(p.seed)),round(y+2),2,1);
      }
    }
    puffs.length=live;
    history.t=g.t;
    emitter(g,0,g.x-18,g.y-1-2*g.bank,-1,1);
    for(const e of g.enemies) emitter(e,0,e.x+e.w*.68,e.y-2,1,e.w>15?.94:.75);
    if(g.boss){
      const b=g.boss;
      emitter(b,0,b.x+34,b.y-10,1,1.34);
      emitter(b,1,b.x+28,b.y+11,1,1.08);
      if(b.hp<b.maxHp*.3) emitter(b,2,b.x-17,b.y-13,1,.92);
    }
  }

  // Assemble each frame from overlapping pixel clusters. One small atlas serves
  // everything from an interceptor's fuel tank to a carrier's reactor.
  const blasts=[];
  function fireball(frame) {
    if(blasts[frame]) return blasts[frame];
    const img=tile(64,64),c=img.getContext('2d');
    const f=frame/16;
    function blob(color,x,y,r) {
      const radius=round(r);
      if(radius<1) return;
      c.fillStyle=color;
      for(let dy=-radius;dy<=radius;dy++){
        const w=round(Math.sqrt(radius*radius-dy*dy));
        c.fillRect(round(x)-w,round(y)+dy,w*2+1,1);
      }
    }
    const radius=6+15*sin(PI*Math.sqrt(f));
    for(let i=0;i<8;i++){
      const a=i*PI/4+.21;
      const d=(8+17*f)*(1+.1*sin(i*8));
      const x=32+cos(a)*d,y=32+sin(a)*d-4*f;
      const r=(.82+.19*cos(i*7))*radius*.58;
      blob(colors.s,x,y,r+1);
      blob(f>.44?colors.d:colors.b,x-1,y-1,r);
      blob(f>.64?colors.m:colors.c,x-2,y-2,r*.76);
      if(f<.6) blob(colors.e,x-1,y-2,r*.55);
    }
    if(f<.84){
      const r=radius*(1-f*.59);
      blob(colors.a,32,32,r+2);
      blob(colors.c,32,32,r+1);
      blob(colors.d1,32,31,r);
      for(let i=0;i<6;i++) {
        const a=i*PI/3+.21;
        const x=32+cos(a)*r*.78,y=32+sin(a)*r*.78;
        blob(colors.c,x,y,r*.54);
        blob(colors.e,x-1,y-1,r*.48);
        blob(colors.f,x-2,y-2,r*.36);
      }
      blob(colors.f,32,32,r*.88);
      blob(colors.w,31,31,r*max(0,.92-f));
      blob(colors.w,35,27,r*max(0,.46-f*.54));
    }
    return blasts[frame]=img;
  }

  function debris(c,x,y,r,t,seed) {
    if(t<.12) return;
    const n=r>17?6:3;
    for(let i=0;i<n;i++) {
      const a=i*2.39+seed;
      const speed=(.8+.28*cos(9*a))*r;
      const dt=.26+t*(2.45-t);
      const u=x+cos(a)*speed*dt, v=y+sin(a)*speed*dt+r*t*t;
      const frame=(floor(t*8)+i)%4;
      const size=round((i%2?.23:.16)*r+1);
      blit(c,shrapnel[frame],u,v,size,min(1,(1-t)*4));
    }
  }
  function burst(c,f,reduced) {
    const {x,y,radius:r}=f;
    const t=f.age/f.life;
    if(r<=7) {
      // Tight star-shaped impact. Do not mask the target with gun smoke.
      const k=max(1,round((1-t)*r));
      c.fillStyle=colors.d1;
      c.fillRect(round(x)-k,round(y)-1,k*2+1,3);
      c.fillRect(round(x)-1,round(y)-k,3,k*2+1);
      c.fillStyle=colors.w;
      c.fillRect(round(x)-k,round(y),k*2+1,1);
      c.fillRect(round(x),round(y)-k,1,k*2+1);
      return;
    }
    const seed=x-f.age*f.dx+y*3;
    if (!reduced && t<.24) {
      const d=round(r*(1+t*2.9));
      c.fillStyle=colors.f;
      c.fillRect(round(x)-d,round(y),2*d,1);
      c.fillRect(round(x),round(y)-round(.8*d),1,round(d*1.6));
    }
    const size=round(r*(reduced?1.35:2.05));
    blit(c,fireball(min(15,floor(t*16))),x,y-4*t,size,(1-t)*3.3);
    if(reduced) return;
    if(r>=13) {
      for(let i=0;i<(r>21?3:2);i++) {
        const a=seed+i*2.4;
        const dt=(t-.16-i*.17)*1.95;
        if(dt<0 || dt>=1) continue;
        blit(c,fireball(floor(dt*16)),x+cos(a)*r*.72,y+sin(a)*r*.68-4*dt,
          round(r*.99),min(1,(1-dt)*3,(1-t)*6));
      }
    }
    debris(c,x,y,r,t,seed);
  }
  // Shared jagged seams keep the four broken pieces aligned at the instant
  // the reactor fails. The frozen pose is reused as the sections drift apart.
  const wrecks=new WeakMap();
  function splitHull(g,t) {
    const pieces=[];
    for(let i=0;i<4;i++){
      const sx=i%2?1:-1, sy=i<2?-1:1;
      const piece=tile(124,86);
      const pen=piece.getContext('2d');
      pen.translate(62,43);
      pen.beginPath();
      pen.moveTo(0,0);
      for(const [x,y] of [[5,6],[-1,11],[4,14],[1,24],[9,27],[2,34],[6,43]])
        pen.lineTo(x*sy,y*sy);
      pen.lineTo(62*sx,43*sy);
      for(const [x,y] of [[62,6],[52,2],[47,5],[42,-2],[36,4],[32,-1],[23,1],[17,-5],[14,2],[7,-3]])
        pen.lineTo(x*sx,y*sx);
      pen.closePath();
      pen.clip();
      window.Sprites.boss(pen,g.stage,0,0,g.t-t,1);
      pieces.push(piece);
    }
    wrecks.set(g,pieces);
    return pieces;
  }
  function wreck(c,g,reduced) {
    if(reduced || g.end?.result!=='win' || !g.boss) return;
    const t=1.6-g.end.delay;
    if(t<0 || t>.90) return;
    const boss=g.boss, pieces=wrecks.get(g) || splitHull(g,t);
    // The broken hull splits into four sections underneath the delayed blasts.
    for(let i=0;i<4;i++) {
      const sign=i%2?1:-1;
      const x=boss.x+sign*t*(i<2?26:16)-t*10;
      const y=boss.y+t*t*84+(i<2?-33:12)*t+sign*t*11;
      blit(c,pieces[i],x,y,124,min(.93,(.9-t)*2));
    }
  }
  function draw(c,g) {
    if(!soot) sprites();
    const reduced=reduce?.matches;
    c.save();
    c.imageSmoothingEnabled=false;
    wreck(c,g,reduced);
    damage(c,g,reduced);
    for(const f of g.fx) {
      if(f.age<0 || f.age>=f.life) continue;
      if(f.radius) {burst(c,f,reduced);continue;}
      if(reduced && f.age>f.life*.42) continue;
      const large=f.age<f.life*.43;
      const vertical=Math.abs(f.dy)>Math.abs(f.dx);
      c.fillStyle=f.color;
      c.fillRect(round(f.x),round(f.y),vertical?1:large?3:2,vertical&&large?3:1);
    }
    c.restore();
  }
  window.FlightEffects={draw};
})();
