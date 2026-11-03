import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";

const STEPS = [
  {
    title: "Bạn đang gặp vấn đề gì?",
    subtitle: "Chọn tình huống gần với trường hợp của bạn nhất.",
    options: [
      ["land", "Đất rừng / đất đai", "Tôi có vấn đề về đất, ranh giới, sử dụng đất hoặc chuyển mục đích."],
      ["tree", "Khai thác / chặt cây", "Tôi muốn khai thác, mua bán hoặc đang gặp vấn đề liên quan đến cây, lâm sản."],
      ["shield", "Bảo vệ rừng", "Tôi cần xử lý việc phá rừng, xâm lấn, chăn thả hoặc bảo vệ rừng."],
      ["fire", "Cháy rừng / sự cố", "Tôi cần tìm hiểu trách nhiệm, quy định hoặc cách xử lý một sự cố."],
      ["document", "Hồ sơ / thủ tục", "Tôi không biết cần chuẩn bị giấy tờ hay thực hiện thủ tục nào."],
      ["message", "Tình huống khác", "Tôi chưa xác định được vấn đề và muốn được định hướng."],
    ],
  },
  {
    title: "Tình huống cụ thể hơn",
    subtitle: "Chọn mô tả gần nhất để hệ thống thu hẹp hướng tra cứu.",
    options: [
      ["search", "Tôi muốn biết quy định áp dụng", "Tìm nhóm văn bản và căn cứ nên đọc trước."],
      ["document", "Tôi cần chuẩn bị hồ sơ", "Xác định giấy tờ và thông tin nên chuẩn bị."],
      ["shield", "Tôi đang có tranh chấp / vi phạm", "Xác định các nội dung pháp lý cần kiểm tra và bằng chứng nên lưu."],
      ["bot", "Tôi chưa biết phải làm gì", "Đưa ra lộ trình tra cứu đơn giản từ đầu."],
    ],
  },
];

const RESULTS = {
  land: {
    title: "Tra cứu về đất rừng & sử dụng đất",
    text: "Bạn nên bắt đầu từ thông tin về loại đất, nguồn gốc sử dụng, hiện trạng rừng và mục đích sử dụng đang dự kiến.",
    topics: ["Phân loại đất và rừng", "Quyền và nghĩa vụ của người sử dụng", "Chuyển mục đích sử dụng", "Hồ sơ, thủ tục liên quan"],
    docs: "Tìm văn bản về đất đai và lâm nghiệp",
  },
  tree: {
    title: "Tra cứu về khai thác & lâm sản",
    text: "Trước khi thực hiện, nên xác định loại rừng, nguồn gốc cây/lâm sản và hình thức khai thác để đối chiếu điều kiện pháp luật.",
    topics: ["Khai thác rừng", "Lâm sản", "Nguồn gốc lâm sản", "Trách nhiệm của chủ rừng"],
    docs: "Tìm văn bản về khai thác rừng",
  },
  shield: {
    title: "Tra cứu về bảo vệ rừng",
    text: "Nếu liên quan đến chặt phá, lấn chiếm hoặc gây thiệt hại tài nguyên rừng, hãy ưu tiên xác định hành vi, khu vực và tình trạng pháp lý của khu rừng.",
    topics: ["Hành vi bị nghiêm cấm", "Trách nhiệm bảo vệ rừng", "Xử lý vi phạm", "Phòng cháy và chữa cháy rừng"],
    docs: "Tìm văn bản về bảo vệ rừng",
  },
  fire: {
    title: "Tra cứu về cháy rừng & sự cố",
    text: "Hệ thống giúp bạn xác định nhóm quy định cần đọc. Với sự cố đang diễn ra, hãy ưu tiên an toàn và liên hệ cơ quan có thẩm quyền tại địa phương.",
    topics: ["Phòng cháy, chữa cháy rừng", "Trách nhiệm của chủ rừng", "Thông báo và xử lý sự cố", "Thiệt hại và trách nhiệm"],
    docs: "Tìm văn bản về phòng cháy rừng",
  },
  document: {
    title: "Xác định hồ sơ & thủ tục cần tra cứu",
    text: "Bạn nên xác định cơ quan giải quyết, mục đích thực hiện và tình trạng giấy tờ hiện có trước khi chuẩn bị hồ sơ.",
    topics: ["Thành phần hồ sơ", "Trình tự thực hiện", "Cơ quan có thẩm quyền", "Thời hạn giải quyết"],
    docs: "Mở kho văn bản pháp luật",
  },
  message: {
    title: "Bạn chưa cần biết chính xác tên vấn đề",
    text: "Hãy bắt đầu bằng việc mô tả sự việc cho Lâm Luật AI. AI có thể giúp bạn chia nhỏ tình huống thành các nhóm pháp lý để tra cứu tiếp.",
    topics: ["Tóm tắt sự việc", "Xác định vấn đề pháp lý", "Tìm căn cứ", "Đặt lịch chuyên gia nếu cần"],
    docs: "Mở Trợ lý AI",
  },
};

