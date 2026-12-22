"use client";

import { useRef, useState } from "react";

/** Draw-your-signature box. Writes a PNG data URL into a hidden "signature" field. */
export function SignBox() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [value, setValue] = useState("");

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height] as const;
  };
  const ctx = () => {
    const x = canvas.current!.getContext("2d")!;
    x.lineWidth = 3.2;
    x.lineCap = "round";
    x.lineJoin = "round";
    x.strokeStyle = "#1e3a8a";
    return x;
  };

  return (
    <div>
      <canvas
        ref={canvas}
        width={720}
        height={220}
        aria-label="Draw your signature"
        className="h-[140px] w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          const [x, y] = point(e);
          const c = ctx();
          c.beginPath();
          c.moveTo(x, y);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const [x, y] = point(e);
          const c = ctx();
          c.lineTo(x, y);
          c.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
          setValue(canvas.current!.toDataURL("image/png"));
        }}
      />
      <input type="hidden" name="signature" value={value} />
      <div className="mt-1 flex justify-between text-xs text-slate-500">
        <span>{value ? "Got it" : "Sign above with your finger or mouse"}</span>
        <button
          type="button"
          className="font-medium text-slate-700 underline"
          onClick={() => {
            const c = canvas.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            setValue("");
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
