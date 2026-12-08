/**
 * Arrastrar tarjetas con el puntero. No usa el arrastre de HTML5: en Windows deja de
 * funcionar cuando la ventana acepta archivos del Explorador (`dragDropEnabled`).
 */
import { useEffect, useRef, useState, type PointerEvent as PointerEventReact } from "react";

/** Píxeles que hay que mover antes de que un clic pase a ser un arrastre. */
const UMBRAL = 5;
const BORDE = 48;

/** Cuánto desplazar en un eje si el puntero está cerca de un borde (0 si no lo está). */
export function desplazamiento(pos: number, inicio: number, fin: number): number {
  if (pos < inicio + BORDE) return -Math.ceil((inicio + BORDE - Math.max(pos, inicio)) / 4);
  if (pos > fin - BORDE) return Math.ceil((Math.min(pos, fin) - (fin - BORDE)) / 4);
  return 0;
}

function desplazables(desde: Element | null): HTMLElement[] {
  const lista: HTMLElement[] = [];
  for (let e = desde; e instanceof HTMLElement; e = e.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(e);
    if ((/auto|scroll/.test(overflowX) && e.scrollWidth > e.clientWidth) || (/auto|scroll/.test(overflowY) && e.scrollHeight > e.clientHeight)) lista.push(e);
  }
  return lista;
}

/**
 * `destinoEn` traduce el elemento bajo el puntero al destino (o null si ahí no se puede
 * soltar). Escape cancela. El clic que termina un arrastre no llega a la tarjeta.
 */
export function useArrastre<T, D>({
  destinoEn,
  onSoltar,
}: {
  destinoEn: (bajo: Element, e: { clientX: number; clientY: number }, dato: T) => D | null;
  onSoltar: (dato: T, destino: D) => void;
}) {
  const [estado, setEstado] = useState<{ dato: T; destino: D | null } | null>(null);
  const ref = useRef({ destinoEn, onSoltar });
  ref.current = { destinoEn, onSoltar };
  const cancelar = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelar.current?.(), []);

  const iniciar = (e: PointerEventReact<HTMLElement>, dato: T) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    cancelar.current?.();
    const tarjeta = e.currentTarget;
    const { clientX: x0, clientY: y0, pointerId } = e;
    const caja = tarjeta.getBoundingClientRect();
    let x = x0;
    let y = y0;
    let copia: HTMLElement | null = null;
    let destino: D | null = null;
    let cuadro = 0;

    const actualizar = () => {
      if (!copia) return;
      copia.style.transform = `translate(${x - x0}px, ${y - y0}px) rotate(1.5deg)`;
      const bajo = document.elementFromPoint(x, y);
      destino = bajo && ref.current.destinoEn(bajo, { clientX: x, clientY: y }, dato);
      setEstado({ dato, destino });
    };
    const desplazar = () => {
      let movido = false;
      for (const c of desplazables(document.elementFromPoint(x, y))) {
        const r = c.getBoundingClientRect();
        const antes = [c.scrollLeft, c.scrollTop];
        c.scrollBy(desplazamiento(x, r.left, r.right), desplazamiento(y, r.top, r.bottom));
        movido ||= antes[0] !== c.scrollLeft || antes[1] !== c.scrollTop;
      }
      if (movido) actualizar();
      cuadro = requestAnimationFrame(desplazar);
    };
    const mover = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      x = m.clientX;
      y = m.clientY;
      if (!copia) {
        if (Math.hypot(x - x0, y - y0) < UMBRAL) return;
        copia = tarjeta.cloneNode(true) as HTMLElement;
        copia.setAttribute("aria-hidden", "true");
        Object.assign(copia.style, {
          position: "fixed",
          left: `${caja.left}px`,
          top: `${caja.top}px`,
          width: `${caja.width}px`,
          margin: "0",
          zIndex: "70",
          pointerEvents: "none",
          transition: "none",
          boxShadow: "0 12px 28px rgb(0 0 0 / 0.25)",
        });
        document.body.append(copia);
        document.body.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
        getSelection()?.removeAllRanges();
        cuadro = requestAnimationFrame(desplazar);
      }
      actualizar();
    };
    const terminar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", terminar);
      window.removeEventListener("blur", terminar);
      window.removeEventListener("keydown", tecla, true);
      cancelAnimationFrame(cuadro);
      cancelar.current = null;
      if (!copia) return;
      copia.remove();
      copia = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setEstado(null);
      // El navegador manda un clic después de soltar: que no abra la tarjeta.
      const tragar = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", tragar, { capture: true, once: true });
      // Ese clic llega enseguida o no llega: los siguientes ya son del usuario.
      setTimeout(() => window.removeEventListener("click", tragar, true), 50);
    };
    const soltar = (s: PointerEvent) => {
      if (s.pointerId !== pointerId) return;
      const d = copia ? destino : null;
      terminar();
      if (d !== null) ref.current.onSoltar(dato, d);
    };
    const tecla = (k: KeyboardEvent) => {
      if (k.key !== "Escape" || !copia) return;
      k.preventDefault();
      k.stopPropagation();
      terminar();
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", terminar);
    window.addEventListener("blur", terminar);
    window.addEventListener("keydown", tecla, true);
    cancelar.current = terminar;
  };

  return { arrastrado: estado?.dato ?? null, destino: estado?.destino ?? null, iniciar };
}
