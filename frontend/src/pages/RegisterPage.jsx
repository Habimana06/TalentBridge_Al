import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import Spinner from "../components/ui/Spinner";
import AuthSplitLayout from "../components/AuthSplitLayout";

/** Self-service signup roles (admin is not self-registerable). */
const BASE_ROLES = [
  { value: "learner", label: "Learner", desc: "Courses, certificates & progress" },
  { value: "instructor", label: "Instructor", desc: "Tracks, lessons & content" },
  { value: "employer", label: "Employer", desc: "Jobs & hiring pipeline" },
];

const defaultProfile = {
  learner: {
    careerGoal: "",
    interestedTrack: "",
    currentLevel: "beginner",
  },
  instructor: {
    institutionOrg: "",
    primaryTrackFocus: "",
    yearsExperience: "",
  },
  employer: {
    companyName: "",
    companySize: "",
    hiringFocus: "",
  },
};

function profilePayloadForRole(role, profile) {
  const keys = Object.keys(defaultProfile[role] || {});
  const out = {};
  for (const k of keys) out[k] = profile[k] ?? "";
  return out;
}

const styles = {
  formWrap: {
    width: "100%",
    padding: "1.75rem 2rem",
    borderRadius: "20px",
    border: "1px solid rgba(15, 23, 42, 0.08)",
    background: "rgba(255, 255, 255, 0.82)",
    boxShadow: "0 8px 40px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255,255,255,0.95)",
    backdropFilter: "blur(10px)",
  },
  heading: {
    fontFamily: "'Playfair Display', serif",
    fontSize: "28px",
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: "6px",
    letterSpacing: "-0.02em",
  },
  subheading: {
    fontSize: "14px",
    color: "rgba(71, 85, 105, 0.95)",
    marginBottom: "1.75rem",
    lineHeight: "1.5",
  },
  fieldGroup: {
    marginBottom: "1.1rem",
  },
  label: {
    display: "block",
    fontSize: "12px",
    fontWeight: "600",
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "rgba(15, 23, 42, 0.55)",
    marginBottom: "7px",
  },
  hint: {
    fontSize: "12px",
    color: "rgba(71, 85, 105, 0.85)",
    marginBottom: "10px",
    lineHeight: "1.45",
  },
  input: {
    width: "100%",
    padding: "11px 14px",
    background: "#ffffff",
    border: "1px solid rgba(15, 23, 42, 0.12)",
    borderRadius: "10px",
    fontSize: "14px",
    color: "#0f172a",
    outline: "none",
    transition: "border-color 0.2s, background 0.2s, box-shadow 0.2s",
    boxSizing: "border-box",
    fontFamily: "'DM Sans', sans-serif",
  },
  sectionTitle: {
    fontSize: "13px",
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: "10px",
    letterSpacing: "0.02em",
  },
  divider: {
    height: "1px",
    background: "rgba(15, 23, 42, 0.08)",
    margin: "1.5rem 0",
  },
  error: {
    padding: "10px 14px",
    borderRadius: "10px",
    border: "1px solid rgba(220, 80, 80, 0.25)",
    background: "rgba(254, 242, 242, 0.95)",
    fontSize: "13px",
    color: "#b91c1c",
    marginBottom: "1rem",
  },
  success: {
    padding: "10px 14px",
    borderRadius: "10px",
    border: "1px solid rgba(34, 160, 90, 0.28)",
    background: "rgba(240, 253, 244, 0.95)",
    fontSize: "13px",
    color: "#15803d",
    marginBottom: "1rem",
  },
  submitBtn: {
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
  },
  submitBtnDisabled: {
    opacity: 0.55,
    cursor: "not-allowed",
    boxShadow: "none",
  },
  footer: {
    marginTop: "1.25rem",
    textAlign: "center",
    fontSize: "13px",
    color: "rgba(71, 85, 105, 0.85)",
  },
  footerLink: {
    color: "#9a7209",
    textDecoration: "none",
    fontWeight: "600",
  },
};

