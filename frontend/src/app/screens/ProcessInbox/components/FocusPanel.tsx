import { type MouseEvent } from "react";
import {
  ArchiveIcon,
  BadgeIcon,
  CircleBackslashIcon,
  MixerHorizontalIcon,
  TrashIcon,
} from "@radix-ui/react-icons";
import { Button, Card, Checkbox } from "../../../../ui/primitives";
import SideSheet from "../../../components/SideSheet";
import { AudioPlayer, FileVisual, ImageViewer } from "./MediaPreview";
import { getImageSrc } from "../utils/inboxUtils";

type FocusDisplayItem = {
  id: number;
  title: string;
  meta: string;
  visual: { kind: string; icon: JSX.Element; thumbUrl?: string };
};

type FocusAggregate = {
  types: Array<{ label: string; count: number }>;
  sources: Array<{ label: string; count: number }>;
};

type FocusPanelProps = {
  isOpen: boolean;
  ariaBusy: boolean;
  title: string;
  onClose: () => void;
  focusMulti: boolean;
  focusCount: number;
  focusSubtitle: string;
  focusDisplayItems: FocusDisplayItem[];
  focusAggregate: FocusAggregate;
  selected: Record<number, true>;
  focusInlineAudioId: number | null;
  focusInlineImageId: number | null;
  focusAudioStatusMulti: "idle" | "loading" | "ready" | "error";
  focusAudioErrorMulti: string | null;
  setFocusAudioStatusMulti: (value: "idle" | "loading" | "ready" | "error") => void;
  setFocusAudioErrorMulti: (value: string | null) => void;
  onToggleInlineAudio: (id: number) => void;
  onToggleInlineImage: (id: number) => void;
  onToggleSelected: (id: number, checked: boolean) => void;
  onClearAll: () => void;
  onOpenImage: (src: string, title?: string) => void;
  focusVisual: { kind: string; icon: JSX.Element; thumbUrl?: string } | null;
  focusImageEligible: boolean;
  focusImageSrc: string;
  focusDisplayTitle: string;
  focusDisplayType: string;
  focusDisplaySource: string;
  focusAudioEligible: boolean;
  focusAudioSrc: string;
  focusAudioStatus: "idle" | "loading" | "ready" | "error";
  focusAudioError: string | null;
  setFocusAudioStatus: (value: "idle" | "loading" | "ready" | "error") => void;
  setFocusAudioError: (value: string | null) => void;
  focusActionBusy: boolean;
  focusPressedAction: string | null;
  focusId: number;
  onResolveBulk: () => void;
  onResolveSingle: () => void;
  onCreateRule: () => void;
  onBulkTag: () => void;
  onBulkIgnore: () => void;
  onBulkDelete: () => void;
  onTagSingle: () => void;
  onIgnoreSingle: () => void;
  onDeleteSingle: () => void;
};

