export default function EmployerPageFrame({
  title,
  description,
  eyebrow = "Employer Workspace",
  badge = "Hiring",
  stats = [],
  actions = null,
  children
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-900/25 bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 p-6 text-white shadow-lg shadow-emerald-900/20">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-100/85">{eyebrow}</div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mt-2 max-w-3xl text-sm text-emerald-50/95">{description}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-emerald-200/35 bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-50">
              {badge}
            </span>
            {actions}
          </div>
        </div>
        {stats.length ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl border border-white/10 bg-white/10 p-3 backdrop-blur-sm">
                <div className="text-[11px] uppercase tracking-wide text-emerald-100/85">{s.label}</div>
                <div className="mt-1 text-xl font-bold text-white">{s.value}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
