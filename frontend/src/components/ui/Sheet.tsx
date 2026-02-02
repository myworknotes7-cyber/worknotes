import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

export type SheetProps = {
  open: boolean;
  title?: string;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
};

export default function Sheet({ open, title, onOpenChange, children }: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-x-4 bottom-6 max-h-[80vh] overflow-y-auto rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] md:inset-x-auto md:right-10 md:top-24 md:bottom-auto md:w-[560px]">
          <div className="flex items-start justify-between gap-4">
            {title ? <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title> : null}
            <Dialog.Close
              className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-0 text-[var(--text)] shadow-sm transition active:translate-y-[0.5px] hover:bg-[var(--control-bg-hover)]"
              aria-label="Закрыть"
            >
              x
            </Dialog.Close>
          </div>
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
