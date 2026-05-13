export default function MetricDashboardReference() {
  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-white">
      <section className="mx-auto max-w-7xl space-y-6">
        <header className="flex items-end justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Metric Dashboard</p>
            <h1 className="mt-3 text-4xl font-semibold">Numbers first, then activity.</h1>
          </div>
        </header>
        <div className="grid gap-4 md:grid-cols-4">
          {["Revenue", "Orders", "Stock", "Alerts"].map((item) => (
            <article key={item} className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">{item}</article>
          ))}
        </div>
      </section>
    </main>
  );
}
