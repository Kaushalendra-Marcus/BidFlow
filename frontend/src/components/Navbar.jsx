import { Link } from "react-router-dom";
import { Gavel, Ship, Activity, BookOpen } from "lucide-react";

export default function Navbar() {
  return (
    <header className="sticky top-0 z-30 bg-ink text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3">
          {/* custom gavel-in-container logo (SVG drawn inline) */}
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 grid place-items-center shadow-lg">
            <Gavel size={20} className="text-ink" strokeWidth={2.5} />
          </span>
          <span>
            <span className="block font-extrabold tracking-tight text-lg leading-none">
              BidFlow
            </span>
            <span className="block text-[11px] text-slate-400 tracking-widest uppercase">
              RFQ British Auction
            </span>
          </span>
        </Link>

        <nav className="flex items-center gap-2 text-sm">
          <Link
            to="/"
            className="px-3 py-2 rounded-lg hover:bg-white/10 flex items-center gap-2 text-slate-200"
          >
            <Ship size={16} /> Auctions
          </Link>
          <a
            href="https://github.com/Kaushalendra-Marcus/BidFlow/blob/main/docs/HLD.md"
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-lg hover:bg-white/10 hidden sm:flex items-center gap-2 text-slate-200"
          >
            <BookOpen size={16} /> HLD
          </a>
          <span className="ml-1 hidden md:flex items-center gap-2 text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-400/20 px-3 py-1.5 rounded-full">
            <Activity size={14} /> Live auction engine
          </span>
        </nav>
      </div>
    </header>
  );
}
