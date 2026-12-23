/* Each environment is painted once into wraparound strips. All dimensions
   are in native pixels, and motion is quantized only at draw time. */
window.Scenery = (() => {
  'use strict';
  const W = 480, H = 270, tau = 2 * Math.PI;
  const { floor, ceil, round, min, max, abs, sin, cos, sqrt } = Math;
  const mod = (x, m) => ((x % m) + m) % m;
  const pal = s => s.split(' ').map(v => parseInt(v,16));
  const mix = (a,b,f) => {
    const g = 1 - f;
    return (round((a>>16)*g + (b>>16)*f)<<16) |
      (round(((a>>8)&255)*g + ((b>>8)&255)*f)<<8) |
      round((a&255)*g + (b&255)*f);
  };
  function random(seed) {
    return (a=0,b=1) => {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      return a + (b-a)*seed/4294967296;
    };
  }

  // Pixel primitives wrap at either edge so silhouettes cross the seam.
  class Strip {
    constructor(width, top, speed, draw) {
      this.w = width;
      this.top = top;
      this.speed = speed;
      const canvas = this.image = document.createElement('canvas');
      canvas.width = width;
      canvas.height = H-top;
      const ctx = canvas.getContext('2d');
      const data = ctx.createImageData(width,H-top);
      this.pixels = new Uint32Array(data.data.buffer);
      draw(this);
      // Convert the artist's 0xRRGGBB values into opaque RGBA.
      for (let i=0; i<this.pixels.length; i++) {
        const c = this.pixels[i];
        if (c) this.pixels[i] = 0xff000000 | (c&255)<<16 | (c&65280) | (c>>16);
      }
      ctx.putImageData(data,0,0);
      this.pixels = null;
    }
    row(x,y,w,c) {
      if (y<this.top || y>=H || w<1) return;
      x = mod(x,this.w);
      const i = (y-this.top)*this.w;
      if (w<=8 && x+w<=this.w) {
        for(let j=i+x;j<i+x+w;j++) this.pixels[j]=c;
        return;
      }
      this.pixels.fill(c,i+x,i+min(x+w,this.w));
      if(x+w>this.w) this.pixels.fill(c,i,i+min(x+w-this.w,this.w));
    }
    rect(x,y,w,h,c) {
      x = round(x); y = round(y); w = round(w); h = round(h);
      for(let j=max(this.top,y); j<min(y+h,H); j++) this.row(x,j,w,c);
    }
    dot(x,y,c) {
      y=round(y);
      if (y>=this.top && y<H) this.pixels[(y-this.top)*this.w+mod(round(x),this.w)] = c;
    }
    line(x,y,x1,y1,c,width=1) {
      const n = max(1,ceil(max(abs(x1-x),abs(y1-y))));
      for(let i=0;i<=n;i++) this.rect(x+(x1-x)*i/n,y+(y1-y)*i/n,width,width,c);
    }
    oval(x,y,a,b,c) {
      a=max(1,round(a)); b=max(1,round(b)); x=round(x); y=round(y);
      for(let j=-b;j<=b;j++) {
        const dx = floor(a*sqrt(1-j*j/(b*b+b*.45)));
        this.row(x-dx,y+j,2*dx+1,c);
      }
    }
    paint(ctx,t) {
      const x = -floor(mod(t*this.speed,this.w));
      ctx.drawImage(this.image, x, this.top);
      if(x+this.w<W) ctx.drawImage(this.image,x+this.w,this.top);
    }
  }

  function bands(s, stops, step=6) {
    for(let i=1;i<stops.length;i++) {
      const [a,c] = stops[i-1], [b,d] = stops[i];
      for (let y=a;y<b;y+=step) {
        const f = (y-a)/(b-a);
        s.rect(0,y,s.w,min(step,b-y),mix(c,d,f));
      }
    }
  }

  function disc(s,x,y,r,c,halo,cut=false) {
    if (halo) {
      for(let j=max(0,y-r*3); j<min(H,y+r*3);j++) {
        for(let i=-r*3;i<=r*3;i++) {
          const d = sqrt(i*i+(j-y)**2)/r;
          if (d<3) {
            const p = s.pixels[(j-s.top)*s.w+x+i];
            s.dot(x+i,j,mix(p,halo,round((3-d)**2*6)/64));
          }
        }
      }
    }
    for(let dy=-r;dy<=r;dy++) {
      if(cut && dy>3 && dy%5<=dy/9) continue;
      const w=floor(sqrt(r*r-dy*dy));
      s.rect(x-w,y+dy,w*2+1,1,c);
    }
  }

  function stars(s,r,n,base,glow) {
    for(let i=0;i<n;i++) {
      const x=floor(r(0,s.w)), y=floor(r(0,H)), c=mix(base,glow,r());
      if (i%24===0) {
        s.rect(x-1,y,3,1,base);
        s.rect(x,y-2,1,5,base);
      }
      s.dot(x,y,c);
    }
  }

  // Five cloud colours from the blue underside to the warm sunlit cap.
  function cumulus(s,r,x,y,h,c) {
    const k=h/100;
    const ball = (cx,cy,a,b) => {
      s.oval(cx,cy,a,b,c[0]);
      s.oval(cx-a*.04,cy-b*.17,a*.95,b*.86,c[1]);
      s.oval(cx-a*.1,cy-b*.36,a*.9,b*.71,c[2]);
      s.oval(cx-a*.21,cy-b*.58,a*.78,b*.54,c[3]);
      s.oval(cx-a*.37,cy-b*.76,a*.56,b*.38,c[4]);
      for(let j=0;j<7;j++) {
        const u=r(-.86,.75), m=r(.12,.48), v=r(.2,.8);
        s.oval(cx+u*a,cy-b*(1.02-v)*sqrt(1-u*u),a*m,b*m*.78,c[v<.5?3:2]);
      }
    };
    for(let i=0;i<5;i++) {
      const a=20+i*10;
      ball(x+i*1.5*k,y-(79-i*17)*k,a*k,(21+i*2)*k);
    }
    const count=h<50?18:48;
    for(let i=0;i<count;i++) {
      const j = i/count, dx = r(-1,1)*(j*88+10), a = r(4,17+11*j);
      const dy = (94-(j*84))*(1-abs(dx)/130);
      ball(x+dx*k,y-dy*k,a*k,a*k*r(.65,1.08));
    }
    for(let i=0;i<18;i++) {
      s.oval(x+r(-110,110)*k,y-r(0,8)*k,r(12,46)*k,r(1,6)*k,c[floor(r(0,3))]);
    }
  }

  function wisps(s,r,n,colour,lo=25,hi=155) {
    for(let j=0;j<n;j++) {
      const x=r(0,s.w), y=r(lo,hi), a=r(10,55);
      for(let i=0;i<12;i++)
        s.rect(x+r(-a,.7*a),y+r(-2,2),r(2,.8*a),1,colour);
    }
  }

  function hills(s,r,y,h,n,c,rough=1) {
    const phases = [r(0,6),r(0,6),r(0,6),r(0,6)];
    let drift=0;
    for(let x=0;x<s.w;x++) {
      const a=tau*x/s.w*n;
      drift=drift*.85+r(-1,1)*rough;
      const z = y-h*(.42+.26*cos(a+phases[0])+.19*sin(2*a+phases[1])+
        .14*cos(4*a+phases[2])+.06*sin(9*a+phases[3]))+drift;
      s.rect(x,z,1,H-z,c);
    }
  }

  function ocean(s,r,y,p) {
    const [rim,light,base,deep,spark] = p;
    bands(s,[[y,light],[y+18,base],[H,deep]],4);
    s.rect(0,y,s.w,2,rim);
    for(let i=0;i<500;i++) {
      const x=r(0,s.w), a=r(y+2,H), f=(a-y)/(H-y);
      const col=mix(base,i%4===0 ? light : deep,r(.15,.55));
      s.rect(x,a,r(2,12+f*15),1+f,col);
      if (i%3===0) s.rect(x+3,a-1,r(2,9),1,i%12===0?spark:light);
    }
  }

  function glints(ctx,t,y,speed,color,n=48) {
    ctx.fillStyle=color;
    for(let i=0;i<n;i++) {
      const pulse=sin(i*1.7+t*4);
      if(pulse<.45) continue;
      const x=mod(i*1933-speed*t,W), j=(i*1447)%(H-y);
      ctx.fillRect(floor(x),y+j,1+floor(13*(pulse-.45)),1);
    }
  }

  function palm(s,r,x,y,h,c) {
    const sign=r()<.5?1:-1;
    for(let i=0;i<h;i++) s.rect(x+sign*7*sin(i/h*1.65),y-i,2,1,c);
    x+=7*sign;
    for(let i=0;i<12;i++) {
      const a = r(6,17)*(i%2===0?1:-1), b = r(-8,8);
      for(let j=0;j<18;j++) {
        const f=j/18;
        s.rect(x+a*f,y-h+b*f-4*sin(f*3),2,j%4===0?1:2+r()*2,c);
      }
    }
  }

  function islands(s,r,x,y,w,h,col) {
    const [shadow,rock,light,jungle,leaf,lime] = col;
    const relief = [];
    for(let j=0;j<5;j++) {
      const offset=[-.69,.73,-.37,.32,0][j];
      relief.push([offset,r(.19,.42), j===4?1:r(.43,.88)*(1-abs(offset)*.53)]);
    }
    let noise=0, vein=0;
    for(let i=-w;i<=w;i++) {
      let a=0;
      for(const [center,rad,height] of relief) {
        const d=abs(i/w-center)/rad;
        a=max(a,height*(1-min(1,d**4))**.45);
      }
      noise=noise*.8+r(-2,2);
      if (i%3===0) vein=r();
      const top=min(y-3,floor(y-a*h+noise));
      s.rect(x+i,top,1,y-top,shadow);
      const tone=vein-sin(i/5)*.24;
      const end=floor(r(.38,.94)*(y-top));
      s.rect(x+i,top,1,end,tone>.74?light:tone>.29?rock:shadow);
      s.rect(x+i,top,1,end*.5,rock);
      if(i%2===0) {
        const size = r(1.5,4.5);
        s.oval(x+i,top,size,size,jungle);
        s.oval(x+i-1,top-2,size*.9,size*.7,leaf);
        s.oval(x+i-1,top-3,size*.7,size*.5,r()>.46?lime:leaf);
        const yy = min(y-5,y-r(3,10)-5*cos(i/12));
        s.oval(x+i,yy,5,6,jungle);
        s.oval(x+i-1,yy-3,4,3,r()>.3?leaf:lime);
      }
    }
    s.oval(x,y,w+4,4,jungle);
    s.rect(x-w-6,y+2,w*2+13,3,0xffefb5);
    s.rect(x-w-12,y+5,w*2+22,1,0xe6ffff);
    for(let i=0;i<26;i++)
      s.rect(x+r(-w-12,w),y+r(5,11),r(2,20),1,i%4?0x3ec7c6:0xb8ffea);
  }

  function atoll(layer,fx,r) {
    const p=pal('7cbfe9 a3dbf3 caf0fc e4f8ff fffdec');
    layer(W,0,0,s=>bands(s,[[0,0x297ac5],[91,0x54b8ed],[190,0x99ecf5],[H,0xbee9f2]]));
    layer(768,15,3,s=>{
      wisps(s,r,13,0x90d6f1,28,102);
      for(let x=0;x<s.w;x+=68) cumulus(s,r,x,192,r(20,54),p);
      for(const [x,y,h] of [[46,176,103],[95,178,62],[319,167,47],[408,178,128],[635,181,80]])
        cumulus(s,r,x,y,h,p);
    });
    layer(768,130,7,s=>{
      hills(s,r,201,52,5,0x80c7dc);
      hills(s,r,211,37,8,0x55adca);
      ocean(s,r,203,pal('d0f7f1 69e1de 28c6d1 137bb8 ffffe2'));
    });
    fx((ctx,t)=>glints(ctx,t,205,14,'#dcfff6'));
    layer(832,114,15,s=>{
      const c=pal('337d9c 4d97a6 79b9ae 23897c 52b580 91d772');
      islands(s,r,76,210,74,63,c);
      islands(s,r,340,209,59,45,c);
      islands(s,r,600,213,94,83,c);
      islands(s,r,762,210,24,28,c);
    });
    layer(768,168,34,s=>{
      const c=pal('295a7b 397289 639b91 1a6c68 299977 91ca60');
      islands(s,r,173,235,66,21,c);
      islands(s,r,454,229,60,46,c);
      islands(s,r,651,237,44,12,c);
      for(const x of [126,130,213,434,482,486,640]) palm(s,r,x,229,r(10,27),0x226568);
    });
    fx((ctx,t)=>glints(ctx,t,249,50,'#acffff',18));
    layer(896,205,78,s=>{
      for (const x of [8,347,738]) {
        for(let i=0;i<3;i++) palm(s,r,x+r(-21,21),273,r(17,45),0x174c60);
        for(let i=-57;i<58;i+=4) s.oval(x+i,268+abs(i)/4,r(7,14),r(7,18),0x19455c);
      }
    });
  }

  function mesa(s,r,x,y,w,h,c) {
    // Stratified rock with alternating sunlit and shaded vertical faces.
    let noise=0, facet=0;
    const fault = r(-.08,.08);
    for(let i=-w;i<=w;i++) {
      if(r()<.2) facet=r(-.35,.35);
      noise=noise*.8+r(-1.5,1.5);
      const u=i/w, d=abs(u), taper=max(0,d-.4);
      const z=1-taper*.25-min(1,max(0,d-.44)*16)*.5-max(0,d-.54)*.76;
      const top=floor(y-h*z+noise);
      const v = facet-u*.61+sin(i*.26)*.18;
      const tone = v<-.33 ? 0 : v<-.03 ? 1 : v<.27 ? 2 : 3;
      s.rect(x+i,top,1,y-top,c[tone]);
      s.rect(x+i,top,1,2,c[min(4,tone+2)]);
      for(const q of [.12,.16,.44,.49,.59,.79]) {
        const a=y-h*(1-q)+fault*i+sin(i*.07+2)*2;
        if(a>top+1) s.rect(x+i,a,1,q===.12||q===.44?4:1,c[max(0,tone-1)]);
      }
      if (u<-.38 || d<.4 && r()<.09)
        s.rect(x+i,top,1,r(2,h*.2),c[min(4,tone+1)]);
    }
  }

  function desert(layer,fx,r) {
    layer(W,0,0,s=>{
      bands(s,[[0,0x337ba5],[86,0x89cace],[152,0xffd69a],[210,0xffac72],[H,0xefa36d]]);
      disc(s,334,103,23,0xfff9cd,0xffedb5);
    });
    layer(768,20,4,s=>{
      wisps(s,r,12,0xc0e2d9,45,103);
      wisps(s,r,12,0xffe6be,101,142);
      hills(s,r,196,64,4,0xe89a82,.5);
      hills(s,r,207,36,6,0xc77f77);
    });
    layer(832,79,11,s=>{
      const c=pal('a56067 bb6e66 d48162 e99767 ffc780');
      mesa(s,r,322,211,89,80,c);
      mesa(s,r,257,211,24,106,c);
      mesa(s,r,238,211,11,88,c);
      mesa(s,r,574,211,122,109,c);
      mesa(s,r,765,211,78,59,c);
      mesa(s,r,91,211,86,74,c);
      bands(s,[[210,0xec975f],[H,0xc66151]]);
      for(let j=0;j<90;j++) s.rect(r(0,s.w),r(211,250),r(5,64),1,0xd66f53);
    });
    layer(864,81,25,s=>{
      const c=pal('723e55 994151 c25842 d8734b ffad5e');
      for(const [x,w,h] of [[15,88,116],[69,18,102],[108,51,60],[425,47,83],[447,47,117],[614,121,55],[765,27,83]]) {
        mesa(s,r,x,244,w,h,c);
      }
      hills(s,r,258,35,5,0xa44e49);
      hills(s,r,266,25,5,0x673653);
    });
    // Wooden viaduct and telegraph lines.
    layer(720,184,63,s=>{
      for(let x=0;x<s.w;x+=24) {
        s.rect(x,243,4,28,0x402c41);
        s.line(x,269,x+24,245,0x402c41,2);
        s.line(x,245,x+24,269,0x402c41,2);
        s.rect(x+3,245,1,22,0x7d4640);
      }
      s.rect(0,239,s.w,7,0x352841);
      s.rect(0,240,s.w,1,0xe29158);
      s.rect(0,243,s.w,2,0x6a3640);
      for(let x=0;x<s.w;x+=6) s.rect(x,241,4,1,0xad5944);
      for(let x=0;x<s.w;x+=144) {
        s.rect(x,204,3,36,0x523040);
        s.rect(x-6,208,15,2,0x523040);
        s.rect(x-4,212,11,1,0x523040);
        for(let i=0;i<144;i++) s.dot(x+i,208+7*sin(Math.PI*i/144),0x6b393f);
      }
    });
    layer(704,208,86,s=>{
      for(const x of [25,156,366,645]) {
        s.oval(x,275,r(45,76),r(18,37),0x3e273f);
        const y=r(209,222);
        s.rect(x,y,5,50,0x3e273f);
        for(let i=-1;i<=1;i+=2) {
          s.rect(x+i*9,y+8+4*i,4,12,0x3e273f);
          s.rect(x+min(0,i*9),y+17+4*i,12,4,0x3e273f);
        }
      }
    });
  }

  function skyline(s,r,base,h,w,c,lit) {
    for(let x=0;x<s.w;) {
      const a=floor(r(w*.43,w)), b=floor(r(.19,1)*h), y=base-b;
      const windows=r()<.5?c[3]:c[4];
      s.rect(x,y,a,b+1,c[0]);
      s.rect(x,y,a*.32,b+1,c[1]);
      s.rect(x,y,a,1,c[2]);
      s.rect(x+2,y-3,a*.5,3,c[0]);
      if(r()<.4) {
        s.rect(x+4,y-15,1,15,c[1]);
        s.dot(x+4,y-16,0xff7385);
      }
      for(let j=y+3;j<base;j+=4) {
        if(r()>.64) continue;
        for(let i=2;i<a-1;i+=3)
          if (r()<lit) s.rect(x+i,j,2,1,windows);
      }
      if(w>16 && r()<.35) {
        s.rect(x+a-3,y+1,1,b*.6,c[2]);
        s.rect(x,y+5,a,1,c[2]);
      }
      x+=a+floor(r(0,3));
    }
  }

  function metropolis(layer,fx,r) {
    layer(W,0,0,s=>{
      bands(s,[[0,0x111739],[86,0x393876],[161,0x965ba4],[203,0xe87b9d],[H,0xf6a4a8]],4);
      disc(s,351,78,30,0xffc1c6,0xf586bd,true);
      stars(s,r,138,0x605791,0xaa9ccc);
    });
    layer(690,78,4,s=>{
      wisps(s,r,12,0x82579c,88,126);
      wisps(s,r,10,0xc06ca1,145,184);
      skyline(s,r,209,71,16,pal('725393 825899 975d99 97699e b26f9d'),.35);
    });
    layer(864,43,9,s=>{
      const c=pal('38376e 494886 8365b3 8083ce d07ca9');
      skyline(s,r,222,102,31,c,.49);
      for (const x of [87,414,680]) {
        const y=r(57,92);
        s.rect(x,y,2,94,c[1]);
        s.rect(x-2,y+26,6,87,c[0]);
        for(let i=0;i<109;i++) {
          const a=3+i*i/720;
          s.rect(x-a,y+48+i,a*2,1,c[0]);
          s.dot(x+a,y+48+i,c[3]);
        }
        s.oval(x,y+47,14,5,c[1]);
        s.rect(x-17,y+44,34,4,c[0]);
        s.rect(x-14,y+45,28,1,c[4]);
        s.rect(x,y-2,2,2,0xff88a0);
      }
    });
    layer(768,115,22,s=>{
      skyline(s,r,234,96,39,pal('1e2453 2b3167 e1689a 4f92cd f7aa97'),.58);
      ocean(s,r,230,pal('797ec8 475190 323874 262657 9584c9'));
      for(let i=0;i<76;i++) {
        const x=r(0,s.w), col=r()>.5?0x57b8d1:0xd681ba;
        for(let j=0;j<7;j++) s.rect(x+r(-5,5),r(231,251),r(2,8),1,col);
      }
    });
    fx((ctx,t)=>glints(ctx,t,231,26,'#84d8fa',24));
    layer(768,195,53,s=>{
      for(let x=0;x<s.w;x+=128) {
        s.rect(x,202,5,72,0x121a3d);
        s.dot(x+2,201,0xfb6498);
        for(let j=-1;j<2;j+=2) {
          s.line(x+2,211,x+j*44,246,0x1c254e);
          s.line(x+2,216,x+j*25,246,0x182046);
        }
      }
      s.rect(0,246,s.w,6,0x171d42);
      s.rect(0,247,s.w,1,0x9a538b);
      for(let i=0;i<s.w;i+=6) s.rect(i,245,2,1,0xffad98);
    });
    layer(744,196,83,s=>skyline(s,r,270,43,68,pal('101733 131e45 414b89 367ab1 b5438a'),.38));
  }

  // Each peak has a winding, broken ridge between light and shadow.
  function peak(s,r,x,y,a,h,c) {
    let edge=1, drift=0;
    for(let j=0;j<h;j++) {
      const f=j/h;
      drift=drift*.85+r(-1.6,1.6);
      edge=max(1,edge+r(-1,3));
      const w=max(1,(f*a*.8+edge*.2)+drift);
      const ridge=sin(j*.17+x)*j*.12-j*(.16+.2*cos(x))+drift;
      const left=x-w, top=y-h+j;
      s.rect(left,top,w*2,1,c[1]);
      s.rect(left,top,w+ridge,1,c[4]);
      s.rect(left,top,w*.28+drift,1,c[3]);
      for(let k=0;k<8;k++) {
        const u=(k+sin(j*.15+k*11)*.4)/8;
        const d=cos(k*3+j*.26)*w*.04;
        const shade=k%3===0?0:1;
        s.rect(x+ridge+(w-ridge)*u+d,top,w*.08+r(0,3),1,c[shade]);
        if(k%2===0) s.rect(x+ridge-(w+ridge)*u+d,top,w*.07+r(-1,2),1,c[2+k%3]);
      }
      if(f>.62) s.rect(x+ridge-w*.12,top,w*.43,1,c[0]);
    }
  }

  function pines(s,r,y,h,c) {
    for(let x=0;x<s.w;x+=3) {
      const a=r(.3,1)*h;
      const base=y+5*sin(x*.13)+3*cos(x*.062);
      for(let j=0;j<a;j++) {
        const w=floor(j*(.18+.07*cos(j*1.25))+r(0,1.3));
        s.rect(x-w,base-a+j,w*2+1,1,c);
      }
      s.rect(x-2,base-1,4,40,c);
    }
  }

  function alpine(layer,fx,r) {
    layer(W,0,0,s=>{
      bands(s,[[0,0x545e9e],[77,0xc294b9],[125,0xffb49b],[162,0xffdfad],[H,0xf4decc]],4);
      disc(s,208,126,21,0xfffdda,0xffdb94);
    });
    layer(704,23,4,s=>{
      wisps(s,r,12,0xd6a2ba,33,78);
      wisps(s,r,12,0xffcfae,86,128);
      hills(s,r,208,81,5,0xdca8b7,.5);
    });
    layer(864,58,8,s=>{
      const c=pal('675e92 8b79ae bba5cf e4b9c9 ffe7cc');
      for(const [x,h] of [[1,97],[98,138],[184,75],[280,95],[375,152],[451,119],[533,67],[687,143],[789,83]])
        peak(s,r,x,220,117,h,c);
      hills(s,r,227,69,4,0x8176aa);
    });
    layer(864,87,16,s=>{
      const c=pal('47497b 586696 9493b8 b9b1cb fbd7c5');
      for(const [x,h] of [[55,128],[110,74],[362,84],[480,118],[655,64],[801,92]]) peak(s,r,x,233,128,h,c);
      hills(s,r,236,39,7,0x56628d);
      pines(s,r,233,15,0x3a5077);
      s.rect(0,230,s.w,40,0xc1bed7);
      for(let i=0;i<120;i++) s.rect(r(0,s.w),r(230,260),r(2,60),1,i%3===0?0xf9dacd:0x9fafd1);
    });
    layer(672,190,41,s=>{
      pines(s,r,259,35,0x2e426b);
      hills(s,r,265,14,6,0xaebdde);
    });
    layer(864,195,82,s=>{
      for(let j=0;j<20;j++) {
        const x=r(0,s.w), a=r(20,65);
        for(let i=0;i<a;i++) {
          const w=floor(i*(.12+sin(i*.65)*.05));
          s.rect(x-w,272-a+i,w*2+1,1,0x203158);
          if(i%9<3) s.rect(x-w,272-a+i,w+1,1,0x7888b3);
        }
      }
    });
    fx((ctx,t)=>{
      ctx.fillStyle='#fffcdebb';
      for(let i=0;i<52;i++)
        ctx.fillRect(floor(mod(2353*i-(44+i)*t+4*sin(2*t+i),W)),floor(mod(3449*i+18*t,H)),1,1);
    });
  }

  function canopy(s,r,x,y,w,c) {
    for(let i=0;i<w;i+=3) {
      const px=x+i, py=y+sin(px*.18)*3+r(-3,4), size=r(3,8);
      s.oval(px,py,size,size,c[0]);
      s.oval(px-1,py-size*.35,size*.9,size*.7,c[1]);
      s.oval(px-2,py-size*.7,size*.65,size*.4,c[2]);
      s.rect(px-3,py-size,2,1,c[3]);
      if (r()<.21) {
        const h=r(6,27);
        s.rect(px,py+3,1,h,c[0]);
        for(let j=3;j<h;j+=4) s.rect(px-1,py+j,3,2,c[1]);
      }
    }
  }

  function jungle(layer,fx,r) {
    layer(W,0,0,s=>bands(s,[[0,0x378f9d],[70,0x92d8bd],[133,0xffedb5],[H,0x83d8c6]]));
    layer(768,15,3,s=>{
      const c=pal('a6d6bc b6e2c6 d9e8bc e7efb6 fff2ca');
      for(const x of [23,248,430,615]) cumulus(s,r,x,136,r(40,93),c);
      hills(s,r,191,82,5,0x8ac1a3,1.6);
      hills(s,r,200,65,6,0x6daa99,1.4);
    });
    const falls=[];
    layer(864,65,10,s=>{
      const c=pal('286970 3a8b76 60ab6c 9dc971');
      const terraces=[[56,70,122],[171,49,164],[321,83,151],[453,60,106],[562,61,169],[706,90,137],[810,50,154]];
      for(const [x,w,y] of terraces) {
        s.rect(x-w,y,w*2,220-y,0x2d6872);
        for(let i=0;i<w*2;i+=5) {
          const px=x-w+i;
          const h=r(.47,1)*(210-y);
          s.rect(px,y,5,h,r()<.5?0x3e8376:0x387575);
          s.rect(px,y,2,h*.85,0x549b77);
        }
        // Stepped overgrown temples at the edge of the plateau.
        if (w>60) {
          const a=x-24;
          for(let j=0;j<5;j++) {
            s.rect(a-22+j*3,y-10-j*5,44-j*6,7,0x397673);
            s.rect(a-23+j*3,y-10-j*5,46-j*6,2,0x75af8b);
          }
          s.rect(a-7,y-42,14,12,0x437977);
          s.rect(a-3,y-39,6,9,0x2b6167);
          s.rect(a-9,y-44,18,3,0x79af88);
          s.rect(a-6,y-47,12,3,0x508a75);
        }
        canopy(s,r,x-w,y,w*2,c);
        const center=x+floor(w*.24);
        for(const [dx,a] of [[-9,3],[0,14],[18,6]]) {
          const px=center+dx;
          falls.push([px,y,a]);
          s.rect(px,y,a,217-y,0x7adac3);
          s.rect(px,y,ceil(a*.4),217-y,0xb7f0d7);
          s.rect(px,y,a,2,0xe4f7d8);
          s.rect(px+1,y+2,1,r(6,38),0xe4f7d8);
          s.oval(px,214,11,5,0xd3f7de);
          s.oval(px+5,216,16,5,0x98e7ce);
        }
      }
      ocean(s,r,218,pal('b7edc4 67c2ab 358e87 125967 e6f7c9'));
    });
    fx((ctx,t)=>{
      ctx.fillStyle='#edffda99';
      for(const [x,y,w] of falls) {
        const px=mod(x-floor(10*t),864);
        if (px<W) for(let j=0;j<w;j++) {
          const py=mod(floor(t*67)+j*53+j*j,207-y);
          ctx.fillRect(px+j,y+py,1,6);
        }
      }
    });
    layer(768,136,28,s=>{
      const c=pal('15575c 23745e 419252 77b64f');
      for (const [x,w] of [[16,119],[270,74],[484,130],[701,47]]) {
        s.oval(x,234,w,11,c[0]);
        for(let j=0;j<8;j++) {
          const px=x+r(-w*.8,w*.8), py=r(161,208);
          s.rect(px,py,4,236-py,0x215b58);
          s.oval(px,py,21,10,c[0]);
          canopy(s,r,px-17,py-4,38,c);
        }
        canopy(s,r,x-w+7,221,w*2-14,c);
        s.rect(x-w,241,2*w,5,0x135e68);
        for(let i=0;i<34;i++) s.rect(x+sin(i*19)*w,242+i%6,7,1,0x37917e);
        s.rect(x-w,240,2*w,1,0x66af77);
      }
    });
    layer(864,160,63,s=>{
      const c=pal('133f4b 165949 25694f 509344');
      hills(s,r,271,17,5,c[0]);
      for(let x=0;x<s.w;x+=8) {
        const y=260+sin(x*.023)*15;
        s.oval(x,y,16,13,c[0]);
        canopy(s,r,x,y,9,c);
        if(r()<.1) palm(s,r,x,y,r(32,61),0x123f45);
      }
    });
  }

  function rig(s,r,x,y,h,c) {
    const [frame,beam,shine,light] = c;
    for(let i=-1;i<=1;i++) {
      const a=x+i*28;
      s.rect(a,y+4,7,54,frame);
      s.rect(a,y+4,2,54,beam);
      s.line(a,y+40,a+25,y+4,frame,2);
      s.line(a,y+5,a-24,y+40,frame,2);
    }
    s.rect(x-48,y,96,7,frame);
    s.rect(x-48,y,96,1,shine);
    s.rect(x-48,y+3,96,1,beam);
    for(let i=0;i<6;i++) {
      const top=floor(r(7,21));
      s.rect(x-42+i*14,y-top,14,top,frame);
      s.rect(x-42+i*14,y-top,11,2,beam);
      for(let j=1;j<11;j+=4) s.rect(x-42+i*14+j,y-top+4,2,1,light);
    }
    for(const dir of [-1,1]) {
      s.line(x+3*dir,y-h,x+15*dir,y,frame,2);
      for(let j=0;j<h-10;j+=10) {
        const a=3+j*12/h;
        s.line(x+a*dir,y-h+j,x-(a+2)*dir,y-h+j+10,beam);
        s.rect(x-a,y-h+j,a*2,2,frame);
      }
    }
    s.rect(x-5,y-h-2,12,4,frame);
    s.rect(x-2,y-h-5,4,3,light);
    s.rect(x+27,y-36,4,36,frame);
    s.line(x+28,y-36,x+62,y-46,frame);
    s.line(x+28,y-22,x+62,y-46,frame,2);
    s.rect(x+62,y-45,1,30,beam);
    s.rect(x+61,y-17,3,3,frame);
    s.rect(x-35,y-30,4,30,frame);
    s.rect(x-35,y-31,4,2,light);
  }

  function storm(layer,fx,r) {
    layer(W,0,0,s=>bands(s,[[0,0x152643],[96,0x426585],[157,0x729ba5],[206,0xb2c5bd],[H,0x568b9b]]));
    layer(896,0,7,s=>{
      const mist=random(242);
      for(let i=0;i<77;i++) {
        const x=r(0,s.w), y=r(0,83)+15*cos(x*.034), a=r(43,118), b=r(15,35);
        const c = mix(0x243650,0x456482,y/155);
        for(let j=0;j<12;j++) {
          const dx=mist(-a*.73,a*.73), py=y+b*sqrt(1-dx*dx/a/a)*.65+mist(-4,5);
          const rad=mist(8,28);
          s.oval(x+dx,py,rad,rad*.58,mix(c,0x8491a8,.24));
          s.oval(x+dx-1,py-2,rad,rad*.58,mix(c,0x476483,mist(.1,.45)));
        }
        s.oval(x,y-6,a,b,c);
        s.oval(x-5,y-10,a*.9,b,mix(c,0x152643,.33));
      }
      wisps(s,r,22,0x597c92,106,135);
      hills(s,r,205,37,5,0x638795);
      ocean(s,r,194,pal('8ab2b8 508598 39637e 254364 97b7be'));
    });
    layer(864,97,13,s=>{
      const c=pal('35506a 4f6b7b 6c8998 ecb67b');
      for(const x of [42,212,437,691]) rig(s,r,x,184,r(51,75),c);
      ocean(s,r,212,pal('77979d 48748c 305c78 1e3657 87a6b0'));
    });
    layer(864,94,29,s=>{
      const c=pal('1d304b 374e66 637785 ffd77a');
      for(const x of [101,502,657]) rig(s,r,x,213,r(82,108),c);
      ocean(s,r,245,pal('607d8e 32536a 233e5d 192946 7293a3'));
    });
    layer(720,224,61,s=>{
      for(let x=0;x<s.w;x++) {
        const h=244+sin(tau*x/72)*4+sin(tau*x/120)*6;
        s.rect(x,h,1,38,0x172b47);
        s.rect(x,h,1,r(1,4),h<239?0x7493a0:0x355572);
      }
      for(let i=0;i<78;i++) s.rect(r(0,s.w),r(253,270),r(3,18),1,0x294463);
    });
    const rain = new Strip(W,0,0,s=>{
      for(let i=0;i<103;i++) {
        const x=mod(i*4433,W), y=mod(i*113,H);
        for(let j=0;j<4;j++) s.dot(x-j,mod(y+j,H),0xd5efff);
      }
    });
    fx((ctx,t)=>{
      const x=-floor(mod(202*t,W)), y=-floor(mod(-197*t,H));
      const alpha=ctx.globalAlpha;
      ctx.globalAlpha=alpha*.25;
      ctx.drawImage(rain.image,x,y);
      ctx.drawImage(rain.image,x+W,y);
      ctx.drawImage(rain.image,x,y+H);
      ctx.drawImage(rain.image,x+W,y+H);
      ctx.globalAlpha=alpha;
    });
  }

  function caldera(s,r,x,y,h,c) {
    // Stratovolcano, smoke trails and molten channels.
    const top=y-h, ash=random(x);
    for(let i=0;i<36;i++) {
      const px=x+i*2.7+r(-9,9), py=top-i*3;
      const a=i*.68+r(5,15);
      for(let j=0;j<7;j++) {
        const sx=px+ash(-a,a), sy=py+ash(-5,5), rad=a*ash(.4,.96);
        const shade=ash(.12,.76);
        s.oval(sx,sy,rad,rad*.75,i<6?0xd4674a:0x904150);
        s.oval(sx,sy-2,rad,rad*.7,i<6?0xaa4140:mix(0x5d324c,0x8c3544,shade));
        s.oval(sx+1,sy-5,rad*.96,rad*.66,mix(0x462e4b,0x7d3445,shade));
      }
    }
    for(let j=0;j<h;j++) {
      const w=17+j*.74+(j**2)/(h*2)+r(-1,2);
      s.rect(x-w,top+j,w*2,1,c[0]);
      for(let i=0;i<12;i++) {
        const f=i/6-1;
        s.rect(x+f*w+sin(j*.21+i)*4,top+j,w*r(.03,.16),1,c[1+i%2]);
      }
    }
    for(let i=0;i<6;i++) {
      let px=x-13+i*5, drift=0;
      for(let j=0;j<h*r(.72,1.1);j++) {
        const step=(i-2.5)*.37*(.6+j/h);
        drift=drift*.77+r(-.55,.55);
        px+=step+drift;
        const w=i%2===0?4:2;
        s.rect(px-1,top+j,w+2,1,0xa73435);
        s.rect(px,top+j,w,1,0xff682f);
        if(i%2===0 && r()<.65) s.rect(px,top+j,1,1,0xffbd54);
      }
    }
    s.oval(x,top,17,3,0xfe6526);
    s.oval(x,top-1,12,1,0xffdf6c);
    for(let j=0;j<52;j++) s.rect(x+r(-21,22),top-r(3,29),1,r(1,3),j%3?0xff6533:0xffbd54);
  }

  function volcano(layer,fx,r) {
    layer(W,0,0,s=>bands(s,[[0,0x362641],[76,0x783a56],[143,0xe36149],[192,0xffad48],[H,0xff7b33]],5));
    layer(768,0,3,s=>{
      wisps(s,r,24,0x79394d,52,115);
      wisps(s,r,17,0xf38357,128,157);
      hills(s,r,210,82,5,0xb44741,1.9);
      hills(s,r,216,62,7,0x8e3542,1.8);
    });
    layer(912,0,11,s=>{
      const c=pal('43263e 5d2c40 723342');
      caldera(s,r,88,214,99,c);
      caldera(s,r,369,217,129,c);
      caldera(s,r,643,219,88,c);
      caldera(s,r,791,212,105,c);
      hills(s,r,215,36,8,0x4d2141,1.7);
      ocean(s,r,211,pal('ffbf39 ff9137 f45524 a41e35 ffdf67'));
    });
    fx((ctx,t)=>glints(ctx,t,215,26,'#ffec74',80));
    layer(864,128,27,s=>{
      for(const x of [19,251,492,622,702]) {
        for(let i=0;i<12;i++) {
          const px=x+r(-44,44), a=r(3,19), h=r(22,102);
          for(let j=0;j<h;j++) {
            const w=3+a*(j/h)**.7;
            const left=px-w+(h-j)*.24;
            s.rect(left,241-h+j,w*2,1,0x301c32);
            s.rect(left,241-h+j,w*.46,1,0x652539);
            s.dot(left,241-h+j,0xac4236);
          }
          s.rect(px-19,241,40,2,0xb83831);
        }
      }
      for(let j=0;j<74;j++) s.oval(r(0,s.w),r(243,267),r(3,21),r(1,3),0x6d2434);
    });
    layer(768,185,69,s=>{
      hills(s,r,278,53,9,0x7d293a,2.4);
      hills(s,r,278,48,9,0x291733,2.7);
      hills(s,r,279,28,8,0x21172c,2);
    });
    fx((ctx,t)=>{
      ctx.fillStyle='#ffac4e';
      for(let i=0;i<42;i++) {
        const x=mod(i*373-t*46+6*sin(3*t+i),W);
        const y=275-mod(i*247+t*(i%3+3)*11,150);
        ctx.fillRect(floor(x),floor(y),1,1+(i%6===0));
      }
    });
  }

  function planet(s,r) {
    // Atmosphere, continents, and high bands of cloud on a curved horizon.
    const shades=pal('2472aa 255e98 264b86 263975 1e2960');
    for(let x=0;x<W;x++) {
      const z=round(139+(x-241)**2/1150);
      for(let j=-15;j<=136;j++) {
        let c;
        if(j<-4) c=mix(0x171d47,0x3389cb,(15+j)/11);
        else if(j<0) c=0x75e0fa;
        else if(j<4) c=0x43b9e8;
        else c=shades[min(4,floor(j/26))];
        s.dot(x,z+j,c);
      }
    }
    for(let k=0;k<75;k++) {
      const x=r(0,W), y=r(7,133);
      const c=mix(0x5bb4cf,0x24316a,y/130);
      for(let i=0;i<23;i++) {
        const px=mod(floor(x+r(-32,32)),W);
        const z=139+(px-241)**2/1150;
        const py=z+y+r(-4,4)+sin((px-x)*.12)*2;
        s.oval(px,py,r(2,13),r(1,2),c);
      }
    }
  }

  function solar(s,x,y,n) {
    for(let j=0;j<n;j++) {
      const a=x+j*14;
      s.rect(a,y,13,39,0x536492);
      s.rect(a+1,y+1,11,37,0x1d306a);
      for(let i=1;i<37;i+=4) s.rect(a+1,y+i,11,1,0x344981);
      s.rect(a+6,y+1,1,37,0x41538e);
      s.rect(a,y+19,13,2,0x5d69a0);
    }
  }

  function station(s,r,x,y) {
    const dark=0x161b38, body=0x384264, light=0x7388a8;
    s.rect(x-127,y,254,5,dark);
    for(let j=-1;j<2;j+=2) {
      const a=x+j*82;
      solar(s,a-41,y-18,6);
      s.rect(a-41,y,84,3,dark);
      s.rect(a-41,y,84,1,light);
      for(let i=0;i<6;i++) {
        const b=x+(17+i*4)*j;
        s.rect(b,y-7,4,19,i%2?body:dark);
        s.rect(b,y-8,4,2,light);
      }
    }
    s.rect(x-2,y-61,3,116,body);
    s.rect(x-8,y-48,16,104,dark);
    s.rect(x-7,y-47,5,103,light);
    s.rect(x-3,y-47,8,103,body);
    for(let i=0;i<6;i++) {
      const py=y-37+17*i;
      s.rect(x-12,py,24,12,dark);
      s.rect(x-12,py,24,2,light);
      s.rect(x-11,py+2,15,7,body);
      for(let j=0;j<5;j++) s.rect(x-9+4*j,py+5,2,1,r()<.5?0x77c8e3:0xf5b577);
    }
    s.oval(x,y,21,21,dark);
    s.oval(x-1,y-2,19,18,body);
    s.oval(x-2,y-4,17,16,light);
    s.oval(x,y,16,15,body);
    s.oval(x,y,10,10,dark);
    s.oval(x,y,8,8,0x37749d);
    s.oval(x,y,6,6,dark);
    s.rect(x-1,y-63,2,2,0xe8758e);
  }

  function orbit(layer,fx,r) {
    layer(W,0,0,s=>{
      bands(s,[[0,0x090d27],[75,0x1a1c46],[160,0x172755],[H,0x36255c]]);
      for(let j=0;j<400;j++) {
        const x=floor(r(0,W)), y=112-x*.21+r(-35,35);
        s.oval(x,y,r(6,23),r(2,10),r()>.5?0x201e49:0x24204b);
      }
      stars(s,r,444,0x42477a,0xd4e7ef);
      disc(s,105,73,15,0x878ab5,0x55568a);
      s.oval(109,76,13,13,0x383862);
      planet(s,r);
    });
    layer(864,65,10,s=>{
      for(const x of [172,397,536,793]) {
        const y=r(95,164);
        s.rect(x-31,y,62,2,0x536c96);
        s.rect(x-6,y-6,12,14,0x586899);
        s.rect(x-7,y-8,14,2,0x839ac4);
        for(let i=-1;i<=1;i+=2) {
          s.rect(x+20*i-9,y-7,18,16,0x253567);
          s.rect(x+20*i-9,y-8,18,1,0x5f70a0);
          s.rect(x+20*i,y-7,1,16,0x566793);
        }
      }
    });
    layer(864,118,23,s=>{
      station(s,r,69,199);
      station(s,r,408,219);
      station(s,r,675,192);
    });
    layer(768,184,57,s=>{
      for(let x=0;x<s.w;x+=16) {
        s.line(x,269,x+16,248,0x111730,3);
        s.line(x,249,x+16,269,0x1e2645,2);
        s.rect(x,243,16,6,0x151d3c);
        s.rect(x,243,15,1,0x6c80a3);
        s.rect(x,246,7,1,0x36648d);
        if(x%128===0) {
          s.rect(x,225,47,45,0x141933);
          s.rect(x,225,47,3,0x374463);
          s.rect(x,225,45,1,0x586d91);
          for(let j=0;j<9;j++) s.rect(x+2+j*5,230,3,2,r()<.5?0x51b4d7:0x324561);
          s.rect(x+11,204,2,21,0x252948);
          s.rect(x+11,202,2,2,0xfb8689);
          s.rect(x+31,218,10,7,0x222944);
        }
      }
    });
  }

  const stages = [atoll,desert,metropolis,alpine,jungle,storm,volcano,orbit];
  const cache = [];
  function scene(stage) {
    if(cache[stage]) return cache[stage];
    const jobs = [], layers = [];
    const layer = (w,y,v,paint)=>jobs.push(()=>new Strip(w,y,v,paint));
    const fx = paint=>jobs.push(()=>({paint}));
    stages[stage](layer,fx,random(1379+stage*10421));
    return cache[stage] = {jobs,layers};
  }

  // Always build in painter's order, even during idle-time preloading. Each
  // scene has a private random sequence shared by its successive layers.
  function buildOne(scene) {
    if(!scene.jobs.length) return false;
    scene.layers.push(scene.jobs.shift()());
    return true;
  }
  let started = false;
  function preload() {
    if(started) return;
    started = true;
    let stage=0;
    const idle = fn=>window.requestIdleCallback ? window.requestIdleCallback(fn) : setTimeout(fn,32);
    function next() {
      while(stage<stages.length) {
        if(buildOne(scene(stage))) {
          idle(next);
          return;
        }
        stage++;
      }
    }
    idle(next);
  }
  function draw(ctx,stage,t=0) {
    const current = scene(stage);
    while(current.jobs.length) buildOne(current);
    for(const layer of current.layers) layer.paint(ctx,t);
  }
  return {draw,preload};
})();