function FocusHeaderMulti({
  focusCount,
  focusDisplayItems,
  focusInlineAudioId,
  focusInlineImageId,
  focusAudioStatusMulti,
  focusAudioErrorMulti,
  focusAggregate,
  selected,
  onToggleInlineAudio,
  onToggleInlineImage,
  onToggleSelected,
  onClearAll,
  onOpenImage,
  setFocusAudioStatusMulti,
  setFocusAudioErrorMulti,
}: {
  focusCount: number;
  focusDisplayItems: FocusDisplayItem[];
  focusInlineAudioId: number | null;
  focusInlineImageId: number | null;
  focusAudioStatusMulti: "idle" | "loading" | "ready" | "error";
  focusAudioErrorMulti: string | null;
  focusAggregate: FocusAggregate;
  selected: Record<number, true>;
  onToggleInlineAudio: (id: number) => void;
  onToggleInlineImage: (id: number) => void;
  onToggleSelected: (id: number, checked: boolean) => void;
  onClearAll: () => void;
  onOpenImage: (src: string, title?: string) => void;
  setFocusAudioStatusMulti: (value: "idle" | "loading" | "ready" | "error") => void;
  setFocusAudioErrorMulti: (value: string | null) => void;
}) {
  return (
    <>
      <div className="small" data-testid="focus-subtitle">
        Выбрано: {focusCount} файлов
      </div>
      <div className="small muted mt-1">Действие будет применено ко всем выбранным файлам</div>
      <Button variant="ghost" onClick={onClearAll} className="mt-2 self-start" data-testid="focus-clear-selection">
        Снять всё
      </Button>
      <Card className="p-2 mt-2.5">
        <div className="col overscroll-contain gap-2 max-h-[260px] overflow-y-auto" data-testid="focus-selected-list">
          {focusDisplayItems.length ? (
            focusDisplayItems.map((entry) => {
              const isAudio = entry.visual.kind === "audio";
              const isImage = entry.visual.kind === "image";
              const inlineAudioOpen = isAudio && focusInlineAudioId === entry.id;
              const inlineImageOpen = isImage && focusInlineImageId === entry.id;
              const inlineAudioSrc = entry.id ? `/api/files/${entry.id}/download` : "";
              const inlineImageSrc = isImage ? getImageSrc(entry.id) : "";
              const toggleInlineAudio = (event: MouseEvent<HTMLElement>) => {
                if (!isAudio) return;
                event.stopPropagation();
                onToggleInlineAudio(entry.id);
                setFocusAudioStatusMulti("idle");
                setFocusAudioErrorMulti(null);
              };
              const toggleInlineImage = (event: MouseEvent<HTMLElement>) => {
                if (!isImage) return;
                event.stopPropagation();
                onToggleInlineImage(entry.id);
              };
              return (
                <div key={entry.id} className="col gap-2">
                  <div
                    className="row gap-2.5 items-center"
                    data-testid={`focus-selected-item-${entry.id}`}
                    onClick={(event) => {
                      if (isAudio) {
                        toggleInlineAudio(event);
                        return;
                      }
                      if (isImage) {
                        toggleInlineImage(event);
                        return;
                      }
                      onToggleSelected(entry.id, !selected[entry.id]);
                    }}
                  >
                    <Checkbox
                      checked={!!selected[entry.id]}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => onToggleSelected(entry.id, event.target.checked)}
                      aria-label={`Выбрать файл ${entry.title || "Без названия"}`}
                    />
                    {isAudio ? (
                      <button
                        type="button"
                        className="inline-flex items-center"
                        onClick={toggleInlineAudio}
                        aria-label="Воспроизвести"
                      >
                        <FileVisual visual={entry.visual} size={28} showThumb={false} />
                      </button>
                    ) : isImage ? (
                      <button
                        type="button"
                        className="inline-flex items-center"
                        onClick={toggleInlineImage}
                        aria-label="Показать изображение"
                        data-testid={`focus-inline-toggle-${entry.id}`}
                      >
                        <FileVisual visual={entry.visual} size={28} showThumb={false} />
                      </button>
                    ) : (
                      <FileVisual visual={entry.visual} size={28} showThumb={false} />
                    )}
                    <div className="col gap-0.5 min-w-0">
                      {isAudio ? (
                        <button type="button" className="font-semibold truncate text-left" onClick={toggleInlineAudio}>
                          {entry.title || "Без названия"}
                        </button>
                      ) : isImage ? (
                        <button
                          type="button"
                          className="font-semibold text-left"
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenImage(inlineImageSrc, entry.title);
                          }}
                        >
                          {entry.title || "Без названия"}
                        </button>
                      ) : (
                        <div className="font-semibold truncate">{entry.title || "Без названия"}</div>
                      )}
                      {entry.meta ? <div className="small muted">{entry.meta}</div> : null}
                    </div>
                  </div>
                  {isAudio && inlineAudioOpen ? (
                    <div className="pl-9">
                      {focusAudioStatusMulti === "loading" ? (
                        <div className="small muted mb-2">Загрузка аудио...</div>
                      ) : null}
                      {focusAudioStatusMulti === "error" ? (
                        <div className="small text-[var(--danger)] mb-2">
                          {focusAudioErrorMulti || "Не удалось воспроизвести аудио."}
                        </div>
                      ) : null}
                      <AudioPlayer
                        src={inlineAudioSrc}
                        autoPlay
                        onLoadStart={() => setFocusAudioStatusMulti("loading")}
                        onCanPlay={() => setFocusAudioStatusMulti("ready")}
                        onError={() => {
                          setFocusAudioStatusMulti("error");
                          setFocusAudioErrorMulti(null);
                        }}
                      />
                    </div>
                  ) : null}
                  {isImage && inlineImageOpen ? (
                    <div className="pl-9">
                      <ImageViewer src={inlineImageSrc} testId={`focus-inline-image-${entry.id}`} heightClass="h-24" />
                    </div>
                  ) : null}
                </div>
              );
            })
          ) : (
            <div className="small muted">{"\u041d\u0435\u0442 \u0444\u0430\u0439\u043b\u043e\u0432"}</div>
          )}
        </div>
      </Card>
      <div className="small muted mt-2">
        {"\u0422\u0438\u043f\u044b:"}{" "}
        {focusAggregate.types.map((entry) => `${entry.label} \u00d7${entry.count}`).join(", ") || "-"}
      </div>
      <div className="small muted mt-1">
        {"\u0418\u0441\u0442\u043e\u0447\u043d\u0438\u043a\u0438:"}{" "}
        {focusAggregate.sources.map((entry) => `${entry.label} \u00d7${entry.count}`).join(", ") || "-"}
      </div>
    </>
  );
}

