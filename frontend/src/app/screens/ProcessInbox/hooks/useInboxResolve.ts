import { useState } from "react";

import type { ResolveChoice } from "../../../components/ResolveModal";
import type { PreviewItem } from "../utils/inboxUtils";

type UseInboxResolveResult = {
  resolveOpen: boolean;
  setResolveOpen: (value: boolean) => void;
  resolveItem: PreviewItem | null;
  setResolveItem: (value: PreviewItem | null) => void;
  resolveMode: "single" | "bulk";
  setResolveMode: (value: "single" | "bulk") => void;
  resolveTargetIds: number[];
  setResolveTargetIds: (value: number[]) => void;
  resolveChoice: ResolveChoice;
  setResolveChoice: (value: ResolveChoice) => void;
  resolveError: string | null;
  setResolveError: (value: string | null) => void;
  resolveLoading: boolean;
  setResolveLoading: (value: boolean) => void;
  resolveReport: { failed: Array<{ id: number; error: string }> } | null;
  setResolveReport: (value: { failed: Array<{ id: number; error: string }> } | null) => void;
};

export default function useInboxResolve(): UseInboxResolveResult {
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveItem, setResolveItem] = useState<PreviewItem | null>(null);
  const [resolveMode, setResolveMode] = useState<"single" | "bulk">("single");
  const [resolveTargetIds, setResolveTargetIds] = useState<number[]>([]);
  const [resolveChoice, setResolveChoice] = useState<ResolveChoice>({
    domain: "",
    ruleId: "",
    applySystemTags: true,
  });
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveLoading, setResolveLoading] = useState(false);
  const [resolveReport, setResolveReport] = useState<{ failed: Array<{ id: number; error: string }> } | null>(null);

  return {
    resolveOpen,
    setResolveOpen,
    resolveItem,
    setResolveItem,
    resolveMode,
    setResolveMode,
    resolveTargetIds,
    setResolveTargetIds,
    resolveChoice,
    setResolveChoice,
    resolveError,
    setResolveError,
    resolveLoading,
    setResolveLoading,
    resolveReport,
    setResolveReport,
  };
}
