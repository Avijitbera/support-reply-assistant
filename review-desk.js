"use client";

import { useEffect, useMemo, useState } from "react";

const paths = {
  inbox: <><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 13h5l2 3h4l2-3h5"/></>,
  file: <><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v6h5M9 13h7M9 17h5"/></>,
  alert: <><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v4m0 3v.5"/></>,
  shield: <><path d="M12 3 20 6v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  refresh: <><path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5M4 16a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  ticket: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14" strokeDasharray="2 3"/></>,
  spark: <><path d="m12 2 2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3L12 2Z"/></>,
  edit: <><path d="m4 16 12-12 4 4L8 20H4v-4ZM14 6l4 4"/></>,
};
function Icon({ name, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
const labels = { draft_for_review: "Draft ready", human_review: "Human review", urgent_human_review: "Urgent", route_other: "Other team" };
const tone = { draft_for_review: "green", human_review: "amber", urgent_human_review: "red", route_other: "slate" };
const filters = [
  ["all", "All messages", "inbox"], ["draft_for_review", "Drafts ready", "file"],
  ["human_review", "Human review", "shield"], ["urgent_human_review", "Urgent", "alert"],
  ["route_other", "Other teams", "ticket"],
];
function time(value) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(value));
}
function prettyIntent(value) {
  return value.replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
}

