// Bundle the game into one file which works without HTTP or a package manager.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');

const css = ['style.css','journal.css','mixer.css'].map(read).join('\n').replace(/url\("(assets\/[^"]+)"\)/g, (_,file) => {
  const mime = file.endsWith('.ttf') ? 'font/ttf' : 'image/png';
  return 'url("data:'+mime+';base64,'+fs.readFileSync(path.join(__dirname,file)).toString('base64')+'")';
});
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n'+css+'\n</style>')
  .replace(/<link rel="stylesheet" href="(?:journal|mixer)\.css">/g,'')
  .replace(/<script src="((?:src|assets)\/[^"]+)"><\/script>/g, (_,file) =>
    '<script>\n'+read(file).replace(/<\/script/gi,'<\\/script')+'\n</script>')
  .replace('</body>', () => '<!-- Jersey 10\n'+read('assets/OFL.txt')+'-->\n</body>');

const dest = path.resolve(__dirname,'dist');
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(path.join(dest,'index.html'),html);
console.log('dist/index.html · '+Buffer.byteLength(html)+' octets');