function FocusHeaderSingle({
  focusSubtitle,
  focusVisual,
  focusImageEligible,
  focusImageSrc,
  focusDisplayTitle,
  focusDisplayType,
  focusDisplaySource,
  focusAudioEligible,
  focusAudioStatus,
  focusAudioError,
  focusAudioSrc,
  setFocusAudioStatus,
  setFocusAudioError,
  onOpenImage,
}: {
  focusSubtitle: string;
  focusVisual: { kind: string; icon: JSX.Element; thumbUrl?: string } | null;
  focusImageEligible: boolean;
  focusImageSrc: string;
  focusDisplayTitle: string;
  focusDisplayType: string;
  focusDisplaySource: string;
  focusAudioEligible: boolean;
  focusAudioStatus: "idle" | "loading" | "ready" | "error";
  focusAudioError: string | null;
  focusAudioSrc: string;
  setFocusAudioStatus: (value: "idle" | "loading" | "ready" | "error") => void;
  setFocusAudioError: (value: string | null) => void;
  onOpenImage: (src: string, title?: string) => void;
}) {
  return (
    <>
      <div className="small" data-testid="focus-subtitle">
        {focusSubtitle}
      </div>
      <Card className="p-3 mt-2.5">
        <div className="row gap-2.5 items-center">
          {focusVisual ? <FileVisual visual={focusVisual} size={32} showThumb={false} /> : null}
          <div className="col gap-1 min-w-0">
            {focusImageEligible ? (
              <button
                type="button"
                className="font-semibold text-left"
                data-testid="focus-file-name"
                onClick={() => onOpenImage(focusImageSrc, focusDisplayTitle)}
              >
                {focusDisplayTitle || "Без названия"}
              </button>
            ) : (
              <div className="font-semibold" data-testid="focus-file-name">
                {focusDisplayTitle || "Без названия"}
              </div>
            )}
            <div className="small">Тип: {focusDisplayType || "-"}</div>
            <div className="small">Источник: {focusDisplaySource || "-"}</div>
          </div>
        </div>
        {focusAudioEligible ? (
          <div
            className="mt-3 pt-3 border-t border-[var(--border)]"
            data-testid="focus-audio-player"
            aria-busy={focusAudioStatus === "loading"}
          >
            {focusAudioStatus === "loading" ? <div className="small muted mb-2">{"Загрузка аудио..."}</div> : null}
            {focusAudioStatus === "error" ? (
              <div className="small text-[var(--danger)] mb-2">
                {focusAudioError || "Не удалось загрузить аудио."}
              </div>
            ) : null}
            <AudioPlayer
              src={focusAudioSrc}
              onLoadStart={() => setFocusAudioStatus("loading")}
              onCanPlay={() => setFocusAudioStatus("ready")}
              onError={() => {
                setFocusAudioStatus("error");
                setFocusAudioError(null);
              }}
            />
            <div className="row mt-2">
              <a href={focusAudioSrc} target="_blank" rel="noreferrer" className="small muted underline">
                {"Открыть/Скачать"}
              </a>
            </div>
          </div>
        ) : null}
        {focusImageEligible ? (
          <div className="mt-3 pt-3 border-t border-[var(--border)]" data-testid="focus-image-viewer">
            <ImageViewer src={focusImageSrc} showLink heightClass="h-40" />
          </div>
        ) : null}
      </Card>
    </>
  );
}

