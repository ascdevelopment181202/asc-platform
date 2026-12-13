"use client";

import { useRef, useState } from "react";

/** A signature pad that writes the drawing into a hidden "signature" field as a PNG data URL. */
export function SignaturePad() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [value, setValue] = useState("");
  const drawing = useRef(false);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height] as const;
  };
  const ctx = () => {
    const x = canvas.current!.getContext("2d")!;
    x.lineWidth = 3;
    x.lineCap = "round";
    x.lineJoin = "round";
    x.strokeStyle = "#1e3a8a";
    return x;
  };

  return (
    <div>
      <canvas
        ref={canvas}
        width={640}
        height={220}
        aria-label="Customer signature"
        className="h-[150px] w-full touch-none rounded-2xl border border-dashed border-slate-300 bg-white/80"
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
        <span>{value ? "Signed" : "Customer signs above"}</span>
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
