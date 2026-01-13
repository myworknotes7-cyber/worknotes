import { defineConfig, presetUno, presetWind } from "unocss";

export default defineConfig({
  presets: [
    presetUno(),
    presetWind(), // максимально похоже на Tailwind
  ],
  // Пример shortcuts (по желанию)
  shortcuts: {
    card: "rounded-2xl bg-white shadow-sm border border-black/10 p-4",
    "btn-primary": "px-4 py-2 rounded-xl bg-black text-white hover:bg-black/90",
  },
});
