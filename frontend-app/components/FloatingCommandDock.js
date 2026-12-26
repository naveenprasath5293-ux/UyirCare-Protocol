import React, { useEffect } from "react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";

const THEME_STYLES = {
  teal: {
    pill: "bg-gradient-to-b from-teal-400 to-teal-600 shadow-[0_8px_24px_rgba(20,184,166,0.55),inset_0_1px_1px_rgba(255,255,255,0.5)]",
    activeText: "text-white",
    dockRing: "ring-teal-400/45",
    badgeInactive: "bg-teal-500/25 text-teal-200 border border-teal-400/35",
    focus: "focus-visible:ring-teal-400",
  },
  gold: {
    // Dark page-க்கு Inverted Pearl-Gold Dock உள்ளே அடர் Navy + Gold Pill
    pill: "bg-gradient-to-b from-[#0f1b33] to-[#1b2e52] ring-1 ring-amber-400/60 shadow-[0_8px_22px_rgba(15,23,42,0.45),inset_0_1px_1px_rgba(251,191,36,0.35)]",
    activeText: "text-amber-300",
    dockRing: "ring-amber-300/80",
    badgeInactive: "bg-amber-950/12 text-amber-950 border border-amber-900/20",
    focus: "focus-visible:ring-amber-500",
  },
  amber: {
    pill: "bg-gradient-to-b from-orange-400 to-amber-600 shadow-[0_8px_24px_rgba(249,115,22,0.55),inset_0_1px_1px_rgba(255,255,255,0.5)]",
    activeText: "text-white",
    dockRing: "ring-orange-400/45",
    badgeInactive: "bg-orange-500/25 text-orange-200 border border-orange-400/35",
    focus: "focus-visible:ring-orange-400",
  },
  indigo: {
    pill: "bg-gradient-to-b from-indigo-400 to-violet-600 shadow-[0_8px_24px_rgba(99,102,241,0.55),inset_0_1px_1px_rgba(255,255,255,0.5)]",
    activeText: "text-white",
    dockRing: "ring-indigo-400/45",
    badgeInactive: "bg-indigo-500/25 text-indigo-200 border border-indigo-400/35",
    focus: "focus-visible:ring-indigo-400",
  },
};

const PILL_SPRING = {
  type: "spring",
  stiffness: 480,
  damping: 36,
  mass: 0.72,
};

const PANEL_SPRING = {
  type: "spring",
  stiffness: 360,
  damping: 34,
  mass: 0.75,
};

const panelVariants = {
  enter: (direction) => ({
    opacity: 0,
    x: direction >= 0 ? 32 : -32,
    scale: 0.988,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
  },
  exit: (direction) => ({
    opacity: 0,
    x: direction >= 0 ? -32 : 32,
    scale: 0.988,
  }),
};

export default function FloatingCommandDock({
  items,
  activeId,
  onChange,
  accent = "teal",
  dark = false,
  scrollTargetRef = null,
}) {
  const theme = THEME_STYLES[accent] || THEME_STYLES.teal;

  // Inverted High-Contrast Rule:
  // Light Page (dark=false) -> Deep Obsidian Dynamic Island Glass (வெள்ளை பக்கத்தில் பளிச்சென்று தெரியும்)
  // Dark Page  (dark=true)  -> Frosted Pearl-Gold Light Glass (அடர் பக்கத்தில் பளிச்சென்று தெரியும்)
  const isLightDockSurface = dark;

  const handleSelect = (id) => {
    if (id === activeId) return;
    onChange(id);

    if (typeof window !== "undefined" && scrollTargetRef?.current) {
      const rect = scrollTargetRef.current.getBoundingClientRect();
      if (rect.top < 16) {
        scrollTargetRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }
  };

  useEffect(() => {
    function onKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        document.activeElement?.isContentEditable
      ) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= items.length) {
        handleSelect(items[num - 1].id);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, activeId]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2 max-w-[95vw]">
        <motion.nav
          role="tablist"
          aria-label="Portal sections"
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 340, damping: 28 }}
          className={`relative flex items-center gap-1.5 rounded-full p-1.5 ring-2 ${
            theme.dockRing
          } ${
            isLightDockSurface
              ? "bg-[#fffbf0]/95 border border-amber-300/90 shadow-[0_22px_55px_rgba(0,0,0,0.72),0_0_26px_rgba(251,191,36,0.28),inset_0_1px_0_rgba(255,255,255,1)]"
              : "bg-[#0b1322]/92 border border-white/15 shadow-[0_24px_55px_rgba(2,6,23,0.48),0_4px_18px_rgba(15,23,42,0.3),inset_0_1px_0_rgba(255,255,255,0.22)]"
          }`}
          style={{
            backdropFilter: "blur(24px) saturate(190%)",
            WebkitBackdropFilter: "blur(24px) saturate(190%)",
          }}
        >
          {items.map((item) => {
            const isActive = item.id === activeId;

            return (
              <motion.button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelect(item.id)}
                whileTap={{ scale: 0.94 }}
                whileHover={{ scale: isActive ? 1 : 1.03 }}
                transition={{ type: "spring", stiffness: 520, damping: 30 }}
                className={`relative flex items-center gap-2 rounded-full px-3.5 py-2.5 sm:px-5 text-xs sm:text-sm font-bold select-none cursor-pointer outline-none transition-colors duration-200 focus-visible:ring-2 ${
                  theme.focus
                } ${
                  isActive
                    ? theme.activeText
                    : isLightDockSurface
                    ? "text-slate-800 hover:bg-amber-950/10 hover:text-slate-950"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={`ios-dock-pill-${accent}`}
                    transition={PILL_SPRING}
                    className={`absolute inset-0 rounded-full ${theme.pill}`}
                    style={{ zIndex: 0 }}
                  />
                )}

                <span className="relative z-10 flex items-center gap-2 whitespace-nowrap">
                  {item.step && (
                    <span
                      className={`hidden md:inline-block text-[10px] font-extrabold tracking-wider px-1.5 py-0.5 rounded-full transition-colors duration-200 ${
                        isActive
                          ? isLightDockSurface
                            ? "bg-amber-400/20 text-amber-200"
                            : "bg-white/25 text-white"
                          : isLightDockSurface
                          ? "bg-amber-950/10 text-amber-950"
                          : "bg-white/12 text-slate-300"
                      }`}
                    >
                      {item.step}
                    </span>
                  )}

                  <motion.span
                    animate={isActive ? { scale: [1, 1.16, 1] } : { scale: 1 }}
                    transition={{ duration: 0.28, ease: "easeOut" }}
                    className="text-base leading-none"
                  >
                    {item.icon}
                  </motion.span>

                  <span className="hidden sm:inline">{item.label}</span>
                  <span className="sm:hidden">{item.shortLabel || item.label}</span>

                  {item.alert && (
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-85" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500 ring-1 ring-white/50" />
                    </span>
                  )}

                  {typeof item.badge === "number" && (
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full transition-colors duration-200 ${
                        isActive
                          ? isLightDockSurface
                            ? "bg-amber-400/25 text-amber-200"
                            : "bg-white/25 text-white"
                          : theme.badgeInactive
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
              </motion.button>
            );
          })}
        </motion.nav>
      </div>
    </MotionConfig>
  );
}

export function SmoothPanel({ activeKey, direction = 1, children }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[460px] overflow-x-clip">
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.div
            key={activeKey}
            custom={direction}
            variants={panelVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              x: PANEL_SPRING,
              scale: PANEL_SPRING,
              opacity: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
            }}
            style={{ willChange: "transform, opacity" }}
            className="w-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}