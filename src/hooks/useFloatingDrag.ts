import { useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";

export function useFloatingDrag() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const origin = useRef(offset);
  const onPointerDown = (event: ReactPointerEvent<HTMLElement> | ReactMouseEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    dragging.current = true;
    start.current = { x: event.clientX, y: event.clientY };
    origin.current = offset;
  };
  useEffect(() => {
    const move = (event: PointerEvent | MouseEvent) => {
      if (!dragging.current) return;
      setOffset({ x: origin.current.x + event.clientX - start.current.x, y: origin.current.y + event.clientY - start.current.y });
    };
    const up = () => { dragging.current = false; };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, []);
  return { onPointerDown, dragStyle: { transform: `translate(${offset.x}px, ${offset.y}px)` } };
}
