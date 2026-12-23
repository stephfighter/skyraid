/* SKYRAID • Aircraft and machinery
 * Indexed drawings use the same light direction for every paint scheme.
 * All rasterization is done once per pose. Combat only blits cached frames.
 */
(() => {
  'use strict';
  const paint = {
    pearl:  '202c58 364978 6585b6 9ab9dc d6ebfa fffff2',
    blue:   '0a1947 142b75 164fb8 327ee8 59beff b1faff',
    red:    '491531 901933 cd2135 f64132 ff7835 ffd891',
    gold:   '4d2130 974022 d76a1b fca919 ffde3f fff7ae',
    carbon: '0c1027 1c223e 2f3c5a 526381 889cb4 d4e2eb',
    steel:  '161839 292954 474778 726e9f a4a4c6 e9dff0',
    bronze: '2b1930 4c2933 884635 b56e4a e9a85d ffe6ac',
    aqua:   '052337 084562 08769a 11c0d0 61f9f2 f1ffff',
    violet: '201440 3a1c65 60369b 8a57e4 d184ff fdf1ff',
    green:  '142539 21413f 3c6555 638b59 aec36f e6faab',
    pink:   '460f46 7e175e cc196b ff3b85 ff87b0 fff3d8',
    navy:   '0c1631 1a2850 2b4473 406d95 76a5c1 c6ecff',
    ice:    '172750 355383 5487ad 7ab5cf b1e5f4 f3ffff',
    blood:  '250f2b 4a153c 86204e b8314a f45143 fdb579',
    lime:   '12424b 0b6955 4f9935 98e435 d5fc5c fbffe5'
  };
  const presets = {
    player: [['pearl','blue','red'], ['red','carbon','gold'], ['gold','carbon','pearl']],
    enemy: [['steel','red','gold'], ['blood','steel','gold'], ['green','bronze','red'],
      ['steel','blood','gold'], ['steel','bronze','red']],
    boss: [['steel','blood','aqua'], ['bronze','gold','red'], ['carbon','violet','pink'],
      ['ice','navy','gold'], ['carbon','gold','lime'], ['navy','bronze','aqua'],
      ['blood','red','gold'], ['steel','carbon','violet']]
  };
  const frames = new Map();

  function raster(w,h,[main,trim,power],overdrive) {
    const colors = {k:'#080c21', w:'#ffffeb'};
    for (const [letters,name] of [
      ['012345',main], ['abcdef',trim], ['ABCDEF',overdrive ? (power==='red'?'pink':'red') : power],
      ['ghijzl','carbon'], ['mnopqr','aqua'], ['stuvxy','gold']
    ]) {
      paint[name].split(' ').forEach((value,i) => { colors[letters[i]] = '#'+value; });
    }
    const grid = Array.from({length:h}, () => Array(w).fill(''));
    const dot = (c,x,y) => {
      if(x>=0 && x<w && y>=0 && y<h) grid[y][x]=c;
    };
    function box(c,x,y,width=1,height=1) {
      if (x + width <= 0 || width <= 0) return;
      for(let j=Math.max(y,0); j<Math.min(y+height,h); ++j)
        grid[j].fill(c, Math.max(x,0), Math.min(w,x+width));
    }
    function line(c,x,y,u,v) {
      const n = Math.max(Math.abs(u-x),Math.abs(v-y));
      for(let i=0; i<=n; ++i) {
        const f=i/(n||1);
        dot(c,Math.round(x+f*(u-x)),Math.round(y+f*(v-y)));
      }
    }
    function poly(c,...p) {
      let min=h,max=0;
      for(let i=0; i<p.length;i+=2){
        min=Math.min(min,p[i+1]);
        max=Math.max(max,p[i+1]);
      }
      for(let y=min; y<=max; y++){
        const xs=[];
        for(let i=0; i<p.length; i+=2){
          const j=(i+2)%p.length, a=p[i+1], b=p[j+1];
          if((a<=y && b>y)||(b<=y && a>y)) xs.push(p[i]+(p[j]-p[i])*(y-a)/(b-a));
        }
        xs.sort((a,b)=>a-b);
        for(let i=0; i<xs.length; i+=2){
          const lo=Math.ceil(xs[i]);
          box(c,lo,y,Math.floor(xs[i+1])-lo+1);
        }
      }
      for(let i=0; i<p.length; i+=2){
        const j=(i+2)%p.length;
        line(c,p[i],p[i+1],p[j],p[j+1]);
      }
    }
    function oval(c,x,y,rx,ry=rx) {
      for(let j=-ry;j<=ry;j++){
        const d=Math.round(rx*Math.sqrt(1-(j/ry)**2));
        box(c,x-d,y+j,2*d+1);
      }
    }
    // Place a pattern at a pixel anchor. Dots leave existing paint intact.
    function stamp(x,y,...rows) {
      rows.forEach((s,j) => {
        for(let i=0; i<s.length; ++i) if(s[i]!=='.') dot(s[i],x+i,y+j);
      });
    }
    function finish(bank=0) {
      const pad=4, canvas=document.createElement('canvas');
      canvas.width=w+pad*2; canvas.height=h+pad*2;

      // Composite the outline and palette directly, avoiding a draw call per pixel.
      const ctx=canvas.getContext('2d');
      const bitmap=ctx.createImageData(canvas.width,canvas.height);
      const data=bitmap.data, width=canvas.width;
      const rgb={};
      for(const token in colors) rgb[token]=parseInt(colors[token].slice(1),16);
      function ink(idx,color){
        const p=idx*4;
        data[p]=color>>16;
        data[p+1]=(color>>8)&255;
        data[p+2]=color&255;
        data[p+3]=255;
      }
      for(let x=0;x<w;x++){
        const shift=Math.round((x-w/2)*bank*0.13);
        for(let y=0;y<h;y++){
          const color=grid[y][x];
          if(!color) continue;
          const idx=(y+pad+shift)*width+x+pad;
          ink(idx,rgb[color]);
          // Columns are visited from left to right, then top to bottom.
          if(data[4*(idx-1)+3]===0) ink(idx-1,rgb.k);
          if(data[4*(idx-width)+3]===0) ink(idx-width,rgb.k);
          ink(idx+width,rgb.k);
          ink(idx+1,rgb.k);
        }
      }
      ctx.putImageData(bitmap,0,0);
      return canvas;
    }
    return {dot,box,line,poly,oval,stamp,finish};
  }

  function fighter(i,bank) {
    const art=raster(44,20,presets.player[i]);
    const {dot,box,line,poly,stamp}=art;
    if(i===0) {
      // Swept wings, high fin, red fin flash and split side intakes.
      poly('b',12,3,16,3,27,9,16,9);
      line('4',13,3,21,6);
      poly('c',1,1,6,1,16,9,5,9);
      poly('4',2,1,6,1,15,8,7,8);
      poly('D',2,1,6,1,9,3,3,3);
      box('E',2,1,5);
      stamp(5,4,'5bc','5bcb','.3b');
      poly('a',1,7,5,7,11,11,1,11);
      box('e',1,7,5);
      poly('1',4,8,25,7,34,8,42,11,35,12,24,14,7,13);
      poly('4',6,8,29,7,36,9,41,11,17,11,9,10);
      line('5',9,8,25,7);
      box('3',24,10,10);
      line('c',21,11,36,10);
      line('2',24,13,39,11);
      stamp(22,5,'...kkkkk','..k5qppok','.kopponnok','k1nnmnmmmk','34455555443');
      stamp(1,9,'kjk3332','gik1221','khkgghh','kik1111','..gg');
      box('D',5,9,3);
      box('b',8,9,6);
      box('e',8,9,5);
      box('c',8,10,3);
      stamp(21,10,'k55534','khbcd','.aac');
      // Near wing and underwing ordinance.
      const tip=18-bank;
      poly('a',15,10,24,10,14,tip,8,tip);
      poly('c',15,10,23,10,13,tip-1,8,tip-1);
      poly('4',15,10,22,10,13,tip-2,9,tip-2);
      line('5',15,10,22,10);
      line('2',14,12,19,12);
      line('D',10,tip-3,16,tip-3);
      line('E',9,tip-2,14,tip-2);
      box('g',10,tip-1,8);
      box('4',11,tip-1,6);
      dot('D',17,tip-1);
      stamp(33,9,'5D..1','3DD..12','..B13321ki');
      box('0',26,13,5);
      dot('5',25,10);
    } else if(i===1){
      // Narrow scarlet delta with a long, gold-edged radome.
      poly('b',6,1,10,1,24,8,14,9);
      line('D',6,1,17,5);
      poly('2',2,2,7,2,17,9,8,10);
      poly('3',3,2,7,2,15,8,10,8);
      line('5',3,2,7,2);
      line('4',8,3,16,8);
      stamp(5,4,'bb22','2bbD2','.1bED2','..11bC');
      poly('1',1,7,13,8,24,7,42,10,34,12,11,14,6,12);
      poly('3',7,8,29,7,42,10,24,11,13,11);
      line('4',8,8,26,7);
      line('5',12,8,19,8);
      box('D',28,10,11);
      line('b',24,12,38,11);
      line('4',32,8,39,9);
      stamp(22,5,'...kkkkk','..k5qqppok','.kqooppnmmk','kabnnmmnabck','444444554441');
      stamp(0,8,'ggdkaa','edbkbb','cbgkba','gbagbb','..hg11');
      stamp(7,9,'D3...41111','C22..3abb','B11...h');
      const tip=18-bank;
      poly('a',7,tip,15,11,26,10,14,tip);
      poly('2',6,tip-1,14,10,25,10,13,tip-1);
      poly('3',9,tip-2,15,10,25,10,15,tip-2);
      line('5',15,10,25,10);
      line('D',23,11,11,tip-1);
      line('b',17,12,8,tip-1);
      box('4',8,tip-1,5);
      box('b',6,tip,8);
      box('e',7,tip,4);
      stamp(29,12,'abbbb34','..ab');
      dot('4',42,10);
    } else {
      // Broad twin nacelles, reinforced belly and a chin-mounted cannon.
      poly('b',9,1,15,1,25,9,12,9);
      line('f',10,1,16,2);
      box('3',2,1,5,8);
      poly('2',6,1,13,8,6,9);
      box('4',2,1,5);
      box('5',2,1,3);
      box('b',2,3,6,2);
      line('4',7,2,12,7);
      stamp(4,5,'bb3','bb3','.21');
      box('b',2,7,19,8);
      poly('b',16,6,32,5,39,8,41,11,35,14,24,15,15,13);
      poly('3',13,7,30,6,38,7,41,10,36,12,20,11);
      stamp(24,4,'..ggggggg','.g5qqkooog','kgqppkpnmmg','kbonnkmmmag','..cccbhhhbb');
      box('4',16,7,7);
      line('4',34,8,39,8);
      box('5',35,8,3);
      stamp(35,10,'21kbbd','11kabh','bbghhhgek','.aabb');
      line('c',22,12,35,13);
      box('d',29,13,3);
      stamp(2,6,'gkg553444443','dkg343232322','ckg221212111','bkg000000000','akgbbbbbbbbb');
      stamp(1,11,'ckg553444443','bkg343232322','akg221212111','gkg000000000');
      box('E',22,9,3);
      box('D',24,9,1,2);
      const tip=18-bank;
      poly('a',14,10,23,10,19,tip,9,tip);
      poly('c',14,10,23,10,18,tip-1,9,tip-1);
      poly('3',15,10,22,10,18,tip-2,11,tip-2);
      line('4',15,10,22,10);
      line('b',17,11,14,tip-2);
      line('b',20,11,17,tip-2);
      stamp(12,tip-2,'gdddeeeeeg','abbbbbbbgb','...gggggg');
      stamp(22,14,'gabaa....','gcdeeeddb','ghhhhhhha');
    }
    return art.finish(bank);
  }
  function foe(i,frame){
    const sizes=[[20,14],[32,16],[36,24],[50,28],[18,18]];
    const {dot,box,line,poly,oval,stamp,finish}=raster(...sizes[i],presets.enemy[i]);
    if(i===0){
      poly('1',3,5,14,1,18,1,14,7,18,12,11,12,3,8);
      line('4',6,4,15,1);
      line('d',10,4,17,1);
      line('b',10,9,16,11);
      stamp(1,4,'..3454443kg2344zj','.34433221kh1222jg','1gwEDDB11kg0000gh','ggDCCB0ghkkhjiihg','.1aa00110kg0000hh','..jjiiihhkg111110');
      dot('E',16,frame%2?1:11);
    }else if(i===1){
      poly('b',9,7,17,2,23,2,17,7);
      line('e',13,5,18,2);
      poly('3',16,8,26,1,30,1,27,9);
      line('5',20,5,26,1);
      stamp(25,2,'ecb3','bb32','3222');
      poly('2',1,9,9,6,26,6,29,11,8,11);
      line('4',1,9,10,6);
      box('4',11,6,14);
      line('1',4,10,25,10);
      box('3',8,8,18);
      stamp(6,4,'...kkk','..kEEDk','.kDCCBak','kABaaabbg');
      stamp(24,7,'akhjzkz','hkghikj','akgggkg','1kghikj');
      poly('b',12,9,20,9,25,14,19,14);
      line('e',12,9,21,9);
      line('d',17,10,22,13);
      box('3',18,12,5);
      box('c',4,11,10);
    }else if(i===2){
      line('0',30,12,34,7);
      line('3',31,12,35,7);
      poly('2',16,11,33,10,33,12,18,15);
      line('4',17,11,30,10);
      line('c',29,10,29,12);
      stamp(30,8,'..g','g.2.g','.i4i','..5','..j');
      const spin=frame%2?2:-2;
      line('z',32-spin,8,32+spin,12);
      line('z',30,10+spin,34,10-spin);
      dot('g',32,10);
      box('g',9,19,2,3);box('g',18,19,2,3);
      box('j',6,22,16);
      box('g',13,3,3,5);
      box('z',14,3,1,4);
      const half=[13,9,4,11][frame];
      box('g',14-half,2,half*2+1);
      box('z',14-half,2,half-1);
      box('3',12,1,5);
      box('4',11,7,10,5);
      stamp(17,8,'ghghgkg','ghghgki','ghghgkg');
      poly('2',3,15,8,9,15,9,22,12,21,16,15,19,6,18);
      poly('3',3,15,8,9,15,9,17,14);
      line('4',8,9,16,9);
      stamp(4,10,'...qppkpo','..qppokoo','.pponnknn','oonnmmkmm','nmmmkkk11','1233..1..');
      stamp(13,15,'g4455543j','h3222221i','g1111110g','..ghhhh');
      stamp(0,17,'...ghi','zjjhgg','....kh');
      dot(frame%2?'D':'2',21,7);
    }else if(i===3){
      poly('c',16,11,25,3,34,3,28,11);
      line('e',23,5,33,3);
      poly('2',26,11,41,1,46,1,43,11);
      line('4',30,8,41,1);
      poly('d',36,7,42,3,45,3,44,5);
      poly('1',1,15,12,9,32,8,45,10,46,16,35,20,9,20);
      poly('3',1,15,12,9,34,9,45,10,23,16);
      line('5',8,11,28,8);
      line('4',2,14,8,11);
      stamp(5,9,'....ggggggg','...kwEDkDDCk','..gEDCCkCCBkg','.gCBBBAkAAAkg','gAaaaaagbbbg','.33444444443');
      stamp(33,9,'g43333444g444jkz','g21111111g222jkj','g00000000g111ikh','gghghghghgghhkig','gdhchchchg000jkh','gchbhbhbhg111jki','gbhahahahg000ikh','g11111111g111jkg');
      box('b',9,15,20,2);
      box('d',7,15,20);
      stamp(2,18,'..12222kg','..00000gk','jhhhhhiki','..jjjjhg');
      poly('0',13,14,24,14,33,24,25,24);
      poly('3',13,14,24,14,33,23,25,23);
      line('5',13,14,24,14);
      line('2',18,15,27,21);
      line('c',21,19,28,19);
      line('d',23,20,29,20);
      stamp(17,22,'.ijjzzzzzjjjgk','gaaaaaaaaabbih','.hhgggggggghgg');
      box('j',28,18,13);
      box('h',29,19,11,2);
      for(let x=30;x<40;x+=3) box('k',x,19,1,2);
    }else{
      for(let j=0;j<8;j++){
        const a=(j+frame/4)*Math.PI/4;
        const x=Math.round(8+7*Math.cos(a)),y=Math.round(8+7*Math.sin(a));
        line('j',8,8,x,y);
        box('g',x-1,y-1,3,3);
        box(j%2?'3':'e',x-1,y-1,2,2);
        dot('4',x,y-1);
      }
      oval('0',8,8,6);
      oval('3',8,7,5);
      oval('4',8,6,4,3);
      oval('g',8,8,4);
      oval('B',8,8,3);
      oval(frame%2?'E':'D',8,8,2);
      dot('w',8,7);
    }
    return finish();
  }

  function warlord(i,frame,phase) {
    const {dot,box,line,poly,oval,stamp,finish}=raster(112,74,presets.boss[i],phase);
    const pulse=frame%2?'E':'F';
    const flap=[0,-1,0,1][frame];
    function plate(x,y,w,h,trim=false) {
      const [a,b,c,d,e,f]=trim?'abcdef':'012345';
      box('k',x-1,y,w+2,h); box('k',x,y-1,w,h+2);
      box(a,x,y,w,h); box(b,x,y,w,h-1);
      box(c,x,y,w,h-3); box(d,x,y,w,h>>1);
      box(e,x+1,y,w-2); box(f,x+1,y,Math.min(w-2,4));
      box(b,x+1,y+1); box(b,x+w-2,y+1);
    }
    function vent(x,y,n,h=4) {
      box('g',x-1,y-1,n*3+2,h+2);
      box('j',x,y+h,n*3);
      for(let j=0;j<n;j++){
        box('i',x+j*3,y,1,h);
        dot('z',x+j*3,y);
        box('k',x+j*3+1,y,1,h);
      }
    }
    function gun(x,y,length=17) {
      box('k',x,y-2,length,5);
      box('j',x+2,y-1,length-2);
      box('i',x+2,y,length-2);
      box('l',x+2,y-1,4);
      box('h',x,y-2,2,5);
      box('z',x,y-2,2);
      box('k',x+3,y-1,1,3);
      box('D',x,y-1,1,3);dot(pulse,x,y);
    }
    function bearing(x,y,s,lit=true) {
      oval('k',x,y,s+1);
      oval('h',x,y,s);
      oval('j',x,y-1,s-1);
      oval('z',x,y-1,s-1,Math.max(1,s-2));
      oval('i',x,y,s-1);
      oval('k',x,y,s-2);
      oval(lit?'C':'h',x,y,s-3);
      if(s>4) oval(lit?pulse:'i',x,y,s-4);
      dot(lit?'w':'z',x,y-1);
    }
    function reactor(x,y,r) {
      oval('k',x,y,r+2);
      oval('1',x,y,r+1);oval('3',x,y-1,r);
      oval('5',x,y-2,r-2);
      oval('k',x,y,r-1);oval('A',x,y,r-2);
      oval('C',x,y,r-3);oval('D',x,y,r-5);
      oval(pulse,x,y,r-6); oval('w',x-1,y-1,2);
      box('F',x-r+4,y,2*r-7);
      for(let j=0;j<8;j++){
        const a=Math.PI*(j+frame/4)/4;
        const u=x+Math.round(r*Math.cos(a)), v=y+Math.round(r*Math.sin(a));
        box('g',u-1,v-1,3,3);box(j%2?'z':'E',u-1,v-1,2,2);
      }
    }
    function engine(x,y) {
      // x is the left lip of a ribbed, aft-facing exhaust.
      box('k',x,y-1,13,16);
      box('C',x+12,y+1,3,12);box(pulse,x+14,y+3,1,8);
      for(let j=0;j<3;j++){
        const u=x+4*j;
        box('h',u,y,3,14);box('j',u,y,3,6);
        box('z',u,y+1,2,2);box('i',u,y+7,2,3);
      }
      plate(x-23,y,24,14);
      vent(x-18,y+4,4);
      box('d',x-4,y,3,12);box('f',x-4,y,3);
    }
    function turret(x,y) {
      gun(x-11,y+2,13);gun(x-9,y+7,13);
      plate(x,y,15,11);plate(x+3,y-2,9,3,true);
      bearing(x+8,y+5,4,false);
      box('g',x-2,y+10,20,2);box('i',x-1,y+10,17);
    }
    function lightStrip(x,y,n) {
      box('k',x-1,y-1,n*4+1,4);
      for(let j=0;j<n;j++){
        box(j%4===frame?'F':'D',x+j*4,y,3);
        box('B',x+j*4,y+1,3);
      }
    }
    function carrier() {
      // Twin deck guns, rangefinder, aft rudder and command tower.
      poly('b',74,29,95,8,105,8,98,33);
      poly('d',77,28,95,8,104,8,100,15);
      line('f',94,9,103,9);
      line('l',89,17,101,12);line('l',87,19,100,14);
      line('a',89,25,99,19);
      plate(73,20,14,10);
      box('g',60,1,2,14);box('z',60,3,1,9);
      box('g',54,5,14,2);box('j',55,5,11);
      box('g',67,7,2,12);dot('F',60,1);
      plate(53,12,17,13);
      plate(49,10,22,6);
      lightStrip(50,12,5);
      plate(48,18,26,10);
      vent(56,20,4);
      turret(31,15);
      turret(11,21);
      box('j',23,30,65,6);
      engine(95,29);engine(95,46);
      // The hull is deepest below the deck, with a forward cannon.
      poly('0',12,32,89,29,102,36,95,54,76,62,47,63,29,58,14,47);
      poly('1',14,34,88,30,97,36,92,52,73,58,37,57,20,49);
      poly('c',15,43,91,40,87,46,24,50);
      line('e',16,44,90,40);
      poly('3',6,32,84,29,93,33,85,40,14,44);
      box('4',6,32,54,2);
      box('5',7,32,23);
      lightStrip(17,36,6);
      poly('b',35,57,72,56,62,68,43,66);
      poly('d',40,59,64,59,61,64,46,64);
      box('a',48,64,10,5);
      box('D',49,69,8,2);
      box(pulse,50,71,6);
      gun(2,39,14);
      plate(11,39,12,7,true);
      stamp(17,45,'llllllzzzzzzzzzzzzzzzzzz','klllhlllhlllhlllhlllhlll','gkzhkkzhkkzhkkzhkkzhkkzh','.kkkkkkkkkkkkkkkkkkkkkk','..iikziikziikziikziikzi','...jjjjjjjjjjjjjjjjjjj');
      line('4',32,53,44,53);
      plate(68,45,20,10);
      vent(71,47,5);
      plate(75,26,17,11,true);
      lightStrip(78,29,3);
      bearing(38,58,4,false);bearing(69,58,4,false);
      reactor(54,41,13);
    }
    function scorpion() {
      // Articulated chain from claw to tail. Dark stroke under the pistons.
      const arm=(x,y,u,v)=>{
        for(let d=-4;d<=4;d++){
          const color='kjiihhggk'[d+4];
          line(color,x,y+d,u,v+d);
          line(color,x+d,y,u+d,v);
        }
      };
      for(let j=0;j<3;j++){
        const x=53+j*12;
        arm(x,48,x+10,60);arm(x+10,60,x+6,68);
        bearing(x+10,60,5,false);
        poly('b',x+4,64,x+9,66,x,72);
        line('e',x+4,64,x,71);
      }
      const joints=[[77,42],[90,38],[101,29],[102,17],[91,9],[77,6],[62,7],[49,10+flap]];
      for(let j=1;j<joints.length;j++) arm(...joints[j-1],...joints[j]);
      joints.forEach(([x,y],j)=>{
        plate(x-6,y-5,13,11,j%3===0);
        bearing(x,y,4,j%2===0);
      });
      const tip=10+flap;
      poly('b',45,tip-6,32,tip-4,21,tip+2,36,tip+4,46,tip+4);
      poly('e',24,tip+1,32,tip-4,45,tip-6,41,tip-3);
      line('C',24,tip+1,43,tip);
      line('F',29,tip,38,tip-1);
      poly('1',27,39,46,25,73,22,90,32,84,48,68,54,34,51);
      poly('3',28,38,51,23,73,22,88,30,70,37,45,42);
      for(let j=0;j<3;j++) {
        const x=54+j*10;
        poly('2',x,24,x+6,23,x+11,31,x+5,38,x+3,31);
        line('5',x,24,x+6,23);line('0',x+6,23,x+11,31);
      }
      lightStrip(69,40,4);
      vent(68,45,4);
      gun(8,37,34);gun(10,43,28);
      plate(20,33,22,14,true);
      box('a',24,35,17,6);
      lightStrip(25,36,4);
      for(const s of [-1,1]){
        const y=39+s*(18+flap);
        arm(51,39+s*8,34,y);
        bearing(36,y,6);
        plate(21,y-5,13,12,true);
        const p=frame%2;
        for(const d of [-1,1]){
          const v=y+d*(9-p);
          poly('a',1,y+d,9,v,22,v,28,y+3*d,16,y+3*d,10,y+5*d);
          poly('d',1,y+d,9,v,20,v,24,y+5*d,10,y+5*d);
          line('f',4,y+3*d,11,v);
          line('e',12,v,21,v);
          line('b',12,y+6*d,17,y+6*d);
        }
        bearing(28,y,5);
      }
      reactor(55,39,11);
    }
    function wing() {
      for(const s of [-1,1]){
        const v=n=>37+n*s;
        poly('1',3,37,72,v(35),105,v(34),88,v(17),96,v(9),81,37);
        poly('2',5,37,72,v(35),97,v(34),77,v(20),85,v(13),56,37);
        poly('3',6,37,72,v(35),86,v(34),59,v(22));
        line('5',7,37,72,v(35));
        line('d',20,37,78,v(32));line('d',22,37,80,v(32));
        line('1',33,37,87,v(32));
        line('a',58,v(20),76,v(20));
        line('e',91,v(34),79,v(23));
        engine(92,s<0?15:45);
        gun(30,v(29),29);
        plate(42,v(29)-4,34,9,true);
        lightStrip(50,v(29)-1,5);
        box('h',61,v(29)-3,2,7);
        line('d',60,v(25),78,v(19));
        poly('1',12,37,60,v(18),76,v(13),66,37);
        poly('c',9,37,60,v(18),68,v(16),26,37);
        line('e',14,37,59,v(18));
        vent(60,v(12)-2,4);
      }
      poly('2',1,37,39,28,76,30,97,37,75,44,42,45);
      poly('3',1,37,39,28,62,30,16,37);
      line('4',2,37,42,28);line('d',1,37,94,37);
      poly('k',13,37,34,31,42,37,34,43);
      poly('C',18,37,34,33,38,37,34,41);
      line('F',20,37,34,34);
      line('D',20,37,36,37);
      lightStrip(68,36,6);
      reactor(52,37,10);
    }
    function rotorcraft() {
      for(const x of [25,83]){
        const half=[24,17,8,19][frame];
        box('g',x-2,6,5,13);box('z',x-1,6,1,13);
        box('g',x-half,4,half*2+1,2);
        box('z',x-half,4,half*2+1);
        box('D',x-half,4,3);
        box('D',x+half-2,4,3);
        plate(x-4,2,9,5,true);
        plate(x-7,12,15,16);
        plate(x-10,15,21,13,true);
        vent(x-7,18,5);
        lightStrip(x-6,25,3);
      }
      box('b',20,28,69,10);
      line('5',22,28,87,28);
      box('d',25,31,60,3);
      poly('1',5,45,20,27,42,23,59,32,95,30,101,48,70,57,18,58);
      poly('3',4,44,20,27,42,23,60,31,94,31,96,41,30,49);
      poly('k',9,41,20,28,42,25,38,38,15,43);
      poly('c',11,40,21,29,40,26,37,36,15,41);
      poly('e',12,39,21,29,39,26,37,29);
      line('f',16,35,21,29);line('5',22,29,38,26);
      line('a',28,27,23,41);line('2',29,27,24,41);
      line('a',34,26,31,40);
      line('4',8,44,37,39);
      gun(1,48,23);
      plate(11,44,20,9,true);
      lightStrip(14,46,4);
      for(let n=0;n<3;n++) {
        const x=70+n*8;
        plate(x,31,7,15);
        box('d',x,36,7,4);box('f',x,36,7);
      }
      plate(87,37,19,16,true);
      vent(89,40,5,7);
      for(const x of [29,78]){
        box('g',x-3,53,7,12);
        box('j',x-1,56,2,9);
        plate(x-10,59,23,9,true);
        lightStrip(x-6,62,3);
        box('g',x-13,68,30,2);box('z',x-12,68,24);
      }
      plate(24,49,29,9);
      vent(28,51,6,3);
      plate(65,45,22,11);
      lightStrip(69,48,4);
      reactor(54,41,13);
    }
    function hornet() {
      // The hind wings fold in as the fore wings extend.
      for(let j=1;j>=0;j--){
        const f=j ? 5+flap*3 : 8-flap*6, end=79+22*j;
        poly('1',41,30,end-13,f,end,f+1,end-3,f+7,60,30);
        poly('o',41,29,end-13,f,end,f+1,end-4,f+5,59,28);
        poly('p',42,29,end-13,f,end-2,f+1,60,23);
        line('r',45,27,end-12,f);
        line('n',57,27,end-6,f+4);
        line('n',end-21,f+4,end-13,f+9);
        line('m',end-40,f+14,end-31,f+19);
        line('q',end-15,f+2,end-6,f+2);
      }
      poly('i',91,41,111,55,90,50);
      line('z',91,45,109,54);
      oval('a',77,41,26,17);
      oval('c',77,39,26,15);
      oval('d',77,36,23,11);
      oval('e',77,32,20,7);
      for(let j=0;j<3;j++){
        const x=61+j*12;
        poly('0',x,25,x+6,25,x+11,37,x+9,48,x+5,56,x-1,56,x+4,39);
        poly('2',x,25,x+6,25,x+11,37,x+5,40);
        line('4',x+2,27,x+6,27);
        line('1',x+9,38,x+6,52);
      }
      for(let j=0;j<3;j++){
        const x=31+j*12,y=58+flap;
        line('k',x+7,42,x+15,y);
        line('j',x+8,42,x+16,y);
        line('1',x+9,42,x+17,y);
        poly('a',x+14,y-3,x+18,y,x+12,68,x-2,71,x+10,65);
        line('e',x+14,y,x+10,66);
        line('d',x+10,66,x-1,70);
        bearing(x+16,y,4);
      }
      oval('0',44,37,22,18);
      oval('2',41,33,18,14);
      oval('3',42,27,13,9);
      line('e',29,25,48,20);
      for(let j=0;j<2;j++){
        const x=1+j*11, y=12-j*6;
        line('i',x,y,x+15,y+4);line('i',x+15,y+4,27+j*7,28);
        line('k',x+15,y+5,26+j*7,28);
        box('E',x,y,3,2);
      }
      // Two mandibles sit either side of the muzzle.
      const m=frame%2;
      poly('b',14,37,26,42,18,52,5,55-m,12,49);
      poly('d',14,41,18,49,6,54-m,13,47);
      line('f',16,49,6,54-m);
      gun(3,40,22);
      poly('2',9,32,16,24,29,21,36,32,31,46,16,43);
      poly('d',9,32,16,24,29,21,34,26,17,40);
      line('f',12,29,24,22);
      poly('0',10,32,15,29,30,26,23,39,13,38);
      poly('C',12,32,27,28,21,37,14,37);
      line('F',13,32,25,29);
      line('E',14,33,21,32);
      for(let j=0;j<3;j++) line('b',27+j*3,40,31+j*3,33);
      bearing(34,28,4,false);
      lightStrip(64,39,6);
      reactor(48,38,12);
    }
    function submarine() {
      plate(49,4,4,17);
      box('j',40,4,11,3);box('l',40,4,8);box('D',40,5,2);
      plate(57,9,3,13,true);
      box('i',67,8,2,11);box('g',63,7,10,3);box('z',64,7,9);
      poly('1',29,27,38,13,67,13,78,26);
      plate(36,14,32,12);
      lightStrip(41,17,6);
      for(const s of [-1,1]){
        const v=n=>38+s*n;
        poly('2',68,38,92,v(30),98,v(30),95,v(6));
        poly('4',78,v(12),92,v(30),96,v(30),87,v(12));
        line('e',88,v(24),97,v(24));line('d',87,v(23),97,v(23));
        const half=[15,11,7,11][frame];
        poly('c',103,38,102,v(half),106,v(half),107,38);
        line('f',103,38,103,v(half));
      }
      plate(88,33,22,11,true);
      plate(94,35,15,7);
      oval('0',51,39,48,20);
      oval('2',46,37,43,17);
      oval('3',43,32,37,11);
      oval('4',45,29,32,7);
      oval('5',40,26,21,3);
      poly('c',5,39,80,40,76,45,10,46);
      line('e',7,40,77,41);
      gun(1,39,15);
      plate(7,34,14,10);
      lightStrip(8,36,3);
      for(let j=0;j<3;j++) bearing(31+j*31,36,5);
      for(let j=0;j<4;j++) {
        const x=75+j*5;
        line('g',x,32,x-5,45);
        line('k',x+1,32,x-4,45);
        line('4',x+2,32,x-3,45);
      }
      plate(22,46,51,13,true);
      vent(39,51,8);
      for(const y of [22,56]){
        const x=y===22?21:24;
        plate(x,y-2,21,10);
        oval('a',x,y+3,6,5);oval('c',x-1,y+2,5,4);
        oval('A',x-2,y+2,4,3);
        oval('D',x-3,y+1,2);
        dot('F',x-4,y);
        box('d',x+7,y-2,4,9);box('f',x+7,y-2,4);
      }
      reactor(53,39,13);
    }
    function phoenix() {
      for(const s of [-1,1]){
        const v=n=>37+s*n;
        for(let j=0;j<3;j++){
          const length=107-4*j+[1,3,-2,1][(frame+j)%4],y=v(3+j*5);
          poly('b',63,37,length-13,y-4,length,y,length-19,y+3);
          poly('d',65,37,length-12,y-2,length,y,length-17,y+2);
          line('D',71,37,length-6,y);
        }
        // Layered steered vanes, with a bright edge toward the top.
        const tilt=flap*2;
        for(let j=3;j>=0;j--){
          const x=57+j*9, y=v(34-4*j+tilt), u=x+17+flap;
          const root=v(19-4*j);
          poly('0',32,37,x-4,y,u,y+s*3,x+4,root);
          poly('2',34,37,x-4,y,u,y+s*3,x,root);
          poly('d',39,37,x-3,y,u,y+s*3,x-6,y-s*5);
          line('e',x-2,y,u,y+s*3);
          line('f',x,y,x+6,y+s);
          line('a',47,v(12),x,root);
          line('C',x-7,y-s*5,x+6,y);
        }
        poly('1',26,37,45,v(27+flap),57,v(31+flap),48,v(9),74,v(13),60,37);
        poly('3',26,37,45,v(27+flap),57,v(31+flap),44,v(12));
        line('E',29,37,46,v(27+flap));
        line('D',47,v(27+flap),56,v(31+flap));
        bearing(46,v(17),5);
        lightStrip(53,v(11),4);
      }
      poly('0',11,37,39,25,73,28,91,37,73,46,39,49);
      poly('3',13,37,38,25,77,30,90,37,42,37);
      poly('c',16,35,26,21,40,18,28,29,45,32,30,43);
      poly('e',15,35,27,21,40,18,26,27);
      poly('2',8,37,24,26,40,25,30,36,35,44,26,48,12,42);
      poly('D',0,42,4,34,12,31,17,37,7,38);
      line('F',4,34,12,31);
      poly('C',7,40,19,39,14,44);
      poly('g',12,31,30,27,19,37);
      line('E',14,31,25,29);line('w',15,32,21,31);
      line('F',17,33,19,33);
      for(let j=0;j<3;j++) {
        const x=21+5*j;
        line('a',x,39,x+7,32);
        line('4',x+1,39,x+8,32);
        line('d',x,40,x+6,44);
      }
      poly('c',56,37,73,30,86,37,73,44);
      lightStrip(66,36,4);
      reactor(51,37,11);
    }
    function station() {
      for(const s of [-1,1]){
        const v=n=>37+n*s;
        poly('a',45,37,58,v(32),83,v(32),105,v(10),105,37);
        poly('c',74,v(31),84,v(31),104,v(10),91,v(7));
        line('e',82,v(31),104,v(10));
        for(let j=0;j<4;j++){
          line('a',81+j*5,v(21-j*4),86+j*5,v(27-j*4));
          line('e',82+j*5,v(21-j*4),87+j*5,v(27-j*4));
        }
        gun(12,v(29),38);
        plate(25,v(29)-5,39,11);
        vent(30,v(29)-2,5);
        lightStrip(49,v(29)-1,3);
        plate(63,v(29)-7,13,15,true);
        bearing(69,v(29),5);
        gun(7,v(14),40);
        plate(17,v(14)-4,19,9,true);
        lightStrip(20,v(14)-1,3);
        engine(96,s<0?22:38);
      }
      gun(0,37,42);
      plate(8,30,31,15);vent(13,34,6,6);
      oval('a',58,37,36,32);
      oval('2',57,36,34,31);
      oval('3',56,33,32,28);
      oval('4',56,31,31,26);
      oval('1',56,37,31,30);
      oval('g',56,37,28);
      for(let j=0;j<12;j++){
        const a=Math.PI*(j+frame/4)/6;
        const x=56+Math.round(27*Math.cos(a)),y=37+Math.round(27*Math.sin(a));
        box('k',x-4,y-4,9,9);
        box('i',x-3,y-3,7,7);
        box('z',x-3,y-3,7,2);
        box('k',x-2,y-2,5,5);
        box(j%3?'B':'D',x-1,y-1,3,3);
        dot('F',x,y);
      }
      reactor(56,37,20);
      for(let j=0;j<4;j++){
        const a=Math.PI*(j-frame/4)/2;
        const x=56+Math.round(11*Math.cos(a)),y=37+Math.round(11*Math.sin(a));
        oval('A',x,y,3);oval('B',x,y,2);dot('F',x,y);
      }
      oval('A',56,37,7);oval('C',56,37,6);
      oval('E',55,36,5);oval('w',55,36,3);
      for(const x of [19,92]){
        plate(x-5,27,11,21,true);
        for(let j=0;j<4;j++)box(j===frame?'F':'C',x-2,30+4*j,5,2);
      }
    }
    [carrier,scorpion,wing,rotorcraft,hornet,submarine,phoenix,station][i]();
    return finish();
  }

  function image(kind,i,frame,phase=0){
    const key=[kind,i,frame,phase].join('/');
    if(!frames.has(key)){
      const draw = kind==='p' ? fighter : kind==='e' ? foe : warlord;
      frames.set(key, draw(i,frame,phase));
    }
    return frames.get(key);
  }

  function blit(ctx,sprite,x,y){
    ctx.drawImage(sprite,Math.round(x)-sprite.width/2,Math.round(y)-sprite.height/2);
  }

  function plume(ctx,x,y,t,n,dir=1,cold=false){
    const key='flame/'+n+'/'+dir+'/'+cold+'/'+(Math.floor(t*24)%4);
    if(!frames.has(key)){
      const frame=Math.floor(t*24)%4;
      const canvas=document.createElement('canvas');
      canvas.width=32;canvas.height=12;
      const c=canvas.getContext('2d');
      const fire=cold?['#2746ed','#10b7ff','#6bfffe','#ffffff']:['#e92c37','#ff7928','#ffdf4d','#ffffdf'];
      const size=n+[1,-2,2,-1][frame];
      c.translate(16,6); c.scale(dir,1);
      const h=n>7?2:1;
      c.fillStyle=fire[0];c.fillRect(0,-h,size-4,2*h+1);c.fillRect(size-2,0,2,1);
      c.fillStyle=fire[1];c.fillRect(0,-1,size-2,3); c.fillRect(size-2,0,2,1);
      c.fillStyle=fire[2];c.fillRect(0,-1,size-4,3); c.fillRect(size-4,0,2,1);
      c.fillStyle=fire[3];c.fillRect(0,0,size-4,1);
      frames.set(key,canvas);
    }
    blit(ctx,frames.get(key),x,y);
  }

  window.Sprites={
    player(ctx,i,x,y,t,bank=0){
      bank=Math.sign(bank);
      const tail=y-bank*3;
      plume(ctx,x-21,tail+(i===2?-2:1),t,i===2?9:12,-1,i===1);
      if(i===2) plume(ctx,x-21,tail+3,t+.12,10,-1);
      blit(ctx,image('p',i,bank),x,y);
    },
    enemy(ctx,i,x,y,t){
      if(i===0 || i===1 || i===3) plume(ctx,x+[9,15,0,23][i],y+(i===3?-1:0),t,i===3?9:6);
      const frame=(i===1 || i===3)?0:Math.floor(t*15)%4;
      blit(ctx,image('e',i,frame),x,y);
    },
    boss(ctx,i,x,y,t,phase=0) {
      const frame=Math.floor(t*9)%4;
      blit(ctx,image('b',i,frame,+!!phase),x,y);
    }
  };
})();
