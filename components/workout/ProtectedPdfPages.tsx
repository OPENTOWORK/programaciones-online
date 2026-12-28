import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { pdfBytesToBase64 } from '@/lib/loadPdfBytes';

interface ProtectedPdfPagesProps {
  bytes: Uint8Array;
}

function viewerHtml(base64: string) {
  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <style>
      html, body { margin: 0; padding: 8px; background: #111318; }
      canvas { display: block; width: 100%; height: auto; margin: 0 auto 12px; background: #fff; }
    </style>
  </head>
  <body>
    <div id="pages"></div>
    <script type="module">
      import * as pdfjs from 'https://unpkg.com/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs';
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';
      const raw = atob(${JSON.stringify(base64)});
      const data = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) data[i] = raw.charCodeAt(i);
      const pdf = await pdfjs.getDocument({ data }).promise;
      const host = document.getElementById('pages');
      const width = Math.max(280, document.body.clientWidth - 16);
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: width / base.width });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const context = canvas.getContext('2d');
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        host.appendChild(canvas);
      }
    </script>
  </body>
</html>`;
}

export function ProtectedPdfPages({ bytes }: ProtectedPdfPagesProps) {
  const html = useMemo(() => viewerHtml(pdfBytesToBase64(bytes)), [bytes]);

  return (
    <View style={styles.wrap}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        onFileDownload={() => undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#111318',
  },
  webview: {
    flex: 1,
    backgroundColor: '#111318',
  },
});
