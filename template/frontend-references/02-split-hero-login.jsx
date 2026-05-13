export default function SplitHeroLoginReference() {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_0.85fr]">
      <section className="bg-stone-950 px-8 py-16 text-stone-100">
        <p className="text-xs uppercase tracking-[0.4em] text-amber-300">Split Hero</p>
        <h1 className="mt-6 max-w-xl text-6xl font-semibold leading-tight">Serious enterprise UI without looking flat.</h1>
        <p className="mt-6 max-w-lg text-stone-300">Use a bold statement side for brand, metrics, or instructions while the form stays focused on the right.</p>
      </section>
      <section className="flex items-center justify-center bg-stone-100 px-8 py-16 text-stone-950">
        <form className="w-full max-w-md space-y-4 rounded-[2rem] bg-white p-8 shadow-xl">
          <input className="w-full rounded-2xl border px-4 py-3" placeholder="Email" />
          <input className="w-full rounded-2xl border px-4 py-3" placeholder="Password" type="password" />
          <button className="w-full rounded-full bg-stone-950 px-5 py-3 text-white">Login</button>
        </form>
      </section>
    </main>
  );
}
