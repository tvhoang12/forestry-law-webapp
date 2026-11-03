import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";

const QUESTIONS = [
  { q: "Theo pháp luật lâm nghiệp, rừng được phân thành bao nhiêu loại theo mục đích sử dụng chủ yếu?", a: ["2 loại", "3 loại", "4 loại", "5 loại"], correct: 1, explain: "Ba loại cơ bản là rừng đặc dụng, rừng phòng hộ và rừng sản xuất." },
  { q: "Đâu là mục đích sử dụng chủ yếu của rừng đặc dụng?", a: ["Chủ yếu để khai thác gỗ", "Chủ yếu để bảo tồn thiên nhiên và các giá trị đặc biệt", "Chủ yếu để xây dựng khu dân cư", "Chủ yếu để nuôi trồng thủy sản"], correct: 1, explain: "Rừng đặc dụng gắn với bảo tồn thiên nhiên, hệ sinh thái, nguồn gen, nghiên cứu và các giá trị đặc biệt khác." },
  { q: "Hành vi nào dưới đây thuộc nhóm hành vi bị nghiêm cấm trong hoạt động lâm nghiệp?", a: ["Trồng rừng theo phương án hợp pháp", "Chăm sóc rừng trồng", "Chặt, phá, khai thác, lấn, chiếm rừng trái quy định", "Theo dõi diễn biến rừng"], correct: 2, explain: "Luật Lâm nghiệp quy định chặt, phá, khai thác, lấn, chiếm rừng trái quy định là hành vi bị nghiêm cấm." },
  { q: "Rừng phòng hộ được sử dụng chủ yếu để làm gì?", a: ["Bảo vệ nguồn nước, đất, hạn chế thiên tai và góp phần bảo vệ môi trường", "Chỉ để sản xuất gỗ", "Chỉ để xây dựng công trình", "Chỉ để nghiên cứu khoa học"], correct: 0, explain: "Chức năng chính của rừng phòng hộ là bảo vệ nguồn nước, đất, hạn chế thiên tai, điều hòa khí hậu và góp phần bảo vệ môi trường." },
  { q: "Trước khi tìm điều kiện khai thác một khu rừng, thông tin nào nên được xác định trước?", a: ["Màu xe vận chuyển", "Loại rừng và nguồn gốc lâm sản", "Tên người hàng xóm", "Số điện thoại của người bán"], correct: 1, explain: "Loại rừng, nguồn gốc và tình trạng pháp lý của lâm sản là những thông tin quan trọng để xác định quy định áp dụng." },
  { q: "Nếu chưa biết chính xác điều luật áp dụng cho một tình huống lâm nghiệp, cách tiếp cận nào phù hợp nhất?", a: ["Đoán theo kinh nghiệm", "Bỏ qua quy định", "Mô tả sự việc, xác định vấn đề pháp lý rồi tra cứu căn cứ", "Chỉ đọc tiêu đề văn bản"], correct: 2, explain: "Việc tách sự việc thành vấn đề pháp lý rồi tìm căn cứ giúp giảm nguy cơ áp dụng nhầm quy định." },
  { q: "Trong trường hợp cần hiểu một văn bản pháp luật cụ thể, nguồn nào trên cổng Lâm Luật nên được ưu tiên?", a: ["Tin nhắn truyền miệng", "Kho văn bản pháp luật và căn cứ được dẫn trong văn bản", "Bình luận trên mạng xã hội", "Một bài đăng không có nguồn"], correct: 1, explain: "Kho văn bản và căn cứ được dẫn là nền tảng phù hợp để kiểm tra nội dung trước khi đưa ra kết luận." }
];

const DEMO_LEADERBOARD = [
  { name: "Người rừng xanh", score: 700, avatar: "NR" },
  { name: "Pháp luật 24/7", score: 600, avatar: "PL" },
  { name: "Lâm nghiệp trẻ", score: 500, avatar: "LN" },
  { name: "Minh Anh", score: 400, avatar: "MA" },
  { name: "Học luật mỗi ngày", score: 300, avatar: "HL" }
];

