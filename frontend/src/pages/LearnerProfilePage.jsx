import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Label, Textarea } from "../components/ui/Field";
import { computeProfileCompletion } from "../services/learnerInsights";

export default function LearnerProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [twoFactor, setTwoFactor] = useState({
    loading: true,
    enabled: false,
    hasSecret: false,
    secretMasked: "",
    qrCodeDataUrl: "",
    secret: "",
    setupOpen: false,
    code: "",
    busy: false,
    unsupported: false
  });
  const [form, setForm] = useState({
    name: "",
    careerGoal: "",
    interestedTrack: "",
    currentLevel: "beginner",
    linkedinUrl: "",
    githubUrl: "",
    bio: ""
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const { data } = await api.get("/me/profile");
        if (!alive) return;
        const profile = data?.profile || {};
        setForm({
          name: data?.name || "",
          careerGoal: profile?.careerGoal || "",
          interestedTrack: profile?.interestedTrack || "",
          currentLevel: profile?.currentLevel || "beginner",
          linkedinUrl: profile?.linkedinUrl || "",
          githubUrl: profile?.githubUrl || "",
          bio: profile?.bio || ""
        });
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load profile");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get("/me/2fa");
        if (!alive) return;
        setTwoFactor((prev) => ({
          ...prev,
          loading: false,
          enabled: Boolean(data?.enabled),
          hasSecret: Boolean(data?.hasSecret),
          secretMasked: String(data?.secretMasked || ""),
          unsupported: Boolean(data?.unsupported)
        }));
      } catch {
        if (!alive) return;
        setTwoFactor((prev) => ({ ...prev, loading: false }));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const saveProfile = async () => {
    try {
      setSaving(true);
      setError("");
      setMessage("");
      await api.put("/me/profile", {
        name: form.name.trim(),
        profile: {
          careerGoal: form.careerGoal.trim(),
          interestedTrack: form.interestedTrack.trim(),
          currentLevel: form.currentLevel,
          linkedinUrl: form.linkedinUrl.trim(),
          githubUrl: form.githubUrl.trim(),
          bio: form.bio.trim()
        }
      });
      setMessage("Profile updated.");
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const profileCompletion = computeProfileCompletion(form, form.name);

  const beginTwoFactorSetup = async () => {
    try {
      setTwoFactor((prev) => ({ ...prev, busy: true }));
      setError("");
      setMessage("");
      const { data } = await api.post("/me/2fa/setup");
      setTwoFactor((prev) => ({
        ...prev,
        busy: false,
        setupOpen: true,
        hasSecret: true,
        enabled: false,
        qrCodeDataUrl: String(data?.qrCodeDataUrl || ""),
        secret: String(data?.secret || ""),
        secretMasked: String(data?.secretMasked || ""),
        code: ""
      }));
      setMessage("Scan the QR in your authenticator app, then enter the code to enable 2FA.");
    } catch (e) {
      setTwoFactor((prev) => ({ ...prev, busy: false }));
      setError(e?.response?.data?.message || e.message || "Could not start 2FA setup");
    }
  };

  const confirmTwoFactorEnable = async () => {
    try {
      setTwoFactor((prev) => ({ ...prev, busy: true }));
      setError("");
      setMessage("");
      await api.post("/me/2fa/enable", { code: String(twoFactor.code || "").trim() });
      setTwoFactor((prev) => ({
        ...prev,
        busy: false,
        enabled: true,
        setupOpen: false,
        qrCodeDataUrl: "",
        secret: "",
        code: ""
      }));
      setMessage("Two-factor authentication is now enabled.");
    } catch (e) {
      setTwoFactor((prev) => ({ ...prev, busy: false }));
      setError(e?.response?.data?.message || e.message || "Could not enable 2FA");
    }
  };

  const disableTwoFactorNow = async () => {
    try {
      setTwoFactor((prev) => ({ ...prev, busy: true }));
      setError("");
      setMessage("");
      await api.post("/me/2fa/disable", { code: String(twoFactor.code || "").trim() });
      setTwoFactor((prev) => ({
        ...prev,
        busy: false,
        enabled: false,
        hasSecret: false,
        setupOpen: false,
        secret: "",
        secretMasked: "",
        qrCodeDataUrl: "",
        code: ""
      }));
      setMessage("Two-factor authentication disabled.");
    } catch (e) {
      setTwoFactor((prev) => ({ ...prev, busy: false }));
      setError(e?.response?.data?.message || e.message || "Could not disable 2FA");
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-900/25 bg-gradient-to-r from-emerald-800 via-green-700 to-emerald-800 px-5 py-5 text-white shadow-lg shadow-emerald-900/20">
        <h1 className="text-2xl font-bold tracking-tight">Profile</h1>
        <p className="mt-1 max-w-3xl text-sm text-emerald-50/95">
          Keep your learner profile updated so recommendations and AI guidance stay relevant.
        </p>
      </div>

      <Card className="p-5 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04]">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading profile…
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Profile</div>
                <div className="mt-2 text-2xl font-bold text-emerald-900">{profileCompletion}%</div>
                <div className="mt-1 text-xs text-emerald-700/85">Completion</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Career goal</div>
                <div className="mt-2 text-2xl font-bold text-slate-900">{form.careerGoal.trim() ? "✓" : "—"}</div>
                <div className="mt-1 text-xs text-slate-500">Set</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Track</div>
                <div className="mt-2 truncate text-base font-bold text-slate-900">{form.interestedTrack || "Not set"}</div>
                <div className="mt-1 text-xs text-slate-500">Interest</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Level</div>
                <div className="mt-2 text-xl font-bold capitalize text-slate-900">{form.currentLevel || "beginner"}</div>
                <div className="mt-1 text-xs text-slate-500">Current</div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Completion progress</div>
              <div className="mt-2 h-2.5 rounded-full bg-emerald-100">
                <div className="h-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 transition-all" style={{ width: `${profileCompletion}%` }} />
              </div>
            </div>

            <div>
              <Label htmlFor="name">Full name</Label>
              <div className="mt-2">
                <Input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
            </div>

            <div>
              <Label htmlFor="careerGoal">Career goal</Label>
              <div className="mt-2">
                <Textarea
                  id="careerGoal"
                  rows={4}
                  value={form.careerGoal}
                  onChange={(e) => setForm((f) => ({ ...f, careerGoal: e.target.value }))}
                  placeholder="e.g. Become a junior backend engineer in 6 months"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="interestedTrack">Interested track</Label>
                <div className="mt-2">
                  <Input
                    id="interestedTrack"
                    value={form.interestedTrack}
                    onChange={(e) => setForm((f) => ({ ...f, interestedTrack: e.target.value }))}
                    placeholder="Java, Spring, SQL"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="currentLevel">Current level</Label>
                <div className="mt-2">
                  <select
                    id="currentLevel"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-sky-500/70 focus:ring-2 focus:ring-sky-500/20"
                    value={form.currentLevel}
                    onChange={(e) => setForm((f) => ({ ...f, currentLevel: e.target.value }))}
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="linkedinUrl">LinkedIn URL</Label>
                <div className="mt-2">
                  <Input
                    id="linkedinUrl"
                    value={form.linkedinUrl}
                    onChange={(e) => setForm((f) => ({ ...f, linkedinUrl: e.target.value }))}
                    placeholder="https://www.linkedin.com/in/your-profile"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="githubUrl">GitHub URL</Label>
                <div className="mt-2">
                  <Input
                    id="githubUrl"
                    value={form.githubUrl}
                    onChange={(e) => setForm((f) => ({ ...f, githubUrl: e.target.value }))}
                    placeholder="https://github.com/your-handle"
                  />
                </div>
              </div>
            </div>

            <div>
              <Label htmlFor="bio">Short bio</Label>
              <div className="mt-2">
                <Textarea
                  id="bio"
                  rows={3}
                  value={form.bio}
                  onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="Tell mentors and employers about your learning focus."
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">Two-factor authentication (Authenticator app)</div>
                  <div className="mt-1 text-xs text-slate-600">
                    {twoFactor.enabled
                      ? "Enabled. Login now asks for your authenticator code."
                      : "Protect your account with a 6-digit authenticator code at login."}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                    twoFactor.enabled ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {twoFactor.loading ? "Checking…" : twoFactor.enabled ? "Enabled" : "Disabled"}
                </span>
              </div>

              {!twoFactor.unsupported ? (
                <div className="mt-4 space-y-3">
                  {twoFactor.setupOpen && twoFactor.qrCodeDataUrl ? (
                    <div className="rounded-xl border border-emerald-200 bg-white p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <img src={twoFactor.qrCodeDataUrl} alt="2FA QR code" className="h-32 w-32 rounded-lg border border-slate-200 bg-white p-2" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Manual secret</div>
                          <div className="mt-1 break-all rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-700">
                            {twoFactor.secret || twoFactor.secretMasked}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {(twoFactor.setupOpen || twoFactor.enabled) ? (
                    <div>
                      <Label htmlFor="twoFactorCodeProfile">Authenticator code</Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Input
                          id="twoFactorCodeProfile"
                          type="text"
                          inputMode="numeric"
                          placeholder="123456"
                          value={twoFactor.code}
                          onChange={(e) =>
                            setTwoFactor((prev) => ({ ...prev, code: e.target.value.replace(/[^\d]/g, "").slice(0, 8) }))
                          }
                          className="max-w-[220px]"
                        />
                        {twoFactor.setupOpen ? (
                          <Button onClick={confirmTwoFactorEnable} disabled={twoFactor.busy || String(twoFactor.code || "").length < 6}>
                            {twoFactor.busy ? "Enabling…" : "Enable 2FA"}
                          </Button>
                        ) : null}
                        {twoFactor.enabled ? (
                          <Button variant="secondary" onClick={disableTwoFactorNow} disabled={twoFactor.busy || String(twoFactor.code || "").length < 6}>
                            {twoFactor.busy ? "Disabling…" : "Disable 2FA"}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {!twoFactor.enabled && !twoFactor.setupOpen ? (
                    <Button variant="secondary" onClick={beginTwoFactorSetup} disabled={twoFactor.busy || twoFactor.loading}>
                      {twoFactor.busy ? "Preparing…" : "Set up authenticator app"}
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  2FA is not available yet on this server schema. Please ask admin to restart backend and apply latest schema migration.
                </div>
              )}
            </div>

            {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
            {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{message}</div> : null}

            <div className="pt-2">
              <Button onClick={saveProfile} disabled={saving}>
                {saving ? (
                  <>
                    <Spinner size="sm" />
                    Saving…
                  </>
                ) : (
                  "Save profile"
                )}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
