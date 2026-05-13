export default function TwoColumnCrudFormReference() {
  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10 text-slate-950">
      <section className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <article className="rounded-[2rem] bg-white p-8 shadow-sm">Data table or list</article>
        <form className="space-y-4 rounded-[2rem] bg-white p-8 shadow-sm">
          <input className="w-full rounded-2xl border px-4 py-3" placeholder="Name" />
          <input className="w-full rounded-2xl border px-4 py-3" placeholder="Category" />
          <textarea className="min-h-32 w-full rounded-2xl border px-4 py-3" placeholder="Description" />
          <button className="rounded-full bg-slate-950 px-5 py-3 text-white">Save record</button>
        </form>
      </section>
    </main>
  );
}
