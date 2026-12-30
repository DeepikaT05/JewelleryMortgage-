import React, { useState, useEffect } from "react";
import axios from "axios";
import { formatIndianCurrency } from "../utils/format";
import { toHindiText } from "../utils/hindiTranslit";
import MobilePrintSheet from "../components/MobilePrintSheet";
import {
  isAndroidWebView,
  isNativePrintBridgeAvailable,
  nativePrintHtml,
  generatePdfFromElement,
  savePrintSnapshot,
  triggerServerPdfDownload,
  openPrintHtmlWindow
} from "../utils/printHelper";
import { 
  CalendarDays, 
  Printer, 
  AlertCircle, 
  ArrowLeft, 
  Download, 
  RefreshCw,
  X
} from "lucide-react";

const today = () => new Date().toISOString().split("T")[0];
const fmtDate = (d) => {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

// ---- Date range helpers ----
const toISO = (d) => d.toISOString().split("T")[0];

// Monday-Sunday week containing the given date
const getWeekRange = (dateStr) => {
  const d = new Date(dateStr);
  const day = (d.getDay() + 6) % 7; // 0 = Monday
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toISO(start), end: toISO(end) };
};

// First-last day of the month (month string "YYYY-MM")
const getMonthRange = (monthStr) => {
  const [y, m] = monthStr.split("-").map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0);
  return { start: toISO(start), end: toISO(end) };
};

const fmtDDMMYYYY = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return String(d);
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const trText = (str, lang) => (lang === "hi" ? toHindiText(str) : (str || ""));

const ROKAD_LABELS = {
  hi: {
    reportTitle: "दैनिक समापन रिपोर्ट (रोकड़)",
    dateFrom: "दिनांक से",
    dateTo: "तक",
    amt: "रकम",
    opeBala: "प्रारंभिक शेष",
    rahanJama: "रहन खाते जमा",
    noRahanJama: "कोई मूलधन जमा नहीं",
    rahanJamaTotal: "रहन खाते का कुल",
    byajJama: "ब्याज खाते जमा",
    noByajJama: "कोई ब्याज जमा नहीं",
    byajTotal: "ब्याज कुल",
    total: "कुल योग",
    rahanName: "रहन खाते नाम (सौदे)",
    noDeals: "कोई नया सौदा नहीं",
    rahanNameTotal: "रहन खाते नाम का कुल",
    closingBal: "अंतिम शेष",
    rightBalanceTotal: "कुल योग (डील + अंतिम शेष)"
  },
  en: {
    reportTitle: "DAY END REPORT",
    dateFrom: "DATE FROM",
    dateTo: "TO",
    amt: "AMT",
    opeBala: "OPE BALA (Opening Balance)",
    rahanJama: "RAHAN KHATE JAMA (Transactions)",
    noRahanJama: "No Principal Jama",
    rahanJamaTotal: "RAHAN KHATE KA TOTAL",
    byajJama: "BYAJ KHATE JAMA (Interest)",
    noByajJama: "No Byaj Jama",
    byajTotal: "BYAJ TOTAL",
    total: "TOTAL",
    rahanName: "RAHAN KHATE NAME (Deals)",
    noDeals: "No Deals Issued",
    rahanNameTotal: "RAHAN KHATE NAME KA TOTAL",
    closingBal: "CLOSING BAL",
    rightBalanceTotal: "TOTAL (Deals + Closing Bal)"
  }
};

const buildRokadData = (report) => {
  const rows = report?.rows || [];
  const openingBalance = Number(report?.openingBalance || 0);

  // Left Side: Transactions (Jama)
  const rahanJamaRows = rows.filter(r => r.type === "Receipt" && Number(r.principalAmt || 0) > 0);
  const rahanJamaTotal = parseFloat(rahanJamaRows.reduce((s, r) => s + Number(r.principalAmt || 0), 0).toFixed(2));

  const byajJamaRows = rows.filter(r => r.type === "Receipt" && Number(r.interestAmt || 0) > 0);
  const byajJamaTotal = parseFloat(byajJamaRows.reduce((s, r) => s + Number(r.interestAmt || 0), 0).toFixed(2));

  const leftTotal = parseFloat((openingBalance + rahanJamaTotal + byajJamaTotal).toFixed(2));

  // Right Side: Deals & Payments (Name / Kharch)
  const dealOutRows = rows.filter(r => r.type === "Deal" || (r.type === "Payment" && Number(r.payAmt || 0) > 0));
  const dealOutTotal = parseFloat(dealOutRows.reduce((s, r) => s + Number(r.payAmt || 0), 0).toFixed(2));

  const closingBalance = parseFloat((leftTotal - dealOutTotal).toFixed(2));
  const rightBalancingTotal = parseFloat((dealOutTotal + closingBalance).toFixed(2));

  return {
    openingBalance,
    rahanJamaRows,
    rahanJamaTotal,
    byajJamaRows,
    byajJamaTotal,
    leftTotal,
    dealOutRows,
    dealOutTotal,
    closingBalance,
    rightBalancingTotal,
  };
};

