# Sinh biểu đồ lớp 3 tầng (View/Controller/Model) cho từng module và biểu đồ tổng quan.
# Tên lớp, hàm, cột lấy từ mã tại main (thẻ v1.1.1), trùng với tên trong các biểu đồ tuần tự c3_tt_*.
# Cách chạy: python bao_cao/hinh/tao_bieu_do_lop.py bao_cao/hinh/src
#            rồi powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1 -Only "c3_lop_*"
# Sửa lớp, hàm hay quan hệ ở đây rồi sinh lại, không sửa tay các tệp c3_lop_*.puml.
import os, sys

OUT = sys.argv[1]
THEME = "!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml"

# ---- Lớp: tên hiển thị -> (bí danh, tầng, danh sách thành viên) ----
B, C, E = "boundary", "control", "entity"
CLS = {}
def cls(name, layer, members, alias=None):
    CLS[name] = (alias or ''.join(ch for ch in name.replace('.js', 'Js').replace('.py', 'Py') if ch.isalnum() or ch == '_'), layer, members)

pub = lambda *ms: ["+ " + m + "()" for m in ms]
prv = lambda *ms: ["- " + m + "()" for m in ms]

# View: tệp API của frontend (boundary trong biểu đồ tuần tự)
cls("authApi.js", B, pub("signin", "requestRegisterCode", "verifyRegisterCode", "forgotPassword", "verifyForgotCode",
                         "resetPassword", "resendCode", "verifyChangeEmailCode", "getOAuthProviders", "getGoogleAuthUrl", "getGithubAuthUrl"))
cls("session.js", B, pub("restoreSession", "confirmLoginSession", "logout"))
cls("userApi.js", B, pub("getUsers", "getUser", "createUser", "updateUser", "deleteUser"))
cls("userInfoApi.js", B, pub("getUserProfile", "updateUserProfile", "requestChangeEmail", "verifyChangeEmail",
                             "resendChangeEmailCode", "changeUserPassword", "uploadAvatar", "deleteAvatar"))
cls("newsApi.js", B, pub("getNews", "getNewsById", "createNews", "updateNews", "deleteNews", "bulkCreateNews",
                         "createNewsWithFiles", "uploadNewsImage", "createNewsWithPdf", "proposeNews",
                         "getMyNewsProposals", "getAdminNewsProposals", "reviewNewsProposal"))
cls("documentsApi.js", B, pub("getDocuments", "getDocumentById", "createDocument", "updateDocument", "deleteDocument",
                              "getDownloadUrl", "proposeDocument", "getMyDocumentProposals",
                              "getAdminDocumentProposals", "reviewDocumentProposal"))
cls("chatbotApi.js", B, pub("sendMessage", "getAiHealth", "getChatSessions", "createChatSession", "getChatSession",
                            "deleteChatSession", "updateChatSession"))
cls("appApi.js", B, pub("getBackendRootHealth", "getSystemHealth"))
cls("subscriptionApi.js", B, pub("getPlans", "getMyPlan", "getMyOrders", "createSepayCheckout", "getOrderDetails"))

# Controller: controller, service, guard và tiện ích của NestJS (control trong biểu đồ tuần tự)
cls("AuthController", C, pub("signin", "signout", "getProviders", "session", "googleAuth", "googleCallback", "githubAuth", "githubCallback"))
cls("AuthService", C, pub("signin", "signout", "getSession"))
cls("OAuthService", C, pub("createState", "verifyState", "getGoogleAuthUrl", "handleGoogleCallback", "getGithubAuthUrl", "handleGithubCallback"))
cls("UserController", C, pub("requestRegisterCode", "verifyRegister", "forgotPassword", "verifyForgotCode", "resetPassword",
                             "resendCode", "login", "logout", "findAll", "findOne", "create", "update", "remove"))
cls("UserService", C, pub("requestRegisterCode", "verifyRegisterCode", "forgotPassword", "verifyForgotCode", "resetPassword",
                          "resendCode", "login", "logout", "getSessionUser", "generateUserToken", "findOrCreateOAuthUser",
                          "findAll", "findOne", "create", "update", "remove"))
UI = ("getProfile", "updateProfile", "requestChangeEmail", "verifyChangeEmail", "resendChangeEmailCode", "changePassword",
      "getSavedNews", "saveNews", "unsaveNews", "getNewsHistory", "recordNewsHistory", "clearNewsHistory",
      "getSavedDocuments", "saveDocument", "unsaveDocument", "getDocumentHistory", "recordDocumentHistory", "clearDocumentHistory")
cls("UserInfoController", C, pub(*UI[:6], "uploadAvatar", "deleteAvatar", *UI[6:]))
cls("UserInfoService", C, pub(*UI[:6], "deleteAvatar", *UI[6:]))
cls("NewsController", C, pub("findAll", "findOne", "proposeNews", "getMyProposals", "findAdminProposals", "reviewProposal",
                             "uploadImage", "create", "bulkCreate", "update", "remove"))
