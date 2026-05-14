import { useEffect, useState } from "react";
import api from "../services/api";
import Spinner from "../components/ui/Spinner";
import { useToast } from "../components/ui/Toast.jsx";

function CertificatePreviewCard({ title, subtitle }) {
  return (
    <div
      className="relative aspect-[11/8] w-full max-w-[min(100%,280px)] shrink-0 overflow-hidden rounded-xl shadow-lg shadow-emerald-900/25 ring-[1.5px] ring-slate-200/95 sm:max-w-[300px]"
      title="Landscape certificate preview"
    >
      <div className="flex h-full min-h-[120px]" aria-hidden>
        <div className="relative w-[38%] bg-gradient-to-b from-black via-slate-950 to-emerald-950">
          <div className="absolute inset-0 opacity-35 [background-image:radial-gradient(circle,rgba(255,255,255,0.1)_0,transparent_55%)]" />
          <div className="absolute inset-2 flex flex-col items-center justify-center border border-white/20">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/70 text-[11px] font-bold tracking-tighter text-white">
              TB
            </div>
            <div className="mt-4 text-[6px] font-bold uppercase leading-tight tracking-widest text-emerald-100/90">
              TalentBridge
            </div>
          </div>
        </div>
        <div className="relative flex flex-1 flex-col bg-[#fafaf9] px-3 py-2.5 ring-1 ring-slate-200/70">
          <div className="flex items-start justify-between gap-1">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Certificate</p>
              <p className="text-[8px] font-bold text-emerald-700">Certified</p>
              <div className="mt-1 h-px w-10 bg-emerald-600/80" />
            </div>
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border-2 border-amber-600/90 bg-amber-50/90 text-[5px] font-bold leading-none text-amber-900 text-center">
              ORIG CERT
            </div>
          </div>
          <p className="mt-2 truncate text-[7px] font-bold uppercase tracking-[0.12em] text-slate-500">Of completion</p>
          <p className="mt-1 flex-1 text-[11px] font-bold leading-snug text-emerald-800 line-clamp-3">{title || "Course certificate"}</p>
          {subtitle ? (
            <p className="mt-2 truncate border-t border-slate-200/80 pt-1 font-mono text-[8px] font-semibold uppercase text-slate-500">
              {subtitle}
            </p>
          ) : (
            <div className="mt-3 flex gap-1">
              <span className="h-3 flex-1 rounded-sm bg-emerald-600/75" />
              <span className="h-3 w-4 rounded-sm bg-black/85" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LearnerCertificatesPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get("/me/certificates");
        if (!alive) return;
        setItems(res.data.items || []);
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load certificates");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ variant: "success", title: "Copied", message: "Certificate hash copied" });
    } catch {
      toast.push({ variant: "error", title: "Copy failed" });
    }
  };

  const getVerificationUrl = (hash) =>
    `${String(api.defaults.baseURL || "").replace(/\/$/, "")}/certificates/verify/${encodeURIComponent(hash)}`;

  const downloadCertificate = async (cert) => {
    try {
      const res = await api.get(`/me/certificates/${cert.id}/pdf`, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `certificate-${String(cert?.certificateId || cert.id)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      toast.push({ variant: "error", title: "Download failed", message: e?.response?.data?.message || e.message });
    }
  };

  const shareCertificate = async (cert) => {
    const verifyUrl = getVerificationUrl(cert?.uniqueHashId || "");
    const shareText = `My TalentBridge certificate: ${cert?.trackTitle || cert?.certificateId || "Certificate"} (${verifyUrl})`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "TalentBridge Certificate",
          text: shareText,
          url: verifyUrl
        });
      } else {
        await navigator.clipboard.writeText(shareText);
        toast.push({ variant: "success", title: "Copied", message: "Certificate share link copied." });
      }
    } catch {
      toast.push({ variant: "error", title: "Share failed" });
    }
  };

  const filtered = items.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      String(c.trackTitle || "").toLowerCase().includes(q) ||
      String(c.certificateId || "").toLowerCase().includes(q) ||
      String(c.instructorName || "").toLowerCase().includes(q)
    );
  });

  const uniqInstructors = new Set(items.map((x) => x.instructorName).filter(Boolean)).size;

  return (
    <div className="min-h-[60vh] space-y-8">
      <div className="relative overflow-hidden rounded-3xl border border-emerald-800/25 bg-gradient-to-br from-emerald-900 via-emerald-700 to-teal-800 px-5 py-8 text-white shadow-xl shadow-emerald-900/25 sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,rgba(255,255,255,0.22),transparent_40%),radial-gradient(circle_at_90%_10%,rgba(251,191,36,0.18),transparent_35%)]" aria-hidden />
        <div className="relative max-w-3xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-emerald-100/95">Achievement</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Your certificates</h1>
          <p className="mt-4 max-w-2xl text-[15px] font-medium leading-relaxed text-emerald-50/95">
            Official completion credentials with a framed cover layout in your downloads. Share the verification link — each certificate includes a tamper‑evident hash.
          </p>
        </div>
      </div>

      {!loading && !error ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Earned</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{items.length}</div>
            <div className="mt-1 text-xs font-medium text-slate-500">Certificates</div>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Latest</div>
            <div className="mt-2 text-lg font-bold text-slate-900">
              {items[0]?.createdAt ? new Date(items[0].createdAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric"
              }) : "—"}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500">Issue date</div>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Instructors</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{uniqInstructors}</div>
            <div className="mt-1 text-xs font-medium text-slate-500">Signatories</div>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Verified</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">{filtered.length}</div>
            <div className="mt-1 text-xs font-medium text-slate-500">Visible now</div>
          </div>
        </div>
      ) : null}

      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-lg shadow-slate-200/50 ring-1 ring-slate-900/[0.04] sm:p-6">
        {!loading && !error ? (
          <div className="mb-6">
            <label className="sr-only" htmlFor="cert-search">
              Search certificates
            </label>
            <input
              id="cert-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by track, certificate ID, or instructor…"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/90 px-4 text-[15px] font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/15"
            />
          </div>
        ) : null}

        {loading ? (
          <div className="flex flex-col items-center gap-4 py-16 text-slate-600">
            <Spinner />
            <span className="text-sm font-medium">Loading your certificates…</span>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">{error}</div>
        ) : filtered.length ? (
          <ul className="space-y-5">
            {filtered.map((c) => (
              <li key={c.id}>
                <article className="group overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/90 shadow-md transition hover:border-emerald-200/90 hover:shadow-lg hover:shadow-emerald-900/[0.07]">
                  <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-stretch sm:gap-8 sm:p-6">
                    <CertificatePreviewCard
                      title={c.trackTitle || c.certificateId || "Course completion"}
                      subtitle={c.certificateId ? String(c.certificateId) : undefined}
                    />
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-bold leading-snug text-slate-900 sm:text-[1.35rem]">
                            {c.trackTitle || c.certificateId || "Certificate"}
                          </h2>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-900 ring-1 ring-emerald-200/90">
                            Verified
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-medium text-slate-600">
                          Issued{" "}
                          <time dateTime={c.createdAt ? new Date(c.createdAt).toISOString() : undefined}>
                            {c.createdAt
                              ? new Date(c.createdAt).toLocaleString(undefined, {
                                  dateStyle: "medium",
                                  timeStyle: "short"
                                })
                              : "—"}
                          </time>
                        </p>
                        <dl className="mt-4 grid gap-2 text-sm font-medium text-slate-700 sm:grid-cols-2">
                          <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2.5 shadow-sm ring-1 ring-slate-900/[0.03]">
                            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Learner</dt>
                            <dd className="mt-0.5 truncate">{c.learnerName || "—"}</dd>
                          </div>
                          <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2.5 shadow-sm ring-1 ring-slate-900/[0.03]">
                            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Instructor</dt>
                            <dd className="mt-0.5 truncate">{c.instructorName || "—"}</dd>
                          </div>
                          <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2.5 shadow-sm ring-1 ring-slate-900/[0.03] sm:col-span-2">
                            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Certificate ID</dt>
                            <dd className="mt-0.5 font-mono text-[13px] text-slate-800">{c.certificateId || "—"}</dd>
                          </div>
                        </dl>
                        <details className="mt-4 rounded-xl border border-slate-200 bg-white px-3 py-2">
                          <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-slate-500">
                            Verification hash
                          </summary>
                          <p className="mt-2 break-all font-mono text-[11px] leading-relaxed text-slate-600">{c.uniqueHashId}</p>
                        </details>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="inline-flex h-11 items-center rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 text-sm font-bold text-white shadow-md shadow-emerald-900/20 transition hover:brightness-[1.05] active:brightness-[0.98]"
                          onClick={() => downloadCertificate(c)}
                        >
                          Download PDF
                        </button>
                        <button
                          type="button"
                          className="inline-flex h-11 items-center rounded-xl border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50/50"
                          onClick={() => shareCertificate(c)}
                        >
                          Share
                        </button>
                        <button
                          type="button"
                          className="inline-flex h-11 items-center rounded-xl border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50"
                          onClick={() => copy(c.uniqueHashId)}
                        >
                          Copy hash
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-14 text-center">
            <div className="text-4xl">🏅</div>
            <p className="mx-auto mt-4 max-w-md text-[15px] font-medium leading-relaxed text-slate-600">
              {query ? "No certificates match your search." : "No completed‑course certificates yet. Finish a track that issues credentials to unlock your portfolio here."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
