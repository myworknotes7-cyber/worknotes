import { defineConfig, presetAttributify, presetUno } from "unocss";

export default defineConfig({
  presets: [
    presetUno(),
    presetAttributify()
  ],

  theme: {
    fontFamily: {
      sans: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, Noto Sans, sans-serif"
    },
    colors: {
      bg: {
        DEFAULT: "#0b0f17",
        soft: "#0f1623"
      },
      panel: "#121a29",
      line: "rgba(255,255,255,0.08)",

      text: {
        DEFAULT: "rgba(255,255,255,0.92)",
        muted: "rgba(255,255,255,0.66)"
      },

      brand: "#7c3aed",
      ok: "#16a34a",
      warn: "#f59e0b",
      danger: "#ef4444"
    }
  },

  shortcuts: {
    // Layout
    "app-shell": "min-h-screen bg-bg text-text font-sans",
    "container-page": "mx-auto w-full max-w-6xl px-4 md:px-6",

    // Surfaces
    "card": "bg-panel border border-line rounded-2xl shadow-sm",
    "card-pad": "p-4 md:p-5",
    "wn-surface": "rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.35)]",
    "wn-row": "flex items-center justify-between gap-4 py-3 px-4 rounded-xl hover:bg-white/5 transition-colors",
    "wn-divider": "h-px w-full bg-white/10",

    // Text
    "h1": "text-2xl md:text-3xl font-semibold tracking-tight",
    "h2": "text-lg md:text-xl font-semibold",
    "wn-title": "text-lg md:text-xl font-semibold tracking-tight",
    "muted": "text-text-muted",
    "wn-muted": "text-text-muted text-sm",

    // Controls
    "btn": "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition border border-line bg-bg-soft hover:bg-bg-soft/80 active:translate-y-0.2 disabled:opacity-60 disabled:cursor-not-allowed",
    "btn-primary": "btn bg-brand/90 hover:bg-brand text-white border-transparent",
    "btn-ghost": "btn bg-transparent hover:bg-white/5",
    "wn-btn": "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition border border-white/10 bg-white/5 hover:bg-white/8 active:translate-y-0.2",
    "wn-btn-primary": "wn-btn bg-white/90 text-black border-transparent hover:bg-white",
    "wn-chip": "inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs border border-white/10 bg-white/5 text-text",

    "input": "w-full rounded-xl bg-bg-soft border border-line px-3 py-2 text-sm outline-none focus:(border-white/20 ring-2 ring-white/10)",
    "pill": "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs border border-line bg-bg-soft text-text"
  }
});