cls("NewsService", C, pub("findAll", "findOne", "propose", "getMyProposals", "findProposals", "reviewProposal",
                          "create", "bulkCreate", "update", "remove"))
cls("DocumentsController", C, pub("findAll", "findOne", "download", "proposeDocument", "getMyProposals", "findAdminProposals",
                                  "reviewProposal", "create", "update", "remove"))
cls("DocumentsService", C, pub("findAll", "findOne", "download", "propose", "getMyProposals", "findProposals",
                               "reviewProposal", "create", "update", "remove"))
cls("ChatbotController", C, pub("getHealth", "getUserSessions", "createSession", "getSessionDetails", "deleteSession",
                                "updateSessionTitle", "sendMessage"))
cls("ChatbotService", C, pub("getHealth", "getUserSessions", "createSession", "getSessionDetails", "deleteSession",
                             "updateSessionTitle", "sendMessage") + prv("saveUserTurn", "callAiServiceChat", "saveAssistantTurn"))
cls("SubscriptionController", C, pub("getPlans", "getMyPlan", "getMyOrders", "getAllOrders"))
cls("SubscriptionService", C, pub("getPlans", "getPlanByCode", "getUserSubscription", "validateSubscriptionRequest",
                                  "createPendingOrder", "completePaidOrder", "recordVoidedTransaction", "getOrderByCode",
                                  "getUserOrders", "checkTokenAllowance", "recordTokenUsage", "canUserProposeContent"))
cls("PaymentController", C, pub("checkout", "getOrder"))
cls("SepayWebhookController", C, pub("handleSepayWebhook"))
cls("PaymentService", C, pub("createCheckout", "processWebhook", "getOrderDetails"))
cls("AppController", C, pub("getHello", "getHealth"))
cls("AppService", C, pub("getHello"))
cls("RedisService", C, pub("isAvailable", "get", "getRaw", "set", "setRaw", "del", "delPattern", "exists", "incr", "ttl"))
cls("LoginRateLimiter", C, pub("begin", "size"))
cls("MailService", C, pub("sendVerificationCode", "sendSubscriptionEmail"))
cls("VerificationCodeStore", C, pub("issue", "reissue", "verify", "markVerified", "consume", "discard", "refundLastDelivery"))
cls("session-token.util", C, pub("signSessionToken", "extractSessionToken", "verifySessionToken",
                                 "verifyActiveSessionToken", "revokeRequestSessions"), alias="sessionTokenUtil")
cls("session-revocation.util", C, pub("isSessionRevoked", "revokeSession"), alias="sessionRevocationUtil")
cls("api_v1.py", C, pub("generate_embeddings", "search_legal_context", "ask_legal_question", "chat_multi_agent_session"), alias="apiV1Py")
# Dịch vụ AI (ai-engine/src/services): mỗi lớp có một thể hiện dùng chung (multi_agent_service, rag_service, llm_service, embedding_service).
cls("MultiAgentGraphService", C, pub("initialize", "chat") + prv("_node_supervisor_router", "_node_context_rewriter", "_node_hybrid_retriever",
    "_node_context_analyzer", "_node_legal_synthesis", "_node_compliance_auditor", "_node_chitchat_service"))
cls("RAGService", C, pub("initialize", "health", "ensure_milvus_connected", "ensure_collection_loaded", "ensure_neo4j_connected",
    "corpus_index", "rank", "search_hybrid", "ask") + prv("_dense_hits", "_historical_notes"))
cls("LLMService", C, pub("initialize", "is_configured", "health", "generate") + prv("_generate_remote", "_generate_local"))
cls("EmbeddingService", C, pub("initialize_async", "initialize", "is_ready", "is_loading", "encode", "encode_batch"))
cls("hybrid_ranker.py", C, pub("rank_chunks", "select_top", "build_context", "article_ids", "top_k_for_tier"), alias="hybridRankerPy")
for g in ("JwtAuthGuard", "UserAuthGuard", "ChatbotAuthGuard", "OptionalUserAuthGuard", "OptionalChatbotAuthGuard", "AdminAuthGuard"):
    cls(g, C, pub("canActivate"))

# Model: bảng MySQL (entity trong biểu đồ tuần tự). Cột lấy từ database/init.sql và migrations.
USERS = ["id {PK}", "username {UQ}", "password", "email", "authProvider", "providerId", "role", "firstName", "lastName",
         "phoneNumber", "avatarUrl", "gender", "dateOfBirth", "address", "organization", "citizenId", "bio", "createdAt", "updatedAt"]
