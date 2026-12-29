#!/usr/bin/env python3
"""proverit-zhivoy.py ПАПКА АДРЕС : живой сайт отдаёт те же файлы. Прочие файлы сверяются побайтно, страницы по видимому тексту:
Cloudflare сам прячет адрес почты в HTML, поэтому слова с @ и его подстановка не сравниваются."""
import sys,re,html,time,pathlib,urllib.request
root=pathlib.Path(sys.argv[1]); base=sys.argv[2].rstrip('/')
def get(path):
    r=urllib.request.Request(base+path,headers={'User-Agent':'site-release-check','Cache-Control':'no-cache'})
    with urllib.request.urlopen(r,timeout=30) as a: return a.read()
def text(b):
    h=re.sub(r'<(script|style)\b.*?</\1>','',b.decode('utf-8'),flags=re.S)
    x=html.unescape(re.sub(r'<[^>]+>',' ',h)).replace('[email\u00a0protected]',' ').replace('[email protected]',' ')
    return re.sub(r'\s+',' ',re.sub(r'\S+@\S+',' ',x)).strip()
def bad():
    out=[]
    for f in sorted(p for p in root.rglob('*') if p.is_file()):
        n='/'+f.relative_to(root).as_posix()
        if n in('/_headers','/_redirects','/404.html','/index.html'): continue
        page=n.endswith('.html'); url=n[:-len('index.html')] if n.endswith('/index.html') else n
        try: live=get(url)
        except Exception as e: out.append(f'{url}: {e}'); continue
        mine=f.read_bytes()
        # Cloudflare дописывает свой раздел перед нашим robots.txt, поэтому наши строки должны стоять в конце
        if n=='/robots.txt': same=live.strip().endswith(mine.strip())
        else: same=text(live)==text(mine) if page else live==mine
        if not same: out.append(f'{url}: отличается')
    return out
for i in range(6):
    b=bad()
    if not b: print('живой сайт совпадает с выпуском'); sys.exit()
    if i<5: time.sleep(20)
print('\n'.join(b)); sys.exit('живой сайт НЕ совпадает с выпуском')
