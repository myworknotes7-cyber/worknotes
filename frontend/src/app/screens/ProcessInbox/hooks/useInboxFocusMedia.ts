import { useEffect, useState } from "react";

export default function useInboxFocusMedia(params: {
  focusId: number;
  focusIds: number[];
  focusMulti: boolean;
  focusAudioEligible: boolean;
  focusAudioIds: number[];
  setImageModal: React.Dispatch<React.SetStateAction<{ open: boolean; src: string; title: string }>>;
}) {
  const { focusId, focusIds, focusMulti, focusAudioEligible, focusAudioIds, setImageModal } = params;
  const [focusAudioStatus, setFocusAudioStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [focusAudioError, setFocusAudioError] = useState<string | null>(null);
  const [focusAudioStatusMulti, setFocusAudioStatusMulti] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [focusAudioErrorMulti, setFocusAudioErrorMulti] = useState<string | null>(null);
  const [focusAudioIndex, setFocusAudioIndex] = useState(0);
  const [focusInlineAudioId, setFocusInlineAudioId] = useState<number | null>(null);
  const [focusInlineImageId, setFocusInlineImageId] = useState<number | null>(null);

  useEffect(() => {
    setFocusAudioStatus("idle");
    setFocusAudioError(null);
  }, [focusId, focusAudioEligible]);

  useEffect(() => {
    setFocusAudioStatusMulti("idle");
    setFocusAudioErrorMulti(null);
    setFocusAudioIndex(0);
  }, [focusMulti, focusAudioIds.join(",")]);

  useEffect(() => {
    setFocusInlineImageId(null);
  }, [focusIds.join(","), focusMulti]);

  useEffect(() => {
    setFocusInlineAudioId(null);
  }, [focusIds.join(",")]);

  useEffect(() => {
    setImageModal({ open: false, src: "", title: "" });
  }, [focusId, focusMulti, setImageModal]);

  return {
    focusAudioStatus,
    setFocusAudioStatus,
    focusAudioError,
    setFocusAudioError,
    focusAudioStatusMulti,
    setFocusAudioStatusMulti,
    focusAudioErrorMulti,
    setFocusAudioErrorMulti,
    focusAudioIndex,
    setFocusAudioIndex,
    focusInlineAudioId,
    setFocusInlineAudioId,
    focusInlineImageId,
    setFocusInlineImageId,
  };
}