REVIEW = ["status", "submittedBy", "submittedByName", "reviewNote", "reviewedAt", "reviewedBy"]
cls("Users", E, USERS)
cls("RevokedSessions", E, ["jti {PK}", "userId", "expiresAt", "revokedAt"])
cls("News", E, ["id {PK}", "title", "content", "mediaUrl", "mediaType", "categoryName", "media"] + REVIEW + ["createdAt", "updatedAt"])
cls("LegalDocuments", E, ["id {PK}", "title", "description", "documentNumber", "issueDate", "fileUrl", "fileType"] + REVIEW + ["createdAt", "updatedAt"])
cls("UserSavedNews", E, ["id {PK}", "userId {FK}", "newsId {FK}", "createdAt"])
cls("UserNewsHistory", E, ["id {PK}", "userId {FK}", "newsId {FK}", "viewedAt"])
cls("UserSavedDocuments", E, ["id {PK}", "userId {FK}", "documentId {FK}", "createdAt"])
cls("UserDocumentHistory", E, ["id {PK}", "userId {FK}", "documentId {FK}", "viewedAt"])
cls("ChatSessions", E, ["id {PK}", "userId", "title", "createdAt", "updatedAt"])
cls("ChatMessages", E, ["id {PK}", "sessionId", "role", "content", "contextReferences", "retrievalMethod", "rewrittenQuery", "createdAt"])
cls("SubscriptionPlans", E, ["id {PK}", "code {UQ}", "name", "price", "currency", "billingCycle", "tokenQuota", "minTokenAsk",
                             "canProposeContent", "description", "features", "isActive", "displayOrder", "createdAt", "updatedAt"])
cls("UserSubscriptions", E, ["id {PK}", "userId {UQ}", "plan", "planType", "monthlyPrice", "tokenBalance", "dailyTokensUsed",
                             "lastResetDate", "totalTokensUsed", "minTokenAsk", "canProposeContent", "dailyQueryLimit", "status",
                             "startDate", "expiresAt", "upgradedFromPlan", "oldPlanExpiresAt", "createdAt", "updatedAt"])
cls("SubscriptionOrders", E, ["id {PK}", "orderCode {UQ}", "userId {FK}", "planCode", "planName", "amount", "tokensGranted",
                              "paymentStatus", "paymentMethod", "sepayTransactionId {UQ}", "userEmail", "notes", "createdAt"])
cls("TokenUsageLogs", E, ["id {PK}", "userId {FK}", "sessionId", "promptTokens", "completionTokens", "totalTokens",
                          "tokensBefore", "tokensAfter", "model", "userQuestion", "createdAt"])

# Nạp kho (ai-engine/scripts): boundary, control, entity như biểu đồ tuần tự c3_tt_nap_kho.
cls("rag_pipeline.py", B, pub("main", "stage_extract", "stage_build", "stage_validate", "stage_milvus", "stage_neo4j"), alias="ragPipelinePy")
cls("json_to_milvus.py", C, pub("main", "ingest"), alias="jsonToMilvusPy")
cls("corpus_to_neo4j.py", C, pub("main", "build_graph", "write_graph"), alias="corpusToNeo4jPy")
cls("luat_lam_nghiep_v3", E, ["id {PK}", "chunk_id", "document_id", "document_type", "document_number", "document_label",
    "document_title", "issuing_authority", "effective_date", "legal_status", "chapter", "article_no", "article_key",
    "article_title", "article_source_doc", "clause_id", "clause_key", "citation", "text", "position", "window_index",
    "window_count", "window_text", "vector"], alias="luatLamNghiepV3")
cls("VanBan", E, ["id {UQ}", "so_hieu", "loai", "ten", "nhan", "co_quan_ban_hanh", "ngay_ban_hanh", "ngay_hieu_luc", "tinh_trang"])
cls("Chuong", E, ["id {UQ}", "ten"])
cls("Dieu", E, ["id {UQ}", "so_dieu", "ten_dieu", "document_id", "van_ban_nguon", "historical_note", "is_amended",
                "amended_by", "amendment_type", "effective_from"])
cls("Khoan", E, ["id {UQ}", "ten", "noi_dung", "vi_tri", "trich_dan"])

