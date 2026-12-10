import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export function BarcodeSvg({ value, height = 42, width = 1.6, fontSize = 12 }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      const clean = String(value).trim();
      const format = /^\d{13}$/.test(clean) ? 'EAN13' : 'CODE128';
      JsBarcode(svgRef.current, clean, {
        format,
        height,
        width,
        fontSize,
        margin: 4,
        background: '#FFFFFF',
        lineColor: '#0B0B0D',
      });
    } catch {
      try {
        JsBarcode(svgRef.current, String(value), {
          format: 'CODE128',
          height,
          width,
          fontSize,
          margin: 4,
          background: '#FFFFFF',
          lineColor: '#0B0B0D',
        });
      } catch {
        // ignore invalid barcode render
      }
    }
  }, [value, height, width, fontSize]);

  return <svg ref={svgRef} className="max-w-full" />;
}
