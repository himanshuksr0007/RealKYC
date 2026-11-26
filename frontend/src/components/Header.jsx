export default function Header({ onStartClick }) {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#06070B]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4">
        {/* Wordmark matching reference Image 4/5 */}
        <a href="#top" className="flex items-center gap-2 group">
          <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Real<span className="text-[#5D6BFF]">KYC</span>
          </span>
        </a>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-white/75">
          <a href="#stage" className="hover:text-white transition-colors">Solution</a>
          <a href="#technology" className="hover:text-white transition-colors">Services</a>
          <a href="#architecture" className="hover:text-white transition-colors">Architecture</a>
          <a href="#compliance" className="hover:text-white transition-colors">Compliance</a>
        </nav>

        {/* Right CTA */}
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-white/80">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            On-Device
          </span>
          <button
            onClick={onStartClick}
            className="rounded-full bg-white px-5 py-2 text-xs sm:text-sm font-bold text-[#06070B] hover:bg-[#EDE8FD] transition-all shadow-md shadow-white/10"
          >
            Let&apos;s start
          </button>
        </div>
      </div>
    </header>
  )
}
