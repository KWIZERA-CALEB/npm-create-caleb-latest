export default function SidebarDashboardReference() {
  return (
    <main className="grid min-h-screen lg:grid-cols-[260px_1fr]">
      <aside className="bg-[#111827] p-6 text-slate-200">Sidebar navigation and status</aside>
      <section className="bg-[#f8fafc] p-8 text-slate-950">
        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <article className="rounded-[2rem] bg-white p-8 shadow-sm">Main workspace</article>
          <article className="rounded-[2rem] bg-[#dbeafe] p-8">Secondary panel</article>
        </div>
      </section>
    </main>
  );
}
