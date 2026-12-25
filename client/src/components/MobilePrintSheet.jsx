import React, { useState } from 'react';
import { Download, Copy, Check, Printer, X, ExternalLink, FileText } from 'lucide-react';
import { copyTextToClipboard, triggerServerPdfDownload, openPrintHtmlWindow } from '../utils/printHelper';

const MobilePrintSheet = ({ isOpen, data, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !data) return null;

  const {
    title = 'Print / Download PDF',
    filename = 'document.pdf',
    pdfUrl = '',
    viewUrl = '',
    html = '',
    downloadTriggered = false
  } = data;

  const chromePrintUrl = viewUrl ? `${viewUrl}?autoprint=1` : '';

  const handleCopy = async () => {
    const target = chromePrintUrl || pdfUrl;
    if (!target) return;
    const ok = await copyTextToClipboard(target);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownload = () => {
    if (pdfUrl) {
      triggerServerPdfDownload(pdfUrl);
    }
  };

  const handleOpenPreview = () => {
    if (html) {
      openPrintHtmlWindow(html, title, false);
    } else if (viewUrl) {
      window.open(viewUrl, '_blank');
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 no-print">
      <div className="w-full max-w-md bg-[#fffdfa] border-2 border-[#1a1208] rounded-2xl shadow-2xl overflow-hidden text-[#1a1208]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1a1208] text-white">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-white" />
            <h3 className="text-sm font-black tracking-wide truncate max-w-[240px]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 text-xs">
          {downloadTriggered ? (
            <div className="p-3 rounded-xl bg-[#f5ede0] border border-[#1a1208] text-[#1a1208] font-semibold leading-relaxed">
              PDF ready hai aur phone ke <strong>Downloads</strong> folder mein bheja gaya hai (<strong>{filename}</strong>).
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#f5ede0] border border-[#bfae9a] text-[#1a1208] font-semibold leading-relaxed">
              Phone app mein direct print dialog ke liye niche diye gaye <strong>Download PDF</strong> ya <strong>Copy Print Link</strong> button ka use karein.
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            {pdfUrl && (
              <button
                type="button"
                onClick={handleDownload}
                className="w-full py-2.5 px-4 bg-[#1a1208] hover:bg-[#33281b] text-white border-2 border-[#1a1208] rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF (Phone Downloads)</span>
              </button>
            )}

            {chromePrintUrl && (
              <button
                type="button"
                onClick={handleCopy}
                className="w-full py-2.5 px-4 bg-white hover:bg-[#f5ede0] text-[#1a1208] border-2 border-[#1a1208] rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Link Copied! Chrome mein Paste karein' : 'Copy Print Link (Chrome Print Dialog)'}</span>
              </button>
            )}

            {html && (
              <button
                type="button"
                onClick={handleOpenPreview}
                className="w-full py-2 px-4 bg-[#f5ede0] hover:bg-[#eaddcd] text-[#1a1208] border border-[#bfae9a] rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Open Printable Preview (with Back)</span>
              </button>
            )}
          </div>

          {/* Step-by-step instructions */}
          <div className="pt-2 border-t border-[#eaddcd] text-[11px] text-[#524434] space-y-1 leading-relaxed">
            <p className="font-bold text-[#1a1208] flex items-center gap-1">
              <ExternalLink className="h-3 w-3" />
              <span>Wi-Fi Printer / Save PDF kaise karein:</span>
            </p>
            <p><strong>1.</strong> <strong>Download PDF</strong> dabayein → Notification ya Files → Downloads se PDF kholein → <strong>Print</strong> / <strong>Share</strong>.</p>
            <p><strong>2.</strong> Ya <strong>Copy Print Link</strong> dabayein → Chrome kholkar paste karein → seedha Android Print Dialog khul jayega.</p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#f5ede0] border-t border-[#bfae9a] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#1a1208] hover:bg-[#33281b] text-white font-black rounded-lg text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobilePrintSheet;
