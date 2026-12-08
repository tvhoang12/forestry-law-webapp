# Dựng biểu đồ lớp tổng quan thành draw.io: ba tầng Controller - Service - Entity, đường nối gấp khúc vuông góc.
# Tên lớp, hàm, thuộc tính và quan hệ lấy từ tao_bieu_do_lop.py (một nguồn duy nhất). Vị trí hộp khai báo ở COLS;
# đường nối do bộ tìm đường A* trên lưới tính, tránh đi xuyên hộp và tránh đè lên đường khác đích.
# Cách chạy (trong thư mục gốc kho mã):
#   python bao_cao/hinh/ve_lop_tong_quan.py
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1 -Only c3_lop_tong_quan
import contextlib, heapq, io, os, runpy, sys, tempfile
from xml.sax.saxutils import quoteattr

HERE = os.path.dirname(os.path.abspath(__file__))
with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
    argv, sys.argv = sys.argv, ["tao_bieu_do_lop.py", tmp]
    D = runpy.run_path(os.path.join(HERE, "tao_bieu_do_lop.py"))
    sys.argv = argv
CLS, CALL, USE, EXTENDS, SQL, REL = (D[k] for k in ("CLS", "CALL", "USE", "EXTENDS", "SQL", "REL"))

G = 6                      # bước lưới tìm đường
FS, LH = 12, 15            # cỡ chữ và chiều cao dòng
HEAD = 36                  # phần đầu hộp: khuôn mẫu và tên
GAPX, GAPY = 36, 24        # khe giữa hai cột, giữa hai hộp trong cột
TITLE = 30                 # chỗ ghi tên lớp (band)

# ---- Bố cục: mỗi cột là một nhóm chức năng; trong cột: (hàng Controller), Service, Entity ----
# Lớp Controller xếp thành hàng: hàng 1 là tệp API (hoặc lệnh chạy), hàng 2 là controller; hai cột cuối là lưới guard 3 x 2,
# lớp con (Chatbot...Guard) cùng hàng với lớp cha.
COLS = [
    ([["rag_pipeline.py"]], ["json_to_milvus.py", "corpus_to_neo4j.py", "hybrid_ranker.py"], ["luat_lam_nghiep_v3"]),
    ([[], ["api_v1.py"]], ["MultiAgentGraphService", "LLMService"], ["Dieu", "Chuong"]),
    ([["appApi.js"], ["AppController"]], ["RAGService", "EmbeddingService"], ["VanBan", "Khoan"]),
    ([["chatbotApi.js"], ["ChatbotController"]], ["ChatbotService", "AppService"], ["ChatMessages", "ChatSessions"]),
    ([[], ["SepayWebhookController"]], ["PaymentService", "RedisService"], ["TokenUsageLogs", "SubscriptionOrders"]),
    ([["subscriptionApi.js"], ["PaymentController", "SubscriptionController"]], ["SubscriptionService", "MailService"],
     ["UserSubscriptions", "SubscriptionPlans"]),
    ([["documentsApi.js"], ["DocumentsController"]], ["DocumentsService", "VerificationCodeStore"], ["LegalDocuments", "UserSavedDocuments"]),
    ([["userInfoApi.js"], ["UserInfoController"]], ["UserInfoService"], ["UserDocumentHistory", "UserNewsHistory"]),
    ([["newsApi.js"], ["NewsController"]], ["NewsService", "LoginRateLimiter"], ["News", "UserSavedNews"]),
    ([["userApi.js"], ["UserController"]], ["UserService"], ["Users"]),
    ([["authApi.js", "session.js"], ["AuthController"]], ["AuthService", "OAuthService"], ["RevokedSessions"]),
    ([["UserAuthGuard"], ["OptionalUserAuthGuard"], ["JwtAuthGuard"]], ["session-token.util", "session-revocation.util"], []),
    ([["ChatbotAuthGuard"], ["OptionalChatbotAuthGuard"], ["AdminAuthGuard"]], [], []),
]
placed = [n for c in COLS for r in c[0] for n in r] + [n for c in COLS for part in c[1:] for n in part]
assert sorted(placed) == sorted(CLS), (set(CLS) - set(placed), set(placed) - set(CLS))

