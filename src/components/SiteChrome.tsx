import Link from "next/link";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/predictions", label: "Sets" },
  { href: "/methodology", label: "How it works" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-[#09090c]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-4">
        <Link href="/" className="group flex items-baseline gap-3">
          <span className="font-serif text-2xl tracking-tight text-foil">Foil Fodder</span>
          <span className="hidden text-[11px] uppercase tracking-[0.22em] text-muted sm:inline">
            Unopened Pokémon
          </span>
        </Link>
        <nav className="flex items-center gap-1 text-sm text-muted">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-3 py-1.5 transition hover:bg-white/5 hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Foil Fodder reads public YouTube captions. It is not financial advice.</p>
        <p className="font-serif text-foil/80">What they said, not what the title promised.</p>
      </div>
    </footer>
  );
}
