import api from "./api";

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

export function computeProfileCompletion(profile = {}, userName = "") {
  const checks = [
    Boolean(String(userName || "").trim()),
    Boolean(String(profile.careerGoal || "").trim()),
    Boolean(String(profile.interestedTrack || "").trim()),
    Boolean(String(profile.currentLevel || "").trim())
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}

export function formatLearnerActivity({
  enrollments = [],
  certificates = [],
  analyses = []
}) {
  const activity = [];
  const latestEnrollment = enrollments[0];
  const latestCertificate = certificates[0];
  const latestAnalysis = analyses[0];

  if (latestCertificate) {
    activity.push({
      icon: "🏆",
      text: `Certificate earned: ${latestCertificate.trackTitle || latestCertificate.certificateId || "Course completion"}`,
      time: latestCertificate.createdAt,
      color: "#d4aa50"
    });
  }
  if (latestAnalysis) {
    activity.push({
      icon: "📄",
      text: `Resume analyzed${latestAnalysis.bestTrack ? ` · best track: ${latestAnalysis.bestTrack}` : ""}`,
      time: latestAnalysis.createdAt,
      color: "#3b82f6"
    });
  }
  if (latestEnrollment) {
    activity.push({
      icon: "📚",
      text: `Learning track: ${latestEnrollment.title || "Untitled track"} (${Math.round(Number(latestEnrollment.progressPercent || 0))}% done)`,
      time: latestEnrollment.enrolledAt,
      color: "#10b981"
    });
  }
  const completedTopics = enrollments.reduce(
    (sum, item) => sum + safeArray(item.topicState).filter((topic) => topic?.completed).length,
    0
  );
  if (completedTopics > 0) {
    activity.push({
      icon: "✅",
      text: `${completedTopics} topic${completedTopics > 1 ? "s" : ""} completed`,
      time: new Date().toISOString(),
      color: "#8b5cf6"
    });
  }

  return activity;
}

export async function fetchLearnerInsights() {
  const [profileRes, enrollmentsRes, certificatesRes, analysesRes] = await Promise.all([
    api.get("/me/profile"),
    api.get("/catalog/my-enrollments"),
    api.get("/me/certificates"),
    api.get("/me/resume-analyses", { params: { page: 1, limit: 8 } })
  ]);

  const profileData = profileRes.data || {};
  const profile = profileData.profile || {};
  const enrollments = safeArray(enrollmentsRes.data?.items);
  const certificates = safeArray(certificatesRes.data?.items);
  const analyses = safeArray(analysesRes.data?.items);
  const completedTracks = enrollments.filter((x) => x.status === "completed").length;
  const avgProgress = enrollments.length
    ? Math.round(
        enrollments.reduce((sum, x) => sum + Number(x.progressPercent || 0), 0) / enrollments.length
      )
    : 0;
  const completedTopics = enrollments.reduce(
    (sum, item) => sum + safeArray(item.topicState).filter((topic) => topic?.completed).length,
    0
  );
  const totalTopics = enrollments.reduce((sum, item) => sum + safeArray(item.topicState).length, 0);
  const currentTrack =
    enrollments.find((x) => x.status !== "completed") ||
    enrollments[0] ||
    null;

  return {
    profileData,
    profile,
    enrollments,
    certificates,
    analyses,
    stats: {
      enrolledTracks: enrollments.length,
      completedTracks,
      avgProgress,
      certificates: certificates.length,
      resumeAnalyses: analysesRes.data?.pagination?.totalItems || analyses.length,
      completedTopics,
      totalTopics
    },
    profileCompletion: computeProfileCompletion(profile, profileData.name || ""),
    currentTrack,
    activity: formatLearnerActivity({ enrollments, certificates, analyses })
  };
}
