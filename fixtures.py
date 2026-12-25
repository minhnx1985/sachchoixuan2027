"""Build temporary acceptance fixtures outside public."""
from build import PACK, build
import json
import sys
import shutil
from pathlib import Path

base = Path(sys.argv[1])
pack = base/'pack'
shutil.copytree(PACK,pack)
config = pack/'content/site-config.json'
toc = pack/'content/toc.json'
cfg = json.loads(config.read_text())
cfg.pop("dealers", None)  # Isolate the old edition-level purchase-state fixtures.
groups = json.loads(toc.read_text())
groups[0]['entries'][0]['previewPage'] = 1
toc.write_text(json.dumps(groups))
cfg['preview'] = dict(state='ready', pdfUrl='/samples/test.pdf',pdfPageCount=1)
for ed, state in zip(cfg['editions'],['live','preorder']):
    ed.update(salesState=state, orderUrl='https://example.org/'+state, priceVnd=123000)
    ed.pop('orderLabel', None)
    ed.pop('orderPlacement', None)
config.write_text(json.dumps(cfg))
samples = pack/'assets/samples'
samples.mkdir(exist_ok=True)
# Produce a one-page blank PDF with a valid cross-reference table.
parts = [b'%PDF-1.4\n']
offsets = [0]
for i, obj in enumerate(['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> >>'],1):
    offsets.append(sum(map(len,parts)))
    parts.append(f'{i} 0 obj\n{obj}\nendobj\n'.encode())
xref = sum(map(len,parts))
parts.append(('xref\n0 4\n0000000000 65535 f \n'+''.join(f'{n:010d} 00000 n \n' for n in offsets[1:])+f'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n').encode())
(samples/'test.pdf').write_bytes(b''.join(parts))
build(pack,base/'ready')
(samples/'test.pdf').unlink()
cfg['editions'][0]['salesState']='soldOut'
cfg['editions'][1]['orderUrl']=None
config.write_text(json.dumps(cfg))
build(pack,base/'missing')
