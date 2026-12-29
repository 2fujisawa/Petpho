"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { GridSizeSlider } from "./ui";

const template = (columns: number) => `repeat(${columns}, minmax(0, 1fr))`;

// Shared by the Dashboard and Originals, and kept while switching between them.
let lastColumns = 5;

// A toolbar with the photo size slider, then rows of photos. The size lives here
// rather than in the page, so dragging the slider only touches the grid and not
// every photo in it.
export function PhotoGrid({ toolbar, children }: { toolbar?: ReactNode; children: ReactNode }) {
  const [columns, setColumns] = useState(lastColumns);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        {toolbar}
        <GridSizeSlider columns={columns} onChange={(n) => { lastColumns = n; setColumns(n); }} />
      </div>
      <GlidingGrid columns={columns}>{children}</GlidingGrid>
    </>
  );
}

// When the number per row changes, each photo glides from where it was to its
// new place and size instead of jumping there.
function GlidingGrid({ columns, children }: { columns: number; children: ReactNode }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const shownColumns = useRef(columns);
  const glides = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const from = shownColumns.current;
    shownColumns.current = columns;
    if (!grid || from === columns || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cards = Array.from(grid.children);
    // Put the old layout back for a moment to see where everything was. A glide
    // still under way is included, so changing your mind halfway stays smooth.
    grid.style.gridTemplateColumns = template(from);
    const before = cards.map((card) => card.getBoundingClientRect());
    glides.current.forEach((glide) => glide.cancel());
    glides.current = [];
    grid.style.gridTemplateColumns = template(columns);
    const after = cards.map((card) => card.getBoundingClientRect());

    const onScreen = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight;
    cards.forEach((card, i) => {
      const a = before[i];
      const b = after[i];
      if (!b.width || !b.height || (!onScreen(a) && !onScreen(b))) return;
      glides.current.push(card.animate(
        [
          {
            transformOrigin: "0 0",
            transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`,
          },
          { transformOrigin: "0 0", transform: "none" },
        ],
        { id: "glide", duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      ));
    });
  }, [columns]);

  return (
    // items-start keeps each photo its own height instead of stretching it to
    // the tallest in its row.
    <div ref={gridRef} className="grid items-start gap-4" style={{ gridTemplateColumns: template(columns) }}>
      {children}
    </div>
  );
}
