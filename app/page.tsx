export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#0A0A0A] text-[#F5F5F5] flex flex-col items-center justify-center p-8 text-center">
      <h1
        className="text-5xl md:text-7xl tracking-tight mb-4"
        style={{ fontFamily: 'var(--font-serif)' }}
      >
        Your wallet, as a film.
      </h1>
      <p className="max-w-xl text-[#C7C7C7] text-lg mb-8">
        M1 Data Proxy &amp; StoryJSON engine active. Film player arrives in M2.
      </p>
      <div className="flex gap-4 text-sm font-mono">
        <a
          href="/api/health"
          className="px-4 py-2 rounded-lg border border-white/20 hover:border-[#2F6BFF]"
        >
          GET /api/health
        </a>
      </div>
    </main>
  )
}
