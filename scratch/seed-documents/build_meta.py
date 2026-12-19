import json, os, re, sys

RAW = '/home/hoangtv/Project/forestry-law-webapp/ai-engine/data/raw_crawled'
idx = json.load(open(os.path.join(RAW, 'documents_index.json'), encoding='utf-8'))

TYPE_LABEL = {'luat': 'Luật', 'nghi_dinh': 'Nghị định', 'thong_tu': 'Thông tư'}
DATE_RE = re.compile(r'ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})', re.IGNORECASE)
FM_DATE = re.compile(r'^issued_date:\s*"?(\d{4}-\d{2}-\d{2})"?', re.MULTILINE)


def resolve_date(entry):
    """index issued_date -> md front-matter -> 'Hà Nội, ngày..' in body. Returns (iso|None, source)."""
    raw = (entry.get('issued_date') or '').strip()
    if re.fullmatch(r'\d{4}-\d{2}-\d{2}', raw):
        return raw, 'index'
    md = os.path.join('/home/hoangtv/Project/forestry-law-webapp/ai-engine', entry['md_path'].replace('data/', 'data/', 1)) \
        if entry.get('md_path') else None
    md = os.path.join('/home/hoangtv/Project/forestry-law-webapp/ai-engine', entry['md_path'])
    if md and os.path.exists(md):
        head = open(md, encoding='utf-8', errors='replace').read(400000)
        m = FM_DATE.search(head[:3000])
        if m:
            return m.group(1), 'md-frontmatter'
        m = DATE_RE.search(head[:40000])
        if m:
            d, mo, y = (int(g) for g in m.groups())
            if 1 <= d <= 31 and 1 <= mo <= 12:
                return f'{y:04d}-{mo:02d}-{d:02d}', 'md-body'
    return None, 'year-only:' + raw


def fmt(datestr):
    if re.fullmatch(r'\d{4}-\d{2}-\d{2}', datestr or ''):
        y, m, d = datestr.split('-')
        return f'{d}/{m}/{y}'
    return f'năm {datestr}' if datestr else 'chưa xác định'


EXTRA = {
    'id': 'luat_16_2017_qh14',
    'doc_file': '16_2017_QH14_m_367277.doc',
    'type': 'luat',
    'category': 'Luật nền của lĩnh vực lâm nghiệp',
    'number': '16/2017/QH14',
    'title': 'Luật Lâm nghiệp 2017',
    'issued_date': '2017-11-15',
    'effective_date': '2019-01-01',
    'issuing_authority': 'Quốc hội',
    'forestry_focus': 'Toàn văn Luật Lâm nghiệp — văn bản gốc của lĩnh vực, đã được sửa đổi, bổ sung bởi Luật 146/2025/QH15, Luật Đất đai 31/2024/QH15 và Luật Giá 16/2023/QH15.',
    'md_path': 'data/raw_crawled/luat/luat_16_2017_qh14_clean.txt',
}

docs = [EXTRA] + idx['documents']
rows = []
for e in docs:
    iso, src = resolve_date(e)
    parts = [e['category'].rstrip('.')]
    parts.append(f"Cơ quan ban hành: {e['issuing_authority']}")
    if iso is None:
        parts.append(f"Ban hành {fmt(e.get('issued_date'))}")
    parts.append(f"Hiệu lực từ {fmt(e.get('effective_date'))}")
    desc = '. '.join(parts) + '. ' + (e.get('forestry_focus') or '').strip()
    rows.append({
        'slug': e['id'],
        'doc_file': e['doc_file'],
        'pdf': e['id'] + '.pdf',
        'title': f"{TYPE_LABEL[e['type']]} số {e['number']} — {e['title']}",
        'documentNumber': e['number'],
        'issueDate': iso,
        'dateSource': src,
        'fileType': TYPE_LABEL[e['type']],
        'fileUrl': '/api/uploads/documents/' + e['id'] + '.pdf',
        'description': desc.strip(),
    })

json.dump(rows, open('/tmp/claude-1000/s/120936929644/scratchpad/meta.json', 'w', encoding='utf-8'),
          ensure_ascii=False, indent=2)
for r in rows:
    print(f"{r['issueDate'] or 'NULL':<12} {r['dateSource']:<16} {r['documentNumber']:<22} {r['pdf']}")
print('total', len(rows))
