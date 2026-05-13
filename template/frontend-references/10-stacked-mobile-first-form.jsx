export default function StackedMobileFirstFormReference() {
  return (
    <main className="min-h-screen bg-[#fff7ed] px-4 py-8 text-[#431407]">
      <section className="mx-auto max-w-lg rounded-[2rem] bg-white p-6 shadow-sm">
        <p className="text-xs uppercase tracking-[0.35em] text-[#c2410c]">Mobile First</p>
        <h1 className="mt-4 text-3xl font-semibold">Start with a compact stacked layout, then expand on larger screens.</h1>
        <form className="mt-6 space-y-4">
          <input className="w-full rounded-2xl border px-4 py-3" placeholder="Username" />
          <input className="w-full rounded-2xl border px-4 py-3" placeholder="Password" type="password" />
          <button className="w-full rounded-full bg-[#c2410c] px-5 py-3 text-white">Continue</button>
        </form>
      </section>
    </main>
  );
}
