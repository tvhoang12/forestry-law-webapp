#!/usr/bin/env python3
"""Chuyen hinh PlantUML sang draw.io, giu nguyen bo cuc cua PlantUML.

Dau vao la SVG do PlantUML dung (PlantUML >= 1.2024 ghi chu ngu nghia trong SVG: g.entity, g.cluster,
g.link, g.participant-head, g.message ...) va file .puml nguon (de biet loai doi tuong va dau mui ten).
Dau ra la file .drawio khong nen: lop, bang, ca su dung, tac nhan, lifeline la shape draw.io that;
mui ten cua hinh lop, ERD, ca su dung, kien truc gan vao shape; hinh hoat dong chuyen tung phan tu,
mui ten gan vao shape khi dau mut nam tren bien shape.

Cach dung:
  python -I puml2drawio.py <hinh.svg> <hinh.puml> <hinh.drawio>
  python -I puml2drawio.py --all <thu_muc_svg> <thu_muc_puml> <thu_muc_drawio>
  python -I puml2drawio.py --mono <thu_muc_drawio>     # doi mau hinh da co: nen trang, vien den
"""
import base64
import math
import os
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
import zlib
from collections import Counter

SVG = '{http://www.w3.org/2000/svg}'
ASC = 0.93   # khoang tu dinh dong chu toi duong chan chu, tinh theo co chu
LH = 1.2     # chieu cao dong chu cua draw.io, tinh theo co chu
DY = 4.5     # draw.io ve chu khong HTML thap hon dinh nhan chung nay (do tren SVG draw.io xuat ra)
FONT = 'Arial'

# ---------------------------------------------------------------- doc SVG


