import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useNavigate } from "react-router-dom";
import { ArchiveIcon, GearIcon, TrashIcon } from "@radix-ui/react-icons";
import { Button } from "../../ui/primitives";

export default function SettingsMenu() {
  const nav = useNavigate();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Настройки"
          className="h-9 w-10 justify-center px-0"
          data-testid="settings-open"
        >
          <GearIcon width={18} height={18} className="text-[var(--muted)]" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          className="z-50 min-w-[180px] rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-2 text-[var(--text)] shadow-[var(--shadow-md)] backdrop-blur-[var(--blur)]"
        >
          <DropdownMenu.Item
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--muted)] outline-none hover:bg-[var(--control-bg-hover)] focus:bg-[var(--control-bg-hover)]"
            onSelect={() => nav("/box/archived")}
          >
            <ArchiveIcon width={18} height={18} className="text-[var(--muted)]" />
            Архив
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--muted)] outline-none hover:bg-[var(--control-bg-hover)] focus:bg-[var(--control-bg-hover)]"
            onSelect={() => nav("/box/deleted")}
          >
            <TrashIcon width={18} height={18} className="text-[var(--muted)]" />
            Корзина
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-[var(--glass-border)]" />
          <DropdownMenu.Item
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--muted)] outline-none hover:bg-[var(--control-bg-hover)] focus:bg-[var(--control-bg-hover)]"
            onSelect={() => nav("/settings")}
          >
            <GearIcon width={18} height={18} className="text-[var(--muted)]" />
            Настройки
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