# ---- Quan hệ ----
# boundary ..> controller : gọi HTTP;  control --> control : tiêm phụ thuộc hoặc import;  control ..> entity : truy vấn SQL
CALL = [  # (boundary, controller)
    ("authApi.js", "UserController"), ("authApi.js", "AuthController"), ("authApi.js", "UserInfoController"),
    ("session.js", "AuthController"), ("session.js", "UserController"),
    ("userApi.js", "UserController"), ("userInfoApi.js", "UserInfoController"),
    ("newsApi.js", "NewsController"), ("documentsApi.js", "DocumentsController"), ("chatbotApi.js", "ChatbotController"),
    ("subscriptionApi.js", "SubscriptionController"), ("subscriptionApi.js", "PaymentController"),
    ("appApi.js", "AppController"),
]
USE = [  # (control, control)
    ("AuthController", "AuthService"), ("AuthController", "OAuthService"), ("AuthController", "session-token.util"),
    ("AuthService", "UserService"), ("AuthService", "session-token.util"), ("OAuthService", "UserService"),
    ("UserController", "UserService"), ("UserController", "session-token.util"),
    ("UserService", "LoginRateLimiter"), ("UserService", "VerificationCodeStore"), ("UserService", "MailService"), ("UserService", "session-token.util"),
    ("UserInfoController", "UserInfoService"),
    ("UserInfoService", "VerificationCodeStore"), ("UserInfoService", "MailService"),
    ("NewsController", "NewsService"), ("NewsService", "SubscriptionService"),
    ("DocumentsController", "DocumentsService"), ("DocumentsService", "SubscriptionService"),
    ("ChatbotController", "ChatbotService"), ("ChatbotService", "SubscriptionService"), ("ChatbotService", "api_v1.py"), ("ChatbotService", "RedisService"),
    ("api_v1.py", "MultiAgentGraphService"), ("api_v1.py", "RAGService"), ("api_v1.py", "EmbeddingService"),
    ("MultiAgentGraphService", "RAGService"), ("MultiAgentGraphService", "LLMService"), ("MultiAgentGraphService", "hybrid_ranker.py"),
    ("RAGService", "EmbeddingService"), ("RAGService", "LLMService"), ("RAGService", "hybrid_ranker.py"),
    ("AppController", "AppService"), ("AppController", "RedisService"),
    ("SubscriptionController", "SubscriptionService"), ("SubscriptionService", "MailService"),
    ("PaymentController", "PaymentService"), ("SepayWebhookController", "PaymentService"), ("PaymentService", "SubscriptionService"),
    ("session-token.util", "session-revocation.util"),
    ("rag_pipeline.py", "json_to_milvus.py"), ("rag_pipeline.py", "corpus_to_neo4j.py"),
    ("JwtAuthGuard", "session-token.util"), ("AdminAuthGuard", "session-token.util"),
    ("UserAuthGuard", "session-token.util"), ("UserAuthGuard", "session-revocation.util"),
    ("OptionalUserAuthGuard", "session-token.util"), ("OptionalUserAuthGuard", "session-revocation.util"),
]
EXTENDS = [("ChatbotAuthGuard", "UserAuthGuard"), ("OptionalChatbotAuthGuard", "OptionalUserAuthGuard")]
GUARD = {  # controller -> guard gắn bằng @UseGuards
    "UserController": ["AdminAuthGuard"], "UserInfoController": ["JwtAuthGuard"],
    "NewsController": ["UserAuthGuard", "OptionalUserAuthGuard", "AdminAuthGuard"],
    "DocumentsController": ["UserAuthGuard", "OptionalUserAuthGuard", "AdminAuthGuard"],
    "ChatbotController": ["ChatbotAuthGuard", "OptionalChatbotAuthGuard"],
    "SubscriptionController": ["UserAuthGuard", "AdminAuthGuard"], "PaymentController": ["UserAuthGuard"],
}
SQL = [  # (control, entity)
    ("UserService", "Users"), ("session-revocation.util", "RevokedSessions"),
    ("JwtAuthGuard", "Users"), ("AdminAuthGuard", "Users"),
    ("UserInfoService", "Users"), ("UserInfoService", "UserSavedNews"), ("UserInfoService", "UserNewsHistory"),
    ("UserInfoService", "UserSavedDocuments"), ("UserInfoService", "UserDocumentHistory"),
    ("UserInfoService", "News"), ("UserInfoService", "LegalDocuments"),
    ("NewsService", "News"), ("DocumentsService", "LegalDocuments"),
    ("ChatbotService", "ChatSessions"), ("ChatbotService", "ChatMessages"),
    ("SubscriptionService", "Users"), ("SubscriptionService", "SubscriptionPlans"), ("SubscriptionService", "UserSubscriptions"),
    ("SubscriptionService", "SubscriptionOrders"), ("SubscriptionService", "TokenUsageLogs"),
    ("json_to_milvus.py", "luat_lam_nghiep_v3"), ("RAGService", "luat_lam_nghiep_v3"), ("RAGService", "Dieu"),
    ("corpus_to_neo4j.py", "VanBan"), ("corpus_to_neo4j.py", "Chuong"), ("corpus_to_neo4j.py", "Dieu"), ("corpus_to_neo4j.py", "Khoan"),
]
# Quan hệ giữa các bảng: (a, nhân a, b, nhân b, có khóa ngoại)
REL = [
    ("Users", "1", "UserSavedNews", "0..*", True), ("News", "1", "UserSavedNews", "0..*", True),
    ("Users", "1", "UserNewsHistory", "0..*", True), ("News", "1", "UserNewsHistory", "0..*", True),
    ("Users", "1", "UserSavedDocuments", "0..*", True), ("LegalDocuments", "1", "UserSavedDocuments", "0..*", True),
    ("Users", "1", "UserDocumentHistory", "0..*", True), ("LegalDocuments", "1", "UserDocumentHistory", "0..*", True),
    ("Users", "1", "RevokedSessions", "0..*", False),
    ("Users", "1", "ChatSessions", "0..*", False), ("ChatSessions", "1", "ChatMessages", "0..*", False),
    ("Users", "1", "UserSubscriptions", "0..1", False), ("SubscriptionPlans", "1", "UserSubscriptions", "0..*", False),
    ("Users", "1", "SubscriptionOrders", "0..*", True), ("SubscriptionPlans", "1", "SubscriptionOrders", "0..*", False),
    ("Users", "1", "TokenUsageLogs", "0..*", True), ("ChatSessions", "0..1", "TokenUsageLogs", "0..*", False),
    # Neo4j: quan hệ của đồ thị (không phải khóa ngoại), vẽ nét liền như c3_erd_neo4j
    ("VanBan", "1", "Chuong", "0..*", True), ("VanBan", "1", "Dieu", "0..*", True), ("Chuong", "0..1", "Dieu", "0..*", True),
    ("Dieu", "1", "Khoan", "0..*", True),
]

