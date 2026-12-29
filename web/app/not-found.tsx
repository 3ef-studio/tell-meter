import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>That page isn&apos;t here</h1>
      <p>Reports cover finished games since 2022. <Link href="/">Pick a game</Link></p>
    </div>
  );
}
