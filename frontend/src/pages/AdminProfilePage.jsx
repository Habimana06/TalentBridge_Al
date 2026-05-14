import { useEffect, useState } from "react";
import api from "../services/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import { Input, Label } from "../components/ui/Field";
import AdminPageFrame from "../components/admin/AdminPageFrame";

export default function AdminProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ name: "", department: "", accessScope: "" });
  const [twoFactor, setTwoFactor] = useState({
    loading: true,
    enabled: false,
    setupOpen: false,
    qrCodeDataUrl: "",
    secret: "",
    code: "",
    busy: false
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const { data } = await api.get("/me/profile");
        if (!alive) return;
        setForm({
          name: data?.name || "",
          department: data?.profile?.department || "",
          accessScope: data?.profile?.accessScope || ""
        });
      } catch (e) {
        if (!alive) return;
        setError(e?.response?.data?.message || e.message || "Failed to load profile");
      } finally {
        if (!alive) return;
        setLoading(false);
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
        setTwoFactor((prev) => ({ ...prev, loading: false, enabled: Boolean(data?.enabled) }));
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
        name: form.name,
        profile: { department: form.department, accessScope: form.accessScope }
      });
      setMessage("Profile updated.");
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const startTwoFactorSetup = async () => {
    try {
      setTwoFactor((prev) => ({ ...prev, busy: true }));
      setError("");
      setMessage("");
      const { data } = await api.post("/me/2fa/setup");
      setTwoFactor((prev) => ({
        ...prev,
        busy: false,
        setupOpen: true,
        enabled: false,
        qrCodeDataUrl: String(data?.qrCodeDataUrl || ""),
        secret: String(data?.secret || ""),
        code: ""
      }));
      setMessage("Scan QR with authenticator app and confirm with a code.");
    } catch (e) {
      setTwoFactor((prev) => ({ ...prev, busy: false }));
      setError(e?.response?.data?.message || e.message || "Could not start 2FA setup");
    }
  };

  const confirmEnableTwoFactor = async () => {
    try {
      setTwoFactor((prev) => ({ ...prev, busy: true }));
      await api.post("/me/2fa/enable", { code: String(twoFactor.code || "").trim() });
      setTwoFactor((prev) => ({ ...prev, busy: false, enabled: true, setupOpen: false, qrCodeDataUrl: "", secret: "", code: "" }));
      setMessage("Two-factor authentication enabled.");
    } catch (e) {
      setTwoFactor((prev) => ({ ...prev, busy: false }));
      setError(e?.response?.data?.message || e.message || "Could not enable 2FA");
    }
  };

  const disableTwoFactor = async () => {
    try {
      setTwoFactor((prev) => ({ ...prev, busy: true }));
      await api.post("/me/2fa/disable", { code: String(twoFactor.code || "").trim() });
      setTwoFactor((prev) => ({ ...prev, busy: false, enabled: false, setupOpen: false, qrCodeDataUrl: "", secret: "", code: "" }));
      setMessage("Two-factor authentication disabled.");
    } catch (e) {
      setTwoFactor((prev) => ({ ...prev, busy: false }));
      setError(e?.response?.data?.message || e.message || "Could not disable 2FA");
    }
  };

  return (
    <AdminPageFrame
      title="Admin Profile"
      description="Manage your administrator identity, department metadata, and access scope notes."
      badge="Profile"
      stats={[
        { label: "Name", value: form.name || "-" },
        { label: "Department", value: form.department || "-" },
        { label: "Access scope", value: form.accessScope || "-" },
        { label: "2FA", value: twoFactor.loading ? "Checking..." : twoFactor.enabled ? "Enabled" : "Disabled" }
      ]}
    >
      <Card className="p-5">
        {loading ? (
          <div className="text-sm text-slate-600">Loading profile...</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="name">Name</Label>
              <div className="mt-2">
                <Input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label htmlFor="department">Department</Label>
              <div className="mt-2">
                <Input id="department" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} />
              </div>
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="scope">Access scope</Label>
              <div className="mt-2">
                <Input id="scope" value={form.accessScope} onChange={(e) => setForm((f) => ({ ...f, accessScope: e.target.value }))} />
              </div>
            </div>
            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">Two-factor authentication</div>
                  <div className="mt-1 text-xs text-slate-600">
                    {twoFactor.enabled
                      ? "Admin login now requires authenticator app code."
                      : "Secure admin login using an authenticator app code."}
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${twoFactor.enabled ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                  {twoFactor.enabled ? "Enabled" : "Disabled"}
                </span>
              </div>
              {twoFactor.setupOpen && twoFactor.qrCodeDataUrl ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-white p-3">
                  <img src={twoFactor.qrCodeDataUrl} alt="Authenticator QR code" className="h-28 w-28 rounded border border-slate-200 p-1" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase text-slate-500">Manual key</div>
                    <div className="mt-1 break-all rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs">{twoFactor.secret}</div>
                  </div>
                </div>
              ) : null}
              {(twoFactor.setupOpen || twoFactor.enabled) ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input
                    value={twoFactor.code}
                    onChange={(e) => setTwoFactor((prev) => ({ ...prev, code: e.target.value.replace(/[^\d]/g, "").slice(0, 8) }))}
                    placeholder="Authenticator code"
                    className="max-w-[220px]"
                  />
                  {twoFactor.setupOpen ? (
                    <Button onClick={confirmEnableTwoFactor} disabled={twoFactor.busy || String(twoFactor.code || "").length < 6}>
                      {twoFactor.busy ? "Enabling..." : "Enable 2FA"}
                    </Button>
                  ) : null}
                  {twoFactor.enabled ? (
                    <Button variant="secondary" onClick={disableTwoFactor} disabled={twoFactor.busy || String(twoFactor.code || "").length < 6}>
                      {twoFactor.busy ? "Disabling..." : "Disable 2FA"}
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="mt-3">
                  <Button variant="secondary" onClick={startTwoFactorSetup} disabled={twoFactor.busy || twoFactor.loading}>
                    {twoFactor.busy ? "Preparing..." : "Set up authenticator"}
                  </Button>
                </div>
              )}
            </div>
            {error ? <div className="md:col-span-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</div> : null}
            {message ? <div className="md:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{message}</div> : null}
            <div className="md:col-span-2">
              <Button onClick={save} disabled={saving || !form.name.trim()}>{saving ? "Saving..." : "Save profile"}</Button>
            </div>
          </div>
        )}
      </Card>
    </AdminPageFrame>
  );
}
