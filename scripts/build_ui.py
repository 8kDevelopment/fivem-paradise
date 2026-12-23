import pathlib,re
s=pathlib.Path(__file__).resolve().parent.parent/'ui'; r=lambda n:(s/n).read_text(encoding='utf-8'); out=s.parent/'app'/'index.html'
import json
FW='const FWT = '+json.dumps({str(p.relative_to(s/'fw')):p.read_text(encoding='utf-8') for p in sorted((s/'fw').rglob('*.*'))},ensure_ascii=False).replace('</','<\\/').replace('<!--','<\\!--')+';\n'
LS='const LSF = '+json.dumps({n:(s/'ls'/n).read_text(encoding='utf-8') for n in ('style.css','app.js')},ensure_ascii=False).replace('</','<\\/').replace('<!--','<\\!--')+';\n'
h=r('page.html'); h=re.sub(r'<meta name="claude:search".*?>\n','',h)
h=re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>','''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline' blob:; worker-src blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src blob:; media-src blob:; frame-src blob:; base-uri 'none'; form-action 'none'">''',h)
h=h.replace('<title>FiveM resource forge</title>','<title>FiveM Paradise</title>').replace('</head><body>','</head><body>\n<div id="tb">FiveM Paradise</div>')
h=h.replace('<button role="tab" data-t="convert">','<button role="tab" data-t="link">Connect</button><button role="tab" data-t="convert">',1)
h=h.replace('data-t="optimize">Optimize</button></nav>','data-t="optimize">Optimize</button><button role="tab" data-t="files">Explorer</button><button role="tab" data-t="tools">Toolbox</button><button role="tab" data-t="ai">AI helper</button><button role="tab" data-t="howto">How To Use</button><button role="tab" data-t="about">About</button></nav><div id="ver-box"><button id="ver-up">UPDATE</button><button id="ver-dn">DOWNGRADE</button><span style="color:#93aeac;font-size:14px;padding:0 4px"></span></div><div id="about">Only convert mods you made or may use. Not affiliated with Rockstar Games or Cfx.re.</div>')
h=h.replace('</main>',r('link.html')+r('tools.html')+r('ai.html')+'<section id="p-howto" hidden></section><section id="p-about" hidden></section></main><style>'+r('desktop.css')+'</style>',1)
h=h.replace('/*ENGINE*/',r('infos.js')+r('core.js')).replace('/*LOGIC*/',r('infos2.js')+r('files.js')+r('convert.js')+r('scripts.js')+r('lint.js')).replace('/*UI*/',r('ui.js')).replace('</script>\n</body>','</script>\n<script>\n'+r('toolbox.js')+r('toolbox2.js')+r('make3d.js')+r('make3d2.js')+r('make2d.js')+LS+r('loadscreen.js')+r('create2.js')+FW+r('framework.js')+r('luadata.js')+r('sqltool.js')+r('studio.js')+'</script>\n<script>\n'+r('link.js')+r('explorer.js')+'</script>\n<script>\n'+r('ai.js')+'</script>\n<script>\n'+r('guide.js')+'</script>\n</body>')
assert 'data-t="ai"' in h and 'https://fonts' not in h
out.write_text(h,encoding='utf-8'); print('desktop',len(h))
