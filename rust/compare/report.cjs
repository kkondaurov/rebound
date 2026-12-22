// Bundle both local modules, the measurements and the comparison panel.
const fs=require('node:fs'),path=require('node:path');
const reference=path.resolve(process.argv[2]);
const data={};
for(const name of ['workflow','renders','behavior','math','guards']){
  data[name]=JSON.parse(fs.readFileSync('compare/data/'+name+'.json','utf8'));
}
data.modules=[path.join(reference,'bin/rebound.wasm'),'../bin/rebound-rust.wasm'].map(f=>fs.readFileSync(f).toString('base64'));
const notices=['NOTICE.txt','RUST-MIT.txt',path.join(reference,'panel/THIRD-PARTY-NOTICES.md'),path.join(reference,'panel/UNICODE-LICENSE.txt')].map(f=>fs.readFileSync(f,'utf8')).join('\n\n');
const html=fs.readFileSync('compare/report.in.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--RUNNER-->',()=>'<script>'+fs.readFileSync('compare/player.js','utf8')+'</script>')
  .replace('<!--NOTICES-->',()=>notices.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'));
const output=process.argv[3]||'../docs/compare/index.html';
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,html);