export default function RegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "" });
  const [profile, setProfile] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [roles] = useState(BASE_ROLES);
  const [focusedField, setFocusedField] = useState(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromParam = searchParams.get("from");
  const loginHref = fromParam ? `/login?from=${encodeURIComponent(fromParam)}` : "/login";

  useEffect(() => {
    if (form.role && defaultProfile[form.role]) {
      setProfile({ ...defaultProfile[form.role] });
    } else {
      setProfile({});
    }
  }, [form.role]);

  const setProfileField = (key, value) => {
    setProfile((p) => ({ ...p, [key]: value }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    try {
      setLoading(true);
      const body = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        profile: profilePayloadForRole(form.role, profile),
      };
      await api.post("/auth/register", body);
      setMessage("Account created — redirecting…");
      setTimeout(() => navigate(loginHref), 900);
    } catch (e2) {
      setError(e2?.response?.data?.message || e2.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = (field) => ({
    ...styles.input,
    borderColor: focusedField === field ? "rgba(212, 170, 80, 0.65)" : "rgba(15, 23, 42, 0.12)",
    background: focusedField === field ? "rgba(212, 170, 80, 0.04)" : "#ffffff",
    boxShadow: focusedField === field ? "0 0 0 3px rgba(212, 170, 80, 0.12)" : "none",
  });

  const textareaStyle = (field) => ({
    ...inputStyle(field),
    minHeight: "88px",
    resize: "vertical",
  });

  const canSubmit =
    form.name.trim().length >= 2 &&
    form.email.includes("@") &&
    form.password.length >= 6 &&
    form.role &&
    !loading;

  return (
    <AuthSplitLayout
      leftHeadline="Learn without"
      leftHeadlineAccent="limits."
      leftSubtext="Join a platform built for learners, instructors, and employers who believe skills matter more than credentials."
      quote='"The structured curriculum and instructor feedback completely changed how I approach learning new technologies."'
      quoteAuthor="Ana K. — Software Engineer"
    >
      <div style={styles.formWrap}>
        <h1 style={styles.heading}>Create your account</h1>
        <p style={styles.subheading}>Pick your role — we&apos;ll ask a few tailored questions for your profile.</p>

        <form onSubmit={onSubmit}>
          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="name">
              Full name
            </label>
            <input
              id="name"
              style={inputStyle("name")}
              placeholder="Your name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              onFocus={() => setFocusedField("name")}
              onBlur={() => setFocusedField(null)}
              autoComplete="name"
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              style={inputStyle("email")}
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              onFocus={() => setFocusedField("email")}
              onBlur={() => setFocusedField(null)}
              autoComplete="email"
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              style={inputStyle("password")}
              placeholder="Minimum 6 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              onFocus={() => setFocusedField("password")}
              onBlur={() => setFocusedField(null)}
              autoComplete="new-password"
            />
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="role">
              I am a…
            </label>
            <select
              id="role"
              style={inputStyle("role")}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              onFocus={() => setFocusedField("role")}
              onBlur={() => setFocusedField(null)}
            >
              <option value="">Select your role</option>
              {roles.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label} - {r.desc}
                </option>
              ))}
            </select>
          </div>

          {form.role === "learner" && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={styles.sectionTitle}>Learner profile</div>
              <p style={styles.hint}>Tell us what you&apos;re working toward — we use this to tailor your dashboard.</p>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="careerGoal">
                  Career goal
                </label>
                <textarea
                  id="careerGoal"
                  style={textareaStyle("careerGoal")}
                  placeholder="e.g. Land a junior Java backend role within 6 months"
                  value={profile.careerGoal || ""}
                  onChange={(e) => setProfileField("careerGoal", e.target.value)}
                  onFocus={() => setFocusedField("careerGoal")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="interestedTrack">
                  Tracks / skills you care about
                </label>
                <input
                  id="interestedTrack"
                  style={inputStyle("interestedTrack")}
                  placeholder="e.g. Java, Spring Boot, SQL"
                  value={profile.interestedTrack || ""}
                  onChange={(e) => setProfileField("interestedTrack", e.target.value)}
                  onFocus={() => setFocusedField("interestedTrack")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="currentLevel">
                  Current level
                </label>
                <select
                  id="currentLevel"
                  style={inputStyle("currentLevel")}
                  value={profile.currentLevel || "beginner"}
                  onChange={(e) => setProfileField("currentLevel", e.target.value)}
                  onFocus={() => setFocusedField("currentLevel")}
                  onBlur={() => setFocusedField(null)}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
            </div>
          )}

          {form.role === "instructor" && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={styles.sectionTitle}>Instructor profile</div>
              <p style={styles.hint}>Help learners find you — highlight your teaching focus and experience.</p>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="institutionOrg">
                  School / organization
                </label>
                <input
                  id="institutionOrg"
                  style={inputStyle("institutionOrg")}
                  placeholder="e.g. State College or Independent"
                  value={profile.institutionOrg || ""}
                  onChange={(e) => setProfileField("institutionOrg", e.target.value)}
                  onFocus={() => setFocusedField("institutionOrg")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="primaryTrackFocus">
                  Primary track focus
                </label>
                <input
                  id="primaryTrackFocus"
                  style={inputStyle("primaryTrackFocus")}
                  placeholder="e.g. Java, Web, Data — topics you build tracks around"
                  value={profile.primaryTrackFocus || ""}
                  onChange={(e) => setProfileField("primaryTrackFocus", e.target.value)}
                  onFocus={() => setFocusedField("primaryTrackFocus")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="yearsExperience">
                  Years teaching / industry experience
                </label>
                <input
                  id="yearsExperience"
                  style={inputStyle("yearsExperience")}
                  placeholder="e.g. 5 years Java development, 2 years teaching"
                  value={profile.yearsExperience || ""}
                  onChange={(e) => setProfileField("yearsExperience", e.target.value)}
                  onFocus={() => setFocusedField("yearsExperience")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
            </div>
          )}

          {form.role === "employer" && (
            <div style={{ marginBottom: "1.25rem" }}>
              <div style={styles.sectionTitle}>Employer profile</div>
              <p style={styles.hint}>Tell us about your organization and hiring focus.</p>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="companyName">
                  Company name
                </label>
                <input
                  id="companyName"
                  style={inputStyle("companyName")}
                  placeholder="Your company or hiring brand"
                  value={profile.companyName || ""}
                  onChange={(e) => setProfileField("companyName", e.target.value)}
                  onFocus={() => setFocusedField("companyName")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="companySize">
                  Company size
                </label>
                <select
                  id="companySize"
                  style={inputStyle("companySize")}
                  value={profile.companySize || ""}
                  onChange={(e) => setProfileField("companySize", e.target.value)}
                  onFocus={() => setFocusedField("companySize")}
                  onBlur={() => setFocusedField(null)}
                >
                  <option value="">Select…</option>
                  <option value="1-50">1–50</option>
                  <option value="51-200">51–200</option>
                  <option value="201+">201+</option>
                </select>
              </div>
              <div style={styles.fieldGroup}>
                <label style={styles.label} htmlFor="hiringFocus">
                  Hiring focus
                </label>
                <textarea
                  id="hiringFocus"
                  style={textareaStyle("hiringFocus")}
                  placeholder="e.g. Early-career software engineers, internships, remote-friendly"
                  value={profile.hiringFocus || ""}
                  onChange={(e) => setProfileField("hiringFocus", e.target.value)}
                  onFocus={() => setFocusedField("hiringFocus")}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
            </div>
          )}

          <div style={styles.divider} />

          {error && <div style={styles.error}>{error}</div>}
          {message && <div style={styles.success}>{message}</div>}

          <button
            type="submit"
            disabled={!canSubmit}
            style={{
              ...styles.submitBtn,
              ...(!canSubmit ? styles.submitBtnDisabled : {}),
            }}
          >
            {loading ? (
              <>
                <Spinner size="sm" />
                Creating account…
              </>
            ) : (
              "Create account"
            )}
          </button>

          <p style={styles.footer}>
            Already have an account?{" "}
            <Link to={loginHref} style={styles.footerLink}>
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
