import { useEffect } from "react";

export default function DetailModal({
  open,
  onClose,
  title,
  subtitle,
  badge,
  accent = "warm",
  children,
}) {
  useEffect(() => {
    if (!open) return;
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  const headerGradients = {
    warm: "from-[#c85a32] to-[#d97742] text-white",
    medical: "from-teal-700 to-cyan-600 text-white",
    vault: "from-[#111c32] to-[#1f2e4d] text-amber-100 border-b border-amber-400/30",
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop w-full max-w-xl overflow-hidden rounded-3xl border border-white/40 bg-[#fffdf9] text-slate-900 shadow-2xl"
      >
        <div
          className={`flex items-start justify-between gap-4 bg-gradient-to-r px-6 py-5 ${
            headerGradients[accent] || headerGradients.warm
          }`}
        >
          <div>
            {badge && (
              <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                {badge}
              </span>
            )}
            <h3 className="mt-1.5 text-xl font-extrabold">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs opacity-90">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25"
          >
            ✕ Close
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-6">{children}</div>

        <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50 px-6 py-3 text-xs text-slate-500">
          <span>Click anywhere outside this card to return to normal view</span>
          <button
            onClick={onClose}
            className="font-bold text-slate-700 hover:underline"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
