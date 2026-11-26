export default function StepIndicator({ steps, current }) {
  return (
    <div className="flex items-center justify-between gap-2 px-1 py-2">
      {steps.map((label, i) => {
        const done = i < current
        const active = i === current
        return (
          <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex w-full items-center gap-1.5">
              <div
                className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${
                  done
                    ? 'bg-[#444CE7]'
                    : active
                    ? 'bg-gradient-to-r from-[#5D6BFF] to-[#0B0D14]'
                    : 'bg-[#0B0D14]/15'
                }`}
              />
            </div>
            <div className="flex items-center gap-1">
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${
                  done
                    ? 'bg-[#444CE7] text-white'
                    : active
                    ? 'bg-[#0B0D14] text-white'
                    : 'bg-[#0B0D14]/10 text-[#0B0D14]/50'
                }`}
              >
                {done ? '✓' : i + 1}
              </span>
              <span
                className={`text-[11px] font-semibold tracking-tight ${
                  active
                    ? 'text-[#0B0D14]'
                    : done
                    ? 'text-[#444CE7]'
                    : 'text-[#0B0D14]/45'
                }`}
              >
                {label}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