def stereo(n):
    layer = CLS[n][1]
    if layer == "boundary": return "boundary"
    if layer == "entity": return "entity"
    if n.endswith("Guard"): return "guard"
    if n.endswith("Controller") or n == "api_v1.py": return "control"
    if n.endswith("Service"): return "service"
    return "util" if n not in ("json_to_milvus.py", "corpus_to_neo4j.py") else "script"

SERVICE_NAMES = {n for c in COLS for n in c[1]}
ENTITY_NAMES = {n for c in COLS for n in c[2]}

def members(n):
    if n in ENTITY_NAMES:
        return [m.replace("{PK}", "«PK»").replace("{FK}", "«FK»").replace("{UQ}", "«UQ»") for m in CLS[n][2]]
    return list(CLS[n][2]) if n in SERVICE_NAMES else []

# ---- Kích thước và toạ độ ----
try:
    from PIL import ImageFont
    _F = ImageFont.truetype("arial.ttf", FS * 10)
    textw = lambda s: _F.getlength(s) / 10
except Exception:
    textw = lambda s: len(s) * FS * 0.56

snap = lambda v: int(-(-v // (2 * G))) * 2 * G

TWO = {"UserSubscriptions", "SubscriptionPlans"}

def parts(n):
    ms = members(n)
    if n not in TWO: return [ms] if ms else []
    half = (len(ms) + 1) // 2
    return [ms[:half], ms[half:]]

def size(n):
    ps = parts(n)
    pw = max([textw(m) + 14 for p in ps for m in p] + [0])
    w = max(textw(n) * 1.06 + 18, pw * len(ps), 96)
    h = HEAD + (max(len(p) for p in ps) * LH + 8 if ps else 0)
    return snap(w), snap(h)

SIZE = {n: size(n) for n in CLS}
BW = 180                   # bề rộng chung của hộp đứng một mình trong lớp Controller
PAIR = 24                  # khe giữa hai hộp đứng cạnh nhau
def rowwidth(r):
    return 0 if not r else max(SIZE[n][0] for n in r) * len(r) + PAIR * (len(r) - 1)
colw = [snap(max([SIZE[n][0] for n in c[1] + c[2]] + [rowwidth(r) for r in c[0]])) for c in COLS]
colx, x = [], snap(36)
for w in colw:
    colx.append(x)
    x += w + GAPX
WIDTH = x + snap(12)

POS = {}                   # tên -> (x, y, w, h)
BANDS = []                 # (tiêu đề, y, h)
def put(n, ci, y):
    w, h = colw[ci], SIZE[n][1]
    POS[n] = (colx[ci], y, w, h)
    return y + h + GAPY

y0 = snap(12)
top = y0 + TITLE + GAPY
for ci, c in enumerate(COLS):
    for ri, r in enumerate(c[0]):
        if not r: continue
        w = max(SIZE[n][0] for n in r)
        if len(r) == 1: w = max(w, min(colw[ci], BW))
        left = colx[ci] + (colw[ci] - (w * len(r) + PAIR * (len(r) - 1))) // 2 // (2 * G) * (2 * G)
        for k, n in enumerate(r):
            POS[n] = (left + k * (w + PAIR), top + ri * (HEAD + GAPY), w, HEAD)
end1 = max(p[1] + p[3] for p in POS.values()) + GAPY
BANDS.append(("Tầng Controller: tệp API của giao diện, controller, guard", y0, end1 - y0))

y0 = end1 + 48
for ci, c in enumerate(COLS):
    y = y0 + TITLE + GAPY
    for n in c[1]: y = put(n, ci, y)
end2 = max(POS[n][1] + POS[n][3] for n in SERVICE_NAMES) + GAPY
BANDS.append(("Tầng Service: xử lý nghiệp vụ", y0, end2 - y0))

y0 = end2 + 96
for ci, c in enumerate(COLS):
    y = y0 + TITLE + GAPY
    for n in c[2]: y = put(n, ci, y)
end3 = max(POS[n][1] + POS[n][3] for n in ENTITY_NAMES) + GAPY + 12
BANDS.append(("Tầng Entity: bảng MySQL, collection Milvus, nhãn nút Neo4j", y0, end3 - y0))
HEIGHT = end3 + snap(12)

# ---- Danh sách đường nối: (nguồn, đích, loại) ----
EDGES = [(a, b, "http") for a, b in CALL]
EDGES += [(a, b, "http" if (a, b) == ("ChatbotService", "api_v1.py") else "use") for a, b in USE]
EDGES += [(a, b, "extends") for a, b in EXTENDS]
EDGES += [(a, b, "query") for a, b in SQL]
EDGES += [(a, b, "fk" if fk else "ref") for a, _, b, _, fk in REL]
DASHED = {"http", "query", "ref"}

def group(a, b, kind):
    # Đường cùng nhóm được phép chạy chồng lên nhau thành một thân chung.
    if kind in ("fk", "ref"): return ("rel", a, kind)
    return ("to", b, kind in DASHED, kind == "extends")

# ---- Tìm đường ----
NX, NY = WIDTH // G + 1, HEIGHT // G + 1
DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))
blocked = bytearray(NX * NY)
def block(x0, y0, x1, y1):
    for j in range(max(0, y0), min(NY, y1 + 1)):
        for i in range(max(0, x0), min(NX, x1 + 1)):
            blocked[j * NX + i] = 1
