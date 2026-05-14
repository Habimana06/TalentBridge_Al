import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import Spinner from "../components/ui/Spinner";
import { Input, Label } from "../components/ui/Field";
import AuthSplitLayout from "../components/AuthSplitLayout";

const formWrap = {
  width: "100%",
  padding: "1.75rem 2rem",
  borderRadius: "20px",
  border: "1px solid rgba(15, 23, 42, 0.08)",
  background: "rgba(255, 255, 255, 0.82)",
  boxShadow: "0 8px 40px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255,255,255,0.95)",
  backdropFilter: "blur(10px)",
};

const heading = {
  fontFamily: "'Playfair Display', serif",
  fontSize: "28px",
  fontWeight: "700",
  color: "#0f172a",
  marginBottom: "6px",
  letterSpacing: "-0.02em",
};

const subheading = {
  fontSize: "14px",
  color: "rgba(71, 85, 105, 0.95)",
  marginBottom: "1.75rem",
  lineHeight: "1.5",
};

const submitBtn = {
  width: "100%",
  padding: "13px",
  borderRadius: "10px",
  border: "none",
  background: "linear-gradient(135deg, #d4aa50, #b8902a)",
  color: "#1a1408",
  fontFamily: "'DM Sans', sans-serif",
  fontWeight: "700",
  fontSize: "14px",
  letterSpacing: "0.04em",
  cursor: "pointer",
  transition: "opacity 0.2s, transform 0.1s, box-shadow 0.2s",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  boxShadow: "0 4px 14px rgba(184, 134, 11, 0.28)",
};

const submitBtnDisabled = {
  opacity: 0.55,
  cursor: "not-allowed",
  boxShadow: "none",
};

const errorBox = {
  padding: "10px 14px",
  borderRadius: "10px",
  border: "1px solid rgba(220, 80, 80, 0.25)",
  background: "rgba(254, 242, 242, 0.95)",
  fontSize: "13px",
  color: "#b91c1c",
  marginBottom: "1rem",
};

const footer = {
  marginTop: "1.25rem",
  textAlign: "center",
  fontSize: "13px",
  color: "rgba(71, 85, 105, 0.85)",
};

const footerLink = {
  color: "#9a7209",
  textDecoration: "none",
  fontWeight: "600",
};

const inputFocusClass =
  "focus:border-amber-600/70 focus:ring-2 focus:ring-amber-500/20 focus:ring-offset-0";

function safeRedirectPath(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const decoded = decodeURIComponent(raw);
    if (!decoded.startsWith("/") || decoded.startsWith("//")) return null;
    const pathOnly = decoded.split("?")[0];
    if (pathOnly === "/login" || pathOnly === "/register") return null;
    return decoded;
  } catch {
    return null;
  }
}

function dashboardPathByRole(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "instructor") return "/instructor/dashboard";
  if (role === "employer") return "/employer/dashboard";
  return "/dashboard";
}

export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromParam = searchParams.get("from");
  const registerHref = fromParam ? `/register?from=${encodeURIComponent(fromParam)}` : "/register";
  const requiresTwoFactor = Boolean(challengeToken);

  const completeLogin = (data) => {
    login(data);
    const next = safeRedirectPath(fromParam);
    navigate(next || dashboardPathByRole(data?.user?.role), { replace: true });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      setLoading(true);
      if (!requiresTwoFactor) {
        const { data } = await api.post("/auth/login", form);
        if (data?.requiresTwoFactor && data?.challengeToken) {
          setChallengeToken(String(data.challengeToken));
          setTwoFactorCode("");
          return;
        }
        completeLogin(data);
      } else {
        const { data } = await api.post("/auth/login-2fa", {
          challengeToken,
          code: twoFactorCode.trim()
        });
        completeLogin(data);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      leftHeadline="Pick up"
      leftHeadlineAccent="where you left off."
      leftSubtext="Access your role-based dashboard, AI tools, and learning tracks in one calm workspace."
      quote='"Clear navigation and role-aware tools made onboarding our team painless."'
      quoteAuthor="Marcus T. — Instructor"
      centerContentDesktop
    >
      <div style={formWrap}>
        <h1 style={heading}>Sign in</h1>
        <p style={subheading}>
          {requiresTwoFactor
            ? "Enter the 6-digit code from your authenticator app."
            : "Use the email and password for your account."}
        </p>

        <form onSubmit={onSubmit}>
          {!requiresTwoFactor ? (
            <>
              <div style={{ marginBottom: "1.1rem" }}>
                <Label htmlFor="email">Email</Label>
                <div style={{ marginTop: "7px" }}>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    autoComplete="email"
                    className={inputFocusClass}
                  />
                </div>
              </div>
              <div style={{ marginBottom: "1.25rem" }}>
                <Label htmlFor="password">Password</Label>
                <div style={{ marginTop: "7px" }}>
                  <Input
                    id="password"
                    placeholder="Your password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    autoComplete="current-password"
                    className={inputFocusClass}
                  />
                </div>
              </div>
            </>
          ) : (
            <div style={{ marginBottom: "1.25rem" }}>
              <Label htmlFor="twoFactorCode">Authenticator code</Label>
              <div style={{ marginTop: "7px" }}>
                <Input
                  id="twoFactorCode"
                  type="text"
                  inputMode="numeric"
                  placeholder="123456"
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
                  autoComplete="one-time-code"
                  className={inputFocusClass}
                />
              </div>
              <div style={{ marginTop: "10px", display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => {
                    setChallengeToken("");
                    setTwoFactorCode("");
                    setError("");
                  }}
                  style={{
                    border: "1px solid rgba(148, 163, 184, 0.55)",
                    background: "white",
                    color: "#334155",
                    borderRadius: "10px",
                    padding: "8px 12px",
                    fontSize: "12px",
                    fontWeight: 600
                  }}
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {error ? <div style={errorBox}>{error}</div> : null}

          <button type="submit" disabled={loading} style={{ ...submitBtn, ...(loading ? submitBtnDisabled : {}) }}>
            {loading ? (
              <>
                <Spinner size="sm" />
                Signing in…
              </>
            ) : (
              requiresTwoFactor ? "Verify code" : "Sign in"
            )}
          </button>

          <p style={footer}>
            No account yet?{" "}
            <Link to={registerHref} style={footerLink}>
              Create an account
            </Link>
          </p>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