def num(v, d=0.0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return d


def color(c):
    if c is None:
        return None
    c = c.strip()
    if c in ('none', 'transparent', ''):
        return 'none'
    if re.fullmatch(r'#[0-9a-fA-F]{3}', c):
        c = '#' + ''.join(ch * 2 for ch in c[1:])
    return c.upper()


def parse_style(e):
    st = {}
    for part in (e.get('style') or '').split(';'):
        if ':' in part:
            k, v = part.split(':', 1)
            st[k.strip()] = v.strip()
    return st


def paint(e):
    st = parse_style(e)
    fill = color(e.get('fill'))
    if fill is None:
        fill = '#000000'
    if e.get('fill-opacity') in ('0', '0.0'):
        fill = 'none'
    stroke = color(st.get('stroke') or e.get('stroke')) or 'none'
    sw = num(st.get('stroke-width') or e.get('stroke-width'), 1.0)
    dash = st.get('stroke-dasharray') or e.get('stroke-dasharray')
    pat = ''
    if dash and dash != 'none':  # draw.io tinh dashPattern theo be day net
        vals = [float(v) for v in re.findall(r'\d*\.?\d+', dash)]
        pat = ' '.join(r2(v / (sw or 1)) for v in vals) or '3 3'
    return {'fill': fill, 'stroke': stroke, 'sw': sw, 'dash': pat}


PATH_TOK = re.compile(r'[MLCQZHVAmlcqzhva]|-?\d*\.?\d+(?:e-?\d+)?')


def parse_path(d):
    """Tra ve danh sach duong con: {'start': (x, y), 'segs': [('L', p) | ('C', c1, c2, p)], 'closed': bool}."""
    toks = PATH_TOK.findall(d or '')
    subs, cur, cmd, i, pos = [], None, None, 0, (0.0, 0.0)

    def nums(n):
        nonlocal i
        vals = [float(toks[i + k]) for k in range(n)]
        i += n
        return vals

    while i < len(toks):
        t = toks[i]
        if re.fullmatch(r'[A-Za-z]', t):
            cmd = t
            i += 1
            if cmd in 'Zz':
                if cur:
                    cur['closed'] = True
                    pos = cur['start']
                continue
        if cmd is None:
            i += 1
            continue
        rel = cmd.islower()
        c = cmd.upper()
        ox, oy = pos if rel else (0.0, 0.0)
        if c == 'M':
            x, y = nums(2)
            pos = (ox + x, oy + y)
            cur = {'start': pos, 'segs': [], 'closed': False}
            subs.append(cur)
            cmd = 'l' if rel else 'L'
        elif c == 'L':
            x, y = nums(2)
            pos = (ox + x, oy + y)
            cur['segs'].append(('L', pos))
        elif c == 'H':
            (x,) = nums(1)
            pos = (ox + x if rel else x, pos[1])
            cur['segs'].append(('L', pos))
        elif c == 'V':
            (y,) = nums(1)
            pos = (pos[0], oy + y if rel else y)
            cur['segs'].append(('L', pos))
        elif c == 'C':
            a = nums(6)
            c1, c2, p = (ox + a[0], oy + a[1]), (ox + a[2], oy + a[3]), (ox + a[4], oy + a[5])
            cur['segs'].append(('C', c1, c2, p))
            pos = p
        elif c == 'Q':
            a = nums(4)
            q, p = (ox + a[0], oy + a[1]), (ox + a[2], oy + a[3])
            cur['segs'].append(('C', q, q, p))
            pos = p
        elif c == 'A':  # PlantUML chi dung cung ban kinh 0 (goc nhon): coi nhu doan thang
            a = nums(7)
            pos = (ox + a[5], oy + a[6])
            cur['segs'].append(('L', pos))
        else:
            i += 1
    for s in subs:
        if s['segs'] and dist(s['segs'][-1][-1], s['start']) < 0.01:
            s['closed'] = True
    return subs


def prim(e):
    tag = e.tag.replace(SVG, '')
    if tag == 'rect':
        p = {'k': 'rect', 'x': num(e.get('x')), 'y': num(e.get('y')), 'w': num(e.get('width')),
             'h': num(e.get('height')), 'rx': num(e.get('rx'))}
    elif tag in ('ellipse', 'circle'):
        r = num(e.get('r'))
        p = {'k': 'ellipse', 'cx': num(e.get('cx')), 'cy': num(e.get('cy')),
             'rx': num(e.get('rx'), r), 'ry': num(e.get('ry'), r)}
        p.update(x=p['cx'] - p['rx'], y=p['cy'] - p['ry'], w=2 * p['rx'], h=2 * p['ry'])
    elif tag in ('polygon', 'polyline'):
        v = [float(t) for t in re.findall(r'-?\d*\.?\d+(?:e-?\d+)?', e.get('points', ''))]
        pts = list(zip(v[0::2], v[1::2]))
        if len(pts) > 2 and dist(pts[0], pts[-1]) < 0.01:
            pts = pts[:-1]
        p = {'k': 'polygon' if tag == 'polygon' else 'polyline', 'pts': pts}
    elif tag == 'path':
        p = {'k': 'path', 'subs': parse_path(e.get('d'))}
        if not p['subs']:
            return None
    elif tag == 'line':
        p = {'k': 'line', 'pts': [(num(e.get('x1')), num(e.get('y1'))), (num(e.get('x2')), num(e.get('y2')))]}
    elif tag == 'text':
        s = ''.join(e.itertext())
        if not s.strip():
            return None
        fs = num(e.get('font-size'), 12)
        p = {'k': 'text', 's': s, 'x': num(e.get('x')), 'y': num(e.get('y')), 'fs': fs,
             'tl': num(e.get('textLength'), len(s) * fs * 0.55),
             'bold': e.get('font-weight') in ('700', 'bold'), 'italic': e.get('font-style') == 'italic',
             'color': color(e.get('fill')) or '#000000', 'anchor': e.get('text-anchor')}
        if p['anchor'] == 'middle':
            p['x'] -= p['tl'] / 2
        elif p['anchor'] == 'end':
            p['x'] -= p['tl']
        p.update(top=p['y'] - fs * ASC, w=p['tl'], h=fs * LH)
        return p
    else:
        return None
    p.update(paint(e))
    if 'x' not in p:
        pts = all_points(p)
        if not pts:
            return None
        xs, ys = [q[0] for q in pts], [q[1] for q in pts]
        p.update(x=min(xs), y=min(ys), w=max(xs) - min(xs), h=max(ys) - min(ys))
    return p


def all_points(p):
    if p['k'] in ('polygon', 'polyline', 'line'):
        return list(p['pts'])
    if p['k'] == 'path':
        out = []
        for s in p['subs']:
            out.append(s['start'])
            for seg in s['segs']:
                out.extend(seg[1:])
        return out
    return [(p['x'], p['y']), (p['x'] + p['w'], p['y'] + p['h'])]


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def box(p):
    return (p['x'], p['y'], p['w'], p['h'])


def inside(inner, outer, tol=2.0):
    ix, iy, iw, ih = inner
    ox, oy, ow, oh = outer
    return ix >= ox - tol and iy >= oy - tol and ix + iw <= ox + ow + tol and iy + ih <= oy + oh + tol


def union(boxes):
    x0 = min(b[0] for b in boxes)
    y0 = min(b[1] for b in boxes)
    x1 = max(b[0] + b[2] for b in boxes)
    y1 = max(b[1] + b[3] for b in boxes)
    return (x0, y0, x1 - x0, y1 - y0)


def area(b):
    return b[2] * b[3]


def bez(p0, c1, c2, p1, t):
    u = 1 - t
    return (u ** 3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p1[0],
            u ** 3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p1[1])


def seg_dist(p, a, b):
    """Khoang cach tu diem p toi doan thang ab."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    if L2 == 0:
        return dist(p, a)
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
    return dist(p, (a[0] + t * dx, a[1] + t * dy))


def path_polyline(sub):
    """Diem cua duong con; curved = co doan cong that su. Doan cong lay diem giua lam diem gay."""
    pts, curved, prev = [sub['start']], False, sub['start']
    for seg in sub['segs']:
        if seg[0] == 'C':
            c1, c2, p = seg[1], seg[2], seg[3]
            if seg_dist(c1, prev, p) > 1.0 or seg_dist(c2, prev, p) > 1.0:
                curved = True
                pts.append(bez(prev, c1, c2, p, 0.5))
            pts.append(p)
            prev = p
        else:
            pts.append(seg[1])
            prev = seg[1]
    return simplify(pts), curved


def simplify(pts):
    out = []
    for p in pts:
        if out and dist(out[-1], p) < 0.3:
            continue
        out.append(p)
    i = 1
    while i < len(out) - 1:
        if seg_dist(out[i], out[i - 1], out[i + 1]) < 0.3:
            out.pop(i)
        else:
            i += 1
    return out


def read_svg(path):
    root = ET.parse(path).getroot()
    groups, free, n = [], [], [0]

    def walk(e, grp):
        tag = e.tag.replace(SVG, '')
        if tag == 'g':
            cls = e.get('class')
            if cls:
                grp = {'cls': cls, 'a': dict(e.attrib), 'prims': [], 'ord': n[0]}
                groups.append(grp)
            for ch in e:
                walk(ch, grp)
            return
        if tag in ('title', 'defs', 'desc', 'style'):
            return
        if tag == 'svg' or tag == 'a':
            for ch in e:
                walk(ch, grp)
            return
        p = prim(e)
        if p is None:
            return
        n[0] += 1
        p['ord'] = n[0]
        (grp['prims'] if grp else free).append(p)

    for ch in root:
        walk(ch, None)
    return root.get('data-diagram-type', ''), groups, free

# ---------------------------------------------------------------- doc .puml

KINDS = ('actor|usecase|component|database|node|cloud|rectangle|package|frame|folder|boundary|control|'
         'entity|participant|collections|queue|storage|artifact|card|agent|file|class|interface|abstract|'
         'enum|object|person')
DECL = re.compile(r'^(' + KINDS + r')\s+("[^"]*"|[^\s{<"]+)(?:\s+as\s+("[^"]*"|[\w.]+))?', re.I)
DECL_AS = re.compile(r'^(' + KINDS + r')\s+([\w.]+)\s+as\s+"([^"]*)"', re.I)
LINK = re.compile(r'^("[^"]+"|[\w.]+)\s*(?:"[^"]*"\s*)?([^\s"]*[-.=][^\s"]*)\s*(?:"[^"]*"\s*)?("[^"]+"|[\w.]+)\s*(?::\s*(.*))?$')
HEAD = '<>|o*{}#+x^'


def read_puml(path):
    kinds, links = {}, []
    try:
        lines = open(path, encoding='utf-8').read().splitlines()
    except OSError:
        return kinds, links
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("'") or line.startswith('!') or line.startswith('@'):
            continue
        m = DECL_AS.match(line)
        if m:
            kinds[m.group(2)] = m.group(1).lower()
            continue
        m = DECL.match(line)
        if m:
            name = m.group(2).strip('"')
            alias = (m.group(3) or '').strip('"') or name
            kinds[alias] = m.group(1).lower()
            continue
        m = LINK.match(line)
        if not m:
            continue
        arrow = m.group(2)
        if 'hidden' in arrow:
            continue
        core = re.sub(r'\[[^\]]*\]', '', arrow)
        core = re.sub(r'(?<=[-.=])(left|right|up|down|le|ri|do|l|r|u|d)(?=[-.=])', '', core)
        a = re.fullmatch(r'([' + re.escape(HEAD) + r']*)([-.=]+)([' + re.escape(HEAD) + r']*)', core)
        if not a:
            continue
        links.append({'l': m.group(1).strip('"'), 'r': m.group(3).strip('"'), 'lh': a.group(1),
                      'body': a.group(2), 'rh': a.group(3), 'label': (m.group(4) or '').strip()})
    return kinds, links


MIRROR = str.maketrans('<>{}', '><}{')
MARKERS = {
    '': ('none', 0), '>': ('classic', 1), '>>': ('open', 0), '|>': ('block', 0), '^': ('block', 0),
    '*': ('diamondThin', 1), 'o': ('diamondThin', 0), '#': ('box', 0), 'x': ('cross', 0), '+': ('circlePlus', 0),
    '||': ('ERmandOne', 0), 'o|': ('ERzeroToOne', 0), 'o{': ('ERzeroToMany', 0), '|{': ('ERoneToMany', 0),
    '|': ('ERone', 0), '{': ('ERmany', 0),
}


def marker(tok, side):
    if side == 'l':
        tok = tok[::-1].translate(MIRROR)
    return MARKERS.get(tok, ('classic', 1) if tok else ('none', 0))

# ---------------------------------------------------------------- ghi draw.io


def style(*parts, **kv):
    out = [p for p in parts if p]
    for k, v in kv.items():
        if v is None:
            continue
        if isinstance(v, float):
            v = round(v, 2)
            if v == int(v):
                v = int(v)
        out.append(f'{k}={v}')
    return ';'.join(out) + ';'


def r2(v):
    v = round(v, 2)
    return str(int(v)) if v == int(v) else str(v)


class Doc:
    def __init__(self):
        self.cells = []
        self.n = 1
        self.abs = {'1': (0.0, 0.0)}
        self.boxes = {}
        self.stats = Counter()

    def nid(self):
        self.n += 1
        return f'c{self.n}'

    def vertex(self, b, st, value='', parent='1'):
        cid = self.nid()
        px, py = self.abs.get(parent, (0.0, 0.0))
        self.abs[cid] = (b[0], b[1])
        self.boxes[cid] = b
        self.cells.append({'id': cid, 'vertex': '1', 'parent': parent, 'style': st, 'value': value,
                           'geo': {'x': b[0] - px, 'y': b[1] - py, 'width': b[2], 'height': b[3]}})
        return cid

    def edge(self, st, pts, source=None, target=None, value='', parent='1'):
        cid = self.nid()
        self.cells.append({'id': cid, 'edge': '1', 'parent': parent, 'style': st, 'value': value,
                           'source': source, 'target': target, 'pts': pts})
        return cid

    def edge_label(self, edge_id, pts, t, st_extra=''):
        """Nhan cua canh: vertex con cua canh, toa do tuong doi tinh tu diem dau cua canh."""
        cid = self.nid()
        b = (t[0], t[1], t[2], t[3])
        st = t[5]
        self.cells.append({'id': cid, 'vertex': '1', 'connectable': '0', 'parent': edge_id, 'style': st + st_extra,
                           'value': t[4], 'rel': True,
                           'geo': {'x': -1, 'y': 0, 'width': b[2], 'height': b[3]},
                           'offset': (b[0] - pts[0][0], b[1] - pts[0][1])})
        return cid

    def write(self, path, name):
        mxfile = ET.Element('mxfile', host='puml2drawio', type='device')
        diagram = ET.SubElement(mxfile, 'diagram', id=name, name=name)
        model = ET.SubElement(diagram, 'mxGraphModel', dx='0', dy='0', grid='0', gridSize='10', guides='1',
                              tooltips='1', connect='1', arrows='1', fold='1', page='0', pageScale='1',
                              pageWidth='827', pageHeight='1169', background='#FFFFFF', math='0', shadow='0')
        root = ET.SubElement(model, 'root')
        ET.SubElement(root, 'mxCell', id='0')
        ET.SubElement(root, 'mxCell', id='1', parent='0')
        for c in self.cells:
            a = {'id': c['id'], 'value': c['value'], 'style': c['style'], 'parent': c['parent']}
            if c.get('vertex'):
                a['vertex'] = '1'
                if c.get('connectable'):
                    a['connectable'] = c['connectable']
            else:
                a['edge'] = '1'
                if c.get('source'):
                    a['source'] = c['source']
                if c.get('target'):
                    a['target'] = c['target']
            cell = ET.SubElement(root, 'mxCell', a)
            if c.get('vertex'):
                g = c['geo']
                ga = {k: r2(v) for k, v in g.items()}
                if c.get('rel'):
                    ga['relative'] = '1'
                ga['as'] = 'geometry'
                geo = ET.SubElement(cell, 'mxGeometry', ga)
                if c.get('offset'):
                    ox, oy = c['offset']
                    ET.SubElement(geo, 'mxPoint', x=r2(ox), y=r2(oy), **{'as': 'offset'})
            else:
                pts = c['pts']
                geo = ET.SubElement(cell, 'mxGeometry', relative='1', **{'as': 'geometry'})
                ET.SubElement(geo, 'mxPoint', x=r2(pts[0][0]), y=r2(pts[0][1]), **{'as': 'sourcePoint'})
                ET.SubElement(geo, 'mxPoint', x=r2(pts[-1][0]), y=r2(pts[-1][1]), **{'as': 'targetPoint'})
                if len(pts) > 2:
                    arr = ET.SubElement(geo, 'Array', **{'as': 'points'})
                    for p in pts[1:-1]:
                        ET.SubElement(arr, 'mxPoint', x=r2(p[0]), y=r2(p[1]))
        ET.indent(mxfile, '  ')
        ET.ElementTree(mxfile).write(path, encoding='utf-8', xml_declaration=False)

# ---------------------------------------------------------------- chu


def blocks_of(texts):
    """Gom cac dong chu lien nhau (cach nhau <= 1.6 co chu, cung canh trai hoac cung tam) thanh khoi."""
    ts = sorted(texts, key=lambda t: (t['y'], t['x']))
    out = []
    for t in ts:
        for b in out:
            last = b[-1]
            same_line = abs(last['y'] - t['y']) < 0.5
            if same_line:
                continue
            gap = t['y'] - last['y']
            cl, ct = last['x'] + last['tl'] / 2, t['x'] + t['tl'] / 2
            if 0 < gap <= max(last['fs'], t['fs']) * 1.6 and (abs(last['x'] - t['x']) < 1.5 or abs(cl - ct) < 2.5):
                b.append(t)
                break
        else:
            out.append([t])
    return out


def esc_html(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def label(texts, b):
    """Nhan cua shape co hop b tu cac dong chu: (gia tri, phan style). Vi tri dat bang verticalAlign=top va spacing."""
    lines = sorted(texts, key=lambda t: (t['y'], t['x']))
    # dong cung duong chan chu (vd. ten va kieu du lieu) noi bang dau cach
    merged = []
    for t in lines:
        if merged and abs(merged[-1]['y'] - t['y']) < 0.5:
            m = merged[-1]
            m['s'] = m['s'] + ' ' + t['s']
            m['tl'] = t['x'] + t['tl'] - m['x']
        else:
            merged.append(dict(t))
    lines = merged
    fmt = Counter((t['fs'], t['bold'], t['italic']) for t in lines)
    fs, bold, italic = fmt.most_common(1)[0][0]
    top = min(t['top'] for t in lines)
    bx, by, bw, bh = b
    cx = bx + bw / 2
    centers = [t['x'] + t['tl'] / 2 for t in lines]
    lefts = [t['x'] for t in lines]
    st = {'fontSize': fs, 'fontColor': lines[0]['color'], 'fontFamily': FONT, 'verticalAlign': 'top',
          'spacing': 0, 'spacingTop': top - by}
    if len(lines) == 1 or max(centers) - min(centers) < 2.5:
        st['align'] = 'center'
        d = sum(centers) / len(centers) - cx
        if abs(d) >= 0.5:
            if d > 0:
                st['spacingLeft'] = 2 * d
            else:
                st['spacingRight'] = -2 * d
        if len(lines) == 1 and max(lefts) - min(lefts) < 1.5 and lefts[0] - bx < 20 and abs(d) > 3:
            st = dict(st, align='left', spacingLeft=lefts[0] - bx)
            st.pop('spacingRight', None)
    else:
        st['align'] = 'left'
        st['spacingLeft'] = min(lefts) - bx
    fs_style = (1 if bold else 0) | (2 if italic else 0)
    if fs_style:
        st['fontStyle'] = fs_style
    if len(fmt) > 1:
        parts = []
        for t in lines:
            s = esc_html(t['s'])
            if t['bold']:
                s = f'<b>{s}</b>'
            if t['italic']:
                s = f'<i>{s}</i>'
            if t['fs'] != fs:
                s = f'<font style="font-size:{r2(t["fs"])}px">{s}</font>'
            parts.append(s)
        st['html'] = 1
        st.pop('fontStyle', None)
        return '<br>'.join(parts), st
    st['html'] = 0
    st['spacingTop'] -= DY
    return '\n'.join(t['s'] for t in lines), st


def text_box(block):
    xs = [t['x'] for t in block]
    x1 = max(t['x'] + t['tl'] for t in block)
    top = min(t['top'] for t in block)
    bottom = max(t['top'] for t in block) + block[-1]['fs'] * LH
    return (min(xs), top, x1 - min(xs), bottom - top)


def text_vertex(doc, block, parent='1'):
    b = text_box(block)
    value, st = label(block, b)
    st.update(whiteSpace='nowrap', strokeColor='none', fillColor='none', resizable=0)
    return doc.vertex(b, style('text', **st), value, parent)


def text_style(block):
    """Kieu cho nhan canh (vertex con cua canh)."""
    b = text_box(block)
    value, st = label(block, b)
    st.update(whiteSpace='nowrap', strokeColor='none', fillColor='none', resizable=0,
              labelBackgroundColor='none')
    return (b[0], b[1], b[2], b[3], value, style('text', **st))

# ---------------------------------------------------------------- shape co ban


def paint_style(p):
    return {'fillColor': p['fill'], 'strokeColor': p['stroke'], 'strokeWidth': p['sw'],
            'dashed': 1 if p['dash'] else None, 'dashPattern': p['dash'] or None}


def deflate_raw(data):
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return c.compress(data) + c.flush()


def mono_color(key, value):
    """Nen trang, vien den: nen toi (nut dac) thanh den, moi nen khac thanh trang, moi net thanh den."""
    if value.lower() == 'none':
        return value
    if key.lower() == 'strokecolor':
        return '#000000'
    r, g, b = (int(value[i:i + 2], 16) for i in (1, 3, 5))
    return '#000000' if r + g + b < 192 else '#FFFFFF'


def to_mono(text):
    """Doi mau trong mot file .drawio, ca trong cac stencil da nen."""
    def in_stencil(m):
        xml = urllib.parse.unquote(zlib.decompress(base64.b64decode(m.group(1)), -15).decode('ascii'))
        xml = re.sub(r'<(fillcolor|strokecolor) color="(#[0-9A-Fa-f]{6})"/>',
                     lambda c: f'<{c.group(1)} color="{mono_color("strokeColor" if c.group(1) == "strokecolor" else "fillColor", c.group(2))}"/>', xml)
        enc = base64.b64encode(deflate_raw(urllib.parse.quote(xml, safe="-_.!~*'()").encode('ascii'))).decode('ascii')
        return f'stencil({enc})'

    text = re.sub(r'stencil\(([A-Za-z0-9+/=]+)\)', in_stencil, text)
    return re.sub(r'\b(fillColor|strokeColor|swimlaneFillColor|gradientColor)=(#[0-9A-Fa-f]{6})',
                  lambda m: f'{m.group(1)}={mono_color(m.group(1), m.group(2))}', text)


def mono_file(path):
    with open(path, encoding='utf-8', newline='') as f:
        text = f.read()
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(to_mono(text))


def stencil(prims, b):
    """Shape tu ve (stencil draw.io) cho polygon/path bat ky, toa do tuong doi trong hop b."""
    bx, by, bw, bh = b
    bw, bh = max(bw, 0.01), max(bh, 0.01)

    def P(p):
        return f'x="{r2(p[0] - bx)}" y="{r2(p[1] - by)}"'

    body = []
    for p in prims:
        if p['k'] in ('polygon', 'polyline', 'line'):
            pts = p['pts']
            d = [f'<move {P(pts[0])}/>'] + [f'<line {P(q)}/>' for q in pts[1:]]
            closed = p['k'] == 'polygon'
            if closed:
                d.append('<close/>')
            subs = [(d, closed)]
        elif p['k'] == 'path':
            subs = []
            for s in p['subs']:
                d = [f'<move {P(s["start"])}/>']
                for seg in s['segs']:
                    if seg[0] == 'C':
                        c1, c2, q = seg[1], seg[2], seg[3]
                        d.append(f'<curve x1="{r2(c1[0] - bx)}" y1="{r2(c1[1] - by)}" x2="{r2(c2[0] - bx)}" '
                                 f'y2="{r2(c2[1] - by)}" x3="{r2(q[0] - bx)}" y3="{r2(q[1] - by)}"/>')
                    else:
                        d.append(f'<line {P(seg[1])}/>')
                if s['closed']:
                    d.append('<close/>')
                subs.append((d, s['closed']))
        else:
            continue
        filled = p['k'] in ('polygon', 'path') and p['fill'] != 'none'
        fillc = f'<fillcolor color="{p["fill"]}"/>' if filled else ''
        strk = f'<strokecolor color="{p["stroke"]}"/>' if p['stroke'] != 'none' else ''
        sw = f'<strokewidth width="{r2(p["sw"])}"/>'
        dash = '<dashed dashed="1"/>' if p['dash'] else '<dashed dashed="0"/>'
        op = 'fillstroke' if filled and p['stroke'] != 'none' else ('fill' if filled else 'stroke')
        for d, _ in subs:
            body.append(f'{fillc}{strk}{sw}{dash}<path>{"".join(d)}</path><{op}/>')
    xml = (f'<shape w="{r2(bw)}" h="{r2(bh)}" aspect="variable" strokewidth="inherit">'
           f'<foreground>{"".join(body)}</foreground></shape>')
    enc = base64.b64encode(deflate_raw(urllib.parse.quote(xml, safe="-_.!~*'()").encode('ascii'))).decode('ascii')
    return f'shape=stencil({enc})'


def is_arrowhead(p):
    return (p['k'] == 'polygon' and len(p['pts']) <= 5 and max(p['w'], p['h']) <= 14
            and p['fill'] not in ('none', '#FFFFFF'))


def is_hexagon(p):
    pts = p['pts']
    if len(pts) != 6:
        return False
    ys = sorted(set(round(q[1], 1) for q in pts))
    return len(ys) == 3


def is_rhombus(p):
    pts = p['pts']
    if len(pts) != 4:
        return False
    cx, cy = p['x'] + p['w'] / 2, p['y'] + p['h'] / 2
    return all(abs(q[0] - cx) < 1 or abs(q[1] - cy) < 1 for q in pts)


def is_cylinder(p):
    if p['k'] != 'path' or p['fill'] == 'none' or len(p['subs']) != 1:
        return False
    s = p['subs'][0]
    kinds = [seg[0] for seg in s['segs']]
    return kinds.count('C') == 4 and kinds.count('L') == 2


def shape_vertex(doc, p, parent='1', extra=None):
    """Mot primitive thanh mot vertex draw.io."""
    b = box(p)
    ps = paint_style(p)
    if p['k'] == 'rect':
        st = style('html=0', rounded=1 if p['rx'] > 0 else 0, absoluteArcSize=1 if p['rx'] > 0 else None,
                   arcSize=2 * p['rx'] if p['rx'] > 0 else None, whiteSpace='nowrap', **ps)
    elif p['k'] == 'ellipse':
        st = style('ellipse', 'html=0', whiteSpace='nowrap', **ps)
    elif p['k'] == 'polygon' and is_rhombus(p):
        st = style('rhombus', 'html=0', whiteSpace='nowrap', **ps)
    elif p['k'] == 'polygon' and is_hexagon(p):
        xs = sorted(q[0] for q in p['pts'])
        size = xs[1] - xs[0]
        st = style('shape=hexagon', 'perimeter=hexagonPerimeter2', 'html=0', fixedSize=1, size=size,
                   whiteSpace='nowrap', **ps)
    elif is_cylinder(p):
        s = p['subs'][0]
        cap = abs(s['segs'][0][-1][1] - s['start'][1]) if s['segs'] else 10
        st = style('shape=cylinder3', 'html=0', backgroundOutline=1, size=max(cap, 1),
                   whiteSpace='nowrap', **ps)
    else:
        doc.stats['stencil'] += 1
        st = style(stencil([p], b), 'html=0', whiteSpace='nowrap', fillColor=p['fill'],
                   strokeColor=p['stroke'], strokeWidth=p['sw'])
    if extra:
        st += extra
    return doc.vertex(b, st, '', parent)


def edge_style(stroke, sw, dash, start=('none', 0), end=('none', 0), curved=False, fs=None):
    big = {'ERmandOne', 'ERzeroToOne', 'ERzeroToMany', 'ERoneToMany', 'ERone', 'ERmany'}
    return style('html=0', edgeStyle='none', rounded=0, curved=1 if curved else None,
                 strokeColor=stroke, strokeWidth=sw, dashed=1 if dash else None, dashPattern=dash or None,
                 startArrow=start[0], startFill=start[1], startSize=10 if start[0] in big else 8,
                 endArrow=end[0], endFill=end[1], endSize=10 if end[0] in big else 8,
                 fontFamily=FONT, fontSize=fs)


def anchor(doc, cid, p, perimeter):
    """exitX/exitY (hoac entry) cho diem p tren shape cid."""
    bx, by, bw, bh = doc.boxes[cid]
    rx = min(1.0, max(0.0, (p[0] - bx) / bw if bw else 0.5))
    ry = min(1.0, max(0.0, (p[1] - by) / bh if bh else 0.5))
    return round(rx, 4), round(ry, 4), perimeter


def on_border(b, p, tol=1.6):
    x, y, w, h = b
    if not (x - tol <= p[0] <= x + w + tol and y - tol <= p[1] <= y + h + tol):
        return False
    return (min(abs(p[0] - x), abs(p[0] - x - w)) <= tol or min(abs(p[1] - y), abs(p[1] - y - h)) <= tol)

# ---------------------------------------------------------------- phan tu tu do (hinh hoat dong, phan con lai)


def chain(segs):
    """Noi cac doan thang/duong gap khuc lien nhau thanh duong gap khuc dai nhat co the."""
    segs = [dict(s) for s in segs]

    def key(p):
        return (round(p[0], 1), round(p[1], 1))

    changed = True
    while changed:
        changed = False
        deg = Counter()
        for s in segs:
            deg[key(s['pts'][0])] += 1
            deg[key(s['pts'][-1])] += 1
        for a in segs:
            for b in segs:
                if a is b or a['dash'] != b['dash'] or a['stroke'] != b['stroke']:
                    continue
                bp = None
                if dist(a['pts'][-1], b['pts'][0]) < 0.6 and deg[key(b['pts'][0])] == 2:
                    bp = b['pts']
                elif dist(a['pts'][-1], b['pts'][-1]) < 0.6 and deg[key(b['pts'][-1])] == 2:
                    bp = b['pts'][::-1]
                if bp is not None:
                    a['pts'] = a['pts'] + bp[1:]
                    a['curved'] = a.get('curved') or b.get('curved')
                    segs.remove(b)
                    changed = True
                    break
            if changed:
                break
    return segs


def convert_free(doc, prims, parent='1', attach_to=None):
    """Chuyen tung primitive. attach_to: cac vertex khac (id) co the gan mui ten vao."""
    first = len(doc.cells)
    zord = {}  # id cell -> thu tu ve trong SVG cua PlantUML (de giu lop tren/duoi)
    texts = [p for p in prims if p['k'] == 'text']
    arrows = [p for p in prims if is_arrowhead(p)]
    lines, shapes = [], []
    for p in prims:
        if p['k'] == 'text' or p in arrows:
            continue
        if p['k'] == 'line':
            lines.append({'pts': p['pts'], 'dash': p['dash'], 'stroke': p['stroke'], 'sw': p['sw'], 'ord': p['ord']})
        elif p['k'] == 'polyline':
            lines.append({'pts': p['pts'], 'dash': p['dash'], 'stroke': p['stroke'], 'sw': p['sw'], 'ord': p['ord']})
        elif p['k'] == 'path' and p['fill'] == 'none' and not any(s['closed'] for s in p['subs']):
            for s in p['subs']:
                pts, curved = path_polyline(s)
                lines.append({'pts': pts, 'dash': p['dash'], 'stroke': p['stroke'], 'sw': p['sw'],
                              'curved': curved, 'ord': p['ord']})
        elif p['k'] == 'rect' and p['fill'] == 'none' and p['stroke'] == 'none':
            continue
        else:
            shapes.append(p)

    # trang thai ket thuc: hai ellipse dong tam
    used, vids = set(), []
    for p in shapes:
        if id(p) in used:
            continue
        if p['k'] == 'ellipse':
            inner = [q for q in shapes if q is not p and q['k'] == 'ellipse' and id(q) not in used
                     and dist((q['cx'], q['cy']), (p['cx'], p['cy'])) < 0.5 and q['rx'] < p['rx']]
            if inner:
                used.add(id(inner[0]))
                st = style('ellipse', 'shape=endState', 'html=0', fillColor=inner[0]['fill'],
                           strokeColor=p['stroke'], strokeWidth=p['sw'])
                vids.append((p, doc.vertex(box(p), st, '', parent)))
                continue
        vids.append((p, shape_vertex(doc, p, parent)))

    # chu: gan vao shape nho nhat chua no
    by_v = {}
    loose = []
    for t in texts:
        tb = (t['x'], t['top'], t['tl'], t['h'])
        best = None
        for p, vid in vids:
            if p['w'] > 0 and p['h'] > 0 and inside(tb, box(p), 1.5) and p['fill'] != 'none' or (
                    p['k'] == 'rect' and inside(tb, box(p), 1.5)):
                if best is None or area(box(p)) < area(box(best[0])):
                    best = (p, vid)
        if best:
            by_v.setdefault(best[1], (best[0], []))[1].append(t)
        else:
            loose.append(t)
    for vid, (p, ts) in by_v.items():
        bl = blocks_of(ts)
        if len(bl) == 1:
            value, st = label(ts, box(p))
            cell = next(c for c in doc.cells if c['id'] == vid)
            cell['value'] = value
            cell['style'] += style(**st)
        else:
            for blk in bl:
                text_vertex(doc, blk, vid)
    for blk in blocks_of(loose):
        doc.stats['text'] += 1
        zord[text_vertex(doc, blk, parent)] = min(t['ord'] for t in blk)

    # duong: noi, gan dau mui ten, gan vao shape
    targets = [(vid, box(p)) for p, vid in vids] + list(attach_to or [])
    for ln in chain(lines):
        pts = list(ln['pts'])
        start, end = ('none', 0), ('none', 0)
        for a in list(arrows):
            ab = (a['x'] - 1.5, a['y'] - 1.5, a['w'] + 3, a['h'] + 3)
            for side in (-1, 0):
                q = pts[side]
                if ab[0] <= q[0] <= ab[0] + ab[2] and ab[1] <= q[1] <= ab[1] + ab[3]:
                    ref = pts[-2] if side == -1 else pts[1]
                    tip = max(a['pts'], key=lambda v: dist(v, ref))
                    pts[side] = tip
                    filled = a['fill'] not in ('none', '#FFFFFF')
                    m = ('block', 0) if not filled else ('classic', 1) if len(a['pts']) == 4 else ('block', 1)
                    if side == -1:
                        end = m
                    else:
                        start = m
                    arrows.remove(a)
                    break
            else:
                continue
        src = tgt = None
        st = edge_style(ln['stroke'], ln['sw'], ln['dash'], start, end, ln.get('curved'))
        for vid, b in targets:
            if src is None and on_border(b, pts[0]):
                src = vid
                x, y, _ = anchor(doc, vid, pts[0], 0)
                st += style(exitX=x, exitY=y, exitPerimeter=0)
            if tgt is None and on_border(b, pts[-1]) and vid != src:
                tgt = vid
                x, y, _ = anchor(doc, vid, pts[-1], 0)
                st += style(entryX=x, entryY=y, entryPerimeter=0)
        zord[doc.edge(st, pts, src, tgt, parent=parent)] = ln['ord']
    for a in arrows:
        zord[shape_vertex(doc, a, parent)] = a['ord']
    for p, vid in vids:
        zord[vid] = p['ord']
    restack(doc, first, parent, zord)
    return vids


def restack(doc, start, parent, zord):
    """Xep lai cac cell moi tao (tu vi tri start) theo thu tu ve cua SVG goc: vd duong ke chia doan (==)
    phai nam duoi o tieu de. Cell con luon di ngay sau cell cha cua no."""
    new = doc.cells[start:]
    ids = {c['id'] for c in new}
    kids = {}
    tops = []
    for c in new:
        if c['parent'] == parent or c['parent'] not in ids:
            tops.append(c)
        else:
            kids.setdefault(c['parent'], []).append(c)

    def emit(c, out):
        out.append(c)
        for k in kids.get(c['id'], []):
            emit(k, out)
    out = []
    big = float('inf')
    for c in sorted(tops, key=lambda c: zord.get(c['id'], big)):
        emit(c, out)
    doc.cells[start:] = out

# ---------------------------------------------------------------- hinh lop, ERD, ca su dung, kien truc


def alias_of(g):
    qn = g['a'].get('data-qualified-name', '')
    return qn, qn.rsplit('.', 1)[-1]


def class_entity(doc, g, rect, parent):
    """Lop hoac bang: swimlane, moi thanh phan mot dong con, duong ke ngang thanh line."""
    prims = g['prims']
    x, y, w, h = box(rect)
    texts = [p for p in prims if p['k'] == 'text']
    seps = sorted(p['pts'][0][1] for p in prims if p['k'] == 'line'
                  and abs(p['pts'][0][1] - p['pts'][1][1]) < 0.1 and abs(p['pts'][0][0] - p['pts'][1][0]) > w * 0.5)
    first = seps[0] if seps else y + h
    head = [t for t in texts if t['y'] < first]
    ps = paint_style(rect)
    st = {'fontFamily': FONT, 'fontSize': 14, 'spacing': 0}
    value = ''
    if head:
        value, st = label(head, (x, y, w, first - y))
    sw = style('swimlane', fontStyle=0, childLayout='stackLayout', horizontal=1, startSize=first - y,
               horizontalStack=0, resizeParent=1, resizeParentMax=0, resizeLast=0, collapsible=0, marginBottom=0,
               whiteSpace='nowrap', rounded=1 if rect['rx'] > 0 else 0, absoluteArcSize=1 if rect['rx'] > 0 else None,
               arcSize=2 * rect['rx'] if rect['rx'] > 0 else None, swimlaneFillColor=rect['fill'], **ps)
    sw += style(**st)
    cid = doc.vertex((x, y, w, h), sw, value, parent)
    bounds = seps + [y + h]
    for i in range(len(bounds) - 1):
        a, b = bounds[i], bounds[i + 1]
        if i > 0:
            a += 4
        if i + 1 < len(bounds) - 1:
            b -= 4
        rows = [t for t in texts if a - 2 < t['y'] - t['fs'] * 0.4 < b + 2 and t not in head]
        rows.sort(key=lambda t: t['y'])
        lines_ = []
        for t in rows:
            if lines_ and abs(lines_[-1][-1]['y'] - t['y']) < 0.5:
                lines_[-1].append(t)
            else:
                lines_.append([t])
        if i > 0:
            doc.vertex((x, a - 8, w, 8), style('line', 'html=0', strokeWidth=rect['sw'], strokeColor=rect['stroke'],
                                                fillColor='none', align='left', verticalAlign='middle',
                                                spacingTop=-1, spacingLeft=3, spacingRight=3, rotatable=0,
                                                labelPosition='right', points='[]', portConstraint='eastwest'),
                       '', cid)
        if not lines_:
            if b - a > 0.5:
                doc.vertex((x, a, w, b - a), style('text', 'html=0', strokeColor='none', fillColor='none'), '', cid)
            continue
        rh = (b - a) / len(lines_)
        for k, ln in enumerate(lines_):
            rb = (x, a + k * rh, w, rh)
            value, rst = label(ln, rb)
            doc.vertex(rb, style('text', strokeColor='none', fillColor='none', overflow='hidden', rotatable=0,
                                 points='[[0,0.5],[1,0.5]]', portConstraint='eastwest', whiteSpace='nowrap', **rst),
                       value, cid)
    return cid


def generic_entity(doc, g, parent, kinds):
    """Ca su dung, tac nhan, thanh phan, CSDL, hinh chu nhat ..."""
    prims = g['prims']
    texts = [p for p in prims if p['k'] == 'text']
    others = [p for p in prims if p['k'] != 'text' and not (p['fill'] == 'none' and p['stroke'] == 'none')]
    if not others:
        return text_vertex(doc, texts, parent) if texts else None
    _, alias = alias_of(g)
    kind = kinds.get(alias, '')
    stick = [p for p in others if p['k'] == 'path' and p['fill'] == 'none' and len(p['subs']) >= 3]
    small_heads = [p for p in others if p['k'] == 'ellipse' and p['rx'] <= 9]
    if stick and small_heads:  # tac nhan
        b = union([box(stick[0]), box(small_heads[0])])
        st = style('shape=umlActor', 'html=0', verticalLabelPosition='bottom', verticalAlign='top',
                   outlineConnect=0, **paint_style(small_heads[0]))
        cid = doc.vertex(b, st, '', parent)
        rest = [p for p in others if p is not stick[0] and p is not small_heads[0]]
        main_b = b
    else:
        main = max(others, key=lambda p: area(box(p)))
        cid = shape_vertex(doc, main, parent)
        main_b = box(main)
        rest = [p for p in others if p is not main]
        if is_cylinder(main):  # nap tren cua CSDL da co trong cylinder3
            rest = [p for p in rest if not (p['k'] == 'path' and p['fill'] == 'none')]
    for p in rest:  # bieu tuong nho (thanh phan) la con cua shape
        shape_vertex(doc, p, cid)
    blocks = blocks_of(texts)
    if blocks:
        inner = [bl for bl in blocks if inside(text_box(bl), main_b, 2)]
        if inner:
            chosen = max(inner, key=len)
        else:  # tac nhan: ten nam duoi hinh
            below = [bl for bl in blocks if text_box(bl)[1] >= main_b[1] + main_b[3] - 2]
            chosen = below[0] if below else blocks[-1]
        value, st = label(chosen, main_b)
        cell = next(c for c in doc.cells if c['id'] == cid)
        cell['value'] = value
        cell['style'] = re.sub(r'verticalLabelPosition=bottom;verticalAlign=top;', '', cell['style']) + style(**st)
        for bl in blocks:
            if bl is not chosen:
                text_vertex(doc, bl, cid)
    return cid


def cluster_vertex(doc, g, parent):
    prims = g['prims']
    texts = [p for p in prims if p['k'] == 'text']
    shapes = [p for p in prims if p['k'] != 'text']
    if not shapes:
        return None, None
    main = max(shapes, key=lambda p: area(box(p)))
    b = union([box(p) for p in shapes])
    ps = paint_style(main)
    if main['k'] == 'rect' and len(shapes) == 1:
        st = style('html=0', rounded=1 if main['rx'] > 0 else 0, absoluteArcSize=1 if main['rx'] > 0 else None,
                   arcSize=2 * main['rx'] if main['rx'] > 0 else None, container=1, collapsible=0,
                   whiteSpace='nowrap', **ps)
    else:
        st = style(stencil(shapes, b), 'html=0', container=1, collapsible=0, whiteSpace='nowrap', **ps)
    value = ''
    if texts:
        value, lst = label(texts, b)
        st += style(**lst)
    return doc.vertex(b, st, value, parent), b


def link_edge(doc, g, ents, links):
    a = g['a']
    e1, e2 = ents.get(a.get('data-entity-1')), ents.get(a.get('data-entity-2'))
    prims = g['prims']
    paths = [p for p in prims if p['k'] == 'path' and p['fill'] == 'none']
    if not paths:
        convert_free(doc, prims)
        doc.stats['link-free'] += 1
        return
    main = max(paths, key=lambda p: p['w'] + p['h'])
    pts, curved = path_polyline(main['subs'][0])
    src, tgt = e1, e2
    if src and tgt:
        sb, tb = doc.boxes[src[0]], doc.boxes[tgt[0]]

        def d(b, p):
            cx, cy = b[0] + b[2] / 2, b[1] + b[3] / 2
            return dist((cx, cy), p)

        if d(sb, pts[0]) + d(tb, pts[-1]) > d(sb, pts[-1]) + d(tb, pts[0]):
            pts = pts[::-1]
    # dau mui ten: theo cu phap trong .puml, neu khong tim thay thi theo hinh
    start, end = ('none', 0), ('none', 0)
    info = None
    if e1 and e2:
        for ln in links:
            if (ln['l'], ln['r']) == (e1[1], e2[1]):
                info, flip = ln, False
                break
            if (ln['l'], ln['r']) == (e2[1], e1[1]):
                info, flip = ln, True
                break
    if info:
        links.remove(info)
        start, end = marker(info['lh'], 'l'), marker(info['rh'], 'r')
        if flip:
            start, end = end, start
    else:
        heads = [p for p in prims if p['k'] == 'polygon']
        for hp in heads:
            c = (hp['x'] + hp['w'] / 2, hp['y'] + hp['h'] / 2)
            m = ('block', 0) if hp['fill'] in ('none', '#FFFFFF') else ('classic', 1)
            if dist(c, pts[-1]) < dist(c, pts[0]):
                end = m
            else:
                start = m
    # dau mut: dau polygon mui ten tro dung vao bien shape
    texts = [p for p in prims if p['k'] == 'text']
    st = edge_style(main['stroke'], main['sw'], main['dash'], start, end, curved,
                    texts[0]['fs'] if texts else None)
    if src:
        x, y, _ = anchor(doc, src[0], pts[0], 1)
        st += style(exitX=x, exitY=y, exitDx=0, exitDy=0)
    if tgt:
        x, y, _ = anchor(doc, tgt[0], pts[-1], 1)
        st += style(entryX=x, entryY=y, entryDx=0, entryDy=0)
    eid = doc.edge(st, pts, src[0] if src else None, tgt[0] if tgt else None)
    for bl in blocks_of(texts):
        doc.edge_label(eid, pts, text_style(bl))


def convert_graph(doc, dtype, groups, free, kinds, links):
    ents = {}
    clusters = [g for g in groups if g['cls'] == 'cluster']
    cboxes = []  # (id, box) da tao, cha truoc con

    def parent_for(b):
        best = None
        for cid, cb in cboxes:
            if inside(b, cb, 1) and (best is None or area(cb) < area(best[1])):
                best = (cid, cb)
        return best[0] if best else '1'

    for g in sorted(clusters, key=lambda g: -area(union([box(p) for p in g['prims']]) if g['prims'] else (0, 0, 0, 0))):
        if not g['prims']:
            continue
        b = union([box(p) for p in g['prims']])
        cid, cb = cluster_vertex(doc, g, parent_for(b))
        if cid:
            cboxes.append((cid, cb))
            ents[g['a'].get('id')] = (cid, alias_of(g)[1])
    for g in groups:
        if g['cls'] != 'entity' or not g['prims']:
            continue
        b = union([box(p) for p in g['prims']])
        parent = parent_for(b)
        rects = [p for p in g['prims'] if p['k'] == 'rect']
        main = max(rects, key=lambda p: area(box(p))) if rects else None
        has_sep = main is not None and any(
            p['k'] == 'line' and abs(p['pts'][0][1] - p['pts'][1][1]) < 0.1
            and abs(p['pts'][0][0] - p['pts'][1][0]) > main['w'] * 0.5 for p in g['prims'])
        _, alias = alias_of(g)
        if dtype == 'CLASS' and main is not None and (has_sep or kinds.get(alias) in ('class', 'entity', 'interface',
                                                                                         'abstract', 'enum')):
            cid = class_entity(doc, g, main, parent)
        else:
            cid = generic_entity(doc, g, parent, kinds)
        if cid:
            ents[g['a'].get('id')] = (cid, alias)
    for g in groups:
        if g['cls'] == 'link':
            link_edge(doc, g, ents, links)
    rest = [p for g in groups if g['cls'] not in ('cluster', 'entity', 'link') for p in g['prims']] + free
    if rest:
        convert_free(doc, rest, attach_to=[(cid, doc.boxes[cid]) for cid, _ in ents.values()])

# ---------------------------------------------------------------- hinh tuan tu


def convert_sequence(doc, groups, free, kinds):
    lifes, heads = {}, {}
    for g in groups:
        uid = g['a'].get('data-entity-uid')
        if g['cls'] == 'participant-lifeline':
            ln = [p for p in g['prims'] if p['k'] == 'line']
            if ln:
                lifes[uid] = (g, ln[0])
        elif 'participant-head' in g['cls']:
            heads[uid] = g
    life_cells = []  # (cell id, x cua duong doc)
    for uid, hg in heads.items():
        alias = hg['a'].get('data-qualified-name', '')
        kind = kinds.get(alias, 'participant')
        texts = [p for p in hg['prims'] if p['k'] == 'text']
        icons = [p for p in hg['prims'] if p['k'] != 'text']
        lg, line = lifes.get(uid, (None, None))
        lx = line['pts'][0][0] if line else None
        y2 = max(line['pts'][0][1], line['pts'][1][1]) if line else None
        if kind == 'control':
            icons_b = [p for p in icons if p['k'] == 'ellipse'] or icons
        else:
            icons_b = icons
        ib = union([box(p) for p in icons_b])
        if lx is None:
            lx = ib[0] + ib[2] / 2
            y2 = ib[1] + ib[3]
        half = max(lx - ib[0], ib[0] + ib[2] - lx)
        if kind == 'participant' or kind not in ('actor', 'boundary', 'control', 'entity', 'database', 'collections',
                                                   'queue'):
            half = ib[2] / 2
        b = (lx - half, ib[1], 2 * half, max(y2 - ib[1], ib[3]))
        fillp = next((p for p in icons if p['fill'] not in ('none',) and p['k'] != 'polygon'), icons[0])
        part = {'actor': 'umlActor', 'boundary': 'umlBoundary', 'control': 'umlControl', 'entity': 'umlEntity',
                'database': 'none', 'collections': None, 'queue': None}.get(kind)
        st = style('shape=umlLifeline', 'perimeter=lifelinePerimeter', 'html=0', participant=part,
                   container=1, collapsible=0, recursiveResize=0, outlineConnect=0, portConstraint='eastwest',
                   size=ib[3], whiteSpace='nowrap', labelBackgroundColor='#FFFFFF',
                   fillColor=fillp['fill'], strokeColor=fillp['stroke'], strokeWidth=fillp['sw'],
                   dashPattern=line['dash'] if line and line['dash'] else None)
        value = ''
        if texts:
            value, lst = label(texts, b)
            st += style(**lst)
        cid = doc.vertex(b, st, value)
        if kind == 'database':
            for p in icons:
                if is_cylinder(p):
                    shape_vertex(doc, p, cid)
        life_cells.append((cid, lx))
    # thanh kich hoat: hinh chu nhat rong 10 tren duong doc
    rest = []
    for p in free:
        if p['k'] == 'rect' and abs(p['w'] - 10) < 0.5 and p['fill'] != 'none':
            near = [(abs(p['x'] + 5 - lx), cid) for cid, lx in life_cells if abs(p['x'] + 5 - lx) <= 6]
            if near:
                cid = min(near)[1]
                doc.vertex(box(p), style('html=0', 'points=[]', perimeter='orthogonalPerimeter', outlineConnect=0,
                                         targetShapes='umlLifeline', portConstraint='eastwest',
                                         **paint_style(p)), '', cid)
                continue
        rest.append(p)
    # khung (alt, loop, ghi chu, phan doan ==) truoc thong diep
    convert_free(doc, rest)
    for g in groups:
        if g['cls'] != 'message':
            continue
        prims = g['prims']
        texts = [p for p in prims if p['k'] == 'text']
        lines = [p for p in prims if p['k'] == 'line']
        polys = [p for p in prims if p['k'] == 'polygon']
        if not lines:
            convert_free(doc, prims)
            continue
        segs = [{'pts': p['pts'], 'dash': p['dash'], 'stroke': p['stroke'], 'sw': p['sw']} for p in lines]
        # mui ten mo (->>) ve bang hai doan ngan
        long_ = [s for s in segs if dist(*s['pts']) > 12] or segs
        short = [s for s in segs if s not in long_]
        ch = max(chain(long_), key=lambda s: len(s['pts']))
        pts = list(ch['pts'])
        if len(pts) == 2 and polys:
            # huong: dau mui ten nam o cuoi
            a = polys[0]
            c = (a['x'] + a['w'] / 2, a['y'] + a['h'] / 2)
            if dist(c, pts[0]) < dist(c, pts[-1]):
                pts = pts[::-1]
        end = ('none', 0)
        if polys:
            a = polys[0]
            ref = pts[-2]
            tip = max(a['pts'], key=lambda v: dist(v, ref))
            pts[-1] = tip
            end = ('classic', 1) if len(a['pts']) == 4 else ('block', 1)
        elif short:
            sp = [q for s in short for q in s['pts']]
            tip = Counter((round(q[0], 1), round(q[1], 1)) for q in sp).most_common(1)[0][0]
            if dist(tip, pts[0]) < dist(tip, pts[-1]):
                pts = pts[::-1]
            pts[-1] = tip
            end = ('open', 0)
        st = edge_style(ch['stroke'], ch['sw'], ch['dash'], ('none', 0), end, False,
                        texts[0]['fs'] if texts else None)
        eid = doc.edge(st, pts)
        for bl in blocks_of(texts):
            doc.edge_label(eid, pts, text_style(bl))
    rest = [p for g in groups if g['cls'] not in ('message', 'participant-lifeline') and 'participant-head' not in g['cls']
            for p in g['prims']]
    if rest:
        convert_free(doc, rest)

# ---------------------------------------------------------------- chay


def convert(svg_path, puml_path, out_path):
    dtype, groups, free = read_svg(svg_path)
    kinds, links = read_puml(puml_path)
    doc = Doc()
    if dtype == 'SEQUENCE':
        convert_sequence(doc, groups, free, kinds)
    elif any(g['cls'] in ('entity', 'link', 'cluster') for g in groups):
        convert_graph(doc, dtype, groups, free, kinds, links)
    else:
        convert_free(doc, free + [p for g in groups for p in g['prims']])
    name = os.path.splitext(os.path.basename(out_path))[0]
    doc.write(out_path, name)
    mono_file(out_path)
    return dtype, doc.stats, links


def main(argv):
    if len(argv) == 2 and argv[0] == '--mono':
        for f in sorted(os.listdir(argv[1])):
            if f.endswith('.drawio'):
                mono_file(os.path.join(argv[1], f))
        return 0
    if len(argv) == 4 and argv[0] == '--all':
        svg_dir, src_dir, out_dir = argv[1:]
        os.makedirs(out_dir, exist_ok=True)
        bad = 0
        for f in sorted(os.listdir(src_dir)):
            if not f.endswith('.puml') or f == 'style.puml':
                continue
            name = f[:-5]
            svg = os.path.join(svg_dir, name + '.svg')
            if not os.path.exists(svg):
                print(f'{name}: khong co SVG')
                bad += 1
                continue
            dtype, stats, left = convert(svg, os.path.join(src_dir, f), os.path.join(out_dir, name + '.drawio'))
            note = ', '.join(f'{k}={v}' for k, v in sorted(stats.items()))
            if left and dtype != 'SEQUENCE':
                note += (', ' if note else '') + f'lien ket .puml khong khop={len(left)}'
            print(f'{name}: {dtype}' + (f' ({note})' if note else ''))
        return 1 if bad else 0
    if len(argv) == 3:
        dtype, stats, _ = convert(*argv)
        print(dtype, dict(stats))
        return 0
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
