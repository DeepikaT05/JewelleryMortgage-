import axios from 'axios';

const HTML2PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';

/**
 * Detect Android WebView (the installed Girvi APK uses react-native-webview on Android).
 */
export const isAndroidWebView = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  if (!isAndroid) return false;
  return /;\s*wv\)/i.test(ua) || (/\bVersion\/\d+\.\d+/i.test(ua) && /Chrome\//i.test(ua));
};

export const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
};

/**
 * True only when running inside the v1.0.3+ Android APK that exposes the native expo-print bridge.
 */
export const isNativePrintBridgeAvailable = () => {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.GIRVI_NATIVE_PRINT) &&
    Boolean(window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function')
  );
};

/**
 * Send standalone HTML straight to the native Android PrintManager (expo-print).
 */
export const nativePrintHtml = (html, title = 'Print Document') => {
  if (!isNativePrintBridgeAvailable()) return false;
  try {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      action: 'PRINT_HTML',
      title,
      html
    }));
    return true;
  } catch (e) {
    return false;
  }
};

/**
 * Generate a real PDF Blob + base64 directly from a standalone HTML string rendered at a
 * fixed desktop/A4 width (794px). Guarantees mobile PDF and desktop print look IDENTICAL.
 */
export const generatePdfFromHtmlString = async (rawHtml, { filename = 'document.pdf', margin = [4, 4, 4, 4], orientation = 'portrait' } = {}) => {
  const html2pdf = await loadHtml2Pdf();
  const cleanName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.background = '#ffffff';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';

  // Extract styles and body from standalone HTML
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const styleNodes = doc.querySelectorAll('style');
  const wrapper = document.createElement('div');
  wrapper.className = 'gv-fixed-pdf-root';
  wrapper.style.width = '794px';
  wrapper.style.background = '#ffffff';
  wrapper.style.color = '#000000';
  styleNodes.forEach((s) => {
    // Scope body padding lightly and keep all rules intact
    const cloned = document.createElement('style');
    cloned.textContent = (s.textContent || '').replace(/\bbody\s*\{/g, '.gv-fixed-pdf-root {');
    wrapper.appendChild(cloned);
  });
  wrapper.innerHTML += doc.body ? doc.body.innerHTML : rawHtml;
  host.appendChild(wrapper);
  document.body.appendChild(host);

  try {
    const opt = {
      margin,
      filename: cleanName,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        scrollY: 0,
        windowWidth: 794,
        width: 794,
        backgroundColor: '#ffffff'
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation }
    };

    const worker = html2pdf().set(opt).from(wrapper);
    const dataUri = await worker.outputPdf('datauristring');
    const base64 = dataUri.split(',')[1] || '';
    return { filename: cleanName, dataUri, base64, opt, worker };
  } finally {
    if (host.parentNode) host.parentNode.removeChild(host);
  }
};

