import Link from "next/link";

export function SeasonPicks({ seasons, current, path }: { seasons: number[]; current: number; path: string }) {
  return (
    <nav aria-label="Season" className="picks seasons">
      {seasons.map((s) => (
        <Link key={s} href={`${path}?season=${s}`} aria-current={s === current ? "page" : undefined}>{s}</Link>
      ))}
    </nav>
  );
}
