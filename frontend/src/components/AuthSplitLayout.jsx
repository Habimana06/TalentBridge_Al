import { Link } from "react-router-dom";

const styles = {
  page: {
    minHeight: "100vh",
    width: "100%",
    display: "flex",
    flexDirection: "column",
    fontFamily: "'DM Sans', sans-serif",
    background: "transparent",
  },
  left: {
    width: "100%",
    flexShrink: 0,
    position: "relative",
    overflow: "hidden",
    background: "linear-gradient(160deg, #1a1408 0%, #0d0d0f 60%)",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    padding: "2rem 1.75rem",
  },
  leftGrid: {
    position: "absolute",
    inset: 0,
    backgroundImage: `
      linear-gradient(rgba(212,170,80,0.05) 1px, transparent 1px),
      linear-gradient(90deg, rgba(212,170,80,0.05) 1px, transparent 1px)
    `,
    backgroundSize: "40px 40px",
    pointerEvents: "none",
  },
  leftGlow: {
    position: "absolute",
    bottom: "-120px",
    left: "-80px",
    width: "400px",
    height: "400px",
    borderRadius: "50%",
    background: "radial-gradient(circle, rgba(212,170,80,0.12) 0%, transparent 70%)",
    pointerEvents: "none",
  },
  brand: {
    position: "relative",
    zIndex: 1,
  },
  brandMark: {
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    textDecoration: "none",
  },
  brandIcon: {
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    background: "linear-gradient(135deg, #d4aa50, #f0cc70)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: {
    fontSize: "17px",
    fontWeight: "600",
    color: "#f5f0e6",
    letterSpacing: "0.02em",
  },
  leftContent: {
    position: "relative",
    zIndex: 1,
    paddingTop: "1.5rem",
    paddingBottom: "1.5rem",
  },
  leftHeadline: {
    fontFamily: "'Playfair Display', serif",
    fontSize: "clamp(26px, 4vw, 38px)",
    lineHeight: "1.2",
    color: "#f5f0e6",
    marginBottom: "1.25rem",
    fontWeight: "700",
  },
  leftHeadlineAccent: {
    color: "#d4aa50",
    display: "block",
  },
  leftSubtext: {
    fontSize: "14px",
    color: "rgba(245,240,230,0.45)",
    lineHeight: "1.7",
    maxWidth: "300px",
  },
  testimonial: {
    position: "relative",
    zIndex: 1,
    paddingTop: "1.5rem",
    borderTop: "1px solid rgba(212,170,80,0.15)",
  },
  testimonialText: {
    fontSize: "13px",
    color: "rgba(245,240,230,0.55)",
    lineHeight: "1.6",
    fontStyle: "italic",
    marginBottom: "0.75rem",
  },
  testimonialAuthor: {
    fontSize: "12px",
    color: "#d4aa50",
    fontWeight: "500",
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  },
  homeLink: {
    position: "relative",
    zIndex: 2,
    alignSelf: "flex-start",
    marginBottom: "0.5rem",
    fontSize: "13px",
    fontWeight: "500",
    color: "rgba(15, 23, 42, 0.45)",
    textDecoration: "none",
    transition: "color 0.15s",
  },
  formOuter: {
    position: "relative",
    zIndex: 2,
    width: "100%",
    maxWidth: "440px",
  },
};

export default function AuthSplitLayout({
  leftHeadline,
  leftHeadlineAccent,
  leftSubtext,
  quote,
  quoteAuthor,
  children,
  centerContentDesktop = false,
}) {
  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=DM+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />
      <div className="auth-split-page" style={styles.page}>
        <div className="auth-split-left" style={styles.left}>
          <div style={styles.leftGrid} aria-hidden />
          <div style={styles.leftGlow} aria-hidden />

          <div style={styles.brand}>
            <Link to="/" style={styles.brandMark}>
              <div style={styles.brandIcon}>
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                  <path d="M9 2L11.5 7H16L12 10.5L13.5 16L9 13L4.5 16L6 10.5L2 7H6.5L9 2Z" fill="#1a1408" />
                </svg>
              </div>
              <span style={styles.brandName}>TalentBridge</span>
            </Link>
          </div>

          <div style={styles.leftContent}>
            <h2 style={styles.leftHeadline}>
              {leftHeadline}
              {leftHeadlineAccent ? <span style={styles.leftHeadlineAccent}>{leftHeadlineAccent}</span> : null}
            </h2>
            <p style={styles.leftSubtext}>{leftSubtext}</p>
          </div>

          <div style={styles.testimonial}>
            <p style={styles.testimonialText}>{quote}</p>
            <span style={styles.testimonialAuthor}>{quoteAuthor}</span>
          </div>
        </div>

        {/* Desktop: only this column scrolls; left stays pinned in the viewport */}
        <div className="auth-split-right-outer">
          <div className={`auth-split-right-scroll ${centerContentDesktop ? "auth-split-right-scroll--center" : ""}`}>
            <div style={{ ...styles.formOuter, display: "flex", flexDirection: "column", alignItems: "stretch" }}>
              <Link to="/" style={styles.homeLink}>
                ← Back to home
              </Link>
              {children}
            </div>
          </div>
        </div>
      </div>
      <style>{`
        .auth-split-page {
          display: flex;
          flex-direction: column;
          min-height: 100vh;
          width: 100%;
        }
        .auth-split-right-outer {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-height: 0;
          min-width: 0;
          position: relative;
        }
        .auth-split-right-scroll {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 2rem 1.5rem 2.5rem;
          box-sizing: border-box;
        }
        @media (min-width: 768px) {
          .auth-split-page {
            flex-direction: row !important;
            height: 100dvh;
            max-height: 100dvh;
            min-height: 0;
            overflow: hidden;
          }
          .auth-split-left {
            width: 42% !important;
            flex-shrink: 0 !important;
            padding: 3rem !important;
            height: 100%;
            max-height: 100%;
            min-height: 0;
            overflow: hidden;
          }
          .auth-split-right-outer {
            overflow: hidden;
          }
          .auth-split-right-scroll {
            overflow-y: auto;
            overflow-x: hidden;
            overscroll-behavior: contain;
            -webkit-overflow-scrolling: touch;
            justify-content: flex-start;
            padding: 2rem 2rem 2.5rem;
          }
          .auth-split-right-scroll--center {
            justify-content: center;
          }
        }
        @media (max-width: 767px) {
          .auth-split-right-scroll {
            overflow-y: visible;
            align-items: stretch;
          }
        }
      `}</style>
    </>
  );
}
