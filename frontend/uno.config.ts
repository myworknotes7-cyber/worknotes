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
    "app-shell": "min-h-screen bg-[var(--bg)] text-[var(--text)] font-sans",
    "container-page": "mx-auto w-full max-w-6xl px-4 md:px-6",
    "row": "flex gap-2.5",
    "col": "flex flex-col gap-2.5",

    // Surfaces
    "card": "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow)]",
    "card-pad": "p-4 md:p-5",
    "wn-surface": "rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.35)]",
    "wn-row": "flex items-center justify-between gap-4 py-3 px-4 rounded-xl hover:bg-white/5 transition-colors",
    "wn-divider": "h-px w-full bg-white/10",

    // Text
    "h1": "text-2xl md:text-3xl font-semibold tracking-tight",
    "h2": "text-lg md:text-xl font-semibold",
    "wn-title": "text-lg md:text-xl font-semibold tracking-tight",
    "muted": "text-[var(--muted)]",
    "small": "text-xs text-[var(--muted)]",
    "wn-muted": "text-[var(--muted)] text-sm",

    // Controls
    "btn": "inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-[14px] py-3 text-sm transition border border-[var(--border)] bg-[var(--surface)] hover:bg-white active:translate-y-[1px] disabled:opacity-60 disabled:cursor-not-allowed shadow-none hover:shadow-[var(--shadow-xs)] focus-visible:(outline-none shadow-[var(--ring)])",
    "btnPrimary": "btn border-[var(--accent)] bg-[var(--accent)] text-white",
    "btn-ghost": "btn bg-transparent hover:bg-white/10",
    "btnDanger": "btn border-red-600 bg-red-600 text-white hover:bg-red-700 hover:border-red-700",
    "wn-btn": "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition border border-white/10 bg-white/5 hover:bg-white/10 active:translate-y-[1px] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:(outline-none shadow-[var(--ring)])",
    "wn-btn-primary": "wn-btn bg-white/90 text-black border-transparent hover:bg-white",
    "wn-chip": "inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs border border-white/10 bg-white/5 text-[var(--text)]",

    "input":
      "w-full rounded-[var(--radius-md)] border border-[var(--control-border)] bg-[var(--control-bg)] px-[14px] py-3 text-sm text-[var(--control-text)] outline-none transition placeholder:text-[var(--control-muted)] hover:bg-[var(--control-bg-hover)] focus:(border-[var(--control-border-focus)] shadow-[var(--ring)]) disabled:(cursor-not-allowed bg-[var(--control-disabled-bg)] text-[var(--control-disabled-text)] border-[var(--control-disabled-border)])",
    "pill": "inline-flex items-center gap-2 rounded-full px-3 py-2 text-[13px] border border-[var(--border)] bg-[var(--surface2)] text-[var(--muted)] disabled:(opacity-60 cursor-not-allowed)",

    // Misc UI blocks from legacy base.css
    "chips": "flex flex-wrap gap-2",
    "chip": "cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface2)] px-2.5 py-2 text-[13px] transition hover:bg-white active:translate-y-[1px] shadow-none hover:shadow-[var(--shadow-xs)] disabled:(opacity-60 cursor-not-allowed)",
    "topbar": "mb-3 flex items-center justify-between",
    "topbar3": "grid grid-cols-[auto_1fr_auto] items-center gap-2.5",
    "topbarLeft": "flex items-center gap-2.5",
    "topbarRight": "flex items-center gap-2.5",
    "topbarTitle": "text-center truncate",
    "sheetBackdrop": "fixed inset-0 z-[60] flex items-end justify-center bg-black/25 backdrop-blur-[10px]",
    "sheetBackdropTop": "items-start pt-[calc(env(safe-area-inset-top,0px)+12px)]",
    "sheet": "w-full max-w-[560px] rounded-t-[18px] border border-[var(--border)] bg-[var(--surface)] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] shadow-[var(--shadow)]",
    "selectionOverlay": "sticky top-0 z-20 flex w-full items-center justify-center bg-transparent pt-2",
    "selectionCard": "w-full",
    "manualItem": "w-full",
    "fileCard": "flex w-full min-h-[112px] gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-sm)]",
    "fileRow": "flex w-full min-h-[52px] items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5",
    "fileActive": "border-[rgba(0,0,0,0.2)] shadow-[0_0_0_2px_rgba(0,0,0,0.05)]",
    "fileCardHeader": "flex flex-1 items-start gap-3 min-w-0",
    "fileRowHeader": "flex flex-1 items-center gap-3 min-w-0",
    "fileMain": "flex flex-1 min-w-0 flex-col gap-1",
    "fileTitle": "truncate text-[15px] font-bold",
    "fileMeta": "truncate text-xs text-[var(--muted)]",
    "fileStatus": "mt-1.5 text-xs text-[var(--muted)]",
    "fileHelper": "mt-1 text-xs leading-[1.35] text-[var(--muted)]",
    "fileNotice": "mt-1.5 text-xs text-[#b85b00]",
    "fileActions": "ml-auto flex flex-shrink-0 items-center gap-2",
    "fileIcon": "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface2)] text-[18px]",
    "fileThumb": "flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[var(--surface2)]",
    "fileThumbPlaceholder": "text-[11px] uppercase text-[var(--muted)]",

    "switchRow": "flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5 last:border-b-0",
    "switchLabel": "flex flex-col gap-0.5",
    "switchTitle": "font-bold",
    "switchHint": "text-xs text-[var(--muted)]",
    "toggle": "relative h-7 w-[46px] rounded-full border border-[var(--border)] bg-[var(--surface2)] transition",
    "toggleOn": "bg-[#111111] border-[#111111]",
    "toggleKnob": "absolute left-0.5 top-0.5 h-[22px] w-[22px] rounded-full bg-white transition-transform duration-150",

    "grid": "grid grid-cols-2 gap-2.5",
    "tile": "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow)] transition hover:shadow-[var(--shadow-sm)] active:translate-y-[1px]",
    "tileTitle": "font-extrabold",
    "tileCount": "mt-1 text-[22px] font-black",
    "tileHint": "mt-1.5 text-xs text-[var(--muted)]",

    "toast": "fixed bottom-[calc(14px+env(safe-area-inset-bottom))] left-1/2 z-50 w-[calc(100%-24px)] max-w-[560px] -translate-x-1/2 rounded-[14px] bg-[rgba(17,17,17,0.92)] p-3.5 text-white backdrop-blur-[10px] flex items-center justify-between gap-3",
    "toastActions": "flex gap-2",
    "toastBtn": "rounded-full border border-white/25 bg-transparent px-2.5 py-2 text-[13px] text-white disabled:opacity-60",
    "wn-progress": "mt-2.5 h-1 overflow-hidden rounded-full bg-white/10",
    "wn-progress-bar": "h-full bg-white/70 transition-[width] duration-150",
    "wn-spinner": "inline-block h-3 w-3 rounded-full border-2 border-white/25 border-t-white/80 animate-spin ml-1.5"
  }
});