export default function ReviewDesk({ initialMessages, snapshot }) {
  const [messages, setMessages] = useState(initialMessages);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("m05");
  const [reviews, setReviews] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    try { setReviews(JSON.parse(localStorage.getItem("kelvin-sample-reviews") || "{}")); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) { try { localStorage.setItem("kelvin-sample-reviews", JSON.stringify(reviews)); } catch {} }
  }, [reviews, loaded]);
  const counts = useMemo(() => Object.fromEntries(filters.map(([key]) => [key, key === "all" ? messages.length : messages.filter(m => m.action === key).length])), [messages]);
  const visible = messages.filter(m => (filter === "all" || m.action === filter) &&
    [m.subject, m.body, m.message_id, m.ticket_id, m.intent].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
  const current = visible.find(m => m.message_id === selected) ?? visible[0];
  const review = current && reviews[current.message_id];
  function chooseFilter(value) {
    setFilter(value); setEditing(false); setNotice("");
  }
  function markReviewed() {
    if (!current || (editing && !draft.trim())) return;
    setReviews(old => ({ ...old, [current.message_id]: { text: editing ? draft.trim() : current.draft, reviewedAt: new Date().toISOString() } }));
    setEditing(false); setNotice("Review saved in this browser. No email was sent.");
  }
  async function rerun() {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/inbox", { cache: "no-store" });
      if (!response.ok) throw new Error("Request failed");
      const data = await response.json();
      setMessages(data.messages); setNotice("Triage completed for " + data.messages.length + " sample messages.");
    } catch { setNotice("Could not refresh the sample. Please try again."); }
    finally { setBusy(false); }
  }
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brandmark"><Icon name="spark" size={24}/></div><div><strong>Kelvin</strong><span>Operations</span></div></div>
      <div className="side-label">WORKSPACE</div>
      <div className="workspace"><span className="workspace-icon">K</span><div><b>Customer support</b><small>Review workspace</small></div></div>
      <div className="side-label nav-label">INBOX QUEUES</div>
      <nav aria-label="Inbox queues">{filters.map(([key, label, icon]) =>
        <button key={key} className={"nav-item " + (filter === key ? "active" : "")} onClick={() => chooseFilter(key)}>
          <Icon name={icon} size={19}/><span>{label}</span><em>{counts[key]}</em>
        </button>)}</nav>
      <div className="side-bottom"><div className="avatar">KO</div><div><b>Operations team</b><small>Sample workspace</small></div></div>
    </aside>
    <main className="main">
      <div className="topbar"><div>Workspace <Icon name="chevron" size={14}/> <b>Support desk</b></div><span className="sample-pill"><i/> Sample data</span></div>
      <div className="content">
        <header className="page-head"><div><div className="eyebrow">CUSTOMER OPERATIONS</div><h1>Inbox review</h1><p>Review routed messages and verify reply drafts.</p></div>
          <button className="primary" onClick={rerun} disabled={busy}><Icon name="refresh" size={17}/>{busy ? "Running…" : "Run triage"}</button></header>
        <section className="metrics" aria-label="Inbox summary">
          {[["all","Total messages","inbox","blue"],["draft_for_review","Drafts ready","file","green"],["human_review","Human review","shield","amber"],["urgent_human_review","Urgent cases","alert","red"]].map(([key, label, icon, color]) =>
            <button className={"metric " + (filter === key ? "metric-selected" : "")} key={key} onClick={() => chooseFilter(key)}>
              <span className={"metric-icon " + color}><Icon name={icon}/></span><span className="metric-label">{label}</span><strong>{counts[key]}</strong>
            </button>)}
        </section>
        {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
        <section className="desk">
          <div className="list-pane">
            <div className="pane-head"><div><h2>Messages</h2><span>{visible.length} in view</span></div></div>
            <div className="search-wrap"><Icon name="search" size={18}/><input aria-label="Search messages" placeholder="Search messages or ticket ID" value={query} onChange={e => {setQuery(e.target.value); setEditing(false);}}/></div>
            <div className="message-list">{visible.length === 0 ? <p className="empty">No messages match this view.</p> : visible.map(m =>
              <button key={m.message_id} className={"message-row " + (current?.message_id === m.message_id ? "chosen" : "")}
                onClick={() => {setSelected(m.message_id); setEditing(false); setNotice("");}}>
                <div className="row-meta"><span>{m.message_id.toUpperCase()} · {time(m.received)}</span>{reviews[m.message_id] && <Icon name="check" size={15}/>}</div>
                <strong>{m.subject}</strong><div className="row-foot"><span className={"badge " + tone[m.action]}><i/>{labels[m.action]}</span><span className="ticket-id">{m.ticket_id || ""}</span></div>
              </button>)}</div>
          </div>
          <div className="detail-pane">{current ? <>
            <div className="detail-top"><span className="section-label">MESSAGE DETAILS</span><span className={"badge " + tone[current.action]}><i/>{labels[current.action]}</span></div>
            <h2 className="subject">{current.subject}</h2>
            <div className="detail-meta"><Icon name="clock" size={15}/> {time(current.received)} IST <span>·</span> {current.message_id.toUpperCase()}</div>
            <div className="email-body">{current.body}</div>
            <div className="divider"/>
            <div className="section-title"><Icon name="shield" size={19}/><h3>Routing decision</h3></div>
            <div className="decision"><div className="decision-grid"><div><small>Intent</small><b>{prettyIntent(current.intent)}</b></div><div><small>Ticket</small><b>{current.ticket_id || "No reference"}</b></div></div>
              <p>{current.reason}</p>{current.prior_message_ids.length > 0 && <p>Earlier messages: {current.prior_message_ids.join(", ")}</p>}</div>
            {current.ticket && <div className="ticket-strip"><Icon name="ticket" size={18}/><span>{current.ticket.product} · {prettyIntent(current.ticket.status)}</span></div>}
            <div className="divider"/>
            <div className="section-title"><Icon name="file" size={19}/><h3>Reply draft</h3></div>
            {current.draft ? <>
              {editing ? <textarea aria-label="Edit reply draft" value={draft} onChange={e => setDraft(e.target.value)} rows={5}/> :
                <div className="draft-box">{review?.text || current.draft}</div>}
              <p className="hint">Verify identity and the live ticket before sending.</p>
              <div className="actions">{editing ? <><button className="primary" onClick={markReviewed} disabled={!draft.trim()}>Save review</button><button className="secondary" onClick={() => setEditing(false)}>Cancel</button></> :
                <><button className="primary" onClick={markReviewed}><Icon name="check" size={17}/>{review ? "Review again" : "Mark reviewed"}</button>
                <button className="secondary" onClick={() => {setDraft(review?.text || current.draft); setEditing(true);}}><Icon name="edit" size={16}/> Edit draft</button></>}</div>
            </> : <div className="no-draft">No automated draft. This message needs the indicated team’s attention.
              <div className="actions"><button className="secondary" onClick={markReviewed}><Icon name="check" size={16}/>{review ? "Reviewed" : "Mark reviewed"}</button></div></div>}
            {review && <div className="reviewed"><Icon name="check" size={15}/> Reviewed in this browser</div>}
          </> : <p className="empty">Select a message to review its routing decision.</p>}</div>
        </section>
        <footer>Sample snapshot · {snapshot.slice(0,10)} <span>Review only · No emails sent</span></footer>
      </div>
    </main>
  </div>;
}
