"use client";

import { useRef, useState } from "react";
import type { SectionKey } from "@/lib/cv-types";

type Props = {
  sections: SectionKey[];
  labels: Record<SectionKey, string>;
  instructions: string;
  moveLabel: (name: string, direction: "up" | "down") => string;
  onMove: (from: SectionKey, to: SectionKey) => void;
};

export default function SectionOrderEditor({ sections, labels, instructions, moveLabel, onMove }: Props) {
  const [dragging, setDragging] = useState<SectionKey | null>(null);
  const [over, setOver] = useState<SectionKey | null>(null);
  const source = useRef<SectionKey | null>(null);
  const finish = (target?: SectionKey) => {
    if (source.current && target && source.current !== target) onMove(source.current, target);
    source.current = null; setDragging(null); setOver(null);
  };
  const targetAt = (x: number, y: number) => {
    const element = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-section-key]");
    const key = element?.dataset.sectionKey;
    return sections.find(section => section === key);
  };
  return <ol className="section-order-list" aria-label={instructions}>
    {sections.map((section, index) => <li key={section} data-section-key={section} className={`${dragging === section ? "is-dragging " : ""}${over === section ? "is-drop-target" : ""}`}>
      <button className="section-drag-handle" type="button" aria-label={`${instructions} ${labels[section]}`} title={instructions}
        onPointerDown={event => { event.preventDefault(); source.current = section; setDragging(section); event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { if (source.current) setOver(targetAt(event.clientX, event.clientY) ?? null); }}
        onPointerUp={event => finish(targetAt(event.clientX, event.clientY))}
        onPointerCancel={() => finish()}>
        <span aria-hidden="true">⠿</span><span>{labels[section]}</span>
      </button>
      <div className="section-order-keyboard">
        <button type="button" aria-label={moveLabel(labels[section], "up")} title={moveLabel(labels[section], "up")} disabled={index === 0} onClick={() => onMove(section, sections[index - 1])}>↑</button>
        <button type="button" aria-label={moveLabel(labels[section], "down")} title={moveLabel(labels[section], "down")} disabled={index === sections.length - 1} onClick={() => onMove(section, sections[index + 1])}>↓</button>
      </div>
    </li>)}
  </ol>;
}
