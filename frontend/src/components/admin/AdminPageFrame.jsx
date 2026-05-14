import Card from "../ui/Card";

export default function AdminPageFrame({
  title,
  description,
  eyebrow = "Admin",
  badge = "Control Center",
  stats = [],
  actions = null,
  children
}) {
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-950 via-emerald-900 to-emerald-700 p-6 text-white shadow-xl shadow-emerald-950/20 md:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-emerald-300/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-emerald-100/10 blur-2xl" />
        <div className="relative">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-100">
              {eyebrow}
            </span>
            <span className="rounded-full border border-white/20 bg-black/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-50">
              {badge}
            </span>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">{title}</h1>
              {description ? <p className="mt-2 text-sm leading-6 text-emerald-50/90">{description}</p> : null}
            </div>
            {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
          </div>
          {stats.length ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((s) => (
                <Card key={s.label} className="rounded-2xl border-white/15 bg-white/10 p-4 shadow-md backdrop-blur-sm">
                  <div className="text-xs font-semibold uppercase tracking-wide text-emerald-100/90">{s.label}</div>
                  <div className="mt-1 text-2xl font-bold tracking-tight text-white">{s.value}</div>
                </Card>
              ))}
            </div>
          ) : null}
        </div>
      </section>
      {children}
    </div>
  );
}
