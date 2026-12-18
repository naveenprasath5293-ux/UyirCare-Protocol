import { useRouter } from "next/router";

const PAGE_PALETTES = {
  "/": {
    bgClass: "bg-theme-home",
    orb1: "bg-amber-400/25",
    orb2: "bg-orange-400/20",
    orb3: "bg-yellow-500/20",
    patternStroke: "#b45309",
    waveBackA: "#d97706",
    waveBackB: "#ea580c",
    waveFrontA: "#f59e0b",
    waveFrontB: "#c85a32",
    crest: "#b45309",
    patternType: "hex",
    waveStyle: "sunrise",
  },
  "/corporate-vault": {
    bgClass: "bg-theme-vault",
    orb1: "bg-amber-400/20",
    orb2: "bg-emerald-500/20",
    orb3: "bg-yellow-500/18",
    patternStroke: "#e6c35c",
    waveBackA: "#f59e0b",
    waveBackB: "#10b981",
    waveFrontA: "#fde047",
    waveFrontB: "#d97706",
    crest: "#fef08a",
    patternType: "diamond",
    waveStyle: "vault",
  },
  "/hospital-dashboard": {
    bgClass: "bg-theme-hospital",
    orb1: "bg-teal-400/25",
    orb2: "bg-cyan-400/20",
    orb3: "bg-rose-400/15",
    patternStroke: "#0d5c63",
    waveBackA: "#0284c7",
    waveBackB: "#0d9488",
    waveFrontA: "#14b8a6",
    waveFrontB: "#06b6d4",
    crest: "#0f766e",
    patternType: "medical",
    waveStyle: "medical",
  },
  "/patient-portal": {
    bgClass: "bg-theme-patient",
    orb1: "bg-orange-300/30",
    orb2: "bg-emerald-400/20",
    orb3: "bg-amber-300/25",
    patternStroke: "#c85a32",
    waveBackA: "#e07a5f",
    waveBackB: "#81b29a",
    waveFrontA: "#f2cc8f",
    waveFrontB: "#c85a32",
    crest: "#c85a32",
    patternType: "rings",
    waveStyle: "sunrise",
  },
};

