"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export const runtime = "edge";

const GRID_COLUMNS = 10;
const GRID_GAP = 12;
const BASE_ROW_HEIGHT = 140;
const EXTRA_DRAG_SPACE = 800;

type GridBox = {
  id: string;
  label: string;
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  bgClass: string;
};

type FloatingRect = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type InteractionKind = "move" | "resize";

const initialBoxes: GridBox[] = [
  {
    id: "box-1",
    label: "Box 1",
    col: 1,
    row: 1,
    colSpan: 3,
    rowSpan: 2,
    bgClass: "bg-orange-200",
  },
  {
    id: "box-2",
    label: "Box 2",
    col: 4,
    row: 1,
    colSpan: 4,
    rowSpan: 3,
    bgClass: "bg-sky-200",
  },
  {
    id: "box-3",
    label: "Box 3",
    col: 2,
    row: 4,
    colSpan: 5,
    rowSpan: 2,
    bgClass: "bg-emerald-200",
  },
];

const clamp = (value: number, min: number, max: number) => {
  if (max <= min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
};

export default function Home() {
  // tracking boxes as grid items and the one that is floating
  const [boxes, setBoxes] = useState<GridBox[]>(initialBoxes);
  const [floating, setFloating] = useState<FloatingRect | null>(null);

  // storing the rendered grid size to convert px <-> columns
  const [gridMetrics, setGridMetrics] = useState({ width: 0, height: 0 });
  const gridRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<{
    id: string;
    type: InteractionKind;
    originX: number;
    originY: number;
    rect: FloatingRect;
  } | null>(null);
  const metricsRef = useRef(gridMetrics);

  useEffect(() => {
    metricsRef.current = gridMetrics;
  }, [gridMetrics]);

  useEffect(() => {
    const node = gridRef.current;
    if (!node) {
      return;
    }
    const update = () => {
      setGridMetrics({ width: node.clientWidth, height: node.clientHeight });
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      setGridMetrics({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const columnWidth = useMemo(() => {
    if (gridMetrics.width <= 0) {
      return 0;
    }
    const totalGaps = GRID_GAP * (GRID_COLUMNS - 1);
    const usableWidth = gridMetrics.width - totalGaps;
    return usableWidth > 0 ? usableWidth / GRID_COLUMNS : 0;
  }, [gridMetrics.width]);

  const columnUnit = columnWidth || BASE_ROW_HEIGHT;
  const rowHeight = columnUnit;
  const trackWidth = columnUnit + GRID_GAP;
  const trackHeight = rowHeight + GRID_GAP;

  // metadata about the box that is currently floating
  const floatingBoxMeta = floating
    ? boxes.find((box) => box.id === floating.id) ?? null
    : null;

  // calculate how many columns/rows the lifted card currently covers
  const floatingSpanCols =
    floating && columnWidth
      ? Math.max(1, Math.round((floating.width + GRID_GAP) / trackWidth))
      : floatingBoxMeta?.colSpan ?? null;
  const floatingSpanRows = floating
    ? Math.max(1, Math.round((floating.height + GRID_GAP) / trackHeight))
    : floatingBoxMeta?.rowSpan ?? null;

  const gridBackground = {
    backgroundImage:
      "linear-gradient(90deg, rgba(148,163,184,0.4) 1px, transparent 1px)," +
      "linear-gradient(0deg, rgba(148,163,184,0.4) 1px, transparent 1px)",
    backgroundSize: `${trackWidth}px ${trackHeight}px`,
    backgroundPosition: "0 0",
  } as const;

  // figure out how tall the base grid is and extend while dragging
  const baseRowCount = boxes.reduce(
    (max, box) => Math.max(max, box.row + box.rowSpan - 1),
    0
  );
  const floatingRowCount = floating
    ? Math.max(
        0,
        Math.ceil((floating.y + floating.height) / (trackHeight || 1))
      )
    : 0;
  const totalRows = Math.max(baseRowCount, floatingRowCount, 1);
  const gridPixelHeight =
    totalRows * rowHeight + (totalRows > 0 ? (totalRows - 1) * GRID_GAP : 0);

  // convert a box's grid position to pixel rect for floating
  const toRect = useCallback(
    (box: GridBox): FloatingRect => {
      const width = box.colSpan * columnUnit + (box.colSpan - 1) * GRID_GAP;
      const height = box.rowSpan * rowHeight + (box.rowSpan - 1) * GRID_GAP;
      const x = (box.col - 1) * trackWidth;
      const y = (box.row - 1) * trackHeight;
      return { id: box.id, x, y, width, height };
    },
    [columnUnit, rowHeight, trackHeight, trackWidth]
  );

  // When user clicks a box, stash its pixel rect so we can float it.
  const selectBox = useCallback(
    (boxId: string) => {
      if (!columnWidth) {
        return;
      }
      const box = boxes.find((item) => item.id === boxId);
      if (!box) {
        return;
      }
      setFloating(toRect(box));
      interactionRef.current = null;
    },
    [boxes, columnWidth, toRect]
  );

  // once user release snap to nearest whole cells
  const snapFloating = useCallback(() => {
    if (!floating || !columnWidth) {
      setFloating(null);
      return;
    }
    const spanX = Math.max(
      1,
      Math.round((floating.width + GRID_GAP) / trackWidth)
    );
    // Clamp span to grid size so it never overflows
    const clampedSpanX = Math.min(spanX, GRID_COLUMNS);
    let nextCol = Math.round(floating.x / trackWidth) + 1;
    // Clamp column so the box never overflows the grid
    const maxColStart = Math.max(1, GRID_COLUMNS - clampedSpanX + 1);
    nextCol = clamp(nextCol, 1, maxColStart);
    const spanY = Math.max(
      1,
      Math.round((floating.height + GRID_GAP) / trackHeight)
    );
    const nextRow = Math.max(1, Math.round(floating.y / trackHeight) + 1);
    setBoxes((current) =>
      current.map((box) =>
        box.id === floating.id
          ? {
              ...box,
              col: nextCol,
              row: nextRow,
              colSpan: clampedSpanX,
              rowSpan: spanY,
            }
          : box
      )
    );
    setFloating(null);
    interactionRef.current = null;
  }, [floating, columnWidth, trackHeight, trackWidth]);

  // handles both dragging the entire card and resizing from corner
  const handlePointerMove = useCallback(
    (event: PointerEvent) => {
      const info = interactionRef.current;
      if (!info) {
        return;
      }
      event.preventDefault();
      const deltaX = event.clientX - info.originX;
      const deltaY = event.clientY - info.originY;
      if (info.type === "move") {
        // keep the floating card inside the measured grid width while dragging
        const containerWidth = Math.max(
          metricsRef.current.width,
          info.rect.width
        );
        const maxX = Math.max(0, containerWidth - info.rect.width);
        const x = clamp(info.rect.x + deltaX, 0, maxX);
        const provisionalHeight = metricsRef.current.height + EXTRA_DRAG_SPACE;
        const maxY = Math.max(0, provisionalHeight - info.rect.height);
        const y = clamp(info.rect.y + deltaY, 0, maxY);
        setFloating((current) => {
          if (!current || current.id !== info.id) {
            return current;
          }
          return { ...current, x, y };
        });
        return;
      }
      // resizing - push width/height but never smaller than a single cell
      const minWidth = columnUnit || info.rect.width;
      const minHeight = rowHeight;
      const containerWidth = Math.max(
        metricsRef.current.width,
        info.rect.x + info.rect.width
      );
      const availableWidth = Math.max(minWidth, containerWidth - info.rect.x);
      const width = clamp(info.rect.width + deltaX, minWidth, availableWidth);
      const availableHeight = Math.max(
        minHeight,
        metricsRef.current.height + EXTRA_DRAG_SPACE - info.rect.y
      );
      const height = clamp(
        info.rect.height + deltaY,
        minHeight,
        availableHeight
      );
      setFloating((current) => {
        if (!current || current.id !== info.id) {
          return current;
        }
        return { ...current, width, height };
      });
    },
    [columnUnit, rowHeight]
  );

  const handlePointerUp = useCallback(
    function handlePointerUpInternal() {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUpInternal);
      interactionRef.current = null;
    },
    [handlePointerMove]
  );

  // useCallback to memoize the beginInteraction function so the pointer listeners
  // always get the same reference and don't need to keep unsubscribing/resubscribing.
  const beginInteraction = useCallback(
    (type: InteractionKind) => (event: React.PointerEvent) => {
      if (!floating) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      interactionRef.current = {
        id: floating.id,
        type,
        originX: event.clientX,
        originY: event.clientY,
        rect: floating,
      };
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
    },
    [floating, handlePointerMove, handlePointerUp]
  );

  // useCallback here too so the grid onPointerDown prop isn't churned each render.
  const handleContainerPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!floating) {
        return;
      }
      if (event.target === event.currentTarget) {
        snapFloating();
      }
    },
    [floating, snapFloating]
  );

  useEffect(() => {
    if (!floating) {
      return;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter") {
        snapFloating();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [floating, snapFloating]);

  useEffect(() => {
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-6 py-12">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Interactive Grid System
          </h1>
        </header>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div
            ref={gridRef}
            className="relative grid overflow-hidden rounded-xl border border-slate-200 bg-white"
            style={{
              gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
              gridAutoRows: `${rowHeight}px`,
              columnGap: `${GRID_GAP}px`,
              rowGap: `${GRID_GAP}px`,
              minHeight: `${gridPixelHeight}px`,
              ...gridBackground,
            }}
            onPointerDown={handleContainerPointerDown}
          >
            {boxes.map((box) => {
              const isFloating = floating?.id === box.id;
              return (
                <button
                  key={box.id}
                  type="button"
                  data-box
                  disabled={isFloating}
                  aria-hidden={isFloating}
                  onClick={() => selectBox(box.id)}
                  className={`flex h-full w-full items-center justify-center rounded-xl border border-slate-200 text-lg font-medium text-slate-700 shadow-sm transition ${
                    isFloating
                      ? "pointer-events-none opacity-0"
                      : "hover:border-slate-400"
                  } ${box.bgClass}`}
                  style={{
                    gridColumn: `${box.col} / span ${box.colSpan}`,
                    gridRow: `${box.row} / span ${box.rowSpan}`,
                  }}
                >
                  {box.label}
                </button>
              );
            })}
            {floating && floatingBoxMeta ? (
              <div
                role="presentation"
                // Floating card rides above the grid while drag or resize it.
                className={`absolute z-20 flex select-none flex-col rounded-xl border border-slate-300 p-5 text-left text-slate-900 shadow-xl cursor-grab active:cursor-grabbing ${floatingBoxMeta.bgClass}`}
                style={{
                  top: floating.y,
                  left: floating.x,
                  width: floating.width,
                  height: floating.height,
                  touchAction: "none",
                }}
                onDoubleClick={snapFloating}
                onPointerDown={beginInteraction("move")}
              >
                <div className="text-sm font-medium text-slate-500">
                  {floatingBoxMeta.label}
                </div>

                {/* Size info */}
                <div className="mt-auto text-sm text-slate-500">
                  {floatingSpanCols ?? floatingBoxMeta.colSpan} cols ·{" "}
                  {floatingSpanRows ?? floatingBoxMeta.rowSpan} rows
                </div>

                {/* Resize handle */}
                <div
                  className="pointer-events-auto absolute bottom-3 right-3 h-8 w-8 cursor-se-resize rounded-lg border border-slate-300 bg-slate-100"
                  onPointerDown={beginInteraction("resize")}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M14.5895 16.0032L5.98291 7.39664L7.39712 5.98242L16.0037 14.589V7.00324H18.0037V18.0032H7.00373V16.0032H14.5895Z"></path>
                  </svg>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
