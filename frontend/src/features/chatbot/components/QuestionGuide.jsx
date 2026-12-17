import React, { useEffect, useRef, useState } from "react";
import { normalizeSearch } from "../../documents/documentsModel";
import ChatIcon from "./ChatIcon";

const situations = [
  { id: "other", label: "Tình huống khác", detail: "Việc bạn dự định thực hiện", example: "Ví dụ: Nhận giao khoán bảo vệ rừng", question: "Tình huống sau chịu sự điều chỉnh của quy định nào?" },
  { id: "harvest", label: "Khai thác gỗ", detail: "Nguồn gốc và quy mô khai thác", example: "Ví dụ: Keo do hộ gia đình tự trồng, 2 ha", question: "Việc khai thác gỗ trong tình huống sau cần điều kiện và hồ sơ gì?" },
  { id: "conversion", label: "Chuyển mục đích sử dụng rừng", detail: "Diện tích và mục đích sử dụng mới", example: "Ví dụ: 1 ha để làm đường vào khu sản xuất", question: "Việc chuyển mục đích sử dụng rừng sau đây cần điều kiện, thủ tục và thẩm quyền nào?" },
  { id: "protection", label: "Bảo vệ rừng", detail: "Hoạt động cần hỏi", example: "Ví dụ: Tổ chức tham quan trong phân khu phục hồi sinh thái", question: "Hoạt động sau được phép trong trường hợp nào theo quy định về bảo vệ rừng?" },
];

function inferTopic(draft) {
  const text = normalizeSearch(draft);
  if (text.includes("chuyen muc dich")) return "conversion";
  if (text.includes("khai thac")) return "harvest";
  if (text.includes("bao ve rung") || text.includes("dac dung")) return "protection";
  return "other";
}

export default function QuestionGuide({ draft, onApply }) {
  const dialog = useRef(null);
  const [topic, setTopic] = useState(() => inferTopic(draft));
  const [forest, setForest] = useState("");
  const [province, setProvince] = useState("");
  const [details, setDetails] = useState("");
  const situation = situations.find((item) => item.id === topic);

  useEffect(() => {
    const popup = dialog.current;
    if (!popup.open) popup.showModal();
  }, []);

  function apply(event) {
    event.preventDefault();
    const facts = [
      forest && `Loại rừng: ${forest}.`,
      province.trim() && `Địa phương: ${province.trim()}.`,
      details.trim() && `${situation.detail}: ${details.trim()}.`,
    ].filter(Boolean);
    const question = [draft.trim() || situation.question, ...facts, "Vui lòng dẫn điều, khoản áp dụng và nêu thông tin cần bổ sung nếu chưa đủ căn cứ."].join("\n");
    onApply(question);
  }

  return (
    <dialog ref={dialog} className="moc-session-dialog moc-question-guide" aria-labelledby="moc-guide-title"
      onClose={() => onApply(null)}>
      <form onSubmit={apply}>
        <header className="moc-guide-header">
          <div className="moc-page-icon"><ChatIcon name="sliders" size={24} /></div>
          <div>
            <h2 id="moc-guide-title">Soạn câu hỏi theo tình huống</h2>
            <p>Chọn việc cần làm và điền những gì bạn biết. Mộc sẽ ghép thành câu hỏi để bạn xem lại.</p>
          </div>
        </header>
        <label className="moc-dialog-field">Việc cần tra cứu
          <select value={topic} onChange={(event) => setTopic(event.target.value)} autoFocus>
            {situations.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div className="moc-guide-grid">
          <label className="moc-dialog-field">Loại rừng
            <select value={forest} onChange={(event) => setForest(event.target.value)}>
              <option value="">Chưa rõ</option>
              <option>Rừng đặc dụng</option><option>Rừng phòng hộ</option><option>Rừng sản xuất</option>
            </select>
          </label>
          <label className="moc-dialog-field">Tỉnh hoặc thành phố
            <input value={province} onChange={(event) => setProvince(event.target.value)} maxLength={80} placeholder="Ví dụ: Lâm Đồng" />
          </label>
        </div>
        <label className="moc-dialog-field">{situation.detail}
          <input value={details} onChange={(event) => setDetails(event.target.value)} maxLength={600} placeholder={situation.example} />
        </label>
        <div className="moc-dialog-actions">
          <button type="button" onClick={() => dialog.current.close()}>Hủy</button>
          <button type="submit" className="moc-dialog-save">Đưa vào câu hỏi</button>
        </div>
      </form>
    </dialog>
  );
}