for x, y, w, h in POS.values():
    block(x // G - 1, y // G - 1, (x + w) // G + 1, (y + h) // G + 1)
for title, y, h in BANDS:                       # không đè lên tên lớp
    tw = snap(textw(title) * 1.7)
    block(2, y // G, (12 + tw) // G, (y + TITLE) // G)

def ports(n, sides):
    x, y, w, h = POS[n]
    out = []                                    # (ô bắt đầu, hướng ra, điểm trên cạnh, ô sát hộp, phạt lệch tâm)
    for s in sides:
        horiz = s in "tb"
        length = w if horiz else min(h, 16 * 2 * G)
        for off in range(2 * G, length - G, 2 * G):
            if s == "t": px, py, d = x + off, y, 3
            elif s == "b": px, py, d = x + off, y + h, 2
            elif s == "l": px, py, d = x, y + off, 1
            else: px, py, d = x + w, y + off, 0
            dx, dy = DIRS[d]
            near = (px // G + dx, py // G + dy)
            cell = (px // G + 2 * dx, py // G + 2 * dy)
            if not (0 < cell[0] < NX - 1 and 0 < cell[1] < NY - 1): continue
            pen = abs(off - w / 2) / 40 if horiz else abs(off - min(h, HEAD) / 2) / 40
            out.append((cell, d, (px, py), near, pen))
    return out

occ = {}                                        # (ô) -> {mã đường: (trục, nhóm, đổi hướng)}
def cells_of(path):
    res = {}
    for k, (i, j) in enumerate(path):
        axes = set()
        if k > 0: axes.add(0 if path[k - 1][1] == j else 1)
        if k + 1 < len(path): axes.add(0 if path[k + 1][1] == j else 1)
        res[(i, j)] = (tuple(sorted(axes)), len(axes) == 2)
    return res

def step_cost(cell, axis, turning, grp):
    cost, shared = 1.0, False
    for axes, g, _ in occ.get(cell, {}).values():
        if g == grp:
            if axis in axes: shared = True
            continue
        if axis in axes: cost += 90             # chạy đè lên đường khác nhóm
        else: cost += 4 if not turning else 40  # cắt nhau; rẽ ngay trên đường khác dễ đọc nhầm
    side = (0, 1) if axis == 0 else (1, 0)
    for s in (1, -1):
        for axes, g, _ in occ.get((cell[0] + s * side[0], cell[1] + s * side[1]), {}).values():
            if g != grp and axis in axes: cost += 2.5
    return cost - 0.55 if shared and cost <= 1.0 else cost

def route(a, b, kind):
    grp = group(a, b, kind)
    if kind == "http" and CLS[a][1] == "boundary": ss, ts = "blr", "tlr"
    elif kind == "query": ss, ts = "blr", "tlr"
    else: ss, ts = "tblr", "tblr"
    goals = {}
    for cell, d, pt, near, pen in ports(b, ts):
        goals[(cell, d ^ 1)] = (pt, near, pen)  # đi vào ngược hướng ra
    gx0, gy0, w, h = POS[b]
    gx0, gy0, gx1, gy1 = gx0 // G, gy0 // G, (gx0 + w) // G, (gy0 + h) // G
    heur = lambda c: 0.4 * (max(gx0 - c[0], 0, c[0] - gx1) + max(gy0 - c[1], 0, c[1] - gy1))
    best, parent, heap, start = {}, {}, [], {}
    for cell, d, pt, near, pen in ports(a, ss):
        c = pen + step_cost(near, 0 if d < 2 else 1, False, grp) + step_cost(cell, 0 if d < 2 else 1, False, grp)
        st = (cell, d)
        if c < best.get(st, 1e18):
            best[st], start[st] = c, (pt, near)
            heapq.heappush(heap, (c + heur(cell), c, cell, d))
    done = None
    while heap:
        _, c, cell, d = heapq.heappop(heap)
        if c > best.get((cell, d), 1e18): continue
        if cell is None: break
        if d == 9:                              # trạng thái kết thúc
            done = (cell, d); break
        for nd in range(4):
            if nd == d ^ 1: continue
            g = goals.get((cell, nd))
            if g:                               # đến cổng đích, đoạn cuối đi thẳng vào hộp
                pt, near, pen = g
                fc = c + pen + (10 if nd != d else 0) + step_cost(near, 0 if nd < 2 else 1, False, grp)
                st = (cell, 9)
                if fc < best.get(st, 1e18):
                    best[st], parent[st] = fc, ((cell, d), (pt, near))
                    heapq.heappush(heap, (fc, fc, cell, 9))
            nxt = (cell[0] + DIRS[nd][0], cell[1] + DIRS[nd][1])
            if not (0 <= nxt[0] < NX and 0 <= nxt[1] < NY) or blocked[nxt[1] * NX + nxt[0]]: continue
            nc = c + step_cost(nxt, 0 if nd < 2 else 1, False, grp)
            if nd != d:
                nc += 10 + (step_cost(cell, 0 if nd < 2 else 1, True, grp) - 1)
            st = (nxt, nd)
            if nc < best.get(st, 1e18):
                best[st], parent[st] = nc, ((cell, d), None)
                heapq.heappush(heap, (nc + heur(nxt), nc, nxt, nd))
    if not done: raise SystemExit(f"khong tim duoc duong {a} -> {b}")
    prev, (tpt, tnear) = parent[done]
    path, st = [], prev
    while True:
        path.append(st[0])
        if st in start and st not in parent: break
        st = parent[st][0]
    path.reverse()
    spt, snear = start[st]
    return spt, [(spt[0] // G, spt[1] // G), snear] + path + [tnear, (tpt[0] // G, tpt[1] // G)], tpt

def span(e):
    a, b = POS[e[0]], POS[e[1]]
    return abs(a[0] + a[2] / 2 - b[0] - b[2] / 2) + abs(a[1] + a[3] / 2 - b[1] - b[3] / 2)

ROUTE = {}
order = sorted(range(len(EDGES)), key=lambda k: span(EDGES[k]))
def lay(k):
    a, b, kind = EDGES[k]
    ROUTE[k] = route(a, b, kind)
    for cell, (axes, turn) in cells_of(ROUTE[k][1]).items():
        occ.setdefault(cell, {})[k] = (axes, group(a, b, kind), turn)
def lift(k):
    for cell in cells_of(ROUTE[k][1]):
        occ[cell].pop(k, None)
for k in order: lay(k)
for _ in range(3):                              # gỡ từng đường rồi đi lại khi đã biết mọi đường khác
    for k in order:
        lift(k); lay(k)

# ---- Xuất draw.io ----
cells = []
def vertex(cid, value, style, x, y, w, h, parent="1"):
    cells.append(f'<mxCell id="{cid}" value={quoteattr(value)} style="{style}" parent="{parent}" vertex="1">'
                 f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry" /></mxCell>')

BASE = "fillColor=#FFFFFF;strokeColor=#000000;fontColor=#000000;fontFamily=Arial;"
for i, (title, y, h) in enumerate(BANDS):
    vertex(f"band{i}", title, "text;html=0;strokeColor=none;fillColor=none;fontColor=#000000;fontFamily=Arial;fontSize=18;fontStyle=1;"
                              "align=left;verticalAlign=middle;spacingLeft=4;", 12, y, snap(textw(title) * 1.7), TITLE)
ID = {n: "n_" + CLS[n][0] for n in CLS}
for n, (x, y, w, h) in POS.items():
    head = f"<i>«{stereo(n)}»</i><br><b>{n}</b>"
    ps = parts(n)
    if ps:
        vertex(ID[n], head, f"swimlane;html=1;startSize={HEAD};horizontal=1;collapsible=0;rounded=0;{BASE}swimlaneFillColor=#FFFFFF;"
                            f"strokeWidth=0.8;fontStyle=0;fontSize={FS};verticalAlign=middle;align=center;", x, y, w, h)
        for i, p in enumerate(ps):
            vertex(f"{ID[n]}_m{i}", chr(10).join(p),f"text;html=0;strokeColor=none;fillColor=none;fontColor=#000000;fontFamily=Arial;"
                   f"fontSize={FS};align=left;verticalAlign=top;spacingLeft=4;whiteSpace=nowrap;overflow=hidden;",
                   i * w / len(ps), HEAD + 2, w / len(ps), h - HEAD - 2, ID[n])
    else:
        vertex(ID[n], head, f"rounded=0;html=1;{BASE}strokeWidth=0.8;fontSize={FS};align=center;verticalAlign=middle;", x, y, w, h)

END = {"http": "endArrow=open;endSize=8;", "use": "endArrow=open;endSize=8;", "query": "endArrow=open;endSize=8;",
       "extends": "endArrow=block;endFill=0;endSize=10;", "fk": "endArrow=none;", "ref": "endArrow=none;"}
def frac(n, pt):
    x, y, w, h = POS[n]
    return round((pt[0] - x) / w, 4), round((pt[1] - y) / h, 4)

def corners(path):
    pts = [(i * G, j * G) for i, j in path]
    out = [pts[0]]
    for p, q, r in zip(pts, pts[1:], pts[2:]):
        if not (p[0] == q[0] == r[0] or p[1] == q[1] == r[1]): out.append(q)
    return out[1:]

for k, (a, b, kind) in enumerate(EDGES):
    spt, path, tpt = ROUTE[k]
    src, dst, end = a, b, END[kind]
    pts = corners(path)
    # Đường nét đứt đi chung thân về một đích: vẽ bắt đầu từ đích để nét đứt của các đường trùng pha.
    if kind in ("http", "query"):
        src, dst, spt, tpt, pts = b, a, tpt, spt, pts[::-1]
        end = "endArrow=none;startArrow=open;startSize=8;"
    (ex, ey), (nx_, ny_) = frac(src, spt), frac(dst, tpt)
    style = (f"edgeStyle=orthogonalEdgeStyle;rounded=0;curved=0;html=0;jumpStyle=gap;jumpSize=7;strokeColor=#000000;strokeWidth=0.9;"
             f"{end}{'dashed=1;dashPattern=6 4;' if kind in DASHED else ''}"
             f"exitX={ex};exitY={ey};exitDx=0;exitDy=0;exitPerimeter=0;entryX={nx_};entryY={ny_};entryDx=0;entryDy=0;entryPerimeter=0;")
    way = "".join(f'<mxPoint x="{x}" y="{y}" />' for x, y in pts)
    cells.append(f'<mxCell id="e{k}" style="{style}" parent="1" source="{ID[src]}" target="{ID[dst]}" edge="1">'
                 f'<mxGeometry relative="1" as="geometry"><Array as="points">{way}</Array></mxGeometry></mxCell>')

xml = ('<mxfile host="ve_lop_tong_quan" type="device">\n<diagram id="c3_lop_tong_quan" name="c3_lop_tong_quan">\n'
       '<mxGraphModel grid="0" gridSize="10" guides="1" connect="1" arrows="1" page="0" background="#FFFFFF" math="0" shadow="0">\n'
       '<root>\n<mxCell id="0" />\n<mxCell id="1" parent="0" />\n' + "\n".join(cells) +
       "\n</root>\n</mxGraphModel>\n</diagram>\n</mxfile>\n")
out = os.path.join(HERE, "drawio", "c3_lop_tong_quan.drawio")
open(out, "w", encoding="utf-8", newline="\n").write(xml)

overlap = sum(1 for users in occ.values()
              for axis in (0, 1) if len({g for axes, g, _ in users.values() if axis in axes}) > 1)
print(f"{len(CLS)} lop, {len(ENTITY_NAMES)} entity, {len(EDGES)} duong noi; khung {WIDTH}x{HEIGHT}; o bi de giua hai nhom: {overlap}")
