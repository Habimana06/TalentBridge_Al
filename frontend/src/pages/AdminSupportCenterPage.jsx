import { useEffect, useState } from "react";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Select, Textarea } from "../components/ui/Field";
import api from "../services/api";
import AdminPageFrame from "../components/admin/AdminPageFrame";

function statusBadge(status) {
  if (status === "answered") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "closed") return "bg-slate-100 text-slate-700 border-slate-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

export default function AdminSupportCenterPage() {
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [activeTab, setActiveTab] = useState("qa");
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [threads, setThreads] = useState([]);
  const [activeUserId, setActiveUserId] = useState(null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [adminMessageText, setAdminMessageText] = useState("");

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const { data } = await api.get("/support/admin/tickets", {
        params: { page: 1, limit: 100, q, role, status }
      });
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load support tickets.");
    } finally {
      setLoading(false);
    }
  };

  const loadThreads = async () => {
    try {
      setMessagesLoading(true);
      const { data } = await api.get("/support/admin/messages/threads");
      const nextThreads = Array.isArray(data?.items) ? data.items : [];
      setThreads(nextThreads);
      if (!activeUserId && nextThreads.length) setActiveUserId(nextThreads[0].userId);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load message threads.");
    } finally {
      setMessagesLoading(false);
    }
  };

  const loadMessagesForUser = async (userId) => {
    if (!userId) {
      setThreadMessages([]);
      return;
    }
    try {
      setMessagesLoading(true);
      const { data } = await api.get(`/support/admin/messages/${userId}`);
      setThreadMessages(Array.isArray(data?.items) ? data.items : []);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load messages.");
    } finally {
      setMessagesLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [q, role, status]);

  useEffect(() => {
    if (activeTab !== "messages") return;
    loadThreads();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "messages") return;
    loadMessagesForUser(activeUserId);
  }, [activeUserId, activeTab]);

  const reply = async (ticketId, nextStatus = "answered") => {
    const adminReply = String(drafts[ticketId] || "").trim();
    if (!adminReply) return;
    try {
      setSavingId(ticketId);
      await api.put(`/support/admin/tickets/${ticketId}/reply`, { adminReply, status: nextStatus });
      setDrafts((prev) => ({ ...prev, [ticketId]: "" }));
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to send reply.");
    } finally {
      setSavingId(null);
    }
  };

  const sendAdminMessage = async () => {
    const content = adminMessageText.trim();
    if (!content || !activeUserId) return;
    try {
      setSendingMessage(true);
      await api.post(`/support/admin/messages/${activeUserId}`, { content });
      setAdminMessageText("");
      await loadMessagesForUser(activeUserId);
      await loadThreads();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to send message.");
    } finally {
      setSendingMessage(false);
    }
  };

  const openCount = items.filter((x) => x.status === "open").length;
  const answeredCount = items.filter((x) => x.status === "answered").length;

  return (
    <AdminPageFrame
      title="Q&A and Messages Center"
      description="Handle support tickets and direct admin conversations for all platform roles."
      badge="Support Governance"
      stats={[
        { label: "Open tickets", value: openCount },
        { label: "Answered tickets", value: answeredCount },
        { label: "Message threads", value: threads.length },
        { label: "Active tab", value: activeTab === "qa" ? "Q&A" : "Messages" }
      ]}
    >

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("qa")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === "qa" ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          Q&A
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("messages")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === "messages" ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          Messages
        </button>
      </div>

      {activeTab === "qa" ? (
        <>
          <Card className="p-4">
            <div className="grid gap-3 md:grid-cols-4">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search subject, user, email..." />
              <Select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="">All roles</option>
                <option value="learner">Learner</option>
                <option value="instructor">Instructor</option>
                <option value="employer">Employer</option>
              </Select>
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All status</option>
                <option value="open">Open</option>
                <option value="answered">Answered</option>
                <option value="closed">Closed</option>
              </Select>
              <Button variant="secondary" onClick={load}>Refresh</Button>
            </div>
          </Card>

          <Card className="p-5">
            {loading ? (
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <Spinner />
                Loading support queue...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
            ) : items.length === 0 ? (
              <div className="text-sm text-slate-600">No Q&A tickets found.</div>
            ) : (
              <div className="space-y-4">
                {items.map((ticket) => (
                  <div key={ticket.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{ticket.subject}</div>
                        <div className="text-xs text-slate-500">
                          {ticket.requesterName} ({ticket.requesterRole}) · {ticket.requesterEmail}
                        </div>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusBadge(ticket.status)}`}>
                        {ticket.status}
                      </span>
                    </div>

                    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700 whitespace-pre-wrap">
                      {ticket.question}
                    </div>

                    {ticket.adminReply ? (
                      <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                        <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Current admin answer</div>
                        <div className="mt-1 text-sm text-emerald-900 whitespace-pre-wrap">{ticket.adminReply}</div>
                      </div>
                    ) : null}

                    <div className="mt-3 grid gap-2">
                      <Textarea
                        rows={4}
                        value={drafts[ticket.id] || ""}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))}
                        placeholder="Write admin answer..."
                      />
                      <div className="flex gap-2">
                        <Button onClick={() => reply(ticket.id, "answered")} disabled={savingId === ticket.id || !String(drafts[ticket.id] || "").trim()}>
                          {savingId === ticket.id ? "Saving..." : "Reply as answered"}
                        </Button>
                        <Button variant="secondary" onClick={() => reply(ticket.id, "closed")} disabled={savingId === ticket.id || !String(drafts[ticket.id] || "").trim()}>
                          Close with reply
                        </Button>
                      </div>
                    </div>

                    <div className="mt-2 text-xs text-slate-500">
                      Created {new Date(ticket.createdAt).toLocaleString()}
                      {ticket.repliedAt ? ` · Replied ${new Date(ticket.repliedAt).toLocaleString()}` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Card className="p-4">
            <div className="mb-3 text-sm font-semibold text-slate-900">Conversations</div>
            {messagesLoading && !threads.length ? (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Spinner size="sm" />
                Loading threads...
              </div>
            ) : !threads.length ? (
              <div className="text-sm text-slate-600">No message threads yet.</div>
            ) : (
              <div className="space-y-2">
                {threads.map((thread) => (
                  <button
                    type="button"
                    key={thread.userId}
                    onClick={() => setActiveUserId(thread.userId)}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                      Number(activeUserId) === Number(thread.userId)
                        ? "border-sky-300 bg-sky-50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">{thread.userName}</div>
                    <div className="text-xs capitalize text-slate-500">{thread.userRole}</div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="mb-3 text-sm font-semibold text-slate-900">Messages</div>
            {!activeUserId ? (
              <div className="text-sm text-slate-600">Select a conversation on the left.</div>
            ) : (
              <>
                <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                  {messagesLoading ? (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Spinner size="sm" />
                      Loading messages...
                    </div>
                  ) : !threadMessages.length ? (
                    <div className="text-sm text-slate-600">No messages in this conversation yet.</div>
                  ) : (
                    threadMessages.map((msg) => {
                      const mine = msg.senderRole === "admin";
                      return (
                        <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-sky-600 text-white" : "bg-white border border-slate-200 text-slate-800"}`}>
                            <div className="whitespace-pre-wrap">{msg.content}</div>
                            <div className={`mt-1 text-[11px] ${mine ? "text-sky-100" : "text-slate-500"}`}>
                              {new Date(msg.createdAt).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  <Textarea
                    rows={2}
                    value={adminMessageText}
                    onChange={(e) => setAdminMessageText(e.target.value)}
                    placeholder="Reply to this user..."
                  />
                  <div className="flex items-end">
                    <Button onClick={sendAdminMessage} disabled={!adminMessageText.trim() || sendingMessage}>
                      {sendingMessage ? "Sending..." : "Send"}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </AdminPageFrame>
  );
}
