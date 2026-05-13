export default function EditorialSidebarLoginReference() {
  return (
    <main className="min-h-screen bg-[#f7f1e8] px-6 py-10 text-[#241f1a]">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="rounded-[2rem] bg-[#241f1a] p-10 text-[#f7f1e8]">
          <p className="text-xs uppercase tracking-[0.35em] text-[#d4a373]">Editorial Sidebar</p>
          <h1 className="mt-5 text-5xl leading-tight">Warm, calm, and premium.</h1>
        </aside>
        <section className="rounded-[2rem] border border-[#d6c4ae] bg-white p-10">
          <form className="mx-auto max-w-md space-y-4">
            <input className="w-full rounded-2xl border border-[#d6c4ae] px-4 py-3" placeholder="Email" />
            <input className="w-full rounded-2xl border border-[#d6c4ae] px-4 py-3" placeholder="Password" type="password" />
            <button className="w-full rounded-full bg-[#241f1a] px-5 py-3 text-white">Continue</button>
          </form>
        </section>
      </div>
    </main>
  );
}