export default function ProblemGuide() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState([]);
  const current = STEPS[step];
  const result = useMemo(() => RESULTS[answers[0]] || RESULTS.message, [answers]);

  const choose = (value) => {
    const next = [...answers];
    next[step] = value;
    setAnswers(next);
    if (step < STEPS.length - 1) setStep(step + 1);
  };
  const reset = () => {
    setAnswers([]);
    setStep(0);
  };

  return (
    <div className="problem-guide-page">
      <section className="guide-hero">
        <div className="container guide-hero-inner">
          <div>
            <span className="eyebrow dark">ĐỊNH HƯỚNG PHÁP LUẬT</span>
            <h1>Tôi đang gặp<br /><em>vấn đề gì?</em></h1>
            <p>Không cần biết tên điều luật. Hãy chọn tình huống gần với trường hợp của bạn, Lâm Luật sẽ gợi ý hướng tra cứu phù hợp.</p>
          </div>
        </div>
      </section>

      <main className="container guide-main">
        <div className="guide-progress">
          <span className="active" />
          <span className={step > 0 ? "active" : ""} />
          <span className={step > 1 ? "active" : ""} />
          <b>Bước {Math.min(step + 1, 2)}/2</b>
        </div>

        {step < STEPS.length ? (
          <section className="guide-card">
            <div className="guide-card-head">
              <span>0{step + 1}</span>
              <div>
                <h2>{current.title}</h2>
                <p>{current.subtitle}</p>
              </div>
            </div>
            <div className="guide-options">
              {current.options.map(([key, optTitle, desc]) => (
                <button
                  key={optTitle}
                  onClick={() =>
                    choose(
                      key === "tree" || key === "land" || key === "shield" || key === "fire" || key === "document" || key === "message"
                        ? key
                        : answers[0] || "message"
                    )
                  }
                >
                  <span className="guide-option-body">
                    <b>{optTitle}</b>
                    <small>{desc}</small>
                  </span>
                  <span className="guide-option-arrow">→</span>
                </button>
              ))}
            </div>
            {step > 0 && (
              <button className="guide-back" onClick={() => setStep(step - 1)}>
                ← Quay lại bước trước
              </button>
            )}
          </section>
        ) : null}

        {step >= STEPS.length && (
          <section className="guide-result">
            <div className="result-kicker">✓ Đã xác định hướng tra cứu</div>
            <h2>{result.title}</h2>
            <p className="result-lead">{result.text}</p>
            <div className="result-grid">
              <div>
                <span className="eyebrow dark">NÊN KIỂM TRA</span>
                <ul>
                  {result.topics.map((x) => (
                    <li key={x}>✓ {x}</li>
                  ))}
                </ul>
              </div>
              <div className="result-next">
                <span className="eyebrow dark">BƯỚC TIẾP THEO</span>
                <p>
                  Đây là định hướng tra cứu bước đầu. Bạn có thể mở kho văn bản hoặc đưa tình huống vào Trợ lý AI để đối chiếu điều khoản cụ thể.
                </p>
                <div className="result-actions">
                  <Link to="/documents" className="btn btn-primary">
                    {result.docs} →
                  </Link>
                  <Link to="/chatbot" className="btn btn-outline">
                    Hỏi Trợ lý AI →
                  </Link>
                </div>
              </div>
            </div>
            <button className="guide-restart" onClick={reset}>
              Làm lại từ đầu
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