OWN = {}
for n in ("AuthController","AuthService","OAuthService","session.js","session-token.util","session-revocation.util","RevokedSessions",
          "JwtAuthGuard","UserAuthGuard","ChatbotAuthGuard","OptionalUserAuthGuard","OptionalChatbotAuthGuard","AdminAuthGuard"): OWN[n]="c3_lop_auth"
for n in ("authApi.js","userApi.js","UserController","UserService","LoginRateLimiter","VerificationCodeStore","MailService","Users"): OWN[n]="c3_lop_user"
for n in ("userInfoApi.js","UserInfoController","UserInfoService","UserSavedNews","UserNewsHistory","UserSavedDocuments","UserDocumentHistory"): OWN[n]="c3_lop_user_info"
for n in ("newsApi.js","NewsController","NewsService","News"): OWN[n]="c3_lop_news"
for n in ("documentsApi.js","DocumentsController","DocumentsService","LegalDocuments"): OWN[n]="c3_lop_documents"
for n in ("chatbotApi.js","ChatbotController","ChatbotService","ChatSessions","ChatMessages"): OWN[n]="c3_lop_chatbot"
for n in ("api_v1.py","MultiAgentGraphService","RAGService","LLMService","EmbeddingService","hybrid_ranker.py"): OWN[n]="c3_lop_dich_vu_ai"
for n in ("appApi.js","AppController","AppService","RedisService"): OWN[n]="c3_lop_app"
for n in ("subscriptionApi.js","SubscriptionController","SubscriptionService","SubscriptionPlans","UserSubscriptions","SubscriptionOrders","TokenUsageLogs"): OWN[n]="c3_lop_subscription"
for n in ("PaymentController","SepayWebhookController","PaymentService"): OWN[n]="c3_lop_payment"
for n in ("rag_pipeline.py","json_to_milvus.py","corpus_to_neo4j.py","luat_lam_nghiep_v3","VanBan","Chuong","Dieu","Khoan"): OWN[n]="c3_lop_nap_kho"
missing=[n for n in CLS if n not in OWN]
assert not missing, missing
# Lớp của module khác: chỉ ghi các hàm module đang vẽ gọi tới; bảng của module khác: chỉ ghi khóa.
USED = {
  "c3_lop_auth": {"UserService": pub("login","logout","getSessionUser","generateUserToken","findOrCreateOAuthUser"),
                  "authApi.js": pub("getOAuthProviders","getGoogleAuthUrl","getGithubAuthUrl")},
  "c3_lop_user": {"authApi.js": pub("signin", "requestRegisterCode", "verifyRegisterCode", "forgotPassword", "verifyForgotCode", "resetPassword", "resendCode"),
                  "session.js": pub("logout"), "session-token.util": pub("signSessionToken","revokeRequestSessions"),
                  "session-revocation.util": pub("revokeSession"), "AdminAuthGuard": pub("canActivate")},
  "c3_lop_user_info": {"authApi.js": pub("verifyChangeEmailCode"), "VerificationCodeStore": pub("issue","reissue","verify","consume","discard","refundLastDelivery"),
                       "MailService": pub("sendVerificationCode"), "JwtAuthGuard": pub("canActivate")},
  "c3_lop_news": {"SubscriptionService": pub("canUserProposeContent")},
  "c3_lop_documents": {"SubscriptionService": pub("canUserProposeContent")},
  "c3_lop_chatbot": {"SubscriptionService": pub("checkTokenAllowance","recordTokenUsage","buildOutOfTokensMessage","buildAppendedOutOfTokensNotice"),
                     "RedisService": pub("isAvailable"), "api_v1.py": pub("chat_multi_agent_session")},
  "c3_lop_dich_vu_ai": {"ChatbotService": prv("callAiServiceChat")},
  "c3_lop_subscription": {"MailService": pub("sendSubscriptionEmail")},
  "c3_lop_payment": {"subscriptionApi.js": pub("createSepayCheckout","getOrderDetails"),
                     "SubscriptionService": pub("getPlanByCode","getUserSubscription","validateSubscriptionRequest","createPendingOrder","completePaidOrder","recordVoidedTransaction","getOrderByCode")},
}
LAYER_TITLE = {B: "View: tep API frontend React, hoac script chay tay", C: "Controller: lop NestJS, tien ich, script Python", E: "Model: bang MySQL, collection Milvus, nhan nut Neo4j"}

