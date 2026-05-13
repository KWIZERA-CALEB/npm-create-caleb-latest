export default function HorizontalRegisterReference() {
  return (
    <main className="min-h-screen bg-[#081018] px-6 py-16 text-white">
      <section className="mx-auto grid max-w-5xl gap-6 rounded-[2rem] border border-white/10 bg-white/5 p-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="p-6">
          <p className="text-xs uppercase tracking-[0.35em] text-emerald-300">Horizontal Register</p>
          <h1 className="mt-4 text-4xl font-semibold">Put explanation on one side and a wider form on the other.</h1>
        </div>
        <form className="grid gap-4 rounded-[1.5rem] bg-slate-950/60 p-6 md:grid-cols-2">
          <input className="rounded-2xl bg-white/10 px-4 py-3 md:col-span-2" placeholder="Full name" />
          <input className="rounded-2xl bg-white/10 px-4 py-3" placeholder="Email" />
          <input className="rounded-2xl bg-white/10 px-4 py-3" placeholder="Phone" />
          <input className="rounded-2xl bg-white/10 px-4 py-3 md:col-span-2" placeholder="Password" type="password" />
          <button className="rounded-full bg-emerald-300 px-5 py-3 font-semibold text-slate-950 md:col-span-2">Create account</button>
        </form>
      </section>
    </main>
  );
}
