"""Pack a compiled Blood library and this interface into one offline file."""
from pathlib import Path
import base64, json, sys
here=Path(__file__).resolve().parent
def read(name): return (here/name).read_text()
wasm=Path(sys.argv[1]).read_bytes()
assert wasm[:4] == b'\x00asm'
src=read('../rebound/engine.blood')
snippet='\n'.join(line.strip() for line in src.splitlines() if 'let period = std.num.clamp(n' in line or 'Lane { period, offset: s.offset % period' in line)
assert len(snippet.splitlines())==2
js='\n'.join([read('sound.js'),read('panel.js'),read('glass.js')])
js=js.replace('@@WASM@@',base64.b64encode(wasm).decode()).replace('@@WORKLET@@',json.dumps(read('worklet.js'))).replace('@@SNIPPET@@',json.dumps(snippet))
license=read('BLOOD-LICENSE.txt')
page=read('index.html').replace('/*STYLE*/',read('panel.css')).replace('/*PANEL*/',js).replace('<!--LICENSE-->','<!-- Blood runtime notice\n'+license+'\n-->')
assert '@@' not in page
Path(sys.argv[2]).write_text(page)
