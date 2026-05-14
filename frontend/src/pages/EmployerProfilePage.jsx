import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";
import { Input, Label, Textarea, Select } from "../components/ui/Field";
import EmployerPageFrame from "../components/employer/EmployerPageFrame";

export default function EmployerProfilePage() {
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
    companyName: "",
    companySize: "",
    hiringFocus: ""
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get("/me/profile");
        if (!alive) return;
        const p = data?.profile || {};
        setForm({
          name: data?.name || "",
          companyName: p.companyName || "",
          companySize: p.companySize || "",
          hiringFocus: p.hiringFocus || ""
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

  const save = async () => {
    try {
      setSaving(true);
      setError("");
      setMessage("");
      await api.put("/me/profile", {
        name: form.name.trim(),
        profile: {
          companyName: form.companyName.trim(),
          companySize: form.companySize,
          hiringFocus: form.hiringFocus.trim()
        }
      });
      setMessage("Profile updated.");
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const completion = Math.round(
    ([form.name, form.companyName, form.companySize, form.hiringFocus].filter((x) => String(x || "").trim()).length / 4) * 100
  );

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
    <EmployerPageFrame
      title="Employer profile"
      description="Present your company clearly so candidates and the platform can better match hiring needs."
      badge="Profile"
      stats={[
        { label: "Profile completion", value: `${completion}%` },
        { label: "Company", value: form.companyName ? "Configured" : "Missing" },
        { label: "2FA", value: twoFactor.loading ? "Checking..." : twoFactor.enabled ? "Enabled" : "Disabled" }
      ]}
    >
      <Card className="p-5 shadow-md shadow-slate-200/60 ring-1 ring-slate-900/[0.04]">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Spinner />
            Loading profile...
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Profile progress</div>
              <div className="mt-2 h-2.5 rounded-full bg-emerald-100">
                <div className="h-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-green-500 transition-all" style={{ width: `${completion}%` }} />
              </div>
            </div>
            <div>
              <Label htmlFor="name">Name</Label>
              <div className="mt-2">
                <Input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label htmlFor="companyName">Company name</Label>
              <div className="mt-2">
                <Input
                  id="companyName"
                  value={form.companyName}
                  onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="companySize">Company size</Label>
              <div className="mt-2">
                <Select
                  id="companySize"
                  value={form.companySize}
                  onChange={(e) => setForm((f) => ({ ...f, companySize: e.target.value }))}
                >
                  <option value="">Select size</option>
                  <option value="1-50">1-50</option>
                  <option value="51-200">51-200</option>
                  <option value="201+">201+</option>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="hiringFocus">Hiring focus</Label>
              <div className="mt-2">
                <Textarea
                  id="hiringFocus"
                  rows={4}
                  value={form.hiringFocus}
                  onChange={(e) => setForm((f) => ({ ...f, hiringFocus: e.target.value }))}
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
                      : "Protect your employer account with a 6-digit authenticator code at login."}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                    twoFactor.enabled ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {twoFactor.loading ? "Checking..." : twoFactor.enabled ? "Enabled" : "Disabled"}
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
                      <Label htmlFor="twoFactorCodeProfileEmployer">Authenticator code</Label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Input
                          id="twoFactorCodeProfileEmployer"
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
                            {twoFactor.busy ? "Enabling..." : "Enable 2FA"}
                          </Button>
                        ) : null}
                        {twoFactor.enabled ? (
                          <Button variant="secondary" onClick={disableTwoFactorNow} disabled={twoFactor.busy || String(twoFactor.code || "").length < 6}>
                            {twoFactor.busy ? "Disabling..." : "Disable 2FA"}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  {!twoFactor.enabled && !twoFactor.setupOpen ? (
                    <Button variant="secondary" onClick={beginTwoFactorSetup} disabled={twoFactor.busy || twoFactor.loading}>
                      {twoFactor.busy ? "Preparing..." : "Set up authenticator app"}
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  2FA is not available yet on this server schema. Please restart backend and apply latest schema migration.
                </div>
              )}
            </div>
            {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
            {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{message}</div> : null}
            <div>
              <Button onClick={save} disabled={saving}>
                {saving ? "Saving..." : "Save profile"}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </EmployerPageFrame>
  );
}
