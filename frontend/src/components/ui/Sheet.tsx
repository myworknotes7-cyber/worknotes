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
        <Dialog.Overlay className="fixed inset-0 bg-black/40 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-x-4 bottom-6 max-h-[80vh] overflow-y-auto p-5 md:inset-x-auto md:right-10 md:top-24 md:bottom-auto md:w-[560px] wn-surface">
          <div className="flex items-start justify-between gap-4">
            {title ? <Dialog.Title className="wn-title">{title}</Dialog.Title> : null}
            <Dialog.Close className="wn-btn h-9 w-9 px-0" aria-label="Закрыть">
              x
            </Dialog.Close>
          </div>
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
