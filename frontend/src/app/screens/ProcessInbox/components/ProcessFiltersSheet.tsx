import { Button, Checkbox, Radio } from "../../../../ui/primitives";
import SideSheet from "../../../components/SideSheet";
import { SORT_OPTIONS, type SortMode } from "../utils/inboxUtils";

type ProcessFiltersSheetProps = {
  open: boolean;
  draftShowIgnored: boolean;
  draftSortMode: SortMode;
  onClose: () => void;
  onReset: () => void;
  onApply: () => void;
  onDraftShowIgnoredChange: (value: boolean) => void;
  onDraftSortModeChange: (value: SortMode) => void;
};

export default function ProcessFiltersSheet({
  open,
  draftShowIgnored,
  draftSortMode,
  onClose,
  onReset,
  onApply,
  onDraftShowIgnoredChange,
  onDraftSortModeChange,
}: ProcessFiltersSheetProps) {
  return (
    <SideSheet isOpen={open} onClose={onClose} title="Фильтры">
      <div className="col gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Показ</div>
          <label className="mt-2 flex items-center gap-2 text-sm text-[var(--text)]">
            <Checkbox checked={draftShowIgnored} onChange={(e) => onDraftShowIgnoredChange(e.target.checked)} />
            Показывать игнор
          </label>
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Сортировка</div>
          <div className="mt-2 flex flex-col gap-2">
            {SORT_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2 text-sm text-[var(--text)]">
                <Radio
                  name="process-sort"
                  value={opt.value}
                  checked={draftSortMode === opt.value}
                  onChange={() => onDraftSortModeChange(opt.value)}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>
        <div className="row gap-2.5 mt-2">
          <Button variant="secondary" onClick={onReset}>
            Сбросить всё
          </Button>
          <Button onClick={onApply}>Применить</Button>
        </div>
      </div>
    </SideSheet>
  );
}