export default function LegalQuiz() {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [finished, setFinished] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem("lam-luat-quiz-name") || "Bạn");
  const [submittedName, setSubmittedName] = useState(false);

  const score = useMemo(() => answers.reduce((s, value, i) => s + (value === QUESTIONS[i]?.correct ? 100 : 0), 0), [answers]);
  const best = Number(localStorage.getItem("lam-luat-quiz-best") || 0);
  const board = useMemo(() => {
    const savedName = localStorage.getItem("lam-luat-quiz-name");
    const savedScore = Number(localStorage.getItem("lam-luat-quiz-best") || 0);
    const custom = savedScore ? [{ name: savedName || "Bạn", score: savedScore, avatar: (savedName || "B").slice(0, 2).toUpperCase() }] : [];
    return [...DEMO_LEADERBOARD, ...custom].sort((a, b) => b.score - a.score).slice(0, 6);
  }, [finished, submittedName]);

  const start = () => { setStarted(true); setFinished(false); setIndex(0); setAnswers([]); setSelected(null); };
  const answer = (choice) => { if (selected !== null) return; setSelected(choice); };
  const next = () => {
    const nextAnswers = [...answers, selected]; setAnswers(nextAnswers);
    if (index === QUESTIONS.length - 1) {
      const finalScore = nextAnswers.reduce((s, value, i) => s + (value === QUESTIONS[i].correct ? 100 : 0), 0);
      if (finalScore > best) localStorage.setItem("lam-luat-quiz-best", String(finalScore));
      setFinished(true);
    } else { setIndex(index + 1); setSelected(null); }
  };
  const saveName = () => { const clean = name.trim() || "Bạn"; setName(clean); localStorage.setItem("lam-luat-quiz-name", clean); setSubmittedName(true); };

  return (
    <div className="quiz-page">
      <section className="quiz-hero">
        <div className="container quiz-hero-inner">
          <div>
            <span className="eyebrow dark">LÂM LUẬT CHALLENGE</span>
            <h1>Quiz pháp luật<br /><em>7 câu hỏi thử sức.</em></h1>
            <p>Kiểm tra nhanh kiến thức nền tảng về pháp luật lâm nghiệp. Mỗi câu trả lời đúng nhận 100 điểm.</p>
          </div>
          <div className="quiz-trophy">
            <b>700</b>
            <small>ĐIỂM TỐI ĐA</small>
          </div>
        </div>
      </section>

      <main className="container quiz-main">
        {!started && !finished && (
          <div className="quiz-start-layout">
            <section className="quiz-start-card">
              <span className="quiz-number">07 CÂU</span>
              <span className="eyebrow dark">BỘ CÂU HỎI NHANH</span>
              <h2>Bạn hiểu pháp luật lâm nghiệp đến đâu?</h2>
              <p>7 câu hỏi · khoảng 3 phút · không cần đăng nhập. Kết quả được lưu trên trình duyệt để bạn theo dõi thành tích.</p>
              <div className="quiz-rules">
                <div><span><b>100 điểm</b><small>Mỗi câu trả lời đúng</small></span></div>
                <div><span><b>7 câu</b><small>Không giới hạn thời gian</small></span></div>
                <div><span><b>Có giải thích</b><small>Xem căn cứ sau mỗi câu</small></span></div>
              </div>
              <button className="btn btn-primary quiz-start" onClick={start}>Bắt đầu làm bài →</button>
            </section>
            <Leaderboard board={board} />
          </div>
        )}

        {started && !finished && (
          <section className="quiz-question-card">
            <div className="quiz-topline">
              <span>CÂU {index + 1} / {QUESTIONS.length}</span>
              <b>{score} điểm</b>
            </div>
            <div className="quiz-progress">
              <span style={{ width: `${((index + 1) / QUESTIONS.length) * 100}%` }} />
            </div>
            <h2>{QUESTIONS[index].q}</h2>
            <div className="quiz-answers">
              {QUESTIONS[index].a.map((text, i) => (
                <button
                  key={text}
                  className={selected === i ? (i === QUESTIONS[index].correct ? "correct" : "wrong") : ""}
                  onClick={() => answer(i)}
                >
                  <span className="ans-letter">{String.fromCharCode(65 + i)}</span>
                  <span className="ans-text">{text}</span>
                  {selected !== null && i === QUESTIONS[index].correct && <span className="ans-status">✓ Đúng</span>}
                </button>
              ))}
            </div>
            {selected !== null && (
              <div className={`quiz-feedback ${selected === QUESTIONS[index].correct ? "ok" : "bad"}`}>
                <div>
                  <b>{selected === QUESTIONS[index].correct ? "✓ Chính xác!" : "✗ Chưa đúng."}</b>
                  <p>{QUESTIONS[index].explain}</p>
                </div>
              </div>
            )}
            <div className="quiz-footer">
              <span>Chọn đáp án để tiếp tục</span>
              <button className="btn btn-primary" disabled={selected === null} onClick={next}>
                {index === QUESTIONS.length - 1 ? "Xem kết quả →" : "Câu tiếp theo →"}
              </button>
            </div>
          </section>
        )}

        {finished && (
          <section className="quiz-result-layout">
            <div className="quiz-result-card">
              <span className="eyebrow dark">KẾT QUẢ CỦA BẠN</span>
              <div className="score-circle">
                <b>{score}</b>
                <small>/ 700</small>
              </div>
              <h2>{score >= 600 ? "Xuất sắc!" : score >= 400 ? "Rất tốt!" : score >= 200 ? "Có nền tảng!" : "Hãy thử lại nhé!"}</h2>
              <p>Bạn trả lời đúng <b>{score / 100}/7</b> câu. Hãy đối chiếu với kho văn bản để củng cố kiến thức thực tiễn.</p>
              <div className="name-save">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên hiển thị" />
                <button onClick={saveName}>Lưu bảng vàng</button>
              </div>
              <div className="result-actions">
                <button className="btn btn-primary" onClick={start}>Làm lại bài</button>
                <Link to="/documents" className="btn btn-outline">Tra cứu văn bản →</Link>
              </div>
            </div>
            <Leaderboard board={board} />
          </section>
        )}
      </main>
    </div>
  );
}

function Leaderboard({ board }) {
  return (
    <aside className="leaderboard-card">
      <div className="leaderboard-head">
        <div>
          <span className="eyebrow dark">BẢNG THÀNH TÍCH</span>
          <h2>Bảng xếp hạng</h2>
        </div>
      </div>
      <p>Thành tích của bạn được lưu và hiển thị trực tiếp tại đây.</p>
      <div className="leaderboard-list">
        {board.map((item, i) => (
          <div className={`leader-row rank-${i + 1}`} key={`${item.name}-${i}`}>
            <b className="rank">{i + 1}</b>
            <span className="rank-avatar">{item.avatar}</span>
            <span className="rank-name">{item.name}</span>
            <strong>{item.score}</strong>
          </div>
        ))}
      </div>
      <small className="leader-note">Điểm số cao hơn được xếp ưu tiên</small>
    </aside>
  );
}