function FocusActions({
  focusMulti,
  focusCount,
  focusId,
  focusActionBusy,
  focusPressedAction,
  onResolveBulk,
  onResolveSingle,
  onCreateRule,
  onBulkTag,
  onBulkIgnore,
  onBulkDelete,
  onTagSingle,
  onIgnoreSingle,
  onDeleteSingle,
}: {
  focusMulti: boolean;
  focusCount: number;
  focusId: number;
  focusActionBusy: boolean;
  focusPressedAction: string | null;
  onResolveBulk: () => void;
  onResolveSingle: () => void;
  onCreateRule: () => void;
  onBulkTag: () => void;
  onBulkIgnore: () => void;
  onBulkDelete: () => void;
  onTagSingle: () => void;
  onIgnoreSingle: () => void;
  onDeleteSingle: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 mt-3.5" data-testid="focus-actions">
      {focusMulti ? (
        <>
          <Button
            data-testid="manual-focus-bulk-resolve"
            onClick={onResolveBulk}
            disabled={focusActionBusy}
            variant={focusPressedAction === "bulk-resolve" ? "primary" : "secondary"}
            size="sm"
            className="w-full"
          >
            <ArchiveIcon width={16} height={16} className="text-current opacity-85" /> Отправить в библиотеку ({focusCount})
          </Button>
          <Button
            data-testid="focus-create-rule"
            onClick={onCreateRule}
            disabled={!focusCount || focusActionBusy}
            variant="secondary"
            size="sm"
            className="w-full"
          >
            <MixerHorizontalIcon width={16} height={16} className="text-current opacity-85" /> Создать правило для всех
          </Button>
          <Button
            data-testid="manual-focus-bulk-tag"
            variant="secondary"
            onClick={onBulkTag}
            disabled={focusActionBusy}
            size="sm"
            className="w-full"
          >
            <BadgeIcon width={16} height={16} className="text-current opacity-85" /> Присвоить тег
          </Button>
          <Button
            data-testid="manual-focus-bulk-ignore"
            variant="secondary"
            onClick={onBulkIgnore}
            disabled={focusActionBusy}
            size="sm"
            className="w-full"
          >
            <CircleBackslashIcon width={16} height={16} className="text-current opacity-85" /> Игнорировать
          </Button>
          <Button
            data-testid="manual-focus-bulk-delete"
            variant="secondary"
            onClick={onBulkDelete}
            disabled={focusActionBusy}
            size="sm"
            className="w-full mt-1 border-[var(--danger-border)] text-[var(--danger)] hover:(bg-[var(--danger-bg-hover)] border-[var(--danger-border-strong)])"
          >
            <TrashIcon width={16} height={16} className="text-current opacity-85" /> Удалить
          </Button>
        </>
      ) : (
        <>
          <Button
            data-testid="manual-focus-resolve"
            onClick={onResolveSingle}
            disabled={!focusId || focusActionBusy}
            variant={focusPressedAction === "resolve" ? "primary" : "secondary"}
            size="sm"
            className="w-full"
          >
            <ArchiveIcon width={16} height={16} className="text-current opacity-85" /> Отправить в библиотеку
          </Button>
          <Button
            data-testid="focus-create-rule"
            onClick={onCreateRule}
            disabled={!focusId || focusActionBusy}
            variant="secondary"
            size="sm"
            className="w-full"
          >
            <MixerHorizontalIcon width={16} height={16} className="text-current opacity-85" /> Создать правило
          </Button>
          <Button
            data-testid="manual-focus-tag"
            variant="secondary"
            onClick={onTagSingle}
            disabled={!focusId || focusActionBusy}
            size="sm"
            className="w-full"
          >
            <BadgeIcon width={16} height={16} className="text-current opacity-85" /> Присвоить тег
          </Button>
          <Button
            data-testid="manual-focus-ignore"
            variant="secondary"
            onClick={onIgnoreSingle}
            disabled={!focusId || focusActionBusy}
            size="sm"
            className="w-full"
          >
            <CircleBackslashIcon width={16} height={16} className="text-current opacity-85" /> Игнорировать
          </Button>
          <Button
            data-testid="manual-focus-delete"
            variant="secondary"
            onClick={onDeleteSingle}
            disabled={!focusId || focusActionBusy}
            size="sm"
            className="w-full mt-1 border-[var(--danger-border)] text-[var(--danger)] hover:(bg-[var(--danger-bg-hover)] border-[var(--danger-border-strong)])"
          >
            <TrashIcon width={16} height={16} className="text-current opacity-85" /> Удалить
          </Button>
        </>
      )}
    </div>
  );
}

