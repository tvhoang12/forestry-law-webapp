import React, { useState } from "react";
import { Link } from "react-router-dom";
import { isDemoWorkspace } from "../workspaceBrand";
import { forestryTopics, internationalLibrary } from "../forestryGuides";
import ChatIcon from "./ChatIcon";
import mascot from "../assets/moc-scout.webp";

const domesticTopics = [
  forestryTopics.find(({ id }) => id === "carbon"),
  forestryTopics.find(({ id }) => id === "timber"),
  forestryTopics.find(({ id }) => id === "conversion"),
  {
    id: "classification",
    icon: "tree",
    title: "Phân loại rừng",
    question: "Rừng tự nhiên và rừng trồng được phân loại như thế nào theo mục đích sử dụng?",
  },
];

const internationalTopics = forestryTopics.filter((topic) => topic.international);

const demonstrationQuestions = {
  carbon: "Giả định Hợp tác xã Suối Mộc có dự án các-bon rừng trong một tỉnh. Đăng ký ở đâu và cần hồ sơ gì?",
  timber: "Giả định hộ An tự đầu tư rừng trồng keo sản xuất. Khai thác cần chuẩn bị hồ sơ gì?",
  conversion: "Giả định dự án cần chuyển mục đích sử dụng rừng sản xuất ở Lâm Đồng. Kiểm tra gì trước?",
  eudr: "Giả định Công ty Gỗ An Lâm chuẩn bị xuất đồ gỗ sang EU. Cần đối chiếu gì theo EUDR?",
};

export default function ChatWelcome() {
  return (
    <section className="moc-hero" aria-labelledby="moc-greeting">
      <div className="moc-hero-copy">
        <p className="moc-hero-label"><ChatIcon name="leaf" size={16} /> Trợ lý pháp luật lâm nghiệp</p>
        <h1 id="moc-greeting">Bạn muốn tra cứu<br className="moc-desktop-break" /> quy định nào?</h1>
        <p className="moc-hero-description">
          Đặt câu hỏi cho Mộc, rồi mở căn cứ pháp lý để tự đối chiếu.
        </p>
      </div>
      <div className="moc-hero-art">
        <img src={mascot} alt="Mộc, chú trâu gỗ cười tươi, đeo khăn đỏ và cầm kính lúp" width="800" height="800" fetchPriority="high" />
      </div>
    </section>
  );
}

export function ChatSuggestions({ onSuggest, disabled }) {
  const [international, setInternational] = useState(false);
  const topics = international ? internationalTopics : domesticTopics;
  return (
    <section className="moc-topics" aria-labelledby="moc-topics-heading">
      <div className="moc-topic-heading">
        <h2 id="moc-topics-heading">Câu hỏi và quy trình</h2>
        <div className="moc-topic-scope" role="group" aria-label="Phạm vi câu hỏi">
          <button type="button" aria-pressed={!international} onClick={() => setInternational(false)}>Việt Nam</button>
          <button type="button" aria-pressed={international} onClick={() => setInternational(true)}>Quốc tế</button>
        </div>
      </div>
      <div className="moc-topic-grid">
        {topics.map(({ id, icon, title, question }) => {
          const prompt = (isDemoWorkspace && demonstrationQuestions[id]) || question;
          return (
          <button type="button" className="moc-topic" key={id} onClick={() => onSuggest(prompt, id !== "classification")} disabled={disabled}>
            <span className={`moc-topic-icon moc-topic-icon-${icon}`}><ChatIcon name={icon} size={20} /></span>
            <ChatIcon name="arrowUpRight" size={16} className="moc-topic-arrow" />
            <strong>{title}</strong>
            <span className="moc-topic-description">{prompt}</span>
          </button>
          );
        })}
      </div>
      {international && <Link className="moc-international-link" to={internationalLibrary}>Mở tài liệu quốc tế <ChatIcon name="arrow" size={14} /></Link>}
    </section>
  );
}
