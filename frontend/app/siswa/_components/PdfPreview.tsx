"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Solar } from "./icon";

type PdfPreviewProps = {
  fileUrl: string;
  fallbackUrl?: string | null;
  title: string;
  fileName: string;
};

type PdfPageProps = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  containerWidth: number;
  zoom: number;
};

function PdfPageCanvas({ pdf, pageNumber, containerWidth, zoom }: PdfPageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(() => pageNumber <= 2 || typeof IntersectionObserver === "undefined");
  const [aspectRatio, setAspectRatio] = useState(1.414);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    if (visible) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "350px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || containerWidth <= 0) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    async function renderPage() {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1 });
      if (baseViewport.width > 0 && baseViewport.height > 0) {
        setAspectRatio(baseViewport.height / baseViewport.width);
      }

      const fitScale = Math.max(0.25, containerWidth / baseViewport.width);
      const displayScale = fitScale * zoom;
      const cssViewport = page.getViewport({ scale: displayScale });

      const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
      const renderViewport = page.getViewport({ scale: displayScale * dpr });

      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      const context = canvas.getContext("2d");
      if (!context) return;

      canvas.width = Math.floor(renderViewport.width);
      canvas.height = Math.floor(renderViewport.height);
      canvas.style.width = `${Math.floor(cssViewport.width)}px`;
      canvas.style.height = `${Math.floor(cssViewport.height)}px`;

      renderTask = page.render({
        canvas,
        canvasContext: context,
        viewport: renderViewport,
      });

      await renderTask.promise;
      if (!cancelled) setRendered(true);
    }

    renderPage().catch(() => {
      // Aborted or superseded render task on resize/zoom/unmount.
    });

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore cancel errors.
        }
      }
    };
  }, [pdf, pageNumber, containerWidth, zoom, visible]);

  const placeholderWidth = Math.max(200, Math.floor(containerWidth * zoom));
  const placeholderHeight = Math.floor(placeholderWidth * aspectRatio);

  return (
    <div ref={hostRef} className="es-md-pdf-page">
      <div
        className="es-md-pdf-page-sheet"
        style={!rendered ? { width: `${placeholderWidth}px`, minHeight: `${placeholderHeight}px` } : undefined}
      >
        <canvas ref={canvasRef} className="es-md-pdf-canvas" aria-label={`Halaman ${pageNumber}`} />
      </div>
      <span className="es-md-pdf-page-num">Halaman {pageNumber}</span>
    </div>
  );
}

export function PdfPreview({ fileUrl, fallbackUrl, title, fileName }: PdfPreviewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [docState, setDocState] = useState<{
    source: string | null;
    pdf: PDFDocumentProxy | null;
    numPages: number;
    error: string;
  }>({ source: null, pdf: null, numPages: 0, error: "" });
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);

  const loading = docState.source !== fileUrl;
  const pdfDoc = docState.source === fileUrl ? docState.pdf : null;
  const numPages = docState.source === fileUrl ? docState.numPages : 0;
  const error = docState.source === fileUrl ? docState.error : "";

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const measure = () => {
      const style = window.getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft || "0") + parseFloat(style.paddingRight || "0");
      const nextWidth = Math.max(220, Math.floor(el.clientWidth - padX));
      setContainerWidth((prev) => (Math.abs(prev - nextWidth) > 4 ? nextWidth : prev));
    };

    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    const controller = new AbortController();

    async function fetchBytes(targetUrl: string): Promise<Uint8Array> {
      const res = await fetch(targetUrl, {
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (!res.ok) throw new Error("Gagal memuat dokumen PDF.");
      const buffer = await res.arrayBuffer();
      return new Uint8Array(buffer);
    }

    async function loadDocument() {
      let bytes: Uint8Array;
      try {
        bytes = await fetchBytes(fileUrl);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") throw err;
        if (fallbackUrl && fallbackUrl !== fileUrl) {
          bytes = await fetchBytes(fallbackUrl);
        } else {
          throw err;
        }
      }

      if (cancelled) return;

      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

      loadingTask = pdfjs.getDocument({ data: bytes });
      const doc = await loadingTask.promise;
      if (cancelled) {
        void loadingTask.destroy().catch(() => {});
        return;
      }

      setDocState({
        source: fileUrl,
        pdf: doc,
        numPages: doc.numPages,
        error: "",
      });
    }

    loadDocument().catch((err) => {
      if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
      setDocState({
        source: fileUrl,
        pdf: null,
        numPages: 0,
        error: "Pratinjau PDF tidak dapat ditampilkan di perangkat ini. Gunakan tombol Buka atau Unduh di bawah.",
      });
    });

    return () => {
      cancelled = true;
      controller.abort();
      if (loadingTask) {
        void loadingTask.destroy().catch(() => {});
      }
    };
  }, [fileUrl, fallbackUrl]);

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="es-md-preview-body">
      <div className="es-md-pdf-toolbar">
        <div className="es-md-pdf-meta">
          <span className="es-md-pdf-pages">
            {loading ? "Memuat dokumen..." : numPages > 0 ? `${numPages} halaman` : "Dokumen PDF"}
          </span>

          {numPages > 0 && (
            <div className="es-md-pdf-zoom" role="group" aria-label="Perbesar atau perkecil pratinjau PDF">
              <button
                type="button"
                className="es-md-pdf-tool-btn"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                disabled={zoom <= 0.75}
                aria-label="Perkecil PDF"
              >
                −
              </button>
              <span className="es-md-pdf-zoom-label">{zoomPercent}%</span>
              <button
                type="button"
                className="es-md-pdf-tool-btn"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                disabled={zoom >= 2}
                aria-label="Perbesar PDF"
              >
                +
              </button>
            </div>
          )}
        </div>

        <div className="es-md-pdf-actions">
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="es-md-pdf-action-btn"
            aria-label={`Buka ${title} di tab baru`}
          >
            <Solar name="eye" />
            <span>Buka</span>
          </a>
          <a
            href={fileUrl}
            download={fileName}
            className="es-md-pdf-action-btn es-md-pdf-action-primary"
            aria-label={`Unduh ${fileName}`}
          >
            <Solar name="download" />
            <span>Unduh</span>
          </a>
        </div>
      </div>

      <div ref={scrollRef} className="es-md-pdf-viewer" aria-label={`Pratinjau ${title}`}>
        {loading && (
          <div className="es-md-pdf-state">
            <p className="es-small">Memuat dokumen PDF...</p>
          </div>
        )}

        {!loading && error && (
          <div className="es-md-pdf-state" role="alert">
            <p className="es-small">{error}</p>
            <div className="es-md-pdf-state-actions">
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="es-md-pdf-action-btn es-md-pdf-action-primary"
              >
                <Solar name="eye" />
                <span>Buka Dokumen PDF</span>
              </a>
              <a
                href={fileUrl}
                download={fileName}
                className="es-md-pdf-action-btn"
              >
                <Solar name="download" />
                <span>Unduh PDF</span>
              </a>
            </div>
          </div>
        )}

        {!loading && !error && pdfDoc && numPages > 0 && (
          <div className="es-md-pdf-pages-list">
            {Array.from({ length: numPages }, (_, index) => (
              <PdfPageCanvas
                key={index + 1}
                pdf={pdfDoc}
                pageNumber={index + 1}
                containerWidth={containerWidth || 320}
                zoom={zoom}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