const DayReport = () => {
  const [mode, setMode] = useState("custom"); // daily | weekly | monthly | custom
  const [date, setDate] = useState(today());
  const [weekDate, setWeekDate] = useState(today());
  const [month, setMonth] = useState(today().slice(0, 7));
  const [fromDate, setFromDate] = useState(today());
  const [toDate, setToDate] = useState(today());

  const [report, setReport] = useState(null);
  const [rangeLabel, setRangeLabel] = useState("");
  const [fromToDates, setFromToDates] = useState({ from: today(), to: today() });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [companyDetails, setCompanyDetails] = useState(null);

  // Preview & Export states
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [downloadingPDF, setDownloadingPDF] = useState(false);
  const [reportLang, setReportLang] = useState("hi"); // "hi" (default) | "en"
  const [reportFormat, setReportFormat] = useState("rokad"); // "rokad" (2-col) | "classic" (old)
  const [exportPromptAction, setExportPromptAction] = useState(null); // null | "pdf" | "print"
  const [mobilePrintSheet, setMobilePrintSheet] = useState(null);

  useEffect(() => {
    // Preload html2pdf library
    if (!window.html2pdf) {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      script.async = true;
      document.body.appendChild(script);
    }

    const fetchCompany = async () => {
      try {
        const userRes = await axios.get('/api/auth/me');
        const compListRes = await axios.get('/api/companies');
        let activeComp = compListRes.data.find(c => c._id === userRes.data.companyId);
        if (!activeComp && compListRes.data.length > 0) activeComp = compListRes.data[0];
        setCompanyDetails(activeComp);
      } catch (err) {
        console.error(err);
      }
    };
    fetchCompany();
  }, []);

  // Resolve the active start/end based on the selected mode
  const resolveRange = () => {
    if (mode === "daily") return { start: date, end: date };
    if (mode === "weekly") return getWeekRange(weekDate);
    if (mode === "monthly") return getMonthRange(month);
    return { start: fromDate, end: toDate };
  };

  const fetchReport = async () => {
    const { start, end } = resolveRange();
    if (!start || !end) return;
    if (new Date(end) < new Date(start)) {
      setError("End date cannot be before start date.");
      return;
    }

    setLoading(true);
    setError("");
    setReport(null);
    try {
      let res;
      if (mode === "daily") {
        res = await axios.get("/api/reports/day-report", { params: { date: start } });
      } else {
        res = await axios.get("/api/reports/period-report", {
          params: { startDate: start, endDate: end, reportType: mode },
        });
      }
      setReport(res.data);
      setFromToDates({ from: start, to: end });
      setRangeLabel(
        mode === "daily" ? fmtDate(start) : `${fmtDDMMYYYY(start)}  TO  ${fmtDDMMYYYY(end)}`
      );
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to fetch report.");
    } finally {
      setLoading(false);
    }
  };

  const modeTitle = {
    daily: "Day Closing Report",
    weekly: "Weekly Report",
    monthly: "Monthly Report",
    custom: "Period Report",
  }[mode];

  const handleOpenPreview = () => {
    if (!report) return;
    setIsPreviewMode(true);
  };

  const renderPartyCellHtml = (r, isDeal = false, lang = reportLang) => {
    const isHi = lang === "hi";
    const dealLbl = isHi ? "डील" : "Deal";
    const fatherLbl = isHi ? "पिता/पति:" : "S/o, W/o:";
    const phLbl = isHi ? "मो.:" : "Ph:";
    const idLbl = isHi ? "आईडी:" : "ID:";
    return `
    <div style="font-weight:700;color:#000;">
      ${trText(r.customerName || "", lang)}
      ${!isDeal && r.refNo1 ? `<span style="font-family:monospace;font-size:9.5px;color:#444;"> (#${r.refNo1})</span>` : ""}
      ${isDeal && r.refNo2 ? `<span style="font-family:monospace;font-size:9.5px;color:#444;"> (${dealLbl} #${r.refNo2})</span>` : ""}
    </div>
    ${r.customerFather ? `<div style="font-size:9.5px;color:#222;">${fatherLbl} <strong>${trText(r.customerFather, lang)}</strong></div>` : ""}
    ${(r.customerAddress || r.customerMobile || r.customerCode) ? `
      <div style="font-size:9px;color:#444;">
        ${r.customerAddress ? `<span>${trText(r.customerAddress, lang)}</span> ` : ""}
        ${r.customerMobile ? `<span>| ${phLbl} ${r.customerMobile}</span> ` : ""}
        ${r.customerCode ? `<span>(${idLbl} #${r.customerCode})</span>` : ""}
      </div>` : ""}
    ${r.itemSummary ? `<div style="font-size:9.5px;color:#78350f;font-weight:600;margin-top:1px;">${trText(r.itemSummary, lang)}</div>` : ""}
  `;
  };

  const buildClassicPrintHtml = () => {
    const compName = companyDetails?.name || "JEWELLERY MORTGAGE STORE";
    const compAddr = companyDetails?.address || "";
    const compPhone = companyDetails?.mobile || companyDetails?.phone || "";
    const rowsHtml = (report.rows || []).map((row) => `
      <tr>
        <td style="text-align:center;">${row.serial}</td>
        <td>
          <div><strong>${row.customerName || ""}</strong> <span class="tag ${row.type === "Deal" ? "tag-deal" : "tag-receipt"}">${row.type}</span></div>
          ${row.customerFather ? `<div style="font-size:10px;color:#333;margin-top:2px;">S/o, W/o: <strong>${row.customerFather}</strong></div>` : ""}
          ${(row.customerAddress || row.customerMobile || row.customerCode) ? `
            <div style="font-size:9.5px;color:#555;margin-top:2px;">
              ${row.customerAddress ? `<span>📍 ${row.customerAddress}</span> ` : ""}
              ${row.customerMobile ? `<span>📞 ${row.customerMobile}</span> ` : ""}
              ${row.customerCode ? `<span>(ID: #${row.customerCode})</span>` : ""}
            </div>` : ""}
          ${row.itemSummary ? `<div style="font-size:9.5px;color:#854d0e;margin-top:2px;">📦 ${row.itemSummary}</div>` : ""}
        </td>
        <td class="mono">${row.refNo1 || ""}</td>
        <td class="mono right">${row.principalAmt > 0 ? "₹" + formatIndianCurrency(row.principalAmt) : "—"}</td>
        <td class="mono right">${row.interestAmt > 0 ? "₹" + formatIndianCurrency(row.interestAmt) : "—"}</td>
        <td class="mono right">${row.payAmt > 0 ? "₹" + formatIndianCurrency(row.payAmt) : "—"}</td>
        <td class="mono right bold">₹${formatIndianCurrency(Math.abs(row.balance || 0))}</td>
      </tr>`).join("");

    return `<!DOCTYPE html><html><head><title>${modeTitle} - ${rangeLabel}</title><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: Arial, sans-serif; padding: 15px; color: #000; font-size: 11px; }
      .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
      .company-name { font-size: 18px; font-weight: bold; text-transform: uppercase; }
      .title-bar { display: flex; justify-content: space-between; font-weight: bold; margin-bottom: 12px; background: #eee; padding: 6px 10px; border: 1px solid #ccc; }
      .cards { display: table; width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      .cards td { border: 1px solid #000; padding: 6px; text-align: center; width: 25%; background: #f9f9f9; }
      .card-lbl { font-size: 9px; text-transform: uppercase; color: #555; font-weight: bold; }
      .card-val { font-size: 12px; font-weight: bold; font-family: monospace; }
      table.data { width: 100%; border-collapse: collapse; margin-top: 8px; }
      table.data th, table.data td { border: 1px solid #000; padding: 5px; font-size: 10px; }
      table.data th { background: #e5e7eb; font-weight: bold; text-transform: uppercase; }
      .right { text-align: right; } .mono { font-family: monospace; } .bold { font-weight: bold; }
      .tag { display: inline-block; padding: 1px 4px; border-radius: 3px; font-size: 8px; font-weight: bold; margin-left: 4px; }
      .tag-deal { background: #fee2e2; color: #991b1b; } .tag-receipt { background: #dcfce7; color: #166534; }
      @media print { @page { size: A4 portrait; margin: 8mm; } }
    </style></head><body>
      <div class="header"><div class="company-name">${compName}</div><div style="font-size:10px;">${compAddr} ${compPhone ? "| Ph: " + compPhone : ""}</div></div>
      <div class="title-bar"><span>${modeTitle}</span><span>Period: ${rangeLabel}</span></div>
      <table class="cards"><tr>
        <td><div class="card-lbl">Opening Balance</div><div class="card-val">₹${formatIndianCurrency(Math.abs(report.openingBalance || 0))}</div></td>
        <td><div class="card-lbl">Total Received (+)</div><div class="card-val" style="color:#15803d;">₹${formatIndianCurrency((report.totals?.principalAmt || 0) + (report.totals?.interestAmt || 0))}</div></td>
        <td><div class="card-lbl">Total Paid Out (-)</div><div class="card-val" style="color:#b91c1c;">₹${formatIndianCurrency(Math.abs(report.totals?.payAmt || 0))}</div></td>
        <td><div class="card-lbl">Closing Balance</div><div class="card-val" style="color:#b45309;">₹${formatIndianCurrency(Math.abs(report.closingBalance || 0))}</div></td>
      </tr></table>
      <table class="data"><thead><tr>
        <th style="width:5%;text-align:center;">Sr</th><th style="width:30%;">Customer Name</th><th style="width:17%;">Ref / Deal No.</th>
        <th style="width:12%;text-align:right;">Principal</th><th style="width:12%;text-align:right;">Interest</th>
        <th style="width:12%;text-align:right;">Pay Amount</th><th style="width:14%;text-align:right;">Balance</th>
      </tr></thead><tbody>${rowsHtml || "<tr><td colspan=\"7\" style=\"text-align:center;padding:16px;\">No transactions or deals found.</td></tr>"}</tbody>
      <tfoot><tr>
        <td colspan="3" style="text-align:right;padding-right:8px;font-weight:bold;">TOTAL:</td>
        <td class="mono right">₹${formatIndianCurrency(report.totals?.principalAmt)}</td>
        <td class="mono right">₹${formatIndianCurrency(report.totals?.interestAmt)}</td>
        <td class="mono right">₹${formatIndianCurrency(report.totals?.payAmt)}</td>
        <td class="mono right bold">₹${formatIndianCurrency(Math.abs(report.closingBalance || 0))}</td>
      </tr></tfoot></table></body></html>`;
  };

  const buildRokadPrintHtml = (lang = reportLang) => {
    const L = ROKAD_LABELS[lang] || ROKAD_LABELS.hi;
    const compName = companyDetails?.name || "JEWELLERY MORTGAGE STORE";
    const compAddr = companyDetails?.address || "";
    const compPhone = companyDetails?.mobile || companyDetails?.phone || "";
    const rokad = buildRokadData(report);
    const fromStr = fmtDDMMYYYY(fromToDates.from);
    const toStr = fmtDDMMYYYY(fromToDates.to);

    const rahanHtml = rokad.rahanJamaRows.length > 0
      ? rokad.rahanJamaRows.map(r => `
          <tr>
            <td class="amt">${formatIndianCurrency(r.principalAmt)}</td>
            <td>${renderPartyCellHtml(r, false, lang)}</td>
          </tr>`).join("")
      : `<tr><td class="amt">0.00</td><td style="color:#666;font-style:italic;">${L.noRahanJama}</td></tr>`;

    const byajHtml = rokad.byajJamaRows.length > 0
      ? rokad.byajJamaRows.map(r => `
          <tr>
            <td class="amt">${formatIndianCurrency(r.interestAmt)}</td>
            <td>${renderPartyCellHtml(r, false, lang)}</td>
          </tr>`).join("")
      : `<tr><td class="amt">0.00</td><td style="color:#666;font-style:italic;">${L.noByajJama}</td></tr>`;

    const dealsHtml = rokad.dealOutRows.length > 0
      ? rokad.dealOutRows.map(r => `
          <tr>
            <td class="amt">${formatIndianCurrency(r.payAmt)}</td>
            <td>${renderPartyCellHtml(r, r.type === "Deal", lang)}</td>
          </tr>`).join("")
      : `<tr><td class="amt">0.00</td><td style="color:#666;font-style:italic;">${L.noDeals}</td></tr>`;

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${L.reportTitle} - ${fromStr} to ${toStr}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: Arial, sans-serif; padding: 16px; color: #000; font-size: 11px; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
            .company { font-size: 18px; font-weight: 800; text-transform: uppercase; }
            .date-bar { text-align: center; font-weight: 800; font-size: 12px; background: #f3f4f6; border: 1px solid #000; padding: 6px; margin-bottom: 10px; letter-spacing: 0.5px; }
            .rokad-wrap { display: table; width: 100%; border-collapse: collapse; border: 1.5px solid #000; }
            .rokad-col { display: table-cell; width: 50%; vertical-align: top; }
            .rokad-col-left { border-right: 1.5px solid #000; }
            table.inner { width: 100%; border-collapse: collapse; }
            table.inner th, table.inner td { border-bottom: 1px solid #cbd5e1; padding: 5px 7px; vertical-align: top; font-size: 10.5px; }
            table.inner td.amt, table.inner th.amt { width: 26%; text-align: right; font-family: monospace; font-weight: 700; border-right: 1px solid #cbd5e1; }
            .sec-hdr { background: #e5e7eb; font-weight: 800; text-transform: uppercase; font-size: 10.5px; border-top: 1px solid #000; border-bottom: 1px solid #000; }
            .sub-tot { background: #f9fafb; font-weight: 800; border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; }
            .grand-row { background: #fef3c7; font-weight: 900; font-size: 11.5px; border-top: 2px solid #000; }
            @media print { @page { size: A4 portrait; margin: 8mm; } body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="company">${trText(compName, lang)}</div>
            <div style="font-size:10px;color:#333;">${trText(compAddr, lang)} ${compPhone ? (lang === "hi" ? "| फ़ोन: " : "| Ph: ") + compPhone : ""}</div>
          </div>
          <div class="date-bar">${L.reportTitle} &nbsp;|&nbsp; ${L.dateFrom} : ${fromStr} &nbsp;&nbsp; ${L.dateTo} : ${toStr}</div>
          <div class="rokad-wrap">
            <div class="rokad-col rokad-col-left">
              <table class="inner">
                <tr class="sub-tot">
                  <td class="amt">${formatIndianCurrency(rokad.openingBalance)}</td>
                  <td>${L.opeBala}</td>
                </tr>
                <tr class="sec-hdr">
                  <td class="amt">${L.amt}</td>
                  <td>${L.rahanJama}</td>
                </tr>
                ${rahanHtml}
                <tr class="sub-tot">
                  <td class="amt">${formatIndianCurrency(rokad.rahanJamaTotal)}</td>
                  <td>${L.rahanJamaTotal}</td>
                </tr>
                <tr class="sec-hdr">
                  <td class="amt">${L.amt}</td>
                  <td>${L.byajJama}</td>
                </tr>
                ${byajHtml}
                <tr class="sub-tot">
                  <td class="amt">${formatIndianCurrency(rokad.byajJamaTotal)}</td>
                  <td>${L.byajTotal}</td>
                </tr>
                <tr class="grand-row">
                  <td class="amt">${formatIndianCurrency(rokad.leftTotal)}</td>
                  <td>${L.total}</td>
                </tr>
              </table>
            </div>
            <div class="rokad-col">
              <table class="inner">
                <tr class="sec-hdr">
                  <td class="amt">${L.amt}</td>
                  <td>${L.rahanName}</td>
                </tr>
                ${dealsHtml}
                <tr class="sub-tot">
                  <td class="amt">${formatIndianCurrency(rokad.dealOutTotal)}</td>
                  <td>${L.rahanNameTotal}</td>
                </tr>
                <tr class="grand-row">
                  <td class="amt">${formatIndianCurrency(rokad.closingBalance)}</td>
                  <td>${L.closingBal}</td>
                </tr>
                <tr class="sub-tot">
                  <td class="amt">${formatIndianCurrency(rokad.rightBalancingTotal)}</td>
                  <td>${L.rightBalanceTotal}</td>
                </tr>
              </table>
            </div>
          </div>
        </body>
      </html>
    `;
  };

  // Dedicated Print window/dialog trigger for 100% device compatibility
  const executePrintWithLang = (chosenLang) => {
    setReportLang(chosenLang);
    if (!report) {
      window.print();
      return;
    }
    const html = reportFormat === "classic" ? buildClassicPrintHtml() : buildRokadPrintHtml(chosenLang);
    const title = `${reportFormat === "classic" ? modeTitle : (ROKAD_LABELS[chosenLang] || ROKAD_LABELS.hi).reportTitle} (${fromToDates.from} to ${fromToDates.to})`;

    if (isNativePrintBridgeAvailable()) {
      if (nativePrintHtml(html, title)) return;
    }

    if (isAndroidWebView()) {
      // Never trap WebView users with window.open! Generate real PDF + show MobilePrintSheet.
      executePdfWithLang(chosenLang, true);
      return;
    }

    const opened = openPrintHtmlWindow(html, title, true);
    if (!opened) {
      window.print();
    }
  };

  // Reliable PDF Export with real server PDF link for Android WebView DownloadManager
  const handleDirectPrint = () => {
    if (reportFormat === "classic") { executePrintWithLang(reportLang); return; }
    setExportPromptAction("print");
  };

  const handleDownloadPDF = () => {
    if (reportFormat === "classic") { executePdfWithLang(reportLang); return; }
    setExportPromptAction("pdf");
  };

  const executePdfWithLang = (chosenLang, fromPrintButton = false) => {
    setReportLang(chosenLang);
    setTimeout(async () => {
      const element = document.getElementById("report-pdf-document");
      if (!element) return;
      setDownloadingPDF(true);

      const cleanFileName = `DayEndReport_${chosenLang}_${fromToDates.from}_to_${fromToDates.to}`.replace(/[^a-zA-Z0-9_-]/g, "_");
      const filename = `${cleanFileName}.pdf`;
      const htmlContent = reportFormat === "classic" ? buildClassicPrintHtml() : buildRokadPrintHtml(chosenLang);
      const title = `${modeTitle} (${fmtDDMMYYYY(fromToDates.from)} - ${fmtDDMMYYYY(fromToDates.to)})`;

      const downloadBlob = () => {
        const blob = new Blob([htmlContent], { type: "text/html" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${cleanFileName}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };

      try {
        const { base64, worker } = await generatePdfFromElement(element, {
          filename,
          margin: [6, 6, 6, 6]
        });

        if (isAndroidWebView() || fromPrintButton) {
          const snap = await savePrintSnapshot({
            html: htmlContent,
            pdfBase64: base64,
            filename,
            title
          });
          if (snap.pdfUrl) {
            triggerServerPdfDownload(snap.pdfUrl);
          }
          setMobilePrintSheet({
            title,
            filename: snap.filename,
            pdfUrl: snap.pdfUrl,
            viewUrl: snap.viewUrl,
            html: htmlContent,
            downloadTriggered: Boolean(snap.pdfUrl)
          });
        } else {
          await worker.save();
        }
      } catch (err) {
        console.error("PDF Export Error:", err);
        if (isAndroidWebView()) {
          setMobilePrintSheet({
            title,
            filename,
            pdfUrl: "",
            viewUrl: "",
            html: htmlContent,
            downloadTriggered: false
          });
        } else {
          downloadBlob();
        }
      } finally {
        setDownloadingPDF(false);
      }
    }, 100);
  };

  // If Preview Mode is active, render responsive document view with Back, Cancel & Download buttons
  if (isPreviewMode && report) {
    const compName = companyDetails?.name || 'JEWELLERY MORTGAGE STORE';
    const compAddr = companyDetails?.address || '';
    const compPhone = companyDetails?.mobile || companyDetails?.phone || '';

    return (
      <div className="space-y-4 font-sans text-slate-100 min-h-screen">
        {/* Top Control Bar with Back, Cancel, Download & Print */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-xl no-print">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsPreviewMode(false)}
              className="flex items-center space-x-2 px-4 py-2 bg-white hover:bg-[#f5ede0] text-[#1a1208] border border-[#bfae9a] rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
            <button
              onClick={() => { setIsPreviewMode(false); setReport(null); }}
              className="flex items-center space-x-2 px-4 py-2 bg-[#881337] hover:bg-[#70102d] text-white border border-[#70102d] rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>Cancel</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportFormat("rokad")}
                className={`px-3 py-1.5 rounded-lg transition-all ${reportFormat === "rokad" ? "bg-primary-600 text-white" : "text-slate-300 hover:text-[#1a1208]"}`}
              >
                Rokad (2-Col)
              </button>
              <button
                type="button"
                onClick={() => setReportFormat("classic")}
                className={`px-3 py-1.5 rounded-lg transition-all ${reportFormat === "classic" ? "bg-primary-600 text-white" : "text-slate-300 hover:text-[#1a1208]"}`}
              >
                Classic (Old)
              </button>
            </div>
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportLang("hi")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${reportLang === "hi" ? "bg-[#1a1208] text-white" : "text-[#524434] hover:bg-[#eaddcd] hover:text-[#1a1208]"}`}
              >
                हिंदी
              </button>
              <button
                type="button"
                onClick={() => setReportLang("en")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${reportLang === "en" ? "bg-[#1a1208] text-white" : "text-[#524434] hover:bg-[#eaddcd] hover:text-[#1a1208]"}`}
              >
                English
              </button>
            </div>
            <button
              onClick={handleDownloadPDF}
              disabled={downloadingPDF}
              className="flex items-center space-x-2 px-5 py-2 bg-[#14532d] hover:bg-[#166534] text-white border border-[#14532d] rounded-xl text-xs font-bold transition-all shadow-md disabled:opacity-50 cursor-pointer"
            >
              {downloadingPDF ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Download PDF</span>
                </>
              )}
            </button>
            <button
              onClick={handleDirectPrint}
              disabled={downloadingPDF}
              className="flex items-center space-x-2 px-5 py-2 bg-[#1a1208] hover:bg-[#33281b] text-white border border-[#1a1208] rounded-xl text-xs font-bold transition-all shadow-md disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Responsive Report Document Preview */}
        <div className="w-full overflow-x-auto p-1 sm:p-2 flex justify-center">
          <div
            id="report-pdf-document"
            className="bg-white text-black p-4 sm:p-6 rounded-xl shadow-2xl w-full max-w-4xl text-xs font-sans space-y-3 print:p-0 print:shadow-none print:w-full min-w-[300px]"
          >
            {/* Header */}
            <div className="text-center border-b-2 border-black pb-2">
              <h1 className="text-lg sm:text-xl font-extrabold uppercase tracking-wider text-black">{trText(compName, reportLang)}</h1>
              <p className="text-[10px] text-gray-700 mt-0.5">{trText(compAddr, reportLang)} {compPhone ? `| ${reportLang === "hi" ? "फ़ोन:" : "Phone:"} ${compPhone}` : ""}</p>
            </div>

            {/* DATE FROM ... TO ... Bar */}
            <div className="text-center font-extrabold text-xs sm:text-sm bg-gray-100 border border-black py-1.5 px-3 tracking-wide">
              {(ROKAD_LABELS[reportLang] || ROKAD_LABELS.hi).reportTitle} &nbsp;|&nbsp; {(ROKAD_LABELS[reportLang] || ROKAD_LABELS.hi).dateFrom} : <span className="font-mono">{fmtDDMMYYYY(fromToDates.from)}</span> &nbsp;&nbsp; {(ROKAD_LABELS[reportLang] || ROKAD_LABELS.hi).dateTo} : <span className="font-mono">{fmtDDMMYYYY(fromToDates.to)}</span>
            </div>

            {reportFormat === "classic" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 border border-black p-2 rounded-lg bg-gray-50 text-center font-mono">
                  <div className="p-1">
                    <div className="text-[9px] uppercase text-gray-600 font-bold font-sans">Opening Balance</div>
                    <div className="text-xs sm:text-sm font-extrabold text-black mt-0.5">₹{formatIndianCurrency(Math.abs(report.openingBalance || 0))}</div>
                  </div>
                  <div className="p-1">
                    <div className="text-[9px] uppercase text-gray-600 font-bold font-sans">Total Received (+)</div>
                    <div className="text-xs sm:text-sm font-extrabold text-emerald-700 mt-0.5">₹{formatIndianCurrency((report.totals?.principalAmt || 0) + (report.totals?.interestAmt || 0))}</div>
                  </div>
                  <div className="p-1">
                    <div className="text-[9px] uppercase text-gray-600 font-bold font-sans">Total Paid Out (-)</div>
                    <div className="text-xs sm:text-sm font-extrabold text-red-700 mt-0.5">₹{formatIndianCurrency(Math.abs(report.totals?.payAmt || 0))}</div>
                  </div>
                  <div className="p-1">
                    <div className="text-[9px] uppercase text-gray-600 font-bold font-sans">Closing Balance</div>
                    <div className="text-xs sm:text-sm font-extrabold text-amber-700 mt-0.5">₹{formatIndianCurrency(Math.abs(report.closingBalance || 0))}</div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-left text-[10px] sm:text-[11px]">
                    <thead>
                      <tr className="bg-gray-100 text-black font-bold uppercase text-[9px]">
                        <th className="border border-black p-1.5 text-center w-[5%]">Sr</th>
                        <th className="border border-black p-1.5 w-[28%]">Customer Name</th>
                        <th className="border border-black p-1.5 w-[17%]">Ref / Deal No.</th>
                        <th className="border border-black p-1.5 text-right w-[12.5%]">Principal</th>
                        <th className="border border-black p-1.5 text-right w-[12.5%]">Interest</th>
                        <th className="border border-black p-1.5 text-right w-[12.5%]">Pay Amount</th>
                        <th className="border border-black p-1.5 text-right w-[12.5%]">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report.rows || []).map((row, idx) => (
                        <tr key={idx}>
                          <td className="border border-gray-400 p-1.5 text-center font-mono">{row.serial}</td>
                          <td className="border border-gray-400 p-1.5 font-bold">
                            <div>{row.customerName || ""} <span className="text-[8.5px] px-1 rounded bg-gray-200">{row.type}</span></div>
                            {row.customerFather && <div className="text-[9px] font-normal text-gray-700">S/o, W/o: {row.customerFather}</div>}
                            {(row.customerAddress || row.customerMobile) && <div className="text-[8.5px] font-normal text-gray-600">{row.customerAddress} {row.customerMobile ? "| " + row.customerMobile : ""}</div>}
                            {row.itemSummary && <div className="text-[9px] font-medium text-amber-900">{row.itemSummary}</div>}
                          </td>
                          <td className="border border-gray-400 p-1.5 font-mono">{row.refNo1 || ""}</td>
                          <td className="border border-gray-400 p-1.5 text-right font-mono">{row.principalAmt > 0 ? `₹${formatIndianCurrency(row.principalAmt)}` : "—"}</td>
                          <td className="border border-gray-400 p-1.5 text-right font-mono">{row.interestAmt > 0 ? `₹${formatIndianCurrency(row.interestAmt)}` : "—"}</td>
                          <td className="border border-gray-400 p-1.5 text-right font-mono">{row.payAmt > 0 ? `₹${formatIndianCurrency(row.payAmt)}` : "—"}</td>
                          <td className="border border-gray-400 p-1.5 text-right font-mono font-bold">₹{formatIndianCurrency(Math.abs(row.balance || 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-gray-100 font-bold border-t-2 border-black">
                        <td colSpan="3" className="border border-black p-1.5 text-right">TOTAL:</td>
                        <td className="border border-black p-1.5 text-right font-mono">₹{formatIndianCurrency(report.totals?.principalAmt)}</td>
                        <td className="border border-black p-1.5 text-right font-mono">₹{formatIndianCurrency(report.totals?.interestAmt)}</td>
                        <td className="border border-black p-1.5 text-right font-mono">₹{formatIndianCurrency(report.totals?.payAmt)}</td>
                        <td className="border border-black p-1.5 text-right font-mono font-extrabold text-amber-800">₹{formatIndianCurrency(Math.abs(report.closingBalance || 0))}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ) : (
            (() => {
              const rokad = buildRokadData(report);
              const L = ROKAD_LABELS[reportLang] || ROKAD_LABELS.hi;
              const renderParty = (r, isDeal = false) => (
                <div>
                  <div className="font-bold text-black">
                    {trText(r.customerName || "", reportLang)}
                    {!isDeal && r.refNo1 && <span className="font-mono text-[9.5px] text-gray-600"> (#{r.refNo1})</span>}
                    {isDeal && r.refNo2 && <span className="font-mono text-[9.5px] text-gray-600"> ({reportLang === "hi" ? "डील" : "Deal"} #{r.refNo2})</span>}
                  </div>
                  {r.customerFather && (
                    <div className="text-[9.5px] text-gray-800">{reportLang === "hi" ? "पिता/पति:" : "S/o, W/o:"} <span className="font-semibold">{trText(r.customerFather, reportLang)}</span></div>
                  )}
                  {(r.customerAddress || r.customerMobile || r.customerCode) && (
                    <div className="text-[9px] text-gray-700">
                      {r.customerAddress && <span>{trText(r.customerAddress, reportLang)} </span>}
                      {r.customerMobile && <span>| {reportLang === "hi" ? "मो.:" : "Ph:"} {r.customerMobile} </span>}
                      {r.customerCode && <span>({reportLang === "hi" ? "आईडी:" : "ID:"} #{r.customerCode})</span>}
                    </div>
                  )}
                  {r.itemSummary && (
                    <div className="text-[9.5px] font-semibold text-amber-900 mt-0.5">{trText(r.itemSummary, reportLang)}</div>
                  )}
                </div>
              );
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 border-2 border-black">
                  {/* LEFT SIDE: TRANSACTIONS (JAMA) */}
                  <div className="md:border-r-2 border-black flex flex-col justify-between">
                    <table className="w-full border-collapse text-[10.5px]">
                      <tbody>
                        <tr className="bg-gray-50 font-extrabold border-b border-black">
                          <td className="w-[28%] text-right font-mono p-1.5 border-r border-gray-300">₹{formatIndianCurrency(rokad.openingBalance)}</td>
                          <td className="p-1.5 uppercase">{L.opeBala}</td>
                        </tr>
                        <tr className="bg-gray-200 font-extrabold border-b border-black text-[10px]">
                          <td className="text-right font-mono p-1 border-r border-gray-400">{L.amt}</td>
                          <td className="p-1 uppercase">{L.rahanJama}</td>
                        </tr>
                        {rokad.rahanJamaRows.length === 0 ? (
                          <tr className="border-b border-gray-300">
                            <td className="text-right font-mono p-1.5 border-r border-gray-300">0.00</td>
                            <td className="p-1.5 italic text-gray-500">{L.noRahanJama}</td>
                          </tr>
                        ) : (
                          rokad.rahanJamaRows.map((r, i) => (
                            <tr key={`rj-${i}`} className="border-b border-gray-300">
                              <td className="text-right font-mono font-bold p-1.5 border-r border-gray-300 align-top">₹{formatIndianCurrency(r.principalAmt)}</td>
                              <td className="p-1.5 align-top">{renderParty(r, false)}</td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-gray-50 font-extrabold border-t border-b border-black">
                          <td className="text-right font-mono p-1.5 border-r border-gray-300">₹{formatIndianCurrency(rokad.rahanJamaTotal)}</td>
                          <td className="p-1.5 uppercase">{L.rahanJamaTotal}</td>
                        </tr>
                        <tr className="bg-gray-200 font-extrabold border-b border-black text-[10px]">
                          <td className="text-right font-mono p-1 border-r border-gray-400">{L.amt}</td>
                          <td className="p-1 uppercase">{L.byajJama}</td>
                        </tr>
                        {rokad.byajJamaRows.length === 0 ? (
                          <tr className="border-b border-gray-300">
                            <td className="text-right font-mono p-1.5 border-r border-gray-300">0.00</td>
                            <td className="p-1.5 italic text-gray-500">{L.noByajJama}</td>
                          </tr>
                        ) : (
                          rokad.byajJamaRows.map((r, i) => (
                            <tr key={`bj-${i}`} className="border-b border-gray-300">
                              <td className="text-right font-mono font-bold p-1.5 border-r border-gray-300 align-top">₹{formatIndianCurrency(r.interestAmt)}</td>
                              <td className="p-1.5 align-top">{renderParty(r, false)}</td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-gray-50 font-extrabold border-t border-b border-black">
                          <td className="text-right font-mono p-1.5 border-r border-gray-300">₹{formatIndianCurrency(rokad.byajJamaTotal)}</td>
                          <td className="p-1.5 uppercase">{L.byajTotal}</td>
                        </tr>
                      </tbody>
                    </table>
                    <table className="w-full border-collapse text-[11px]">
                      <tbody>
                        <tr className="bg-amber-100 font-black border-t-2 border-black">
                          <td className="w-[28%] text-right font-mono p-2 border-r border-gray-400">₹{formatIndianCurrency(rokad.leftTotal)}</td>
                          <td className="p-2 uppercase">{L.total}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* RIGHT SIDE: DEALS (RAHAN KHATE NAME) */}
                  <div className="flex flex-col justify-between">
                    <table className="w-full border-collapse text-[10.5px]">
                      <tbody>
                        <tr className="bg-gray-200 font-extrabold border-b border-black text-[10px]">
                          <td className="w-[28%] text-right font-mono p-1 border-r border-gray-400">{L.amt}</td>
                          <td className="p-1 uppercase">{L.rahanName}</td>
                        </tr>
                        {rokad.dealOutRows.length === 0 ? (
                          <tr className="border-b border-gray-300">
                            <td className="text-right font-mono p-1.5 border-r border-gray-300">0.00</td>
                            <td className="p-1.5 italic text-gray-500">{L.noDeals}</td>
                          </tr>
                        ) : (
                          rokad.dealOutRows.map((r, i) => (
                            <tr key={`dl-${i}`} className="border-b border-gray-300">
                              <td className="text-right font-mono font-bold p-1.5 border-r border-gray-300 align-top">₹{formatIndianCurrency(r.payAmt)}</td>
                              <td className="p-1.5 align-top">{renderParty(r, r.type === "Deal")}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                    <table className="w-full border-collapse text-[10.5px]">
                      <tbody>
                        <tr className="bg-gray-50 font-extrabold border-t border-b border-black">
                          <td className="w-[28%] text-right font-mono p-1.5 border-r border-gray-300">₹{formatIndianCurrency(rokad.dealOutTotal)}</td>
                          <td className="p-1.5 uppercase">{L.rahanNameTotal}</td>
                        </tr>
                        <tr className="bg-amber-100 font-black border-b border-black text-[11px]">
                          <td className="text-right font-mono p-2 border-r border-gray-400">₹{formatIndianCurrency(rokad.closingBalance)}</td>
                          <td className="p-2 uppercase">{L.closingBal}</td>
                        </tr>
                        <tr className="bg-gray-100 font-extrabold">
                          <td className="text-right font-mono p-1.5 border-r border-gray-300">₹{formatIndianCurrency(rokad.rightBalancingTotal)}</td>
                          <td className="p-1.5 uppercase text-[10px]">{L.rightBalanceTotal}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()
            )}
          </div>
        </div>
        
      {/* Export Language Prompt Modal */}
      {exportPromptAction && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 no-print">
          <div className="bg-slate-900 border-2 border-amber-500/70 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4 text-center">
            <h3 className="text-sm font-black text-amber-400 uppercase tracking-wider">
              Export Language Chunein
            </h3>
            <p className="text-xs text-slate-300">
              Report kis bhasha mein {exportPromptAction === "pdf" ? "PDF Download" : "Print"} karna hai?
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  const act = exportPromptAction;
                  setExportPromptAction(null);
                  if (act === "pdf") executePdfWithLang("hi");
                  else executePrintWithLang("hi");
                }}
                className="py-2.5 px-4 bg-[#1a1208] hover:bg-[#33281b] text-white border-2 border-[#1a1208] font-black rounded-xl text-xs shadow cursor-pointer"
              >
                हिंदी (Default)
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = exportPromptAction;
                  setExportPromptAction(null);
                  if (act === "pdf") executePdfWithLang("en");
                  else executePrintWithLang("en");
                }}
                className="py-2.5 px-4 bg-white hover:bg-[#f5ede0] text-[#1a1208] border-2 border-[#1a1208] font-black rounded-xl text-xs shadow cursor-pointer"
              >
                English
              </button>
            </div>
            <button
              type="button"
              onClick={() => setExportPromptAction(null)}
              className="text-[11px] text-[#524434] hover:text-[#1a1208] font-bold underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <MobilePrintSheet
        isOpen={Boolean(mobilePrintSheet)}
        data={mobilePrintSheet}
        onClose={() => setMobilePrintSheet(null)}
      />

      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header */}
      <div className="flex justify-between items-center border-b border-slate-800 pb-4 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Day Report</h1>
          <p className="text-xs text-slate-400 mt-1">
            Daily, weekly, monthly &amp; custom period audits with opening &amp; closing balances.
          </p>
        </div>
        {report && (
          <button
            onClick={handleOpenPreview}
            className="flex items-center space-x-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold transition-all shadow-md"
          >
            <Printer className="h-4 w-4" />
            <span>Print / Export PDF</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-slate-900/40 p-5 border border-slate-850 rounded-2xl space-y-4 no-print">
        <h4 className="text-xs font-bold text-slate-450 uppercase tracking-wider flex items-center space-x-2">
          <CalendarDays className="h-4 w-4 text-primary-405" />
          <span>Report Filter Parameters</span>
        </h4>

        {/* Mode selector */}
        <div className="flex flex-wrap gap-2">
          {[
            { k: "daily", label: "Daily" },
            { k: "weekly", label: "Weekly" },
            { k: "monthly", label: "Monthly" },
            { k: "custom", label: "From — To" },
          ].map((m) => (
            <button
              key={m.k}
              onClick={() => { setMode(m.k); setReport(null); }}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === m.k
                  ? "bg-primary-600 text-white shadow-md"
                  : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-4">
          {mode === "daily" && (
            <div>
              <label className="block text-slate-400 font-semibold mb-1.5 text-xs">Select Date:</label>
              <input
                type="date"
                value={date}
                max={today()}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-250 focus:outline-none focus:border-primary-500 font-mono"
                style={{ colorScheme: 'dark' }}
              />
            </div>
          )}

          {mode === "weekly" && (
            <div>
              <label className="block text-slate-400 font-semibold mb-1.5 text-xs">Pick any date in the week:</label>
              <input
                type="date"
                value={weekDate}
                onChange={(e) => setWeekDate(e.target.value)}
                className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-250 focus:outline-none focus:border-primary-500 font-mono"
                style={{ colorScheme: 'dark' }}
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Week: {fmtDate(getWeekRange(weekDate).start)} — {fmtDate(getWeekRange(weekDate).end)}
              </p>
            </div>
          )}

          {mode === "monthly" && (
            <div>
              <label className="block text-slate-400 font-semibold mb-1.5 text-xs">Select Month:</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-250 focus:outline-none focus:border-primary-500 font-mono"
                style={{ colorScheme: 'dark' }}
              />
            </div>
          )}

          {mode === "custom" && (
            <>
              <div>
                <label className="block text-slate-400 font-semibold mb-1.5 text-xs">From Date:</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-250 focus:outline-none focus:border-primary-500 font-mono"
                  style={{ colorScheme: 'dark' }}
                />
              </div>
              <div>
                <label className="block text-slate-400 font-semibold mb-1.5 text-xs">To Date:</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-250 focus:outline-none focus:border-primary-500 font-mono"
                  style={{ colorScheme: 'dark' }}
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-slate-400 font-semibold mb-1.5 text-xs">Format:</label>
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportFormat("rokad")}
                className={`px-3 py-1.5 rounded-md transition-all ${reportFormat === "rokad" ? "bg-primary-600 text-white" : "text-slate-400 hover:text-[#1a1208]"}`}
              >
                Rokad (2-Col)
              </button>
              <button
                type="button"
                onClick={() => setReportFormat("classic")}
                className={`px-3 py-1.5 rounded-md transition-all ${reportFormat === "classic" ? "bg-primary-600 text-white" : "text-slate-400 hover:text-[#1a1208]"}`}
              >
                Classic (Old)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 font-semibold mb-1.5 text-xs">Language (भाषा):</label>
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportLang("hi")}
                className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${reportLang === "hi" ? "bg-[#1a1208] text-white" : "text-[#524434] hover:bg-[#eaddcd] hover:text-[#1a1208]"}`}
              >
                हिंदी (Default)
              </button>
              <button
                type="button"
                onClick={() => setReportLang("en")}
                className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${reportLang === "en" ? "bg-[#1a1208] text-white" : "text-[#524434] hover:bg-[#eaddcd] hover:text-[#1a1208]"}`}
              >
                English
              </button>
            </div>
          </div>

          <button
            onClick={fetchReport}
            disabled={loading}
            className="px-6 py-2 bg-primary-600 hover:bg-primary-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-bold transition-all shadow-md text-xs"
          >
            {loading ? "Compiling..." : "Generate Report"}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center space-x-2 bg-rose-900/20 border border-rose-800/40 rounded-xl px-4 py-3 text-rose-400 text-xs">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Report Area */}
      {report && (
        <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 md:p-8 space-y-6 shadow-xl print:border-none print:shadow-none print:p-0">
          {/* Report Header */}
          <div className="flex justify-between items-start border-b border-slate-855 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-205 print:text-black">{modeTitle}</h2>
              <p className="text-xs text-slate-400 print:text-slate-600 mt-1">
                Period: <span className="font-mono font-bold text-slate-300">{rangeLabel}</span>
              </p>
            </div>
            <div className="text-right text-xs text-slate-400 print:text-slate-600 space-y-1">
              <p className="font-bold text-slate-350 print:text-black">Daily / Period Audit</p>
              <p className="font-mono text-primary-400 print:text-primary-600">
                Generated: {new Date().toLocaleDateString("en-IN")}
              </p>
            </div>
          </div>

          {/* Balance Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 font-mono text-xs">
            <div className="bg-slate-900/40 p-4 border border-slate-850 rounded-xl print:border-slate-300">
              <span className="text-slate-500 block uppercase font-bold text-[10px]">Opening Balance</span>
              <span className="text-lg font-bold text-slate-200 print:text-black mt-1 block">
                &#8377;{formatIndianCurrency(Math.abs(report.openingBalance || 0))}
              </span>
            </div>
            <div className="bg-slate-900/40 p-4 border border-slate-850 rounded-xl print:border-slate-300">
              <span className="text-slate-500 block uppercase font-bold text-[10px]">Total Received (+)</span>
              <span className="text-lg font-bold text-emerald-400 print:text-emerald-600 mt-1 block">
                &#8377;{formatIndianCurrency((report.totals?.principalAmt || 0) + (report.totals?.interestAmt || 0))}
              </span>
              <span className="text-[10px] text-slate-500 mt-1 block">
                Principal: &#8377;{formatIndianCurrency(report.totals?.principalAmt)} | Interest: &#8377;{formatIndianCurrency(report.totals?.interestAmt)}
              </span>
            </div>
            <div className="bg-slate-900/40 p-4 border border-slate-850 rounded-xl print:border-slate-300">
              <span className="text-slate-500 block uppercase font-bold text-[10px]">Total Paid Out (-)</span>
              <span className="text-lg font-bold text-rose-400 print:text-rose-650 mt-1 block">
                &#8377;{formatIndianCurrency(Math.abs(report.totals?.payAmt || 0))}
              </span>
              <span className="text-[10px] text-slate-500 mt-1 block">New mortgage loans given</span>
            </div>
            <div className="bg-slate-900/40 p-4 border border-slate-850 rounded-xl print:border-slate-300">
              <span className="text-slate-500 block uppercase font-bold text-[10px]">Closing Balance</span>
              <span className="text-lg font-bold text-amber-500 print:text-amber-600 mt-1 block">
                &#8377;{formatIndianCurrency(Math.abs(report.closingBalance || 0))}
              </span>
              <span className="text-[10px] text-slate-500 mt-1 block">End of period cash position</span>
            </div>
          </div>

          {reportFormat === "classic" ? (
            <div className="overflow-x-auto border border-slate-850 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900/40 border-b border-slate-800 text-[10px] text-slate-450 uppercase font-bold tracking-wider">
                    <th className="py-3 px-4">Sr No.</th>
                    <th className="py-3 px-4">Customer Name</th>
                    <th className="py-3 px-4">Ref No.</th>
                    <th className="py-3 px-4 text-right">Principal Amt</th>
                    <th className="py-3 px-4 text-right">Interest Amt</th>
                    <th className="py-3 px-4 text-right">Pay Amount</th>
                    <th className="py-3 px-4 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850 text-xs text-slate-300">
                  {!report.rows || report.rows.length === 0 ? (
                    <tr><td colSpan="7" className="py-8 text-center text-slate-500 italic">No transactions or deals found for this period.</td></tr>
                  ) : (
                    report.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-900/20 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400">{row.serial}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-200">{row.customerName}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${row.type === "Deal" ? "bg-rose-900/30 text-rose-400 border border-rose-900/50" : "bg-emerald-900/30 text-emerald-400 border border-emerald-900/50"}`}>{row.type}</span>
                          </div>
                          {row.customerFather && <div className="text-xs text-slate-400 mt-0.5">S/o, W/o: <span className="text-slate-300 font-medium">{row.customerFather}</span></div>}
                          {(row.customerAddress || row.customerMobile || row.customerCode) && (
                            <div className="text-[11px] text-slate-450 mt-0.5 flex flex-wrap items-center gap-x-2">
                              {row.customerAddress && <span>📍 {row.customerAddress}</span>}
                              {row.customerMobile && <span>📞 {row.customerMobile}</span>}
                              {row.customerCode && <span className="text-slate-400 font-mono">#{row.customerCode}</span>}
                            </div>
                          )}
                          {row.itemSummary && <div className="text-[11px] text-amber-400/90 mt-1">📦 {row.itemSummary}</div>}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-350">{row.refNo1}</td>
                        <td className="py-3 px-4 text-right font-mono text-rose-400">{row.principalAmt > 0 ? `₹${formatIndianCurrency(row.principalAmt)}` : "—"}</td>
                        <td className="py-3 px-4 text-right font-mono text-primary-400">{row.interestAmt > 0 ? `₹${formatIndianCurrency(row.interestAmt)}` : "—"}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-400">{row.payAmt > 0 ? `₹${formatIndianCurrency(row.payAmt)}` : "—"}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-amber-500">₹{formatIndianCurrency(Math.abs(row.balance || 0))}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {report.rows && report.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-900/60 border-t-2 border-slate-800 text-xs font-bold">
                      <td colSpan="3" className="py-3 px-4 text-slate-450 uppercase tracking-wider">Period Total</td>
                      <td className="py-3 px-4 text-right font-mono text-rose-400">₹{formatIndianCurrency(report.totals?.principalAmt)}</td>
                      <td className="py-3 px-4 text-right font-mono text-primary-400">₹{formatIndianCurrency(report.totals?.interestAmt)}</td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-400">₹{formatIndianCurrency(report.totals?.payAmt)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-amber-500">₹{formatIndianCurrency(Math.abs(report.closingBalance || 0))}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          ) : (
          (() => {
            const rokad = buildRokadData(report);
            const L = ROKAD_LABELS[reportLang] || ROKAD_LABELS.hi;
            const renderPartyDark = (r, isDeal = false) => (
              <div>
                <div className="font-bold text-slate-100">
                  {trText(r.customerName || "", reportLang)}
                  {!isDeal && r.refNo1 && <span className="font-mono text-[10px] text-emerald-400"> (#{r.refNo1})</span>}
                  {isDeal && r.refNo2 && <span className="font-mono text-[10px] text-sky-400"> ({reportLang === "hi" ? "डील" : "Deal"} #{r.refNo2})</span>}
                </div>
                {r.customerFather && (
                  <div className="text-[11px] text-slate-400">{reportLang === "hi" ? "पिता/पति:" : "S/o, W/o:"} <span className="text-slate-200 font-medium">{trText(r.customerFather, reportLang)}</span></div>
                )}
                {(r.customerAddress || r.customerMobile || r.customerCode) && (
                  <div className="text-[10px] text-slate-400 flex flex-wrap gap-x-2">
                    {r.customerAddress && <span>📍 {trText(r.customerAddress, reportLang)}</span>}
                    {r.customerMobile && <span>📞 {r.customerMobile}</span>}
                    {r.customerCode && <span className="font-mono">({reportLang === "hi" ? "आईडी:" : "ID:"} #{r.customerCode})</span>}
                  </div>
                )}
                {r.itemSummary && (
                  <div className="text-[10.5px] text-amber-400 mt-0.5 font-medium">📦 {trText(r.itemSummary, reportLang)}</div>
                )}
              </div>
            );
            return (
              <div className="space-y-2">
                <div className="text-center font-extrabold text-xs bg-[#f5ede0] border border-[#1a1208] text-[#1a1208] py-2 px-3 rounded-xl tracking-wide">
                  {L.reportTitle} &nbsp;|&nbsp; {L.dateFrom} : <span className="font-mono font-black text-[#1a1208]">{fmtDDMMYYYY(fromToDates.from)}</span> &nbsp;&nbsp; {L.dateTo} : <span className="font-mono font-black text-[#1a1208]">{fmtDDMMYYYY(fromToDates.to)}</span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
                  {/* LEFT SIDE: TRANSACTIONS (JAMA) */}
                  <div className="lg:border-r border-slate-800 flex flex-col justify-between">
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        <tr className="bg-slate-900/80 font-extrabold border-b border-slate-800">
                          <td className="w-[28%] text-right font-mono p-2.5 border-r border-slate-800 text-slate-100">₹{formatIndianCurrency(rokad.openingBalance)}</td>
                          <td className="p-2.5 uppercase text-slate-200">{L.opeBala}</td>
                        </tr>
                        <tr className="bg-[#ebe1d1] font-extrabold border-b border-[#bfae9a] text-[11px] text-[#1a1208]">
                          <td className="text-right font-mono p-2 border-r border-[#bfae9a]">{L.amt}</td>
                          <td className="p-2 uppercase">{L.rahanJama}</td>
                        </tr>
                        {rokad.rahanJamaRows.length === 0 ? (
                          <tr className="border-b border-slate-900">
                            <td className="text-right font-mono p-2.5 border-r border-slate-800 text-slate-500">0.00</td>
                            <td className="p-2.5 italic text-slate-500">{L.noRahanJama}</td>
                          </tr>
                        ) : (
                          rokad.rahanJamaRows.map((r, i) => (
                            <tr key={`rj-ui-${i}`} className="border-b border-slate-900 hover:bg-slate-900/40">
                              <td className="text-right font-mono font-bold p-2.5 border-r border-slate-800 align-top text-emerald-400">₹{formatIndianCurrency(r.principalAmt)}</td>
                              <td className="p-2.5 align-top">{renderPartyDark(r, false)}</td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-slate-900/70 font-extrabold border-t border-b border-slate-800">
                          <td className="text-right font-mono p-2.5 border-r border-slate-800 text-emerald-300">₹{formatIndianCurrency(rokad.rahanJamaTotal)}</td>
                          <td className="p-2.5 uppercase text-slate-200">{L.rahanJamaTotal}</td>
                        </tr>
                        <tr className="bg-[#ebe1d1] font-extrabold border-b border-[#bfae9a] text-[11px] text-[#1a1208]">
                          <td className="text-right font-mono p-2 border-r border-[#bfae9a]">{L.amt}</td>
                          <td className="p-2 uppercase">{L.byajJama}</td>
                        </tr>
                        {rokad.byajJamaRows.length === 0 ? (
                          <tr className="border-b border-slate-900">
                            <td className="text-right font-mono p-2.5 border-r border-slate-800 text-slate-500">0.00</td>
                            <td className="p-2.5 italic text-slate-500">{L.noByajJama}</td>
                          </tr>
                        ) : (
                          rokad.byajJamaRows.map((r, i) => (
                            <tr key={`bj-ui-${i}`} className="border-b border-slate-900 hover:bg-slate-900/40">
                              <td className="text-right font-mono font-bold p-2.5 border-r border-slate-800 align-top text-primary-400">₹{formatIndianCurrency(r.interestAmt)}</td>
                              <td className="p-2.5 align-top">{renderPartyDark(r, false)}</td>
                            </tr>
                          ))
                        )}
                        <tr className="bg-slate-900/70 font-extrabold border-t border-b border-slate-800">
                          <td className="text-right font-mono p-2.5 border-r border-slate-800 text-primary-300">₹{formatIndianCurrency(rokad.byajJamaTotal)}</td>
                          <td className="p-2.5 uppercase text-slate-200">{L.byajTotal}</td>
                        </tr>
                      </tbody>
                    </table>
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        <tr className="bg-[#f5ede0] font-black border-t-2 border-[#1a1208]">
                          <td className="w-[28%] text-right font-mono p-3 border-r border-[#bfae9a] text-[#1a1208] text-sm">₹{formatIndianCurrency(rokad.leftTotal)}</td>
                          <td className="p-3 uppercase text-[#1a1208]">{L.total}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* RIGHT SIDE: DEALS (RAHAN KHATE NAME) */}
                  <div className="flex flex-col justify-between">
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        <tr className="bg-[#fce7ea] font-extrabold border-b border-[#881337] text-[11px] text-[#881337]">
                          <td className="w-[28%] text-right font-mono p-2 border-r border-[#e8a6b2]">{L.amt}</td>
                          <td className="p-2 uppercase">{L.rahanName}</td>
                        </tr>
                        {rokad.dealOutRows.length === 0 ? (
                          <tr className="border-b border-slate-900">
                            <td className="text-right font-mono p-2.5 border-r border-slate-800 text-slate-500">0.00</td>
                            <td className="p-2.5 italic text-slate-500">{L.noDeals}</td>
                          </tr>
                        ) : (
                          rokad.dealOutRows.map((r, i) => (
                            <tr key={`dl-ui-${i}`} className="border-b border-slate-900 hover:bg-slate-900/40">
                              <td className="text-right font-mono font-bold p-2.5 border-r border-slate-800 align-top text-rose-400">₹{formatIndianCurrency(r.payAmt)}</td>
                              <td className="p-2.5 align-top">{renderPartyDark(r, r.type === "Deal")}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        <tr className="bg-slate-900/70 font-extrabold border-t border-b border-slate-800">
                          <td className="w-[28%] text-right font-mono p-2.5 border-r border-slate-800 text-rose-300">₹{formatIndianCurrency(rokad.dealOutTotal)}</td>
                          <td className="p-2.5 uppercase text-slate-200">{L.rahanNameTotal}</td>
                        </tr>
                        <tr className="bg-[#f5ede0] font-black border-b border-[#1a1208]">
                          <td className="text-right font-mono p-3 border-r border-[#bfae9a] text-[#1a1208] text-sm">₹{formatIndianCurrency(rokad.closingBalance)}</td>
                          <td className="p-3 uppercase text-[#1a1208]">{L.closingBal}</td>
                        </tr>
                        <tr className="bg-slate-900/90 font-extrabold">
                          <td className="text-right font-mono p-2.5 border-r border-slate-800 text-slate-200">₹{formatIndianCurrency(rokad.rightBalancingTotal)}</td>
                          <td className="p-2.5 uppercase text-slate-400 text-[11px]">{L.rightBalanceTotal}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()
          )}
        </div>
      )}

      {/* Empty State */}
      {!report && !loading && !error && (
        <div className="bg-slate-950 border border-slate-900 rounded-2xl p-16 text-center space-y-3 shadow-xl">
          <CalendarDays className="h-12 w-12 text-slate-700 mx-auto" />
          <p className="text-slate-400 font-semibold text-sm">Choose a period and click Generate Report</p>
          <p className="text-slate-600 text-xs">
            Reports show all deals and transactions for the selected period along with opening and closing balances.
          </p>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-slate-950 border border-slate-900 rounded-2xl p-16 text-center shadow-xl">
          <p className="text-slate-500 italic text-sm">Compiling report...</p>
        </div>
      )}
    </div>
  );
};

export default DayReport;
