import { createElement, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

interface ProtectedPdfPagesProps {
  bytes: Uint8Array;
}

interface PdfViewport {
  width: number;
  height: number;
}

interface PdfPage {
  getViewport: (options: { scale: number }) => PdfViewport;
  render: (options: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfViewport;
  }) => { promise: Promise<void> };
}

interface PdfDocument {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
}

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (options: { data: Uint8Array }) => { promise: Promise<PdfDocument> };
}

/** Carga pdf.js fuera de Metro. El import dinámico del bundler rompe el visor. */
async function loadPdfJs(): Promise<PdfJsModule> {
  const importer = new Function('specifier', 'return import(specifier)') as (
    specifier: string,
  ) => Promise<PdfJsModule>;

  try {
    const pdfjs = await importer('/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    return pdfjs;
  } catch {
    const pdfjs = await importer(
      'https://unpkg.com/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs',
    );
    pdfjs.GlobalWorkerOptions.workerSrc =
      'https://unpkg.com/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';
    return pdfjs;
  }
}

export function ProtectedPdfPages({ bytes }: ProtectedPdfPagesProps) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!host) return;

    let cancelled = false;
    host.replaceChildren();
    setLoading(true);
    setError(null);

    const blockKeys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 's' || key === 'p') event.preventDefault();
    };
    const blockMenu = (event: Event) => event.preventDefault();
    window.addEventListener('keydown', blockKeys);
    host.addEventListener('contextmenu', blockMenu);
    const printStyle = document.createElement('style');
    printStyle.textContent =
      '@media print { .protected-pdf-pages, .protected-pdf-pages * { display: none !important; } }';
    document.head.appendChild(printStyle);

    void (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
        const width = Math.max(280, (host.clientWidth || 360) - 16);

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNumber);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: width / base.width });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.setAttribute('draggable', 'false');
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';
          canvas.style.margin = '0 auto 12px';
          canvas.style.background = '#fff';
          canvas.style.userSelect = 'none';
          const context = canvas.getContext('2d');
          if (!context) throw new Error('canvas');
          await page.render({ canvasContext: context, viewport }).promise;
          if (cancelled) return;
          host.appendChild(canvas);
        }
        if (!cancelled) setLoading(false);
      } catch {
        if (!cancelled) {
          setError('No se pudo mostrar el PDF.');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', blockKeys);
      host.removeEventListener('contextmenu', blockMenu);
      printStyle.remove();
      host.replaceChildren();
    };
  }, [bytes, host]);

  return (
    <View style={styles.wrap}>
      {loading ? (
        <View style={styles.status}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {createElement('div', {
          ref: setHost,
          className: 'protected-pdf-pages',
          style: {
            width: '100%',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          },
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#111318',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 8,
  },
  status: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  error: {
    color: colors.danger,
    textAlign: 'center',
    padding: 16,
  },
});