BAND = {B: "View", C: "Controller", E: "Model"}

def a(n): return CLS[n][0]

def decl(n, members=True, ext=False, mod=None):
    alias, layer, ms = CLS[n]
    st = f"<<{layer}>>"
    if mod and n in USED.get(mod, {}): ms = USED[mod][n]
    if mod and OWN[n] != mod:
        if n in USED.get(mod, {}): pass
        elif layer == E: ms = [m for m in ms if "{PK}" in m]
        elif layer == C and n.endswith("Guard"): ms = pub("canActivate")
        st += " <<" + OWN[n].replace("c3_lop_", "").replace("_", "-") + ">>"
    head = f'class "{n}" as {alias} {st}'
    if not members or not ms:
        return [head]
    return [head + " {"] + ["  " + m for m in ms] + ["}"]

def render(name, title_comment, classes, external=(), members=True, direction="left to right direction",
           extra=(), notes=(), labels=True, guards=True, stereo=True, nodesep=8, ranksep=30, norank=False, sql="...>", band=False, hidden=(), flat=()):
    classes = list(dict.fromkeys(classes))
    S = set(classes)
    L = [f"@startuml {name}", THEME] + ["' " + c for c in title_comment] + [
        "hide circle", "hide empty members", "skinparam classAttributeIconSize 0", "skinparam linetype polyline",
        f"skinparam nodesep {nodesep}", f"skinparam ranksep {ranksep}"]
    if band: L += ["skinparam packageBackgroundColor #FFFFFF", "skinparam packageBorderColor #888888"]
    if direction: L.append(direction)
    if not members: L.append("hide members")
    if not stereo: L.append("hide stereotype")
    lab = (lambda t: " : " + t) if labels else (lambda t: "")
    # Tầng MVC: View = <<boundary>>, Controller = <<control>>, Model = <<entity>> (cùng từ khóa với biểu đồ tuần tự).
    for layer in (B, C, E):
        L.append(f"' {LAYER_TITLE[layer]}")
        if band: L.append(f'package "{BAND[layer]}" <<Rectangle>> {{')
        for n in [n for n in classes if CLS[n][1] == layer]:
            L += decl(n, members, n in external, None if name == "c3_lop_tong_quan" else name)
        if band: L.append("}")
    for x, y in CALL:
        if x in S and y in S: L.append(f"{a(x)} ..> {a(y)}" + lab("HTTP"))
    for x, y in USE:
        # Đường trong flat dùng "->" (cho phép hai lớp nằm cùng hàng), còn lại "-->" (lớp được gọi nằm hàng dưới).
        if x in S and y in S: L.append(f"{a(x)} {'->' if (x, y) in flat else '-->'} {a(y)}")
    for x, y in EXTENDS:
        if x in S and y in S: L.append(f"{a(x)} --|> {a(y)}")
    for c, gs in GUARD.items():
        for g in gs:
            if guards and c in S and g in S: L.append(f"{a(c)} ..> {a(g)}" + lab("<<guard>>"))
    for x, y in SQL:
        # Guard của module auth đọc Users bên trong canActivate(): chỉ vẽ ở hình module auth và hình tổng quan.
        if x.endswith("Guard") and name not in ("c3_lop_auth", "c3_lop_tong_quan"): continue
        cmd = {"json_to_milvus.py": "INSERT", "corpus_to_neo4j.py": "MERGE"}.get(x) or (
            ("search" if y == "luat_lam_nghiep_v3" else "MATCH") if x == "RAGService" else "SQL")
        if x in S and y in S: L.append(f"{a(x)} {sql} {a(y)}" + lab(cmd))
    for x, mx, y, my, fk in REL:
        if x in S and y in S:
            ln = ("--" if fk else "..") if not norank else ("-[norank]-" if fk else ".[norank].")
            L.append(f'{a(x)} "{mx}" {ln} "{my}" {a(y)}' if labels else f'{a(x)} {ln} {a(y)}')
    for x, y in hidden:  # đường ẩn chỉ để xếp hàng: y nằm dưới x
        L.append(f"{a(x)} -[hidden]--> {a(y)}")
    L += list(extra) + list(notes) + ["@enduml", ""]
    open(os.path.join(OUT, name + ".puml"), "w", encoding="utf-8", newline="\n").write("\n".join(L))

