export default function CenteredGlassLoginReference() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#1f2937,_#020617)] px-6 py-16 text-white">
      <section className="mx-auto max-w-md rounded-[2rem] border border-white/10 bg-white/8 p-8 shadow-2xl backdrop-blur-xl">
        <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Centered Glass</p>
        <h1 className="mt-4 text-4xl font-semibold">Welcome back</h1>
        <form className="mt-8 space-y-4">
          <input className="w-full rounded-2xl bg-white/10 px-4 py-3" placeholder="Email" />
          <input className="w-full rounded-2xl bg-white/10 px-4 py-3" placeholder="Password" type="password" />
          <button className="w-full rounded-full bg-cyan-300 px-5 py-3 font-semibold text-slate-950">Sign in</button>
        </form>
      </section>
    </main>
  );
}
