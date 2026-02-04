import { useEffect } from "react";

export default function useInboxScrollMetrics(params: {
  listRef: React.RefObject<HTMLDivElement>;
  groupedLength: number;
  previewLength: number;
  search: string;
  hasSelection: boolean;
  setViewportHeight: React.Dispatch<React.SetStateAction<number>>;
  setScrollTop: React.Dispatch<React.SetStateAction<number>>;
  setListOffsetTop: React.Dispatch<React.SetStateAction<number>>;
}) {
  const {
    listRef,
    groupedLength,
    previewLength,
    search,
    hasSelection,
    setViewportHeight,
    setScrollTop,
    setListOffsetTop,
  } = params;

  useEffect(() => {
    const updateMetrics = () => {
      setViewportHeight(window.innerHeight || 800);
      setScrollTop(window.scrollY || 0);
      if (listRef.current) {
        const rect = listRef.current.getBoundingClientRect();
        setListOffsetTop(rect.top + window.scrollY);
      }
    };
    updateMetrics();
    window.addEventListener("scroll", updateMetrics, { passive: true });
    window.addEventListener("resize", updateMetrics);
    return () => {
      window.removeEventListener("scroll", updateMetrics);
      window.removeEventListener("resize", updateMetrics);
    };
  }, [listRef, setListOffsetTop, setScrollTop, setViewportHeight]);

  useEffect(() => {
    if (!listRef.current) return;
    const rect = listRef.current.getBoundingClientRect();
    setListOffsetTop(rect.top + (window.scrollY || 0));
  }, [groupedLength, hasSelection, listRef, previewLength, search, setListOffsetTop]);
}
