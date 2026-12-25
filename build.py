"""Build the public site from the editorial pack, using an explicit asset allowlist."""
from PIL import Image, ImageOps
from editorial import ALIASES, PROFILE_NOTES, SECTIONS, SUMMARIES

import json
import hashlib
import re
import shutil
from unicodedata import normalize
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PACK = ROOT/'site-input'
EMPTY = ''
ROLES = {'author': 'Tác giả', 'translator': 'Dịch', 'interviewer': 'Thực hiện', 'interviewee': 'Nhân vật được phỏng vấn'}


def build(pack, out):
    out.mkdir(parents=True, exist_ok=True)
    def data(name):
        return json.loads(normalize('NFC', (pack / 'content' / (name + '.json')).read_text(encoding='utf-8')))
    toc, people, cfg = map(data, ['toc', 'contributors', 'site-config'])
    names = {p['id']: p['name'] for p in people}
    works = {k: [] for k in names}
    roles = {k: set() for k in names}
    copy = normalize('NFC', (pack / 'COPY.md').read_text(encoding='utf-8'))
    def blocks(section):
        return re.split(r'\n\n+', copy.split('\n## ' + section + '\n')[1].split('\n## ')[0].strip())
    def para(s):
        return '<p>' + re.sub(r'\*([^*]+)\*', r'<em>\1</em>', escape(s)) + '</p>'
    def link(href, label, attrs=''):
        return f'<a href="{escape(href, quote=True)}" {attrs}>{escape(label)}</a>'
    def person(pid, label):
        return f'<button class="credit" data-person="{pid}">{escape(label)}</button>'
    def asset(src, dest):
        target = out / dest
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, target)
    asset(pack/'assets/cover/cover-front.webp','images/cover/cover-front.webp')
    cover_path = '/images/cover/cover-front.webp'
    cover_variants = []
    with Image.open(pack/'assets/cover/cover-front.webp') as cover:
        cover_width, cover_height = cover.size
        for width in (320, 480, 640, 960):
            if width >= cover_width:
                continue
            variant = f'/images/cover/cover-{width}.webp'
            height = round(width * cover_height / cover_width)
            cover.resize((width, height), Image.Resampling.LANCZOS).save(
                out / variant[1:], quality=86, method=5)
            cover_variants.append(f'{variant} {width}w')
    cover_variants.append(f'{cover_path} {cover_width}w')
    mockup_html = ''
    og_image = cover_path
    og_width, og_height, og_type = cover_width, cover_height, 'image/webp'
    og_alt = 'Bìa Sách chơi xuân Đinh Mùi 2027'
    mockup = cfg.get('mockup') or {}
    if mockup.get('assetFile') == 'assets/cover/mockup-ntx.jpg' and (pack/mockup['assetFile']).is_file():
        with Image.open(pack/mockup['assetFile']) as raw:
            original = raw.convert('RGB')
            mw, mh = original.size
            variants = []
            for w in (640, 1024, 1536, 2048):
                if w > mw:
                    continue
                path = f'/images/cover/mockup-ntx-{w}.webp'
                original.resize((w,round(w*mh/mw)),Image.Resampling.LANCZOS).save(out/path[1:],quality=86,method=5)
                variants.append(f'{path} {w}w')
            og_image = '/images/cover/mockup-ntx-share.jpg'
            og_width, og_height, og_type = 1200, 630, 'image/jpeg'
            og_alt = mockup['alt']
            ImageOps.fit(original,(og_width,og_height),Image.Resampling.LANCZOS).save(out/og_image[1:],quality=92,optimize=True)
            default = variants[-1].split(' ')[0]
            mockup_html = f'<figure class="book-mockup"><img src="{default}" srcset="{", ".join(variants)}" sizes="(max-width:640px) 100vw, min(90vw,1152px)" width="{mw}" height="{mh}" loading="lazy" decoding="async" alt="{escape(mockup["alt"],quote=True)}"><figcaption>{escape(mockup["caption"])}</figcaption></figure>'
    preview = cfg['preview']
    pdf = ''
    # Only a separately approved local excerpt can enter the public build.
    path = preview.get('pdfUrl') or ''
    if preview['state'] == 'ready' and re.fullmatch(r'/samples/[\w-]+\.pdf', path):
        source = pack/'assets'/path.lstrip('/')
        if source.is_file() and source.read_bytes().startswith(b'%PDF-'):
            asset(source,path[1:])
            pdf = path
    reader_pages = []
    proposed = preview.get('readerPages') or []
    if pdf and len(proposed) == preview.get('pdfPageCount') and hashlib.sha256(source.read_bytes()).hexdigest() == preview.get('pdfSha256'):
        if all(re.fullmatch(r'/samples/reader/page-\d+\.webp', page['image']) and (pack/'assets'/page['image'].lstrip('/')).is_file() for page in proposed):
            reader_pages = proposed
            for page in reader_pages:
                asset(pack/'assets'/page['image'].lstrip('/'), page['image'].lstrip('/'))
    def pdf_link(label, page=None, extra_attrs=''):
        attrs = 'target="_blank" rel="noopener"' + (' ' + extra_attrs if extra_attrs else '')
        if page and reader_pages:
            attrs += f' data-reader-page="{page}"'
        return link(pdf + (f'#page={page}' if page else ''), label, attrs)
    editions, sales, pending = [], False, False
    publisher_orders = []
    for i, ed in enumerate(cfg['editions']):
        url = urlsplit(ed['orderUrl'] or '')
        state = ed['salesState']
        action = ''
        if state in ('live','preorder') and url.scheme == 'https' and url.hostname:
            sales = True
            default_label = ('Mua ' if state=='live' else 'Đặt trước ')+ed['label'].lower()
            order_label = ed.get('orderLabel') or default_label
            aria_label = f'{default_label} tại Nhã Nam' if url.hostname == 'nhanam.vn' else default_label
            attrs = f'class="cta" target="_blank" rel="noopener noreferrer" aria-label="{escape(aria_label, quote=True)}"'
            if ed.get('orderPlacement') == 'retailers' and url.hostname == 'nhanam.vn':
                publisher_orders.append(f'<a class="dealer-link dealer-link--publisher" href="{escape(url.geturl(),quote=True)}" target="_blank" rel="noopener noreferrer" aria-label="{escape(aria_label,quote=True)}"><span class="dealer-logo"><img src="/brand/nha-nam.png" width="216" height="209" alt="" loading="lazy" decoding="async"></span><span>Nhã Nam<br><span class="dealer-edition">{escape(ed["label"])}</span></span></a>')
            else:
                action = '<div class="edition-order">'+link(url.geturl(),order_label,attrs)+'</div>'
        elif state == 'soldOut':
            action = para('Đã hết lượt đặt của ấn bản này.')
        else:
            pending = True
        price = ed['priceVnd']
        edition_cover = f'''<img class="edition-cover" src="{cover_path}" width="{cover_width}" height="{cover_height}" srcset="{', '.join(cover_variants)}" sizes="(max-width:640px) 220px, 240px" loading="lazy" alt="Bìa 1 Sách chơi xuân – {escape(ed['label'])}">'''
        details = [('Hình thức', ed['binding']), ('Giấy in', f"{ed['paper']} {ed['paperGsm']} g/m²")]
        if ed.get('edgeFinish'):
            details.append(('Hoàn thiện', ed['edgeFinish']))
        if ed.get('seal'):
            details.append(('Dấu triện', ed['seal']))
        details_html = '<dl class="edition-specs">' + ''.join(f'<div><dt>{escape(k)}</dt><dd>{escape(v)}</dd></div>' for k,v in details) + '</dl>'
        limited = f'<p class="edition-limited">{ed["numberedPrintRun"]} bản đánh số từ 1 đến {ed["numberedPrintRun"]}</p>' if ed.get('numberedPrintRun') else ''
        note = '<p class="edition-note">'+escape(ed['note'])+'</p>' if ed.get('note') else ''
        price_html = ('<p class="edition-price"><small>Giá bìa</small><strong>'+f'{price:,}'.replace(',','.')+' ₫</strong></p>') if price is not None else ''
        editions.append(f'<article class="edition edition--{escape(ed["id"])}"><div class="edition-art">'+edition_cover+'</div><div class="edition-body"><h3>'+escape(ed['label'])+'</h3>'+price_html+details_html+limited+note+action+'</div></article>')
    dealer_links = []
    for dealer in cfg.get('dealers', []):
        did = dealer['id']
        url = urlsplit(dealer['orderUrl'])
        if not re.fullmatch(r'[a-z0-9-]+', did) or url.scheme != 'https' or url.hostname not in {'www.facebook.com', 'www.fahasa.com', 'tiki.vn'}:
            continue
        image = ''
        logo_id = dealer.get('logoId', did)
        if re.fullmatch(r'[a-z0-9-]+', logo_id):
            source = pack/'assets'/'dealers'/f'{logo_id}.webp'
            if source.is_file():
                dest = f'images/dealers/{logo_id}.webp'
                asset(source, dest)
                image = f'<span class="dealer-logo"><img src="/{dest}" width="160" height="54" alt="" loading="lazy" decoding="async"></span>'
        name = escape(dealer['name'])
        edition = dealer.get('edition')
        label = name + ('<br><span class="dealer-edition">'+escape(edition)+'</span>' if edition else '')
        dealer_class = 'dealer-link' if image else 'dealer-link dealer-link--text'
        dealer_links.append(f'<a class="{dealer_class}" href="{escape(dealer["orderUrl"], quote=True)}" target="_blank" rel="noopener noreferrer">{image}<span>{label}</span></a>')
    has_retailers = bool(dealer_links or publisher_orders)
    dealer_grid_class = 'dealer-links dealer-links--publisher' if publisher_orders else 'dealer-links'
    dealers_html = '<div class="dealer-orders" id="dat-mua"><h3>Đặt mua sách tại đây:</h3><div class="'+dealer_grid_class+'">'+''.join(publisher_orders+dealer_links)+'</div></div>' if has_retailers else ''
    nav = ''.join(link('#'+i,n) for i,n in [('muc-luc','Mục lục'),('nguoi','Người góp mặt'),('an-ban','Các ấn bản')])
    purchase = link('#dat-mua','Đặt mua sách','class="cta"') if has_retailers else (link('#an-ban','Xem các ấn bản','class="cta"') if sales else '')
    hero = blocks('Hero')
    read_action = link('#doc-thu','Đọc thử','class="cta" data-reader-page="1"') if reader_pages else (link(pdf,'Đọc thử','class="cta" target="_blank" rel="noopener"') if pdf else '')
    if purchase:
        actions_html = purchase + (read_action.replace('class="cta"','class="cta cta-secondary"') if read_action else '')
    elif read_action:
        actions_html = read_action + link('#muc-luc','Xem mục lục','class="cta cta-secondary"')
    else:
        actions_html = link('#muc-luc','Xem mục lục','class="cta"')
    hero_actions = '<div class="hero-actions">'+actions_html+'</div>'
    featured = blocks('Mấy trang chúng tôi muốn mời bạn mở trước')
    entries = {entry['id']: entry for group in toc for entry in group['entries']}
    manuscript_links = []
    for eid in ('mot-ngay-o-cam-pha', 'tren-canh-dong-vang'):
        entry = entries[eid]
        folio = f'<span class="folio">tr. {entry["printPage"]}</span>' if entry['printPage'] else ''
        manuscript_links.append(f'<a href="#{eid}">{escape(entry["title"])}{folio}</a>')
    actions = [
        '',
        ''.join(manuscript_links),
        '',
    ]
    features = []
    for i, action in zip((i for i, block in enumerate(featured) if block.startswith('### ')), actions):
        features.append('<article><h3>'+featured[i][4:]+'</h3>'+para(featured[i+1])+
                        ('<div class="feature-links">'+action+'</div>' if action else '')+'</article>')
    features = ''.join(features)
    groups = []
    for group in toc:
        rows = []
        for item in group['entries']:
            title, eid, page = item['title'], item['id'], item['printPage']
            credits = []
            for c in item['credits']:
                pid, role = c['personId'], c['role']
                if pid:
                    roles[pid].add(role)
                    credits.append(person(pid,names[pid]+{'author':'','translator':' dịch','interviewer':' thực hiện','interviewee':' (nhân vật)'}[role]))
                    works[pid].append(link('#'+eid,title)+f'<small>{ROLES[role]} · {group["title"]}'+(f' · tr. {page}' if page else '')+'</small>')
                else:
                    credits.append(escape(c['displayName']))
            article = link('#mo-sach',title) if eid=='loi-ngo' and not pdf else escape(title)
            physical = item['previewPage']
            preview_action = ''
            if pdf and type(physical) is int and 0 < physical <= (preview['pdfPageCount'] or float('inf')):
                preview_action = pdf_link('Đọc thử',physical,'class="entry-preview" aria-label="Đọc thử '+escape(title,quote=True)+'"')
            summary = SUMMARIES[eid]
            intro = f'<p class="entry-intro">{escape(summary)}</p>' if summary else ''
            credit_line = '<small>'+ ' · '.join(credits)+'</small>'
            footer = '<div class="entry-footer">'+credit_line+preview_action+'</div>' if preview_action else credit_line
            rows.append(f'<div class="row" id="{eid}" tabindex="-1"><div class="entry-body"><div class="entry-title">{article}</div>{intro}{footer}</div><span>{page or ""}</span></div>')
        groups.append(f'<section id="g-{group["id"]}" tabindex="-1"><h3>{group["title"]}</h3><p class="section-intro">{escape(SECTIONS[group["id"]])}</p>'+''.join(rows)+'</section>')
    press_photos = json.loads((ROOT/'portraits/sources.json').read_text())
    grid, profiles = [], []
    for p in people:
        pid, name = p['id'], p['name']
        avatar = ''.join(w[0] for w in (name.split()[0],name.split()[-1]))
        photo = p['portrait']
        credit = ''
        if photo and (pack/photo['assetFile']).is_file():
            asset(pack/photo['assetFile'],photo['path'][1:])
            avatar += f'<img loading="lazy" alt="" src="{photo["path"]}">'
            credit = '<small class="photo-credit">Ảnh: '+link(photo['sourceUrl'],photo['credit'])+' · '+link(photo['licenseUrl'],photo['license'])+' · '+escape(photo['changes'])+'</small>'
        elif pid in press_photos:
            source_photo = press_photos[pid]
            dest = f'images/authors/{pid}.webp'
            asset(ROOT/'portraits'/f'{pid}.webp', dest)
            avatar += f'<img loading="lazy" alt="" width="200" height="200" src="/{dest}">'
            label = escape(source_photo['label']) if not source_photo['source'] or source_photo['source'].startswith('#') else link(source_photo['source'],source_photo['label'])
            credit = '<small class="photo-credit">Ảnh: '+label+'</small>'
        avatar = '<span aria-hidden="true" class="avatar">'+avatar+'</span>'
        if 'minh họa' in (p.get('extraCredit') or {}).get('label', '').lower():
            roles[pid].add('illustrator')
        if (p.get('extraCredit') or {}).get('label') == 'Thư pháp':
            roles[pid].add('calligrapher')
        role_list = ' '.join(sorted(roles[pid]))
        grid.append(f'<button class="person" data-roles="{role_list}" data-alias="{escape(ALIASES.get(pid, EMPTY))}" data-person="{pid}">{avatar}<span>{name}</span></button>')
        bio = p['bio'] if p.get('bioSourceUrl') and p['bio'] else p['bookIntro']
        note = PROFILE_NOTES.get(pid, '')
        if pid == 'nhuoc-lac':
            bio, note = note, ''
        extra = (p.get('extraCredit') or {}).get('label','')
        profiles.append(f'<template id="p-{pid}">{avatar}<h2 id="dialog-title">{name}</h2>'+para(bio)+(para(note) if note else '')+credit+'<h3>Trong Sách chơi xuân</h3>'+escape(extra)+''.join('<div class="work">'+w+'</div>' for w in works[pid])+(para('Có tên trong danh sách người góp mặt trên bìa Nhã Tập I.') if not works[pid] and not extra and 'trên bìa' not in bio else '')+'</template>')
    meta = [s.split(' · ',1)[1].strip() for s in blocks('Metadata')[0].splitlines()]
    canonical = cfg.get('canonicalUrl') or ''
    absolute_image = canonical.rstrip('/') + og_image if canonical else og_image
    social = '<meta property="og:image" content="'+escape(absolute_image,quote=True)+'"><meta property="og:image:width" content="'+str(og_width)+'"><meta property="og:image:height" content="'+str(og_height)+'"><meta property="og:image:type" content="'+escape(og_type,quote=True)+'"><meta property="og:image:alt" content="'+escape(og_alt,quote=True)+'"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="'+escape(absolute_image,quote=True)+'"><meta name="twitter:image:alt" content="'+escape(og_alt,quote=True)+'"><meta name="twitter:title" content="'+escape(meta[0],quote=True)+'"><meta name="twitter:description" content="'+escape(meta[1],quote=True)+'">'
    if canonical:
        social += '<meta property="og:url" content="'+escape(canonical,quote=True)+'"><link rel="canonical" href="'+escape(canonical,quote=True)+'">'
    sample = pdf_link('Mở PDF đọc thử') if pdf else ('Bản đọc thử sẽ được bổ sung tại đây.' if preview['state']=='pending' else 'Tạm thời chưa mở được bản đọc thử. Vui lòng thử lại sau.')
    if reader_pages:
        first = reader_pages[0]
        chapter_list = [(1,'Lời ngỏ'),(3,'Một bà hai ông'),(5,'Thủy triều xuân'),(7,'Một ngày ở Cẩm Phả'),(9,'Mục lục')]
        jumps = ''.join(pdf_link(label, page) for page,label in chapter_list)
        options = ''.join(f'<option value="{i}" data-src="{escape(page["image"],quote=True)}" data-label="{escape(page["label"],quote=True)}">{i} / {len(reader_pages)}</option>' for i,page in enumerate(reader_pages,1))
        reader_image = f'<img id="reader-image" src="{escape(first["image"])}" width="{first["width"]}" height="{first["height"]}" alt="Trang 1 của bản đọc thử: {escape(first["label"])}" loading="lazy" decoding="async">'
        original = link(pdf,'Mở PDF gốc','class="reader-original" target="_blank" rel="noopener"')
        sample_section = f'<section id="doc-thu" class="reading-section" tabindex="-1"><div class="reading-intro"><h2>Đọc thử</h2><nav class="reader-chapters" aria-label="Bài có trong PDF đọc thử">{jumps}</nav><p>{original}</p></div><div class="reader" aria-label="Trình đọc PDF" tabindex="0"><div class="reader-toolbar"><div class="reader-nav"><button type="button" data-reader-prev disabled>Trang trước</button><select id="reader-select" aria-label="Chọn trang đọc thử">{options}</select><button type="button" data-reader-next>Trang sau</button></div><div class="reader-tools"><span id="reader-status">{escape(first["label"])}</span><span class="reader-sr" id="reader-announcement" aria-live="polite">Trang 1 / {len(reader_pages)} · {escape(first["label"])}</span><button type="button" data-reader-zoom aria-pressed="false">Phóng to</button></div></div><div class="reader-stage">{reader_image}</div><noscript><p>Để chuyển trang, <a href="{escape(pdf)}">mở PDF gốc</a>.</p></noscript></div></section>'
    else:
        sample_section = f'<section id="doc-thu" class="intro"><h2>Đọc thử</h2><div><p>{sample}</p></div></section>'
    specs = cfg['bookSpecs']
    fmt = lambda v: str(v).replace('.', ',')
    fields = [
        ('Tên sách', f"{cfg['title']} {cfg['subtitle']} (Nhã Tập I)"),
        ('Kích thước', f"{fmt(specs['widthCm'])} × {fmt(specs['heightCm'])} cm"),
        ('Số trang', str(specs['pageCountPublic']) if specs['pageCountPublic'] else 'Đang cập nhật'),
        ('Hình thức', specs['binding'] + ', in màu toàn bộ.'),
        ('Mã ISBN', specs['isbn']),
    ]
    book_info = '<div class="book-info"><h3>Thông tin ấn phẩm</h3><dl>' + ''.join('<div><dt>'+escape(k)+':</dt><dd>'+escape(v)+'</dd></div>' for k,v in fields) + '</dl><p>Sách do '+escape(cfg['brand'])+' và '+escape(cfg['publisher'])+' liên kết ấn hành.</p></div>'
    html = f'''<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{meta[0]}</title><meta name="description" content="{meta[1]}"><meta property="og:title" content="{meta[0]}"><meta property="og:description" content="{meta[1]}"><meta property="og:type" content="website">{social}<link rel="icon" href="/brand/favicon.ico" sizes="any"><link rel="preload" href="/fonts/gelasio-regular.ttf" as="font" type="font/ttf" crossorigin><link rel="stylesheet" href="/style.css"><script defer src="/main.js"></script><script defer src="/visits.js"></script></head><body>
<a class="skip" href="#main">Đến nội dung chính</a><header><a class="brand-link" href="#main"><img class="brand-logo" src="/brand/nha-nam.png" width="216" height="209" alt="Nhã Nam"></a><nav>{nav}{purchase}</nav></header><main id="main">
<section class="hero"><div><div class="series"><span lang="zh">雅集</span> NHÃ TẬP I</div><h1>Sách chơi <span>xuân</span></h1><div class="year">Đinh Mùi 2027</div><h2>{hero[1].strip('*')}</h2>{para(hero[2])}{hero_actions}</div><figure><img src="{cover_path}" width="{cover_width}" height="{cover_height}" srcset="{', '.join(cover_variants)}" sizes="(max-width:640px) 280px, (max-width:780px) 36vw, min(35vw, 442px)" fetchpriority="high" alt="{hero[-1].split(' · ')[1]}"></figure></section>
<section id="mo-sach" class="intro"><div class="opening-title"><h2>Mở sách đầu năm</h2><img class="sprig" loading="lazy" src="/art/flower.webp" width="345" height="366" alt=""></div><div>{''.join(map(para,blocks('Mở sách đầu năm')))}</div>{mockup_html}</section>
<section class="rare"><h2>Những nội dung đặc biệt nhất trong tập sách này:</h2><div class="features">{features}</div></section>
<section id="muc-luc"><h2>Mục lục</h2><div class="contents"><nav aria-label="Chuyên mục">{''.join(link('#g-'+g['id'],g['title']) for g in toc)}</nav><div>{''.join(groups)}</div></div></section>
<section id="nguoi"><div class="directory-tools"><div><h2>Người góp mặt</h2>{para(blocks('Người góp mặt')[1])}</div><div class="directory-fields"><input type="search" aria-label="Tìm theo tên" placeholder="Tìm theo tên"><select aria-label="Lọc người góp mặt theo vai trò"><option value="">Mọi vai trò</option><option value="author">Tác giả</option><option value="translator">Dịch giả</option><option value="interviewer">Người thực hiện</option><option value="interviewee">Nhân vật được phỏng vấn</option><option value="illustrator">Họa sĩ minh họa</option><option value="calligrapher">Thư pháp</option></select></div></div><p role="status"></p><div class="grid">{''.join(grid)}</div></section>
{sample_section}
<section id="an-ban"><div class="edition-title"><h2>Các ấn bản</h2><img loading="lazy" src="/art/goat.webp" width="330" height="343" alt=""></div>{book_info}<div class="editions">{''.join(editions)}</div>{dealers_html}{para('Thông tin đặt sách sẽ được cập nhật tại đây.') if pending and not has_retailers else ''}</section></main>
<footer><div class="publisher"><img class="brand-logo" src="/brand/nha-nam.png" width="216" height="209" alt="Nhã Nam"><img class="publisher-logo" src="/brand/nxb-ha-noi.png" width="512" height="512" alt="Nhà xuất bản Hà Nội"><div class="publisher-meta"><span>Nhã Nam * Nhà xuất bản Hà Nội</span><small class="visit-counter" id="visit-counter" hidden title="Ghi nhận từ khi bật bộ đếm, một lần mỗi phiên tab trong 24 giờ."></small></div></div>{purchase}</footer><dialog aria-labelledby="dialog-title"><button class="close" autofocus>Đóng</button><div class="profile"></div></dialog>{''.join(profiles)}</body></html>'''
    (out/'index.html').write_text(normalize('NFC', html), encoding='utf-8')
    for name in ['brand/nha-nam.png', 'brand/nxb-ha-noi.png', 'brand/favicon.ico', 'art/flower.webp', 'art/goat.webp', 'vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'motion.js', 'style.css', 'main.js', 'visits.js', 'fonts/gelasio-regular.ttf', 'fonts/gelasio-italic.ttf', 'fonts/arimo-regular.ttf', 'fonts/noto-serif-sc-title.woff2', 'fonts/gelasio-OFL.txt', 'fonts/arimo-OFL.txt', 'fonts/noto-serif-sc-OFL.txt']:
        asset(ROOT/name,name)


if __name__ == '__main__':
    with TemporaryDirectory(dir=ROOT) as tmp:
        build(PACK, Path(tmp))
        public = ROOT/'public'
        if public.exists():
            shutil.rmtree(public)
        shutil.copytree(tmp, public)
