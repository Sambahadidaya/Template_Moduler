'use client';

import { useCallback, useRef, useState } from 'react';

/**
 * Hook Drag-and-Drop Presisi Milimeter untuk Desainer Kwitansi/Invoice (/finance/design-kwt-inv).
 */
export function useCanvasDragDrop({
  initialElements = [],
  paperWidthMm = 210,
  paperHeightMm = 148,
  pxPerMm = 3,
}) {
  const [elements, setElements] = useState(initialElements);
  const [selectedId, setSelectedId] = useState(initialElements[0]?.id || null);
  const dragStateRef = useRef(null);

  const selectedElement = elements.find((el) => el.id === selectedId) || null;

  const startDragging = useCallback(
    (event, elementId) => {
      event.preventDefault();
      const target = elements.find((el) => el.id === elementId);
      if (!target) return;

      setSelectedId(elementId);
      dragStateRef.current = {
        id: elementId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originX: target.x,
        originY: target.y,
      };
    },
    [elements]
  );

  const onCanvasPointerMove = useCallback(
    (event) => {
      if (!dragStateRef.current) return;
      const { id, startClientX, startClientY, originX, originY } = dragStateRef.current;
      const deltaMmX = (event.clientX - startClientX) / pxPerMm;
      const deltaMmY = (event.clientY - startClientY) / pxPerMm;

      const clampedX = Math.max(2, Math.min(paperWidthMm - 10, Math.round(originX + deltaMmX)));
      const clampedY = Math.max(2, Math.min(paperHeightMm - 8, Math.round(originY + deltaMmY)));

      setElements((prev) =>
        prev.map((el) => (el.id === id ? { ...el, x: clampedX, y: clampedY } : el))
      );
    },
    [paperWidthMm, paperHeightMm, pxPerMm]
  );

  const stopDragging = useCallback(() => {
    dragStateRef.current = null;
  }, []);

  const updateElementField = useCallback((id, patch) => {
    setElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)));
  }, []);

  const addElement = useCallback((newEl) => {
    setElements((prev) => [...prev, newEl]);
    setSelectedId(newEl.id);
  }, []);

  const removeElement = useCallback((id) => {
    setElements((prev) => prev.filter((el) => el.id !== id));
    setSelectedId((prevSelected) => (prevSelected === id ? null : prevSelected));
  }, []);

  return {
    elements,
    selectedId,
    selectedElement,
    setSelectedId,
    startDragging,
    onCanvasPointerMove,
    stopDragging,
    updateElementField,
    addElement,
    removeElement,
  };
}
