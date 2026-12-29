import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>That game isn&apos;t here</h1>
      <p>Reports cover finished games since 2022. <Link href="/">Pick a game</Link></p>
    </div>
  );
}
