// The title lettering is rasterized on a small integer grid, including the bevels.
window.Art = (() => {
  const paths = {
    mixer:'M2 1h2v7h2v4H4v3H2v-3H0V8h2zM7 1h2v2h2v4H9v8H7V7H5V3h2zM12 1h2v8h2v4h-2v2h-2v-2h-2V9h2z',
    list:'M2 1h12v14H2zM4 3v2h8V3zM4 7v2h8V7zM4 11v2h5v-2z',
    disk:'M1 1h12v1h1v1h1v12H1zM4 2v4h7V2zM4 9v5h8V9z',
    special:'M8 0h6l-4 6h4L4 16l2-7H2z',
    level:'M1 10h3v5H1zM6 6h3v9H6zM11 1h3v14h-3z',
    play:'M4 1h2v1h2v2h2v1h2v2h2v2h-2v2h-2v1H8v2H6v1H4z',
    plane:'M7 1h2v2h1v3h1v1h2v1h2v3l-5-1v2l2 1v2H4v-2l2-1v-2l-5 1V8h2V7h2V6h1V3h1z',
    cart:'M0 1h4v2h1v1h11v2h-1v2h-1v2H6v1h8v1H4V9H3V6H2V3H0zM5 13h2v2H5zM11 13h2v2h-2z',
    pad:'M3 3h10v1h2v3h1v6h-1v1h-2v-1h-1v-1H4v1H3v1H1v-1H0V7h1V4h2zM3 6v1H2v2h1v1h2V9h1V7H5V6zM10 8v2h2V8zM12 6v2h2V6z',
    sound:'M0 6h3V5h1V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H3v-1H0zM10 5h1v1h1v4h-1v1h-1zM12 2h1v1h1v1h1v2h1v4h-1v2h-1v1h-1v1h-1v-2h1v-2h1V6h-1V4h-1z',
    mute:'M0 6h3V5h1V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H3v-1H0zM10 5h2v2h2V5h2v2h-2v2h2v2h-2V9h-2v2h-2V9h2V7h-2z',
    full:'M1 1h6v2H3v4H1zM9 1h6v6h-2V3H9zM1 9h2v4h4v2H1zM13 9h2v6H9v-2h4z',
    small:'M5 1h2v6H1V5h4zM9 1h2v4h4v2H9zM1 9h6v6H5v-4H1zM9 9h6v2h-4v4H9z',
    pause:'M3 2h4v12H3zM9 2h4v12H9z',
    lock:'M5 1h6v1h1v1h1v4h1v8H2V7h1V3h1V2h1zM6 3v1H5v3h6V4h-1V3zM7 9v3h2V9z',
    check:'M1 7h3v2h2v1h1V8h2V6h2V4h2V2h2v4h-2v2h-2v2H9v2H7v2H5v-1H4v-1H3v-1H1z',
    left:'M7 2h3v2H8v2H6v1h9v2H6v1h2v2h2v2H7v-1H6v-1H5v-1H4v-1H3V9H2V7h1V6h1V5h1V4h1V3h1z',
    next:'M1 3h3v2h2v2h2v2H6v2H4v2H1v-2h2V9h2V7H3V5H1zM8 3h3v2h2v2h2v2h-2v2h-2v2H8v-2h2V9h2V7h-2V5H8z',
    star:'M7 1h2v2h1v2h2v1h4v1h-1v1h-1v1h-2v3h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1V9H2V8H1V7H0V6h4V5h2V3h1z',
    bomb:'M6 1h4v1h1v2H9v1h2v1h2v2h1v5h-2v2H4v-2H2V8h1V6h2V5h2V4H5V2h1zM5 8v1H4v2h2V9h2V8zM12 1h2V0h1v1h1v2h-1v1h-1V3h-2z',
    armor:'M7 1h2v1h3v1h3v6h-1v2h-2v2h-2v1H9v1H7v-1H6v-1H4v-2H2V9H1V3h3V2h3zM8 4v8h1v-1h2V9h1V5h-2V4z',
    gun:'M1 5h3V3h6v2h5v2h-5v2h5v2h-5v2H4v-2H1z',
    missile:'M11 1h4v4h-1v1h-1v1h-1v1h-1v4H9v2H7v-3H5V9H2V7h2V5h4V4h1V3h1V2h1zM3 10h1v2h2v1H4v2H1v-3h2z',
    trophy:'M3 1h10v1h3v5h-1v1h-1v1h-3v1H9v2h2v1h2v2H3v-2h2v-1h2v-2H5V9H2V8H1V7H0V2h3zM2 4v2h1v1h1V4zM12 4v3h1V6h1V4z',
    coin:'M5 1h6v1h2v2h2v8h-2v2h-2v1H5v-1H3v-2H1V4h2V2h2zM6 4v1H5v6h1v1h5v-2H7V6h4V4z'
  };
  function icon(id) {
    return `<svg class="icon ${id}" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" fill-rule="evenodd" shape-rendering="crispEdges"><path d="${paths[id]}"/></svg>`;
  }

  // Local coordinates before the italic slant. Corners are cut at 45 degrees.
  const letters = [
    [24,'M24 0H5L0 5V15L4 19H16V24H0V31H19L24 26V16L20 12H8V7H24Z'],
    [25,'M0 0H8V12H10L17 0H26L16 15L25 31H16L10 19H8V31H0Z'],
    [27,'M0 0H9L14 12L19 0H28L18 20V31H10V20Z'],
    [25,'M0 0H20L24 4V16L20 20L26 31H17L11 21H8V31H0ZM8 7V14H16V7Z'],
    [26,'M0 31V6L6 0H20L25 5V31H17V22H8V31ZM8 7V15H17V7Z'],
    [8,'M0 0H8V31H0Z'],
    [25,'M0 0H18L25 7V24L18 31H0ZM8 7V24H14L17 21V10L14 7Z']
  ];
  function lettering(canvas) {
    const ctx = canvas.getContext('2d');
    const ink = '#06122f';
    const pixels = [];
    let left = 5;
    for (const [i,[width,d]] of letters.entries()) {
      const path = new Path2D(d);
      for (let y=0;y<31;y++) {
        for (let x=0;x<=width;x++) {
          if (ctx.isPointInPath(path,x+.5,y+.5,'evenodd')) {
            pixels.push([left+x+Math.floor((30-y)*.31),y+4,i>=3]);
          }
        }
      }
      left+=width+3;
    }
    const box = (x,y,w,h,c) => {ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
    const solid = new Set(pixels.map(([x,y])=>y*200+x));
    for (const [x,y] of pixels) {
      box(x-3,y-2,6,11,ink);
      box(x-4,y+2,6,6,ink);
    }
    for (const [x,y,hot] of pixels) {
      box(x-1,y+4,1,1,hot?'#a21d31':'#174cb1');
      box(x-1,y+3,1,1,hot?'#fb4530':'#2b83de');
    }
    for (const [x,y,hot] of pixels) {
      const row = y-4, k=y*200+x;
      const cool = ['#ffffff','#ebfbff','#d5f3ff','#abe1ff','#5bb6ff','#82d6ff','#bdf5ff','#fff'];
      const fire = ['#fffdb5','#ffe960','#ffd22d','#ffac19','#ff8212','#ff6715','#ff4b22','#ff3626'];
      const band = [4,9,13,15,18,22,26,31].findIndex(n=>row<n);
      let color = (hot?fire:cool)[band];
      if (!solid.has(k+200) || !solid.has(k+1)) color=hot?'#d82a21':'#3980d5';
      if (!solid.has(k-200) || !solid.has(k-1)) color=hot?'#ffffa6':'#fff';
      box(x,y,1,1,color);
    }
  }
  function weapon(canvas, index) {
    const c=canvas.getContext('2d');
    const sky='#70ddff',ice='#f4fdff',edge='#050e33',steel='#476995',gold='#ffd94a',red='#ff5931';
    const box=(x,y,w,h,color)=>{ c.fillStyle=color;c.fillRect(x,y,w,h); };
    const dart=(x,y,n,accent)=>{
      box(x-1,y-2,n,5,edge);
      box(x+n-1,y-1,2,3,edge);
      box(x-6,y,6,1,red);
      box(x-4,y,4,1,gold);
      box(x,y-1,n-1,3,steel);
      box(x,y-1,n-2,1,ice);
      box(x,y,n,1,sky);
      box(x+1,y-3,2,7,accent);
      box(x+n-4,y-1,3,3,accent);
      box(x+n-4,y-1,2,1,ice);
    };
    if(index===0) {
      dart(15,4,16,red);dart(24,11,16,red);dart(15,18,16,red);
    } else if(index===1) {
      c.translate(25,11);c.rotate(.35);
      dart(-14,-4,18,gold);dart(-6,4,19,gold);
    } else if(index===2) {
      dart(9,11,17,'#c384fc');
      for(let i=0;i<5;i++) {
        const x=38-Math.abs(2-i)*4;
        const y=2+i*4;
        box(x-3,y-1,6,3,'#da57e4');box(x,y,4,1,ice);
      }
    } else if(index===3) {
      box(6,7,14,9,edge);box(8,8,11,6,steel);box(8,8,11,2,ice);
      box(13,7,2,8,sky);box(16,7,2,8,sky);
      box(20,9,24,5,'#096cff');box(20,10,26,3,sky);box(20,11,27,1,ice);
      box(21,6,1,11,ice);box(19,8,5,7,sky);box(20,9,3,5,ice);
    } else {
      for(let i=0;i<17;i++) {
        const h=2+Math.floor((i%5+1)*i/6);
        box(7+i,11-Math.floor(h/2),1,h,red);
        if(i>7)box(7+i,10,1,3,gold);
      }
      dart(23,11,15,red);box(26,7,7,9,'#d12526');
      box(26,8,7,3,red);box(28,7,2,9,gold);
    }
  }
  return {icon, lettering, weapon};
})();
