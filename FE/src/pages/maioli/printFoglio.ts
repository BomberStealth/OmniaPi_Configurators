// Stampa del foglio bolla in un IFRAME ISOLATO.
// Perché: stampare con window.print() stampa l'intera pagina e dipende da regole
// @media print fragili per nascondere la app; in certi stati (bolla aperta in
// overlay + modifica) qualcosa sfugge e si stampa la pagina web invece del foglio.
// Clonando SOLO il nodo .foglio-root dentro un iframe, la pagina viva non entra
// mai in stampa: impossibile che esca la pagina web, in qualunque stato.

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

// Raccoglie TUTTI gli stili dell'app: inline quelli leggibili (same-origin),
// e per i fogli cross-origin (es. Google Fonts) ricrea il <link>.
function collectStyles(): string {
  let css = '';
  const links: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules; // lancia se cross-origin
      css += Array.from(rules).map(r => r.cssText).join('\n') + '\n';
    } catch {
      if (sheet.href) links.push(`<link rel="stylesheet" href="${esc(sheet.href)}">`);
    }
  }
  return links.join('') + `<style>${css}</style>`;
}

export function printFoglio(node: HTMLElement, title: string): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  if (!doc) { iframe.remove(); window.print(); return; }

  const head = [
    '<meta charset="utf-8">',
    `<base href="${esc(document.baseURI)}">`,
    `<title>${esc(title)}</title>`,
    collectStyles(),
    // stile stampa: A4, un foglio per pagina, niente ombre/scalature
    `<style>
      @page { size: A4 portrait; margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .foglio-root { height: auto !important; }
      .foglio-root .sheet { margin: 0 !important; box-shadow: none !important; height: 288mm !important; overflow: hidden; page-break-after: always; break-after: page; }
      .foglio-root .sheet:last-child { page-break-after: avoid !important; break-after: avoid !important; }
      .foglio-root .sheet + .sheet { margin-top: 0 !important; }
    </style>`,
  ].join('');

  doc.open();
  doc.write(`<!doctype html><html><head>${head}</head><body>${node.outerHTML}</body></html>`);
  doc.close();

  const win = iframe.contentWindow;
  if (!win) { iframe.remove(); window.print(); return; }

  const cleanup = () => { try { iframe.remove(); } catch { /* già rimosso */ } };

  const doPrint = () => {
    // aspetta che le immagini (logo, firme) siano pronte, poi stampa
    const imgs = Array.from(doc.images);
    const ready = Promise.all(imgs.map(img => (img.complete ? Promise.resolve()
      : new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); }))));
    ready.then(() => {
      try {
        win.focus();
        win.print();
      } finally {
        // rimuove l'iframe dopo che il dialogo di stampa si è chiuso
        setTimeout(cleanup, 1500);
      }
    });
  };

  // il contenuto è stato scritto in modo sincrono con document.write; diamo un
  // tick per far applicare gli stili inline, poi stampiamo
  setTimeout(doPrint, 60);
}
