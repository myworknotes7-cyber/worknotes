import { defineConfig, presetAttributify, presetUno } from "unocss";

export default defineConfig({
  presets: [
    presetUno(),
    presetAttributify()
  ],

  theme: {
    fontFamily: {
      sans: "\"SF Pro Text\",\"SF Pro Display\",\"Helvetica Neue\",\"Segoe UI Variable\",\"Segoe UI\",sans-serif"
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
    "card": "relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--glass-border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0))] text-[var(--text)] shadow-[var(--shadow-sm)] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)] before:content-[''] before:absolute before:inset-0 before:pointer-events-none before:bg-[radial-gradient(120%_80%_at_10%_0%,rgba(255,255,255,0.12),transparent_55%)] after:content-[''] after:absolute after:inset-0 after:pointer-events-none after:rounded-[var(--radius-lg)] after:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
    "card-pad": "p-4 md:p-5",
    "card-glass": "relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--glass-border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0))] text-[var(--text)] shadow-[var(--shadow-md)] backdrop-blur-[var(--blur)] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)] before:content-[''] before:absolute before:inset-0 before:pointer-events-none before:bg-[radial-gradient(120%_80%_at_15%_0%,rgba(255,255,255,0.16),transparent_55%)] after:content-[''] after:absolute after:inset-0 after:pointer-events-none after:rounded-[var(--radius-lg)] after:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
    "card-hero": "shadow-[var(--shadow-lg)] md:hover:-translate-y-[2px] md:hover:shadow-[var(--shadow-lg)]",
    "panel": "relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--glass-border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0))] shadow-[var(--shadow-md)] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",
    "divider": "h-px w-full bg-[var(--divider)]",

    // Text
    "t-h1": "text-2xl md:text-[28px] font-semibold tracking-tight text-[var(--text)]",
    "t-h2": "text-[17px] md:text-[18px] font-semibold tracking-tight text-[var(--text)]",
    "t-body": "text-sm md:text-[15px] text-[var(--text)] leading-[1.45]",
    "t-sub": "text-[11px] uppercase tracking-[0.22em] text-[var(--muted2)]",
    "t-mute": "text-[13px] text-[var(--muted2)]",
    "h1": "t-h1",
    "h2": "t-h2",
    "wn-title": "t-h2",
    "muted": "t-mute",
    "small": "text-xs text-[var(--muted)]",
    "wn-muted": "t-mute text-sm",

    // Controls
    "btn": "relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-[14px] py-3 text-sm font-medium border border-[var(--glass-border)] bg-[var(--surface2)] text-[var(--text)] cursor-pointer hover:(bg-[rgba(90,167,255,0.30)] border-[rgba(90,167,255,0.80)] shadow-[0_10px_26px_rgba(90,167,255,0.28)] -translate-y-[1px]) active:(bg-[rgba(90,167,255,0.36)] border-[rgba(90,167,255,0.90)]) focus-visible:(outline-none shadow-[var(--ring)]) shadow-none disabled:(opacity-100 cursor-pointer) transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",
    "btnPrimary": "btn",
    "btnSecondary": "btn",
    "btnGhost": "btn",
    "btnDanger": "btn",
    "btn-ghost": "btnGhost",
    "wn-btn": "btnSecondary",
    "wn-btn-primary": "btnPrimary",
    "wn-chip": "pill",

    "input":
      "w-full rounded-[var(--radius-md)] border border-[var(--control-border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(255,255,255,0))] px-[14px] py-3 text-sm text-[var(--control-text)] outline-none placeholder:text-[var(--control-muted)] hover:bg-[var(--control-bg-hover)] focus:(border-[var(--control-border-focus)] shadow-[var(--ring-strong)]) disabled:(cursor-not-allowed bg-[var(--control-disabled-bg)] text-[var(--control-disabled-text)] border-[var(--control-disabled-border)]) shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",
    "pill": "inline-flex items-center gap-2 rounded-full px-3 py-2 text-[13px] border border-[var(--glass-border)] bg-[var(--surface2)] text-[var(--muted)] disabled:(opacity-60 cursor-not-allowed)",
    "pillSmall": "pill px-2 py-1 text-[12px] font-semibold",
    "pillNeutral": "pillSmall bg-[var(--surface2)] text-[var(--muted2)] border-[var(--divider)]",
    "pillAccent": "pillSmall bg-[rgba(90,167,255,0.16)] text-[var(--accent)] border-[rgba(90,167,255,0.28)]",

    // Lists
    "list": "flex flex-col gap-1 rounded-[14px] bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0))] p-2 divide-y divide-[var(--divider)]",
    "list-row": "flex items-center justify-between gap-3 rounded-[12px] px-3 py-3 min-h-[44px] cursor-pointer md:hover:bg-[rgba(90,167,255,0.18)] md:hover:border-[rgba(90,167,255,0.55)] md:hover:shadow-[0_8px_22px_rgba(90,167,255,0.18)] active:translate-y-[1px] active:bg-[rgba(90,167,255,0.22)] focus-visible:(outline-none shadow-[var(--ring)]) transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",
    "row-actions": "flex items-center gap-2 text-[var(--muted2)] opacity-80",

    // Overlays / Sheets
    "sheetBackdrop": "fixed inset-0 z-[60] flex items-end justify-center bg-black/35 backdrop-blur-[6px]",
    "sheetBackdropTop": "items-start pt-[calc(env(safe-area-inset-top,0px)+12px)]",
    "inspector": "card-glass w-[360px] max-w-full h-full rounded-l-[18px] rounded-r-none border-l border-[var(--glass-border)] shadow-[var(--shadow-lg)] p-4 pb-[calc(16px+env(safe-area-inset-bottom))] flex flex-col animate-[sideSheetInRight_200ms_ease] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",
    "bottom-sheet": "card-glass w-full max-w-full max-h-[85vh] rounded-t-[18px] rounded-b-none shadow-[var(--shadow-lg)] p-4 pb-[calc(16px+env(safe-area-inset-bottom))] flex flex-col animate-[sideSheetInBottom_200ms_ease] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",

    // Toast
    "toast": "fixed bottom-[calc(14px+env(safe-area-inset-bottom))] left-1/2 z-50 w-[calc(100%-24px)] max-w-[520px] -translate-x-1/2 rounded-[16px] border border-[var(--glass-border)] bg-[var(--glass)] text-[var(--text)] shadow-[var(--shadow-md)] backdrop-blur-[var(--blur)] px-3.5 py-3 flex flex-col gap-2 md:flex-row md:items-center md:left-auto md:right-6 md:translate-x-0 md:w-auto md:max-w-[420px] transition-colors transition-shadow transition-transform transition-opacity duration-[var(--transition)] ease-[var(--ease)]",
    "menuPopover": "col absolute z-20 min-w-[180px] rounded-[12px] border border-[var(--glass-border)] bg-[var(--surface)] p-2 shadow-[0_12px_30px_rgba(0,0,0,0.35)]",
    "appShellInner": "mx-auto max-w-[560px] px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))]",
    "toastActions": "flex gap-2",
    "toastBtn": "rounded-full border border-transparent bg-white/10 px-2.5 py-2 text-[13px] text-[var(--text)] hover:bg-white/20 disabled:opacity-60",

    // Misc UI blocks from legacy base.css
    "chips": "flex flex-wrap gap-2",
    "chip": "cursor-pointer rounded-full border border-[var(--glass-border)] bg-[var(--surface2)] px-2.5 py-2 text-[13px] transition hover:bg-[var(--surface)] active:translate-y-[1px] shadow-none hover:shadow-[var(--shadow-xs)] disabled:(opacity-60 cursor-not-allowed)",
    "topbar": "mb-3 flex items-center justify-between",
    "topbar3": "grid grid-cols-[auto_1fr_auto] items-center gap-2.5",
    "topbarLeft": "flex items-center gap-2.5",
    "topbarRight": "flex items-center gap-2.5",
    "topbarTitle": "text-center truncate",
    "sheet": "w-full max-w-[560px] rounded-t-[18px] border border-[var(--glass-border)] bg-[var(--surface)] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] shadow-[var(--shadow-md)]",
    "selectionOverlay": "absolute top-0 left-0 right-0 z-20 flex w-full items-start justify-center bg-transparent pt-2 pointer-events-none",
    "selectionCard": "w-full h-12 px-3 py-1.5 pointer-events-auto",
    "selectionActions": "row gap-2 items-center flex-nowrap overflow-x-auto",
    "selectionSpacer": "pt-14",
    "manualItem": "w-full",
    "fileCard": "flex w-full min-h-[112px] gap-3 rounded-[var(--radius-md)] border border-[var(--glass-border)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-sm)]",
    "fileRow": "list-row w-full min-h-[52px] border border-[var(--glass-border)] bg-[var(--surface2)]",
    "fileActive": "shadow-[var(--ring)] border-[var(--accent)]",
    "fileCardHeader": "flex flex-1 items-start gap-3 min-w-0",
    "fileRowHeader": "flex flex-1 items-center gap-3 min-w-0",
    "fileMain": "flex flex-1 min-w-0 flex-col gap-1",
    "fileTitle": "truncate text-[15px] font-bold",
    "fileMeta": "truncate text-xs text-[var(--muted)]",
    "fileStatus": "mt-1.5 text-xs text-[var(--muted)]",
    "fileHelper": "mt-1 text-xs leading-[1.35] text-[var(--muted)]",
    "fileNotice": "mt-1.5 text-xs text-[#b85b00]",
    "fileActions": "ml-auto flex flex-shrink-0 items-center gap-2",
    "fileIcon": "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface2)] text-[18px] text-[var(--text)]",
    "fileThumb": "flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[var(--surface2)]",
    "fileThumbPlaceholder": "text-[11px] uppercase text-[var(--muted)]",

    "switchRow": "flex items-center justify-between gap-3 border-b border-[var(--glass-border)] py-2.5 last:border-b-0",
    "switchLabel": "flex flex-col gap-0.5",
    "switchTitle": "font-bold",
    "switchHint": "text-xs text-[var(--muted)]",
    "toggle": "relative h-7 w-[46px] rounded-full border border-[var(--glass-border)] bg-[var(--surface2)] transition",
    "toggleOn": "bg-[var(--accent)] border-[var(--accent)]",
    "toggleKnob": "absolute left-0.5 top-0.5 h-[22px] w-[22px] rounded-full bg-white transition-transform duration-150",

    "grid": "grid grid-cols-2 gap-2.5",
    "tile": "rounded-[var(--radius-lg)] border border-[var(--glass-border)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-md)] transition hover:shadow-[var(--shadow-lg)] active:translate-y-[1px]",
    "tileTitle": "font-semibold",
    "tileCount": "mt-1 text-[22px] font-black",
    "tileHint": "mt-1.5 text-xs text-[var(--muted)]",

    "wn-progress": "mt-2.5 h-1 overflow-hidden rounded-full bg-white/10",
    "wn-progress-bar": "h-full bg-white/70 transition-[width] duration-150",
    "wn-spinner": "inline-block h-3 w-3 rounded-full border-2 border-white/25 border-t-white/80 animate-spin ml-1.5"
  }
});
