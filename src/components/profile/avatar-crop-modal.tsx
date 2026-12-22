"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Modal, Slider } from "antd";
import { messages } from "@/lib/messages";

const mp = messages.profile.photo;

/** Canvas pixels; drawn at twice the 260px it is shown at, so it stays sharp. */
const SIZE = 520;
/** The circle sits this far inside the square preview (canvas pixels). */
const INSET = 20;
/** What is uploaded: a square the server stores as is. */
const OUTPUT = 512;
const STEP = 16;

interface Offset {
  x: number;
  y: number;
}

/**
 * Position a picked picture inside the round frame: drag or arrow keys to
 * move, the slider to zoom. Answers a square JPEG of what the circle shows.
 */
export function AvatarCropModal({
  image,
  saving,
  error,
  onCancel,
  onDone,
}: {
  /** Null keeps the modal closed. */
  readonly image: HTMLImageElement | null;
  readonly saving: boolean;
  readonly error: string | null;
  readonly onCancel: () => void;
  readonly onDone: (picture: Blob) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragFrom = useRef<Offset | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });

  // A new picture starts centred and unzoomed.
  const [shown, setShown] = useState(image);
  if (image !== shown) {
    setShown(image);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  /** The picture's drawn size, and how far it may move before an edge shows. */
  const fit = useCallback(
    (scale: number) => {
      if (!image) return { width: 0, height: 0, maxX: 0, maxY: 0 };
      const base = SIZE / Math.min(image.width, image.height);
      const width = image.width * base * scale;
      const height = image.height * base * scale;
      return {
        width,
        height,
        maxX: (width - SIZE) / 2,
        maxY: (height - SIZE) / 2,
      };
    },
    [image],
  );

  const clamp = useCallback(
    (next: Offset, scale: number): Offset => {
      const { maxX, maxY } = fit(scale);
      return {
        x: Math.max(-maxX, Math.min(maxX, next.x)),
        y: Math.max(-maxY, Math.min(maxY, next.y)),
      };
    },
    [fit],
  );

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context || !image) return;
    const { width, height } = fit(zoom);
    context.fillStyle = "#1B2433";
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(
      image,
      (SIZE - width) / 2 + offset.x,
      (SIZE - height) / 2 + offset.y,
      width,
      height,
    );
  }, [image, zoom, offset, fit]);

  function move(dx: number, dy: number) {
    setOffset((current) => clamp({ x: current.x + dx, y: current.y + dy }, zoom));
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    move(step[0], step[1]);
  }

  function finish() {
    const source = canvasRef.current;
    if (!source) return;
    const output = document.createElement("canvas");
    output.width = OUTPUT;
    output.height = OUTPUT;
    output
      .getContext("2d")
      ?.drawImage(
        source,
        INSET,
        INSET,
        SIZE - 2 * INSET,
        SIZE - 2 * INSET,
        0,
        0,
        OUTPUT,
        OUTPUT,
      );
    output.toBlob((blob) => blob && onDone(blob), "image/jpeg", 0.9);
  }

  return (
    <Modal
      open={!!image}
      title={mp.cropTitle}
      width={400}
      okText={mp.use}
      cancelText={mp.cancel}
      confirmLoading={saving}
      onOk={finish}
      onCancel={onCancel}
      mask={{ closable: !saving }}
      destroyOnHidden
    >
      <div className="flex flex-col items-center gap-3.5 py-2">
        {error && <Alert type="error" showIcon title={error} className="w-full" />}
        <div
          role="img"
          tabIndex={0}
          aria-label={mp.cropArea}
          className="relative h-[260px] w-[260px] cursor-grab touch-none overflow-hidden rounded-lg bg-[var(--app-text)] active:cursor-grabbing"
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            dragFrom.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const from = dragFrom.current;
            if (!from) return;
            // The canvas is drawn at twice its shown size.
            move((event.clientX - from.x) * 2, (event.clientY - from.y) * 2);
            dragFrom.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerUp={() => {
            dragFrom.current = null;
          }}
        >
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            className="block h-[260px] w-[260px]"
          />
          {/* Everything outside the circle is dimmed; the circle is what gets saved. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-[10px] rounded-full shadow-[0_0_0_200px_rgba(27,36,51,0.6)] outline-2 -outline-offset-2 outline-white"
          />
        </div>
        <label className="flex w-[260px] items-center gap-2.5 text-gray-600">
          <span>{mp.zoom}</span>
          <Slider
            className="flex-1"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            tooltip={{ open: false }}
            onChange={(value) => {
              setZoom(value);
              setOffset((current) => clamp(current, value));
            }}
          />
        </label>
        <p className="m-0 text-center text-[13px] text-gray-500">{mp.cropHint}</p>
      </div>
    </Modal>
  );
}
