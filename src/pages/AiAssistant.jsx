import React, { useState, useRef } from 'react';
import { api } from '../lib/api';

export default function AiAssistant() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const logRef = useRef(null);

  const scrollDown = () => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const q = input;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setTimeout(scrollDown, 0);
    try {
      const res = await api('/ai/query', { method: 'POST', body: { question: q } });
      setMessages((prev) => [...prev, { role: 'ai', text: res.answer }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'ai', text: err.message }]);
    }
    setTimeout(scrollDown, 0);
  };

  return (
    <div className="grid">
      <div className="card span-12">
        <h3>Ask about your operations</h3>
        <div className="sub">Answers are scoped server-side to your role — you'll never see another team's data.</div>
        <div className="chat-log" ref={logRef}>
          {messages.length === 0 ? (
            <div className="empty">Try: "Who is overloaded this week?" or "What's overdue?"</div>
          ) : (
            messages.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.text}</div>)
          )}
        </div>
        <form onSubmit={onSubmit} className="row">
          <input placeholder="Ask a question…" required value={input} onChange={(e) => setInput(e.target.value)} />
          <button className="btn" style={{ flex: '0 0 auto' }}>Send</button>
        </form>
      </div>
    </div>
  );
}
