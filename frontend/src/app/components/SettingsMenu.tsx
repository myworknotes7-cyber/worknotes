import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useNavigate } from "react-router-dom";

export default function SettingsMenu() {
  const nav = useNavigate();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          aria-label="Настройки"
          className="wn-btn h-9 w-10 justify-center px-0 text-white hover:bg-white/10"
          data-testid="settings-open"
        >
          ⚙
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          className="z-50 min-w-[180px] rounded-xl border border-white/10 bg-black/70 p-2 text-white shadow-xl backdrop-blur-xl"
        >
          <DropdownMenu.Item
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/80 outline-none hover:bg-white/10 focus:bg-white/10"
            onSelect={() => nav("/library?status=archived")}
          >
            🗄 Архив
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/80 outline-none hover:bg-white/10 focus:bg-white/10"
            onSelect={() => nav("/library?status=deleted")}
          >
            🗑 Корзина
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
          <DropdownMenu.Item
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/80 outline-none hover:bg-white/10 focus:bg-white/10"
            onSelect={() => nav("/settings")}
          >
            ⚙ Настройки
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
