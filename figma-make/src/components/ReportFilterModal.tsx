"use client";

import { createPortal } from "react-dom";
import { useEffect, useId, type CSSProperties } from "react";
import { Eye, EyeOff, X } from "lucide-react";

import { Button } from "./ui/button";

type TagFilterSelection = Record<string, Set<string>>;

type TagType = {
  id: string;
  name: string;
};

type Tag = {
  id: string;
  name: string;
  color: string;
};

type ReportFilterModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tagTypes: TagType[];
  filterTagsByTypeId: Map<string, Tag[]>;
  reportTagFilters: TagFilterSelection;
  onToggleTag: (tagTypeId: string, tagId: string) => void;
  onSelectAll: (tagTypeId: string) => void;
  onDisableAll: (tagTypeId: string) => void;
};

const modalStyles: Record<string, CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.55)",
    zIndex: 2200,
  },
  container: {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "min(720px, calc(100% - 32px))",
    background: "#ffffff",
    borderRadius: 18,
    boxShadow: "0 28px 80px rgba(15, 23, 42, 0.22)",
    border: "1px solid #e5e7eb",
    zIndex: 2210,
    display: "flex",
    flexDirection: "column",
    maxHeight: "85vh",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 18px",
    borderBottom: "1px solid #e5e7eb",
    background: "#f6f7fb",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: "#111827",
    letterSpacing: "-0.01em",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#6b7280",
  },
  body: {
    padding: "18px 20px 20px",
    display: "flex",
    flexDirection: "column",
    gap: 16,
    overflowY: "auto",
    overflowX: "hidden",
  },
  section: {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: 14,
    padding: "12px 14px",
    boxShadow: "0 10px 36px rgba(0, 0, 0, 0.06)",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  actionsRow: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "flex-end",
  },
  chipGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    width: "100%",
    alignItems: "flex-start",
  },
};

export function ReportFilterModal({
  open,
  onOpenChange,
  tagTypes,
  filterTagsByTypeId,
  reportTagFilters,
  onToggleTag,
  onSelectAll,
  onDisableAll,
}: ReportFilterModalProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }

    const { style } = document.body;
    const previousOverflow = style.overflow;
    style.overflow = "hidden";

    return () => {
      style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === "undefined") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onOpenChange, open]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div>
      <div style={modalStyles.backdrop} onClick={() => onOpenChange(false)} />
      <div
        style={modalStyles.container}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div style={modalStyles.header}>
          <div>
            <div id={titleId} style={modalStyles.headerTitle}>
              Filter by tags
            </div>
            <div id={descriptionId} style={modalStyles.headerSubtitle}>
              Employees must match the active tags in every tag type.
            </div>
          </div>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-full"
            onClick={() => onOpenChange(false)}
            aria-label="Close report filters"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div style={modalStyles.body}>
          {tagTypes.map(tagType => {
            const tagsForType = filterTagsByTypeId.get(tagType.id) ?? [];
            const selectedSet =
              reportTagFilters[tagType.id] ?? new Set(tagsForType.map(tag => tag.id));
            const allSelected = tagsForType.length > 0 && selectedSet.size === tagsForType.length;
            const noneSelected = selectedSet.size === 0;

            return (
              <div key={tagType.id} style={modalStyles.section}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-gray-900">{tagType.name}</span>
                    <span className="text-xs text-gray-500">
                      {tagsForType.length === 0
                        ? "No tags defined yet."
                        : `${selectedSet.size} of ${tagsForType.length} active`}
                    </span>
                  </div>
                  <div style={modalStyles.actionsRow}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => onSelectAll(tagType.id)}
                      disabled={allSelected || tagsForType.length === 0}
                    >
                      Activate all
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8"
                      onClick={() => onDisableAll(tagType.id)}
                      disabled={noneSelected || tagsForType.length === 0}
                    >
                      Disable all
                    </Button>
                  </div>
                </div>
                <div style={modalStyles.chipGrid}>
                  {tagsForType.length === 0 ? (
                    <span className="text-xs text-gray-500">Add tags to use this filter.</span>
                  ) : (
                    tagsForType.map(tag => {
                      const isActive = selectedSet.has(tag.id);

                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => onToggleTag(tagType.id, tag.id)}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-indigo-300 ${
                            isActive
                              ? "bg-indigo-50 border-indigo-300 text-indigo-700 shadow-sm"
                              : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                          }`}
                          style={{ minWidth: 160, maxWidth: 240, flex: "0 0 auto" }}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-gray-200"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="truncate max-w-[72px]">{tag.name}</span>
                          <span className="w-4 h-4 flex items-center justify-center ml-auto">
                            {isActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