SRC = "Nguon: backend/src/modules/<module>, backend/src/common, backend/src/core/mail, backend/src/core/redis, backend/src/app.*, ai-engine/src/services, frontend/src/features/*/api, frontend/src/services/session.js, ai-engine/scripts tai main@v1.1.1."
LEG = ["Quy uoc: ..> HTTP la loi goi tu tep API frontend; --> la phu thuoc tiem vao hoac import; ..> SQL la truy van bang;",
       "..> <<guard>> la guard gan bang @UseGuards; giua hai bang: net lien co FOREIGN KEY, net dut chi lien ket theo gia tri cot.",
       "Ten lop trung voi bieu do tuan tu (boundary = tep API, control = lop NestJS/tien ich, entity = bang)."]

MOD = {
  "c3_lop_auth": (["Module auth: dang nhap OAuth, phien dang nhap, guard va tien ich phien (common/guards, common/security)."],
      ["authApi.js", "session.js", "AuthController", "AuthService", "OAuthService", "UserService",
       "JwtAuthGuard", "UserAuthGuard", "ChatbotAuthGuard", "OptionalUserAuthGuard", "OptionalChatbotAuthGuard", "AdminAuthGuard",
       "session-token.util", "session-revocation.util", "Users", "RevokedSessions"], ["UserService"]),
  "c3_lop_user": (["Module user: dang ky, quen mat khau, dang nhap, dang xuat, quan tri tai khoan."],
      ["authApi.js", "session.js", "userApi.js", "UserController", "AdminAuthGuard", "UserService", "VerificationCodeStore",
       "LoginRateLimiter", "MailService", "session-token.util", "session-revocation.util", "Users", "RevokedSessions"], []),
  "c3_lop_user_info": (["Module user-info: ho so, doi email, doi mat khau, tin tuc va van ban da luu, lich su xem."],
      ["userInfoApi.js", "authApi.js", "UserInfoController", "JwtAuthGuard", "UserInfoService", "VerificationCodeStore", "MailService",
       "Users", "News", "LegalDocuments", "UserSavedNews", "UserNewsHistory", "UserSavedDocuments", "UserDocumentHistory"], []),
  "c3_lop_news": (["Module news: tin tuc, de xuat va duyet tin tuc."],
      ["newsApi.js", "NewsController", "UserAuthGuard", "OptionalUserAuthGuard", "AdminAuthGuard", "NewsService",
       "SubscriptionService", "News"], ["SubscriptionService"]),
  "c3_lop_documents": (["Module documents: van ban phap luat, de xuat va duyet van ban."],
      ["documentsApi.js", "DocumentsController", "UserAuthGuard", "OptionalUserAuthGuard", "AdminAuthGuard", "DocumentsService",
       "SubscriptionService", "LegalDocuments"], ["SubscriptionService"]),
  "c3_lop_chatbot": (["Module chatbot: hoi dap va phien hoi thoai. api_v1.py thuoc dich vu AI (ai-engine/src/routers), xem c3_lop_dich_vu_ai."],
      ["chatbotApi.js", "ChatbotController", "ChatbotAuthGuard", "OptionalChatbotAuthGuard", "ChatbotService",
       "SubscriptionService", "RedisService", "api_v1.py", "ChatSessions", "ChatMessages", "UserSubscriptions", "TokenUsageLogs"],
      ["SubscriptionService", "RedisService", "api_v1.py"]),
  "c3_lop_dich_vu_ai": (["Dich vu AI (ai-engine, FastAPI): api_v1.py (src/routers) va cac lop trong src/services; moi lop *Service co mot the hien",
                         "dung chung (multi_agent_service, rag_service, llm_service, embedding_service). hybrid_ranker.py la module ham xep hang.",
                         "luat_lam_nghiep_v3 la collection Milvus, Dieu la nhan nut Neo4j. Nhan duong noi: search (Milvus), MATCH (Neo4j)."],
      ["ChatbotService", "api_v1.py", "MultiAgentGraphService", "RAGService", "LLMService", "EmbeddingService", "hybrid_ranker.py",
       "luat_lam_nghiep_v3", "Dieu"], ["ChatbotService"]),
  "c3_lop_app": (["Lop goc cua backend: kiem tra trang thai (GET /, GET /health) va bo nho dem Redis (core/redis)."],
      ["appApi.js", "AppController", "AppService", "RedisService"], []),
  "c3_lop_subscription": (["Module subscription: goi dich vu, han muc token, don hang."],
      ["subscriptionApi.js", "SubscriptionController", "UserAuthGuard", "AdminAuthGuard", "SubscriptionService", "MailService",
       "Users", "SubscriptionPlans", "UserSubscriptions", "SubscriptionOrders", "TokenUsageLogs"], []),
  "c3_lop_nap_kho": (["Nap kho du lieu phap luat (ai-engine/scripts, dich vu rag-ingest). luat_lam_nghiep_v3 la collection Milvus;",
                      "VanBan, Chuong, Dieu, Khoan la nhan nut Neo4j. Nhan duong noi: INSERT (Milvus), MERGE (Neo4j)."],
      ["rag_pipeline.py", "json_to_milvus.py", "corpus_to_neo4j.py", "luat_lam_nghiep_v3", "VanBan", "Chuong", "Dieu", "Khoan"], []),
  "c3_lop_payment": (["Module payment: thanh toan SePay. SepayWebhookController nhan thong bao truc tiep tu SePay, khong qua tep API frontend."],
      ["subscriptionApi.js", "PaymentController", "SepayWebhookController", "UserAuthGuard", "PaymentService",
       "SubscriptionService", "SubscriptionPlans", "UserSubscriptions", "SubscriptionOrders"], ["SubscriptionService"]),
}
# Bố cục đã chọn để chữ in ra khoảng 8 pt: lr = trái sang phải, tb = trên xuống; nr = quan hệ giữa hai bảng không tính hạng.
LAYOUT = {"c3_lop_auth": "tb", "c3_lop_user": "lr", "c3_lop_user_info": "lr", "c3_lop_subscription": "tbnr",
          "c3_lop_chatbot": "lr", "c3_lop_news": "lr", "c3_lop_documents": "lr", "c3_lop_payment": "tbnr",
          "c3_lop_nap_kho": "tbnr", "c3_lop_app": "lr", "c3_lop_dich_vu_ai": "lr"}