export const loadHtml2Pdf = () => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('No window'));
    if (window.html2pdf) return resolve(window.html2pdf);
    const existing = document.querySelector(`script[src="${HTML2PDF_CDN}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.html2pdf));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = HTML2PDF_CDN;
    script.async = true;
    script.onload = () => resolve(window.html2pdf);
    script.onerror = reject;
    document.body.appendChild(script);
  });
};

/**
 * Build a sticky top toolbar (hidden when printing) so Android WebView users
 * never get trapped on a full-screen print view without a Back button.
 */
export const buildPrintToolbarHtml = (title = 'Print Document') => {
  const safeTitle = String(title || 'Print Document').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `
    <style>
      .gv-print-bar {
        position: sticky;
        top: 0;
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        background: #1a1208;
        color: #ffffff;
        padding: 10px 12px;
        margin: -16px -16px 14px -16px;
        font-family: Arial, sans-serif;
        font-size: 12px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.25);
      }
      .gv-print-bar .gv-bar-title {
        font-weight: 700;
        font-size: 12px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 55vw;
      }
      .gv-print-bar .gv-bar-btns {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .gv-print-btn {
        border: 1px solid #bfae9a;
        background: #ffffff;
        color: #1a1208;
        font-weight: 800;
        font-size: 12px;
        padding: 7px 12px;
        border-radius: 8px;
        cursor: pointer;
      }
      .gv-print-btn-primary {
        border: 1px solid #f5e6c8;
        background: #8c5a2b;
        color: #ffffff;
      }
      @media print {
        .gv-print-bar { display: none !important; }
      }
    </style>
    <div class="gv-print-bar no-print">
      <div class="gv-bar-btns">
        <button type="button" class="gv-print-btn" onclick="if(window.history.length>1){window.history.back();}else{window.close();}">← Back</button>
        <span class="gv-bar-title">${safeTitle}</span>
      </div>
      <div class="gv-bar-btns">
        <button type="button" class="gv-print-btn gv-print-btn-primary" onclick="window.print();">🖨 Print</button>
      </div>
    </div>
  `;
};

/**
 * Inject the sticky Back / Print toolbar right after <body> in a standalone print HTML string.
 */
export const injectPrintToolbar = (html, title) => {
  if (!html || html.includes('gv-print-bar')) return html;
  const bar = buildPrintToolbarHtml(title);
  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/(<body[^>]*>)/i, `$1${bar}`);
  }
  return bar + html;
};

/**
 * Generate a real PDF Blob + base64 string from a DOM element using html2pdf.js.
 */
export const generatePdfFromElement = async (element, { filename = 'document.pdf', margin = [6, 6, 6, 6], orientation = 'portrait' } = {}) => {
  const html2pdf = await loadHtml2Pdf();
  const isMobile = isMobileDevice();
  const cleanName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const opt = {
    margin,
    filename: cleanName,
    image: { type: 'jpeg', quality: isMobile ? 0.9 : 0.97 },
    html2canvas: { scale: isMobile ? 1.6 : 2, useCORS: true, scrollY: 0, backgroundColor: '#ffffff' },
    jsPDF: { unit: 'mm', format: 'a4', orientation }
  };

  const worker = html2pdf().set(opt).from(element);
  const dataUri = await worker.outputPdf('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  return { filename: cleanName, dataUri, base64, opt, worker };
};

/**
 * Build absolute URLs from API base URL (works identically on web & WebView APK).
 */
export const resolveAbsoluteApiUrl = (relativePath) => {
  if (!relativePath) return '';
  if (/^https?:\/\//i.test(relativePath)) return relativePath;
  const base = (axios.defaults.baseURL || window.location.origin || '').replace(/\/$/, '');
  return `${base}${relativePath.startsWith('/') ? '' : '/'}${relativePath}`;
};

/**
 * Upload print HTML and/or real PDF bytes to the server Redis snapshot store.
 * Returns opaque 30-min capability URLs (no JWT leaked in URL).
 */
export const savePrintSnapshot = async ({ html, pdfBase64, filename, title }) => {
  const res = await axios.post('/api/reports/print-snapshot', {
    html,
    pdfBase64,
    filename,
    title
  });
  return {
    id: res.data.id,
    filename: res.data.filename,
    viewUrl: resolveAbsoluteApiUrl(res.data.viewUrl),
    pdfUrl: resolveAbsoluteApiUrl(res.data.pdfUrl),
    pdfInlineUrl: resolveAbsoluteApiUrl(res.data.pdfInlineUrl)
  };
};

/**
 * Trigger a real HTTPS PDF file download.
 * Android WebView's built-in DownloadManager handles Content-Disposition: attachment
 * on https:// URLs (unlike blob: URLs which fail silently in WebView).
 */
export const triggerServerPdfDownload = (pdfUrl) => {
  if (!pdfUrl) return;
  const a = document.createElement('a');
  a.href = pdfUrl;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
  }, 500);
};

/**
 * Open standalone HTML in a new tab (desktop) with sticky Back/Print toolbar.
 */
export const openPrintHtmlWindow = (rawHtml, title = 'Print Document', autoPrint = true) => {
  const html = injectPrintToolbar(rawHtml, title);
  const printWin = window.open('', '_blank');
  if (printWin) {
    printWin.document.write(html);
    printWin.document.close();
    if (autoPrint) {
      setTimeout(() => {
        try {
          printWin.focus();
          printWin.print();
        } catch (e) {
          // ignore
        }
      }, 350);
    }
    return true;
  }
  return false;
};

/**
 * Copy text to clipboard with fallback for older Android WebViews.
 */
export const copyTextToClipboard = async (text) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
};
