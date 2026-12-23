#!/usr/bin/env python3
"""
build_evnews.py — EV-NEWS 데이터 수집기 (TEI_DailyReport)
  인도네시아 현지 언론의 EV 뉴스(전기오토바이·전기스쿠터·지원금·정부정책·충전/배터리)를
  서버 쪽에서 수집하고 제목을 한국어로 번역해 data/evnews.json 으로 저장합니다.

  - 브라우저에서 직접 가져올 때 생기는 CORS/프록시 차단 문제를 없애기 위한 파일입니다.
  - GitHub Actions(.github/workflows/evnews.yml)가 30분마다 실행하거나, PC에서 직접 실행:
        python scripts/build_evnews.py
  - 표준 라이브러리만 사용 (pip 설치 불필요), Python 3.8+
"""
import json, os, re, sys, time, hashlib, urllib.parse, urllib.request
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'evnews.json')
MAX_ITEMS = 20
TOP_ITEMS = 10
# 플립 배너 우선순위: E-스쿠터 > 전기오토바이 보조금 > 보조금 > 정책 > 전기오토바이 > 기타 > 충전
PRIO = {'scoot': 100, 'subs_moto': 90, 'subs': 70, 'gov': 60, 'moto': 40, 'ev': 20, 'chg': 10}
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36'

GN_QUERIES = [
    '"motor listrik" OR "sepeda motor listrik" OR "skuter listrik" OR "sepeda listrik"',
    '"subsidi motor listrik" OR "insentif kendaraan listrik" OR "subsidi kendaraan listrik" OR '
    '"kebijakan kendaraan listrik" OR "konversi motor listrik" OR "SPKLU" OR "SPBKLU"',
    # 플립 배너 우선순위용: E-스쿠터 / 전기오토바이 보조금·정책
    '"skuter listrik" OR "sepeda listrik" OR "bantuan motor listrik" OR "insentif motor listrik" OR '
    '"subsidi sepeda motor listrik" OR "kebijakan motor listrik"',
]
GDELT_Q = ('("motor listrik" OR "skuter listrik" OR "sepeda listrik" OR "kendaraan listrik" OR '
           '"subsidi motor listrik" OR "insentif kendaraan listrik") sourcecountry:ID sourcelang:indonesian')

EV_RE = re.compile(r'listrik|\bev\b|elektrik|electric|baterai|spklu|spbklu|skuter|kendaraan bermotor listrik', re.I)
CATS = [
    ('moto', re.compile(r'motor listrik|sepeda motor listrik|roda dua listrik|motor konversi|konversi motor|motor (?:ev|elektrik)|e-?motor', re.I)),
    ('scoot', re.compile(r'skuter|scooter|sepeda listrik|otopet', re.I)),
    ('subs', re.compile(r'subsidi|insentif|bantuan|potongan harga|diskon|ppn ?dtp|ppnbm|keringanan|bebas pajak', re.I)),
    ('gov', re.compile(r'kebijakan|regulasi|peraturan|perpres|permen|pemerintah|kementerian|menteri|presiden|prabowo|dpr|pajak|tkdn|pemprov|pemda|esdm|kemenperin|airlangga|bahlil|roadmap|target', re.I)),
    ('chg', re.compile(r'spklu|spbklu|baterai|battery|charging|pengisian daya|tukar baterai|swap|nikel|stasiun', re.I)),
]