for name, (desc, classes, ext) in MOD.items():
    v = LAYOUT[name]
    render(name, desc + [SRC] + LEG, classes, external=ext,
           direction=None if v.startswith("tb") else "left to right direction", norank=v.endswith("nr"),
           nodesep=6, ranksep=20)

# Hình tổng quan: chỉ tên lớp, không nhãn đường nối, không đường từ controller tới guard; đặt trang ngang.
# Xếp từ trên xuống theo tầng: View, rồi Controller, rồi Model (ba khung). Để hình thấp lại:
# - guard, tiện ích phiên, MailService, VerificationCodeStore được phép nằm cùng hàng với lớp gọi chúng (OV_FLAT);
# - quan hệ giữa hai bảng không tính hạng; các bảng chia ba hàng, bảng con nằm dưới bảng cha (OV_ROWS);
# - SepayWebhookController (SePay gọi thẳng, không qua tầng View) được đặt ngang hàng các controller khác.
# - các lớp dịch vụ AI nằm ngang nhau trong hai hàng dưới của Controller; đường ẩn LLMService -> News giữ khung Model
#   sát lề trái thay vì bị đẩy sang phải. Đo bằng Graphviz của build.ps1 (C:/Program Files/Graphviz); nodesep 1 làm dot lỗi.
OV_FLAT = {("session-token.util", "session-revocation.util"),
           ("UserService", "VerificationCodeStore"), ("UserService", "MailService"),
           ("UserService", "LoginRateLimiter"), ("ChatbotService", "RedisService"),
           ("AppController", "AppService"), ("AppController", "RedisService"),
           ("api_v1.py", "MultiAgentGraphService"), ("api_v1.py", "EmbeddingService"), ("MultiAgentGraphService", "LLMService"),
           ("MultiAgentGraphService", "hybrid_ranker.py"), ("RAGService", "hybrid_ranker.py"),
           ("RAGService", "LLMService"), ("RAGService", "EmbeddingService"),
           ("UserInfoService", "VerificationCodeStore"), ("UserInfoService", "MailService"), ("SubscriptionService", "MailService")}
OV_FLAT |= {(x, y) for x, y in USE if x.endswith("Guard")}
OV_ROWS = [("Users", "RevokedSessions"), ("News", "UserSavedNews"), ("UserSavedNews", "UserNewsHistory"),
           ("LegalDocuments", "UserSavedDocuments"), ("UserSavedDocuments", "UserDocumentHistory"),
           ("SubscriptionPlans", "UserSubscriptions"), ("UserSubscriptions", "SubscriptionOrders"),
           ("ChatSessions", "ChatMessages"), ("ChatMessages", "TokenUsageLogs"),
           ("VanBan", "Chuong"), ("VanBan", "Dieu"), ("Dieu", "Khoan")]
render("c3_lop_tong_quan", ["Bieu do lop tong quan: moi lop cua cac module backend dang nap, lop goc AppController, dich vu AI va script nap kho, chi ghi ten lop.",
       "Xep tu tren xuong theo tang: View, Controller, Model.",
       "Khong ve duong tu controller toi guard (@UseGuards), xem bang guard o muc 3.6.", SRC] + LEG,
       list(CLS), members=False, labels=False, guards=False, direction=None, band=True, norank=True,
       flat=OV_FLAT, hidden=OV_ROWS + [("subscriptionApi.js", "SepayWebhookController"), ("LLMService", "News")], nodesep=2, ranksep=14)
print("ok", len(MOD) + 1, "files;", len(CLS), "classes")