export default function BackgroundEffects() {
  const router = useRouter();
  const palette = PAGE_PALETTES[router.pathname] || PAGE_PALETTES["/"];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-colors duration-500 ${palette.bgClass}`}
    >
      {/* Floating Warm Ambient Orbs */}
      <div className={`animate-float-orb absolute -left-24 top-16 h-80 w-80 rounded-full blur-3xl ${palette.orb1}`} />
      <div
        className={`animate-float-orb absolute -right-24 top-1/3 h-80 w-80 rounded-full blur-3xl ${palette.orb2}`}
        style={{ animationDelay: "2.5s" }}
      />
      <div
        className={`animate-float-orb absolute bottom-8 left-1/3 h-72 w-72 rounded-full blur-3xl ${palette.orb3}`}
        style={{ animationDelay: "4.5s" }}
      />

      {/* Unique SVG Background Pattern Per Page */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.075]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {palette.patternType === "medical" && (
            <pattern id="pagePattern" width="56" height="56" patternUnits="userSpaceOnUse">
              <path
                d="M28 16 V40 M16 28 H40"
                stroke={palette.patternStroke}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </pattern>
          )}
          {palette.patternType === "diamond" && (
            <pattern id="pagePattern" width="64" height="64" patternUnits="userSpaceOnUse">
              <path
                d="M32 2 L62 32 L32 62 L2 32 Z"
                fill="none"
                stroke={palette.patternStroke}
                strokeWidth="1.1"
              />
            </pattern>
          )}
          {palette.patternType === "rings" && (
            <pattern id="pagePattern" width="72" height="72" patternUnits="userSpaceOnUse">
              <circle cx="36" cy="36" r="20" fill="none" stroke={palette.patternStroke} strokeWidth="1" />
              <circle cx="36" cy="36" r="3" fill={palette.patternStroke} />
            </pattern>
          )}
          {palette.patternType === "hex" && (
            <pattern id="pagePattern" width="60" height="52" patternUnits="userSpaceOnUse">
              <path
                d="M30 0 L60 15 L60 37 L30 52 L0 37 L0 15 Z"
                fill="none"
                stroke={palette.patternStroke}
                strokeWidth="1"
              />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill="url(#pagePattern)" />
      </svg>

      {/* Mid-Screen Wave Engine */}
      {palette.waveStyle === "vault" ? (
        /* DONOR VAULT: Luminous Molten Gold & Emerald Trust Silk Waves */
        <div className="absolute left-0 top-1/2 w-full -translate-y-1/2">
          <div className="animate-wave-reverse flex w-[200%]">
            {[0, 1].map((idx) => (
              <svg key={idx} viewBox="0 0 1440 280" preserveAspectRatio="none" className="h-56 w-1/2 sm:h-64">
                <defs>
                  <linearGradient id={`vgBack-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#d97706" stopOpacity="0.34" />
                    <stop offset="50%" stopColor="#10b981" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#d97706" stopOpacity="0.34" />
                  </linearGradient>
                </defs>
                <path
                  fill={`url(#vgBack-${idx})`}
                  d="M0,145 C260,30 500,250 760,130 C1020,20 1240,235 1440,145 L1440,280 L0,280 Z"
                />
                <path
                  fill="none"
                  stroke="#34d399"
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                  d="M0,145 C260,30 500,250 760,130 C1020,20 1240,235 1440,145"
                />
              </svg>
            ))}
          </div>

          <div className="animate-wave-slow -mt-44 flex w-[200%] sm:-mt-52">
            {[0, 1].map((idx) => (
              <svg key={idx} viewBox="0 0 1440 280" preserveAspectRatio="none" className="h-56 w-1/2 sm:h-64">
                <defs>
                  <linearGradient id={`vgFront-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.32" />
                    <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#fde047" stopOpacity="0.32" />
                  </linearGradient>
                </defs>
                <path
                  fill={`url(#vgFront-${idx})`}
                  d="M0,120 C300,230 560,25 880,135 C1140,220 1300,60 1440,120 L1440,280 L0,280 Z"
                />
                <path
                  fill="none"
                  stroke="#fde047"
                  strokeOpacity="0.85"
                  strokeWidth="3"
                  d="M0,120 C300,230 560,25 880,135 C1140,220 1300,60 1440,120"
                />
              </svg>
            ))}
          </div>
        </div>
      ) : palette.waveStyle === "medical" ? (
        /* MEDICAL PORTAL: Layered Clinical Teal Waves + Live Glowing ECG Heartbeat Ribbon */
        <div className="absolute left-0 top-1/2 w-full -translate-y-1/2">
          <div className="animate-wave-reverse flex w-[200%]">
            {[0, 1].map((idx) => (
              <svg key={idx} viewBox="0 0 1440 260" preserveAspectRatio="none" className="h-52 w-1/2 sm:h-64">
                <defs>
                  <linearGradient id={`mgBack-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0d9488" stopOpacity="0.26" />
                    <stop offset="50%" stopColor="#0284c7" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#0d9488" stopOpacity="0.26" />
                  </linearGradient>
                </defs>
                <path
                  fill={`url(#mgBack-${idx})`}
                  d="M0,135 C280,220 520,45 780,135 C1040,220 1240,55 1440,135 L1440,260 L0,260 Z"
                />
              </svg>
            ))}
          </div>

          <div className="animate-wave-slow -mt-44 flex w-[200%] sm:-mt-52">
            {[0, 1].map((idx) => (
              <svg key={idx} viewBox="0 0 1440 260" preserveAspectRatio="none" className="h-52 w-1/2 sm:h-64">
                <defs>
                  <linearGradient id={`mgFront-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.24" />
                    <stop offset="50%" stopColor="#2dd4bf" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.24" />
                  </linearGradient>
                </defs>
                <path
                  fill={`url(#mgFront-${idx})`}
                  d="M0,150 C340,65 620,225 940,140 C1180,80 1320,195 1440,150 L1440,260 L0,260 Z"
                />
                {/* Crisp Medical ECG Heartbeat Pulse Line across middle */}
                <path
                  fill="none"
                  stroke="#e05a47"
                  strokeOpacity="0.58"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                  d="M0,130 L260,130 L285,130 L300,72 L318,185 L335,96 L350,145 L368,130 L740,130 L765,130 L780,68 L798,188 L815,92 L830,145 L848,130 L1200,130 L1225,130 L1240,74 L1258,184 L1275,98 L1290,145 L1308,130 L1440,130"
                />
              </svg>
            ))}
          </div>
        </div>
      ) : (
        /* OVERVIEW & PATIENT SANCTUARY: Beloved Warm Sunrise Dual Wave */
        <div className="absolute left-0 top-1/2 w-full -translate-y-1/2 opacity-85">
          <div className="animate-wave-reverse flex w-[200%]">
            {[0, 1].map((idx) => (
              <svg key={idx} viewBox="0 0 1440 240" preserveAspectRatio="none" className="h-44 w-1/2 sm:h-56">
                <defs>
                  <linearGradient id={`wb-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={palette.waveBackA} stopOpacity="0.18" />
                    <stop offset="50%" stopColor={palette.waveBackB} stopOpacity="0.24" />
                    <stop offset="100%" stopColor={palette.waveBackA} stopOpacity="0.18" />
                  </linearGradient>
                </defs>
                <path
                  fill={`url(#wb-${idx})`}
                  d="M0,120 C240,210 480,30 720,120 C960,210 1200,30 1440,120 L1440,240 L0,240 Z"
                />
              </svg>
            ))}
          </div>

          <div className="animate-wave-slow -mt-36 flex w-[200%] sm:-mt-44">
            {[0, 1].map((idx) => (
              <svg key={idx} viewBox="0 0 1440 240" preserveAspectRatio="none" className="h-44 w-1/2 sm:h-56">
                <defs>
                  <linearGradient id={`wf-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={palette.waveFrontA} stopOpacity="0.22" />
                    <stop offset="50%" stopColor={palette.waveFrontB} stopOpacity="0.18" />
                    <stop offset="100%" stopColor={palette.waveFrontA} stopOpacity="0.22" />
                  </linearGradient>
                </defs>
                <path
                  fill={`url(#wf-${idx})`}
                  d="M0,110 C320,10 560,210 880,110 C1120,35 1280,175 1440,110 L1440,240 L0,240 Z"
                />
                <path
                  fill="none"
                  stroke={palette.crest}
                  strokeOpacity="0.42"
                  strokeWidth="2.5"
                  d="M0,110 C320,10 560,210 880,110 C1120,35 1280,175 1440,110"
                />
              </svg>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