export default function FocusPanel(props: FocusPanelProps) {
  const {
    isOpen,
    ariaBusy,
    title,
    onClose,
    focusMulti,
    focusCount,
    focusSubtitle,
    focusDisplayItems,
    focusAggregate,
    selected,
    focusInlineAudioId,
    focusInlineImageId,
    focusAudioStatusMulti,
    focusAudioErrorMulti,
    setFocusAudioStatusMulti,
    setFocusAudioErrorMulti,
    onToggleInlineAudio,
    onToggleInlineImage,
    onToggleSelected,
    onClearAll,
    onOpenImage,
    focusVisual,
    focusImageEligible,
    focusImageSrc,
    focusDisplayTitle,
    focusDisplayType,
    focusDisplaySource,
    focusAudioEligible,
    focusAudioSrc,
    focusAudioStatus,
    focusAudioError,
    setFocusAudioStatus,
    setFocusAudioError,
    focusActionBusy,
    focusPressedAction,
    focusId,
    onResolveBulk,
    onResolveSingle,
    onCreateRule,
    onBulkTag,
    onBulkIgnore,
    onBulkDelete,
    onTagSingle,
    onIgnoreSingle,
    onDeleteSingle,
  } = props;

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      testId="manual-focus"
      closeTestId="manual-focus-close"
      closeLabel="Закрыть"
      ariaBusy={ariaBusy}
      title={title}
    >
      {focusMulti ? (
        <FocusHeaderMulti
          focusCount={focusCount}
          focusDisplayItems={focusDisplayItems}
          focusInlineAudioId={focusInlineAudioId}
          focusInlineImageId={focusInlineImageId}
          focusAudioStatusMulti={focusAudioStatusMulti}
          focusAudioErrorMulti={focusAudioErrorMulti}
          focusAggregate={focusAggregate}
          selected={selected}
          onToggleInlineAudio={onToggleInlineAudio}
          onToggleInlineImage={onToggleInlineImage}
          onToggleSelected={onToggleSelected}
          onClearAll={onClearAll}
          onOpenImage={onOpenImage}
          setFocusAudioStatusMulti={setFocusAudioStatusMulti}
          setFocusAudioErrorMulti={setFocusAudioErrorMulti}
        />
      ) : (
        <FocusHeaderSingle
          focusSubtitle={focusSubtitle}
          focusVisual={focusVisual}
          focusImageEligible={focusImageEligible}
          focusImageSrc={focusImageSrc}
          focusDisplayTitle={focusDisplayTitle}
          focusDisplayType={focusDisplayType}
          focusDisplaySource={focusDisplaySource}
          focusAudioEligible={focusAudioEligible}
          focusAudioStatus={focusAudioStatus}
          focusAudioError={focusAudioError}
          focusAudioSrc={focusAudioSrc}
          setFocusAudioStatus={setFocusAudioStatus}
          setFocusAudioError={setFocusAudioError}
          onOpenImage={onOpenImage}
        />
      )}
      <FocusActions
        focusMulti={focusMulti}
        focusCount={focusCount}
        focusId={focusId}
        focusActionBusy={focusActionBusy}
        focusPressedAction={focusPressedAction}
        onResolveBulk={onResolveBulk}
        onResolveSingle={onResolveSingle}
        onCreateRule={onCreateRule}
        onBulkTag={onBulkTag}
        onBulkIgnore={onBulkIgnore}
        onBulkDelete={onBulkDelete}
        onTagSingle={onTagSingle}
        onIgnoreSingle={onIgnoreSingle}
        onDeleteSingle={onDeleteSingle}
      />
    </SideSheet>
  );
}
