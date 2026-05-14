import { useEffect, useMemo, useState } from "react";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Textarea } from "../components/ui/Field";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";
import InstructorPageFrame from "../components/instructor/InstructorPageFrame";

function roleTitle(role) {
  if (role === "learner") return "Learner";
  if (role === "instructor") return "Instructor";
  if (role === "employer") return "Employer";
  return "User";
}

function statusTone(status) {
  if (status === "answered") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "closed") return "bg-slate-100 text-slate-700 border-slate-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

export default function RoleSupportPage() {
  const { session } = useAuth();
  const role = session?.user?.role || "learner";
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeTab, setActiveTab] = useState("qa");
  const [form, setForm] = useState({ subject: "", question: "" });
  const [messageText, setMessageText] = useState("");

  const canSubmit = form.subject.trim().length >= 4 && form.question.trim().length >= 10;

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const { data } = await api.get("/support/my", { params: { page: 1, limit: 50 } });
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load your support requests.");
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    try {
      setMessagesLoading(true);
      const { data } = await api.get("/support/messages/my");
      setMessages(Array.isArray(data?.items) ? data.items : []);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load messages.");
    } finally {
      setMessagesLoading(false);
    }
  };

  useEffect(() => {
    load();
    loadMessages();
  }, []);

  const submit = async () => {
    if (!canSubmit) return;
    try {
      setSubmitting(true);
      setError("");
      await api.post("/support", {
        subject: form.subject.trim(),
        question: form.question.trim()
      });
      setForm({ subject: "", question: "" });
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to send your question.");
    } finally {
      setSubmitting(false);
    }
  };

  const openCount = useMemo(() => items.filter((x) => x.status === "open").length, [items]);
  const answeredCount = useMemo(() => items.filter((x) => x.status === "answered").length, [items]);
  const myId = Number(session?.user?.id || 0);

  const sendMessage = async () => {
    const content = messageText.trim();
    if (!content) return;
    try {
      setSendingMessage(true);
      setError("");
      await api.post("/support/messages/my", { content });
      setMessageText("");
      await loadMessages();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to send message.");
    } finally {
      setSendingMessage(false);
    }
  };

  const content = (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{roleTitle(role)} Q&A</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Two spaces are available: Q&A tickets and direct messages with admin.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="text-xs text-slate-500">Total requests</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900">{items.length}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-slate-500">Open</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700">{openCount}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-slate-500">Answered</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700">{answeredCount}</div>
        </Card>
      </div>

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
          <Card className="p-5">
            <div className="mb-3 text-sm font-semibold text-slate-900">Create Q&A ticket</div>
            <div className="grid gap-3">
              <Input
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                placeholder="Subject (e.g. Certificate issue, account support, track help)"
              />
              <Textarea
                rows={5}
                value={form.question}
                onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
                placeholder="Write your question with full details so admin can help quickly."
              />
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500">Only admin can answer Q&A tickets.</div>
                <Button onClick={submit} disabled={!canSubmit || submitting}>
                  {submitting ? (
                    <>
                      <Spinner size="sm" />
                      Sending...
                    </>
                  ) : (
                    "Send Q&A ticket"
                  )}
                </Button>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 text-sm font-semibold text-slate-900">Your Q&A tickets</div>
            {loading ? (
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <Spinner />
                Loading requests...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div>
            ) : items.length === 0 ? (
              <div className="text-sm text-slate-600">No Q&A tickets yet.</div>
            ) : (
              <div className="space-y-3">
                {items.map((ticket) => (
                  <div key={ticket.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900">{ticket.subject}</div>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusTone(ticket.status)}`}>
                        {ticket.status}
                      </span>
                    </div>
                    <div className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{ticket.question}</div>
                    {ticket.adminReply ? (
                      <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                        <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Admin reply</div>
                        <div className="mt-1 text-sm text-emerald-900 whitespace-pre-wrap">{ticket.adminReply}</div>
                      </div>
                    ) : (
                      <div className="mt-3 text-xs text-amber-700">Waiting for admin response.</div>
                    )}
                    <div className="mt-2 text-xs text-slate-500">
                      Sent {new Date(ticket.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card className="p-5">
          <div className="mb-3 text-sm font-semibold text-slate-900">Direct messages with admin</div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {messagesLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Spinner size="sm" />
                  Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-sm text-slate-600">No messages yet. Start the conversation below.</div>
              ) : (
                messages.map((msg) => {
                  const mine = Number(msg.senderId) === myId;
                  return (
                    <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-sky-600 text-white" : "bg-white border border-slate-200 text-slate-800"}`}>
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
          </div>
          <div className="mt-3 flex gap-2">
            <Textarea
              rows={2}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Message admin..."
            />
            <div className="flex items-end">
              <Button onClick={sendMessage} disabled={!messageText.trim() || sendingMessage}>
                {sendingMessage ? "Sending..." : "Send"}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );

  if (role === "employer") {
    return (
      <EmployerPageFrame
        title="Employer support"
        description="Use Q&A tickets and direct messages to resolve hiring workflow, posting, and candidate management issues."
        badge="Support"
        stats={[
          { label: "Total requests", value: items.length },
          { label: "Open", value: openCount },
          { label: "Answered", value: answeredCount }
        ]}
      >
        {content}
      </EmployerPageFrame>
    );
  }

  if (role === "instructor") {
    return (
      <InstructorPageFrame
        title="Instructor support"
        description="Manage teaching support tickets and direct admin messages for grading, content generation, and learner management."
        badge="Support"
        stats={[
          { label: "Total requests", value: items.length },
          { label: "Open", value: openCount },
          { label: "Answered", value: answeredCount }
        ]}
      >
        {content}
      </InstructorPageFrame>
    );
  }

  return content;
}
