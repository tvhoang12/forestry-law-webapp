import React from "react";
import ChatIcon from "./ChatIcon";

export default function ChatProcedure({ procedure, renderInline }) {
  return (
    <section className="moc-procedure" aria-label={procedure.title}>
      <h3><ChatIcon name="layers" size={18} /> {procedure.title}</h3>
      <ol className="moc-procedure-steps">
        {procedure.steps.map(([title, description], index) => (
          <li key={title}>
            <span className="moc-procedure-number" aria-hidden="true">{index + 1}</span>
            <div>
              <h4>{title}</h4>
              <p>{renderInline(description, `step-${index}`)}</p>
            </div>
          </li>
        ))}
      </ol>
      {procedure.note && <p className="moc-procedure-note">{renderInline(procedure.note, "procedure-note")}</p>}
      {procedure.question && (
        <div className="moc-procedure-question">
          <ChatIcon name="message" size={19} />
          <div><strong>Để tra đúng trường hợp của bạn</strong><p>{procedure.question}</p></div>
        </div>
      )}
    </section>
  );
}
