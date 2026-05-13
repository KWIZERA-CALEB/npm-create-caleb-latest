export default function OffsetCardLoginReference() {
  return (
    <main className="min-h-screen bg-[#f4f7fb] px-6 py-16 text-slate-950">
      <section className="mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-2">
        <div className="rounded-[2.5rem] bg-[#0f172a] p-12 text-white">
          <p className="text-xs uppercase tracking-[0.35em] text-sky-300">Offset Card</p>
          <h1 className="mt-5 text-5xl font-semibold">A floating form can feel more alive than a perfectly centered box.</h1>
        </div>
        <form className="-translate-y-0 rounded-[2rem] border border-slate-200 bg-white p-8 shadow-2xl lg:-translate-x-12">
          <input className="mb-4 w-full rounded-2xl border px-4 py-3" placeholder="Email" />
          <input className="mb-4 w-full rounded-2xl border px-4 py-3" placeholder="Password" type="password" />
          <button className="w-full rounded-full bg-sky-500 px-5 py-3 font-semibold text-white">Sign in</button>
        </form>
      </section>
    </main>
  );
}