def get(url, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'id-ID,id;q=0.9'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')


def domain_of(u):
    try:
        return urllib.parse.urlparse(u).hostname.replace('www.', '', 1) or ''
    except Exception:
        return ''


def fetch_google_news():
    out = []
    for q in GN_QUERIES:
        url = ('https://news.google.com/rss/search?q=' + urllib.parse.quote(q + ' when:30d')
               + '&hl=id&gl=ID&ceid=ID:id')
        try:
            root = ET.fromstring(get(url))
        except Exception as e:
            print('  ! Google News 실패:', e, file=sys.stderr)
            continue
        for it in root.iter('item'):
            title = (it.findtext('title') or '').strip()
            src = it.find('source')
            outlet = (src.text or '').strip() if src is not None else ''
            src_url = src.get('url', '') if src is not None else ''
            if outlet and title.endswith(' - ' + outlet):
                title = title[: -(len(outlet) + 3)]
            try:
                pub = int(parsedate_to_datetime(it.findtext('pubDate')).timestamp() * 1000)
            except Exception:
                pub = 0
            link = (it.findtext('link') or '').strip()
            out.append(dict(title=title, url=link, outlet=outlet, domain=domain_of(src_url) or domain_of(link), pub=pub, via='GN'))
    return out


def fetch_gdelt():
    url = ('https://api.gdeltproject.org/api/v2/doc/doc?query=' + urllib.parse.quote(GDELT_Q)
           + '&mode=artlist&format=json&maxrecords=75&sort=datedesc&timespan=30d')
    try:
        j = json.loads(get(url, 30))
    except Exception as e:
        print('  ! GDELT 실패:', e, file=sys.stderr)
        return []
    out = []
    for a in j.get('articles', []):
        m = re.match(r'^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$', a.get('seendate', ''))
        pub = 0
        if m:
            import calendar
            pub = calendar.timegm(tuple(int(x) for x in m.groups()) + (0, 0, 0)) * 1000
        out.append(dict(title=(a.get('title') or '').strip(), url=a.get('url'), outlet=a.get('domain'), domain=a.get('domain'), pub=pub, via='GDELT'))
    return out


def clean_title(t):
    return re.sub(r'\s+Halaman\s+\d+\s*$', '', (t or '').strip(), flags=re.I)


def prio(it):
    tg = set(it['tags'])
    if 'scoot' in tg: base = PRIO['scoot']
    elif 'subs' in tg and 'moto' in tg: base = PRIO['subs_moto']
    elif 'subs' in tg: base = PRIO['subs']
    elif 'gov' in tg: base = PRIO['gov']
    elif 'moto' in tg: base = PRIO['moto']
    elif 'chg' in tg: base = PRIO['chg']
    else: base = PRIO['ev']
    age = (time.time() * 1000 - (it['pub'] or 0)) / 86400000
    return base + (15 if age < 3 else 8 if age < 7 else 0)


def norm(t):
    return re.sub(r'[^a-z0-9]+', ' ', (t or '').lower()).strip()[:70]


def tags_of(t):
    tags = [cid for cid, rx in CATS if rx.search(t)]
    return tags or ['ev']


def tid(t):
    return hashlib.md5(t.encode('utf-8')).hexdigest()[:10]


def translate(text):
    url = ('https://translate.googleapis.com/translate_a/single?client=gtx&sl=id&tl=ko&dt=t&q='
           + urllib.parse.quote(text))
    j = json.loads(get(url, 15))
    return ''.join(seg[0] for seg in (j[0] or []) if seg and seg[0])


def main():
    prev = {}
    if os.path.exists(OUT):
        try:
            _old = json.load(open(OUT, encoding='utf-8'))
            for it in _old.get('items', []) + _old.get('top', []):
                if it.get('ko'):
                    prev[it['id']] = it['ko']
        except Exception:
            pass

    print('[1/3] 뉴스 수집…')
    gn, gd = fetch_google_news(), fetch_gdelt()
    print('      Google News %d건, GDELT %d건' % (len(gn), len(gd)))

    seen, items = set(), []
    for it in gn + gd:
        it['title'] = clean_title(it['title'])
        if not it['title'] or not it['url'] or not EV_RE.search(it['title']):
            continue
        k = norm(it['title'])
        if not k or k in seen:
            continue
        seen.add(k)
        it['id'] = tid(it['title'])
        it['tags'] = tags_of(it['title'])
        items.append(it)
    items.sort(key=lambda x: x['pub'] or 0, reverse=True)
    pool = [x for x in items if (time.time() * 1000 - (x['pub'] or 0)) < 30 * 86400000]
    top = sorted(pool, key=lambda x: (prio(x), x['pub'] or 0), reverse=True)[:TOP_ITEMS]
    items = items[:MAX_ITEMS]

    if not items:
        print('  ! 수집된 기사가 없어 기존 파일을 유지합니다.', file=sys.stderr)
        return 1

    print('[2/3] 한국어 번역…')
    todo = items + [t for t in top if t not in items]
    for it in todo:
        if it.get('ko'):
            continue
        if it['id'] in prev:
            it['ko'], it['engine'] = prev[it['id']], 'Google 번역'
            continue
        try:
            it['ko'], it['engine'] = translate(it['title']), 'Google 번역'
        except Exception as e:
            print('  ! 번역 실패:', it['title'][:40], e, file=sys.stderr)
        time.sleep(0.4)

    print('[3/3] 저장:', OUT)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    data = {
        'generated': int(time.time() * 1000),
        'sources': [s for s, n in (('Google News ID', len(gn)), ('GDELT', len(gd))) if n],
        'items': items,
        'top': top,
    }
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print('완료: %d건 (번역 %d건), 주요 뉴스 %d건' % (len(items), sum(1 for x in items if x.get('ko')), len(top)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
