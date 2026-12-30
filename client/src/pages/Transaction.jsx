import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Search, Edit3, Plus, X, Printer, Download, Check, ListFilter, Trash2, Loader2 } from 'lucide-react';
import Toast from '../components/Toast';
import MobilePrintSheet from '../components/MobilePrintSheet';
import { formatIndianCurrency } from '../utils/format';
import { getMinAllowedDateForCurrentUser } from '../utils/dateGuard';
import {
  isAndroidWebView,
  isNativePrintBridgeAvailable,
  nativePrintHtml,
  generatePdfFromHtmlString,
  savePrintSnapshot,
  triggerServerPdfDownload
} from '../utils/printHelper';

const Transaction = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [toast, setToast] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const calcReqId = React.useRef(0); // tracks latest calculate request to avoid race condition

  // Separate customer lookup fields (Name / Father / Mobile / ID). Selecting any one fills the rest.
  const [custNameText, setCustNameText] = useState('');
  const [custFatherText, setCustFatherText] = useState('');
  const [custMobileText, setCustMobileText] = useState('');
  const [custIdText, setCustIdText] = useState('');
  const [custFocusField, setCustFocusField] = useState(null); // 'name' | 'father' | 'mobile' | 'id' | null
  const [custDropdownIdx, setCustDropdownIdx] = useState(-1);

  // Masters cache
  const [customers, setCustomers] = useState([]);
  const [deals, setDeals] = useState([]);
  const [banks, setBanks] = useState([]);
  const [allTransactions, setAllTransactions] = useState([]);

  // Lookup / Edit Modal state
  const [showLookupModal, setShowLookupModal] = useState(false);
  const [lookupSearch, setLookupSearch] = useState('');
  const [lookupSelectedIdx, setLookupSelectedIdx] = useState(0);
  const lookupSearchInputRef = useRef(null);

  // Footer Company / Clock details
  const [companyDetails, setCompanyDetails] = useState(null);
  const [time, setTime] = useState(new Date());
  const [isSaving, setIsSaving] = useState(false);

  const triggerToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  // --- STATE FOR TRANSACTIONS ---
  const [isEditMode, setIsEditMode] = useState(true);
  const [lastSavedTransactionId, setLastSavedTransactionId] = useState('');

  const blankForm = {
    _id: '',
    transactionNo: 'Auto',
    dealId: '',
    customerId: '',
    tranDate: new Date().toISOString().split('T')[0],
    dealAmount: 0,
    interestPerMonth: 0,
    ratePercentPerMonth: 0,
    noOfYears: 0,
    noOfMonths: 0,
    noOfDays: 0,
    totalTimeline: '0Y - 0M - 0D',
    isSettlement: false,
    closingDate: '',
    payMode: 'cash',
    bankId: '',
    chequeNo: '0',
    submittedBy: '',
    remarks: '',
    principle: { toBePaid: 0, amountPaid: 0, balance: 0 },
    compound: { lastBalance: 0, currentBalance: 0, toBePaid: 0, amountPaid: 0, balance: 0 },
    discount: 0,
    settlementAmount: 0,
    totalPaid: 0,
    status: 'partial',
    yearlyBreakdown: []
  };

  const [form, setForm] = useState(blankForm);
  const [paymentModeType, setPaymentModeType] = useState('full_settlement'); // 'interest_only' | 'full_settlement' | 'custom'

  // Print Profile
  const [printProfile, setPrintProfile] = useState(null);
  const [isPrintMode, setIsPrintMode] = useState(false);
  const [txPdfBusy, setTxPdfBusy] = useState(false);
  const [mobilePrintSheet, setMobilePrintSheet] = useState(null);

  // --- TIME & COMPANY METRICS ---
  const fetchActiveCompany = async () => {
    try {
      const userRes = await axios.get('/api/auth/me');
      setCurrentUser(userRes.data);
      const compListRes = await axios.get('/api/companies');
      const activeComp = compListRes.data.find(c => c._id === userRes.data.companyId);
      setCompanyDetails(activeComp);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchActiveCompany();
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (form.customerId) {
      const selected = customers.find(c => c._id === form.customerId);
      if (selected) {
        setCustNameText(selected.name || '');
        setCustFatherText(selected.fatherHusbandName || '');
        setCustMobileText(selected.mobile || '');
        setCustIdText(selected.idProofNumber || (selected.customerCode ? String(selected.customerCode) : ''));
      }
    } else {
      setCustNameText('');
      setCustFatherText('');
      setCustMobileText('');
      setCustIdText('');
    }
  }, [form.customerId, customers]);

  // Apply a full customer selection to all lookup fields
  const applyCustomerSelection = (c) => {
    handleCustomerChange(c._id);
    setCustNameText(c.name || '');
    setCustFatherText(c.fatherHusbandName || '');
    setCustMobileText(c.mobile || '');
    setCustIdText(c.idProofNumber || (c.customerCode ? String(c.customerCode) : ''));
    setCustFocusField(null);
    setCustDropdownIdx(-1);
  };

  const [transactedDealIds, setTransactedDealIds] = useState(new Set());

  // --- GENERAL LOADER SYSTEM ---
  const loadMasters = async () => {
    try {
      const [custRes, dealRes, bankRes, txRes] = await Promise.all([
        axios.get('/api/customers?limit=2000'),
        axios.get('/api/deals?limit=2000'),
        axios.get('/api/banks'),
        axios.get('/api/transactions?limit=2000').catch(() => ({ data: [] }))
      ]);
      setCustomers(custRes.data.customers || []);
      setDeals(dealRes.data.deals || []);
      setBanks(bankRes.data || []);
      const txList = txRes.data?.transactions || (Array.isArray(txRes.data) ? txRes.data : []);
      setAllTransactions(txList);
      const doneIds = new Set(txList.map(t => String(t.dealId?._id || t.dealId)));
      setTransactedDealIds(doneIds);
    } catch (err) {
      triggerToast('Error loading masters data', 'error');
    }
  };

  const loadTransactionIntoForm = (t) => {
    if (!t) return;
    const dId = t.dealId?._id || t.dealId;
    const cId = t.customerId?._id || t.customerId;
    const bId = t.bankId?._id || t.bankId || '';
    const tDate = t.tranDate ? t.tranDate.split('T')[0] : new Date().toISOString().split('T')[0];

    const activeDeal = deals.find(d => String(d._id) === String(dId)) || (typeof t.dealId === 'object' ? t.dealId : null);
    const itemRemarks = (activeDeal?.items || []).map(it => it.remarks?.trim()).filter(Boolean).join('; ');
    const dealRemarkText = (activeDeal?.remarks?.trim() || itemRemarks || '');

    setForm({
      ...t,
      _id: t._id,
      transactionNo: t.transactionNo,
      dealId: dId,
      customerId: cId,
      bankId: bId,
      tranDate: tDate,
      payMode: t.payMode || 'cash',
      discount: t.discount || 0,
      totalPaid: t.totalPaid || 0,
      principle: t.principle || { toBePaid: 0, amountPaid: 0, balance: 0 },
      compound: t.compound || { lastBalance: 0, currentBalance: 0, toBePaid: 0, amountPaid: 0, balance: 0 },
      remarks: t.remarks || dealRemarkText || '',
      chequeNo: t.chequeNo || '0'
    });

    setLastSavedTransactionId(t._id);
    setIsEditMode(true);
    if ((t.principle?.amountPaid || 0) === 0 && !t.isSettlement) {
      setPaymentModeType('interest_only');
    } else if (t.isSettlement || t.status === 'settled') {
      setPaymentModeType('full_settlement');
    } else {
      setPaymentModeType('custom');
    }

    const custObj = customers.find(c => c._id === cId) || (typeof t.customerId === 'object' ? t.customerId : null);
    if (custObj) {
      setCustNameText(custObj.name || '');
      setCustMobileText(custObj.mobile || '');
      setCustIdText(custObj.idProofNumber || (custObj.customerCode ? String(custObj.customerCode) : ''));
    }
  };

  useEffect(() => {
    const initializeTransaction = async () => {
      await loadMasters();
      const targetTx = location.state?.transactionNo || location.state?.transactionId;
      if (targetTx) {
        try {
          const res = await axios.get(`/api/transactions/${targetTx}`);
          if (res.data) {
            loadTransactionIntoForm(res.data);
            return;
          }
        } catch (e) {
          console.error('Could not load target transaction', e);
        }
      }
      // Always start with a completely blank form if no target transaction
      setForm({ ...blankForm, tranDate: new Date().toISOString().split('T')[0] });
      setIsEditMode(true);
    };
    initializeTransaction();
  }, [location.key, location.state]);

  const handleGoBackToLedger = () => {
    if (location.state?.statementContext) {
      sessionStorage.setItem('reopen_ledger_ctx', JSON.stringify(location.state.statementContext));
      window.dispatchEvent(new CustomEvent('reopen-ctrl-l-statement', {
        detail: location.state.statementContext
      }));
    }
    window.history.replaceState({}, '');
    navigate(location.state?.statementContext?.fromPage || -1);
  };

  // Return to Statement modal on Escape or handle lookup shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (showLookupModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowLookupModal(false);
          return;
        }
      }

      if (e.key === 'F3' || ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F'))) {
        const tag = document.activeElement?.tagName?.toLowerCase();
        if (tag !== 'input' || document.activeElement?.id === 'tx-quick-search') {
          e.preventDefault();
          setShowLookupModal(true);
          setLookupSearch('');
          return;
        }
      }

      if (e.key === 'Escape') {
        // If ledger modal overlay or Ctrl+L lookup overlay is present, let Layout.jsx handle ESC
        if (document.getElementById('ledger-modal-overlay') || document.getElementById('ctrl-l-lookup-overlay')) {
          return;
        }
        if (custFocusField) {
          setCustFocusField(null);
          setCustDropdownIdx(-1);
          return;
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true);
  }, [location.state, custFocusField, showLookupModal]);

  const triggerAutoCalc = async (dealId, dateStr, overrideMode) => {
    if (!dealId || !dateStr) return;
    const activeMode = overrideMode || paymentModeType;
    const myReqId = ++calcReqId.current; // bump and capture current id
    try {
      const res = await axios.post('/api/transactions/calculate', {
        dealId,
        tranDate: dateStr
      });
      if (myReqId !== calcReqId.current) return; // stale response — discard
      const calc = res.data;
      setForm(prev => {
        const interestToBePaid = calc.interestToBePaid || 0;
        const principalToBePaid = calc.remainingPrincipal || 0;
        const disc = Number(prev.discount || 0);
        const isInterestOnlyMode = activeMode === 'interest_only';

        const cPaid = interestToBePaid;
        const pPaid = isInterestOnlyMode ? 0 : principalToBePaid;
        const totalDue = pPaid + cPaid;
        const finalDue = Math.max(0, totalDue - disc);

        const totalM = calc.noOfMonths || 0;
        const totalD = calc.noOfDays || 0;
        const yearsCount = Math.floor(totalM / 12);
        const remMonths = totalM % 12;
        const timelineStr = `${yearsCount}Y - ${remMonths}M - ${totalD}D`;

        const next = {
          ...prev,
          dealAmount: calc.dealAmount,
          ratePercentPerMonth: calc.interestRatePerMonth,
          interestPerMonth: calc.interestAmountPerMonth,
          noOfYears: yearsCount,
          noOfMonths: calc.noOfMonths,
          noOfDays: calc.noOfDays,
          totalTimeline: timelineStr,
          yearlyBreakdown: calc.yearlyBreakdown || [],
          closingDate: isInterestOnlyMode ? '' : (prev.isSettlement ? dateStr : ''),
          isSettlement: !isInterestOnlyMode,
          principle: {
            toBePaid: principalToBePaid,
            amountPaid: pPaid,
            balance: isInterestOnlyMode ? principalToBePaid : 0
          },
          compound: {
            lastBalance: calc.lastBalance || 0,
            currentBalance: calc.currentBalance || 0,
            toBePaid: interestToBePaid,
            amountPaid: cPaid,
            balance: 0
          },
          totalPaid: finalDue,
          status: isInterestOnlyMode ? 'partial' : 'settled'
        };
        return next;
      });
    } catch (err) {
      if (myReqId !== calcReqId.current) return;
      triggerToast('Calculation error', 'error');
    }
  };

  const handleCustomerChange = (customerId) => {
    setForm(prev => ({
      ...prev,
      customerId,
      dealId: '' // reset deal
    }));
  };

  const handleDealChange = (dealId) => {
    const activeDeal = deals.find(d => d._id === dealId);
    const itemRemarks = (activeDeal?.items || []).map(it => it.remarks?.trim()).filter(Boolean).join('; ');
    const dealRemarkText = (activeDeal?.remarks?.trim() || itemRemarks || '');
    setForm(prev => ({
      ...prev,
      dealId,
      customerId: activeDeal ? (activeDeal.customerId?._id || activeDeal.customerId) : prev.customerId,
      remarks: dealRemarkText || prev.remarks || ''
    }));
    triggerAutoCalc(dealId, form.tranDate);
  };

  const handleTranDateChange = (dateStr) => {
    setForm(prev => ({ ...prev, tranDate: dateStr }));
    if (form.dealId) {
      triggerAutoCalc(form.dealId, dateStr);
    }
  };

  const handleDiscountChange = (val) => {
    const disc = Number(val || 0);
    setForm(prev => {
      const pPaid = paymentModeType === 'interest_only' ? 0 : Number(prev.principle.amountPaid || 0);
      const cPaid = Number(prev.compound.amountPaid || 0);
      return {
        ...prev,
        discount: disc,
        totalPaid: Math.max(0, pPaid + cPaid - disc)
      };
    });
  };

  const handleAddNewTran = () => {
    setForm({ ...blankForm, tranDate: new Date().toISOString().split('T')[0] });
    setPaymentModeType('full_settlement');
    setIsEditMode(true);
    setCustNameText('');
    setCustMobileText('');
    setCustIdText('');
  };

  const handleSaveTran = async () => {
    if (isSaving) return;
    if (!form.dealId) {
      triggerToast('Please select a Deal reference', 'error');
      return;
    }
    setIsSaving(true);
    try {
      if (form._id) {
        // UPDATE existing transaction
        const res = await axios.put(`/api/transactions/${form._id}`, form);
        loadTransactionIntoForm(res.data);
        triggerToast(`Receipt #${res.data.transactionNo} updated successfully!`);
        await loadMasters();
      } else {
        // CREATE new transaction
        const res = await axios.post('/api/transactions', form);
        setLastSavedTransactionId(res.data._id);
        triggerToast('Payment saved successfully!');
        handleAddNewTran();
        await loadMasters();
      }
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error saving transaction', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTran = async (targetTx) => {
    const txToDelete = targetTx || form;
    if (!txToDelete?._id) return;
    const rcptNo = txToDelete.transactionNo || 'this';
    if (!window.confirm(`Are you sure you want to delete Receipt #${rcptNo}? This will rollback deal balances and ledger records.`)) {
      return;
    }
    try {
      await axios.delete(`/api/transactions/${txToDelete._id}`);
      triggerToast(`Receipt #${rcptNo} deleted successfully`);
      if (form._id === txToDelete._id) {
        handleAddNewTran();
      }
      await loadMasters();
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error deleting transaction', 'error');
    }
  };

  const handlePrintReceipt = async () => {
    const transactionId = form._id || lastSavedTransactionId;
    if (!transactionId) {
      triggerToast('Save a transaction before printing', 'error');
      return;
    }
    try {
      const res = await axios.get(`/api/transactions/${transactionId}/print`);
      setPrintProfile(res.data);
      setIsPrintMode(true);
    } catch (err) {
      triggerToast('Print compile error', 'error');
    }
  };

  const buildTxReceiptHtml = (profile) => {
    const el = document.getElementById('tx-receipt-pdf-content');
    const rcptNo = profile?.transaction?.transactionNo || 'receipt';
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Receipt #${rcptNo}</title><style>*{box-sizing:border-box;}body{font-family:Arial,sans-serif;padding:16px;color:#000;background:#fff;font-size:12px;}@media print{.no-print{display:none!important;}}</style></head><body>${el ? el.outerHTML : ''}</body></html>`;
  };

  const handleDownloadTxPdf = async () => {
    if (!printProfile) return;
    const rcptNo = printProfile.transaction?.transactionNo || 'receipt';
    const filename = `Girvi_Receipt_${rcptNo}.pdf`;
    const title = `Receipt #${rcptNo}`;
    const html = buildTxReceiptHtml(printProfile);
    setTxPdfBusy(true);
    try {
      const { base64, worker } = await generatePdfFromHtmlString(html, { filename, margin: [6, 6, 6, 6] });
      if (isAndroidWebView()) {
        const snap = await savePrintSnapshot({ html, pdfBase64: base64, filename, title });
        if (snap.pdfUrl) triggerServerPdfDownload(snap.pdfUrl);
        setMobilePrintSheet({
          title,
          filename: snap.filename,
          pdfUrl: snap.pdfUrl,
          viewUrl: snap.viewUrl,
          html,
          downloadTriggered: Boolean(snap.pdfUrl)
        });
        triggerToast('PDF download started! Phone Downloads check karein.');
      } else {
        await worker.save();
        triggerToast(`Downloaded ${filename}`);
      }
    } catch (err) {
      console.error('Tx PDF error:', err);
      triggerToast('PDF download error', 'error');
    } finally {
      setTxPdfBusy(false);
    }
  };

  const handleCancel = () => {
    handleAddNewTran();
  };

  // Computed values for display
  const activeDealInfo = deals.find(d => String(d._id) === String(form.dealId?._id || form.dealId))
    || (typeof form.dealId === 'object' ? form.dealId : null);
  const activeDealItems = activeDealInfo?.items || [];
  const activeItemNamesSummary = activeDealItems.map(i => i.itemName).filter(Boolean).join(', ');
  // Total amount = deal amount + cumulative interest (compound.toBePaid)
  const totalInterestAmount = Number(form.compound?.toBePaid || 0);
  const totalAmount = Number(form.dealAmount || 0) + totalInterestAmount;
  const finalTotal = totalAmount - Number(form.discount || 0);

  // Preset payment action: Interest Only (Bayaj bus jama kare)
  const handlePayInterestOnly = () => {
    setPaymentModeType('interest_only');
    const interestToBePaid = Number(form.compound?.toBePaid || 0);
    const principalToBePaid = Number(form.principle?.toBePaid || form.dealAmount || 0);
    const disc = Number(form.discount || 0);
    const netInterest = Math.max(0, interestToBePaid - disc);
    setForm(prev => ({
      ...prev,
      totalPaid: netInterest,
      isSettlement: false,
      closingDate: '',
      status: 'partial',
      remarks: prev.remarks || 'Monthly interest payment (Byaj)',
      compound: {
        ...prev.compound,
        amountPaid: interestToBePaid,
        balance: 0
      },
      principle: {
        ...prev.principle,
        amountPaid: 0,
        balance: principalToBePaid
      }
    }));
    triggerToast(`Sirf Byaj (Interest Only) Mode Active: ₹${formatIndianCurrency(netInterest)}`);
  };

  // Preset payment action: Full Settlement (Pura hisab chukta)
  const handlePayFullSettlement = () => {
    setPaymentModeType('full_settlement');
    const interestToBePaid = Number(form.compound?.toBePaid || 0);
    const principalToBePaid = Number(form.principle?.toBePaid || form.dealAmount || 0);
    const disc = Number(form.discount || 0);
    const settleAmt = Math.max(0, interestToBePaid + principalToBePaid - disc);
    setForm(prev => ({
      ...prev,
      totalPaid: settleAmt,
      isSettlement: true,
      closingDate: prev.tranDate,
      status: 'settled',
      remarks: prev.remarks || 'Full loan settlement (Chhota chhut)',
      compound: {
        ...prev.compound,
        amountPaid: interestToBePaid,
        balance: 0
      },
      principle: {
        ...prev.principle,
        amountPaid: principalToBePaid,
        balance: 0
      }
    }));
    triggerToast(`Selected Full Settlement: ₹${formatIndianCurrency(settleAmt)}`);
  };

  // Customer dropdown keyboard nav helpers
  const getFilteredCustomers = (field) => {
    if (field === 'name') {
      const q = custNameText.toLowerCase();
      return customers.filter(c => 
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.fatherHusbandName && c.fatherHusbandName.toLowerCase().includes(q))
      );
    }
    if (field === 'father') {
      const q = custFatherText.toLowerCase();
      return customers.filter(c => 
        (c.fatherHusbandName && c.fatherHusbandName.toLowerCase().includes(q)) ||
        (c.name && c.name.toLowerCase().includes(q))
      );
    }
    if (field === 'mobile') {
      const q = custMobileText.toLowerCase();
      return customers.filter(c => c.mobile && c.mobile.toLowerCase().includes(q));
    }
    if (field === 'id') {
      const q = custIdText.toLowerCase();
      return customers.filter(c =>
        (c.idProofNumber && c.idProofNumber.toLowerCase().includes(q)) ||
        (c.customerCode && c.customerCode.toString().includes(q))
      );
    }
    return [];
  };

  const handleCustKeyDown = (e, field) => {
    const list = getFilteredCustomers(field);
    if (!list.length) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      setCustDropdownIdx(prev => Math.min(prev + 1, list.length - 1));
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      setCustDropdownIdx(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const idx = custDropdownIdx >= 0 ? custDropdownIdx : 0;
      if (list[idx]) {
        applyCustomerSelection(list[idx]);
      }
    } else if (e.key === 'Escape') {
      setCustFocusField(null);
      setCustDropdownIdx(-1);
    }
  };

  if (isPrintMode && printProfile) {
    const { transaction: pt, company: pc } = printProfile;
    return (
      <div className="min-h-screen bg-[#fbf9f4] p-2 sm:p-6 space-y-4">
        <div className="no-print max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 bg-[#1a1208] text-white p-3 rounded-xl shadow">
          <button
            type="button"
            onClick={() => setIsPrintMode(false)}
            className="px-3 py-1.5 bg-white hover:bg-[#f5ede0] text-[#1a1208] border border-[#bfae9a] rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={txPdfBusy}
              onClick={handleDownloadTxPdf}
              className="px-3.5 py-1.5 bg-[#14532d] hover:bg-[#166534] text-white border border-[#14532d] rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{txPdfBusy ? 'Preparing...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (isNativePrintBridgeAvailable()) {
                  const html = buildTxReceiptHtml(printProfile);
                  if (nativePrintHtml(html, `Receipt #${pt.transactionNo}`)) return;
                }
                if (isAndroidWebView()) {
                  handleDownloadTxPdf();
                } else {
                  window.print();
                }
              }}
              className="px-3.5 py-1.5 bg-[#8c5a2b] hover:bg-[#744920] text-white border border-[#f5e6c8]/40 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
          </div>
        </div>
        <div id="tx-receipt-pdf-content" className="print-area max-w-3xl mx-auto p-6 sm:p-8 text-black bg-white border border-black/20 rounded-xl shadow text-xs font-mono">
          <div className="flex justify-between items-center border-b border-black pb-4">
            <div>
              <h1 className="text-2xl font-bold uppercase tracking-wider">{pc.name}</h1>
              <p>{pc.address}</p>
              <p>GSTIN: {pc.gstin}</p>
            </div>
            <div className="text-right font-sans">
              <h2 className="text-base font-bold border border-black px-2 py-1 uppercase">{pt.transactionNo}</h2>
              <p className="mt-1">Date: {new Date(pt.tranDate).toLocaleDateString()}</p>
            </div>
          </div>
          <div className="my-6 space-y-2 text-sm leading-relaxed font-sans">
            <p>Received with thanks from <span className="font-bold uppercase">{pt.customerId?.name}</span></p>
            <p>Against Gold Loan Deal Reference <span className="font-bold">#{pt.dealId?.dealNo}</span>{pt.dealId?.pageNo ? <span className="ml-2 font-mono font-bold border border-black px-1.5 py-0.5 text-xs">Pg. {pt.dealId.pageNo}</span> : null}</p>
            {(() => {
              const items = pt.dealId?.items || [];
              if (!items.length) return null;
              return (
                <div className="text-xs bg-slate-50 p-2 border border-black/30 rounded font-sans space-y-1">
                  <div className="font-bold uppercase tracking-wider text-[10px] text-gray-700">Mortgaged Items (गहने):</div>
                  <div className="flex flex-wrap gap-2 text-black font-semibold">
                    {items.map((it, idx) => (
                      <span key={idx} className="border border-black/20 bg-white px-2 py-0.5 rounded text-xs">
                        {it.itemName} ({it.pcs || 1} pcs{(it.netWeight || it.grossWeight) ? `, ${it.netWeight || it.grossWeight}g` : ''})
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}
            {(pt.remarks || pt.dealId?.remarks) && (
              <p className="text-xs italic bg-slate-100 p-2 border border-slate-300 rounded font-sans">
                <strong>Remarks:</strong> {pt.remarks || pt.dealId?.remarks}
              </p>
            )}
            <div className="grid grid-cols-2 gap-4 pt-2 font-mono text-xs border border-black p-3">
              <p>Principal Repaid: ₹{formatIndianCurrency(pt.principle?.amountPaid || 0)}</p>
              <p>Interest Repaid: ₹{formatIndianCurrency(pt.compound?.amountPaid || 0)}</p>
              <p>Discount Allowed: ₹{formatIndianCurrency(pt.discount || 0)}</p>
              <p className="font-sans font-bold text-sm col-span-2 border-t pt-1">Net Collection: ₹{formatIndianCurrency(pt.totalPaid)}</p>
            </div>
          </div>
        </div>
        <MobilePrintSheet
          isOpen={Boolean(mobilePrintSheet)}
          data={mobilePrintSheet}
          onClose={() => setMobilePrintSheet(null)}
        />
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      </div>
    );
  }

  const modalFilteredTx = allTransactions.filter(t => {
    if (!lookupSearch) return true;
    const q = lookupSearch.toLowerCase().trim();
    const tNo = String(t.transactionNo || '').toLowerCase();
    const dNo = String(t.dealId?.dealNo || '').toLowerCase();
    const cName = String(t.customerId?.name || '').toLowerCase();
    const cFather = String(t.customerId?.fatherHusbandName || '').toLowerCase();
    const cMobile = String(t.customerId?.mobile || '').toLowerCase();
    const tDate = String(t.tranDate || '').toLowerCase();
    return tNo.includes(q) || dNo.includes(q) || cName.includes(q) || cFather.includes(q) || cMobile.includes(q) || tDate.includes(q);
  });

  const handleLookupKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setLookupSelectedIdx(prev => Math.min(prev + 1, modalFilteredTx.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setLookupSelectedIdx(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (modalFilteredTx.length > 0 && modalFilteredTx[lookupSelectedIdx]) {
        const sel = modalFilteredTx[lookupSelectedIdx];
        loadTransactionIntoForm(sel);
        setShowLookupModal(false);
        triggerToast(`Loaded Receipt #${sel.transactionNo} for editing`);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setShowLookupModal(false);
    }
  };

  // Only show deals that are NOT settled (active deals with prior interest payments remain visible!)
  const filteredDeals = deals.filter(d => {
    // Exclude fully settled deals UNLESS this deal is the one currently loaded in form
    if (d.status === 'settled' && d._id !== form.dealId) return false;
    // If no customer selected, show all active deals; else filter by customer
    if (!form.customerId) return true;
    return (d.customerId?._id || d.customerId) === form.customerId;
  });

  const currentDeal = deals.find(d => d._id === form.dealId);
  const dealsToRender = (currentDeal && !filteredDeals.some(d => d._id === form.dealId))
    ? [currentDeal, ...filteredDeals]
    : filteredDeals;

  return (
    <div className="font-sans flex flex-col h-full space-y-2">
      {/* Return to Ledger Statement Banner */}
      {location.state?.fromCtrlLStatement && (
        <div className="bg-amber-950/40 border border-amber-600/40 rounded-xl px-4 py-2 flex items-center justify-between text-xs text-amber-300 shadow-md animate-fade-in no-print">
          <div className="flex items-center space-x-2">
            <span className="font-bold">Opened from General Ledger Statement</span>
            <span className="text-slate-400">| Press ESC to go back</span>
          </div>
          <button
            id="return-to-ledger-button"
            type="button"
            onClick={handleGoBackToLedger}
            className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-lg transition-all shadow-md flex items-center space-x-1 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>← Return to Ledger (ESC)</span>
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap justify-between items-center no-print pb-1 border-b border-slate-850/60 gap-2">
        <div className="flex items-center space-x-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <span>Transaction</span>
              {form._id && (
                <span className="text-xs bg-amber-100 text-black border border-amber-400 px-2.5 py-0.5 rounded-full font-mono font-bold flex items-center gap-1 shadow-sm">
                  <Edit3 className="h-3 w-3 text-black stroke-[2.5]" />
                  <span className="text-black font-bold">Editing Receipt #{form.transactionNo}</span>
                </span>
              )}
            </h1>
            <p className="text-slate-400 text-[11px]">Settle outstanding loans and manage interest payment receipts.</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => { setShowLookupModal(true); setLookupSearch(''); }}
            className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 border border-amber-500 text-black font-bold rounded-lg text-xs transition-all flex items-center space-x-1.5 shadow-sm cursor-pointer"
            title="Search and edit past transactions (F3 / Ctrl + F)"
          >
            <Search className="h-3.5 w-3.5 text-black stroke-[2.5]" />
            <span className="text-black font-bold">Find / Edit Receipt</span>
            <span className="text-[10px] bg-black/15 text-black px-1.5 py-0.2 rounded font-mono font-bold">F3</span>
          </button>

          {form._id && (
            <button
              type="button"
              onClick={handleAddNewTran}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-400 text-black font-bold rounded-lg text-xs transition-all flex items-center space-x-1 cursor-pointer shadow-sm"
              title="Clear and create a new transaction"
            >
              <Plus className="h-3.5 w-3.5 text-black stroke-[2.5]" />
              <span className="text-black font-bold">New Transaction</span>
            </button>
          )}
        </div>
      </div>

      {/* Main compact form — designed to fit in one screen */}
      <div className="glass-panel rounded-xl border border-slate-800/80 p-3 no-print flex-1 overflow-auto">
        {/* Edit Mode Banner */}
        {form._id && (
          <div className="bg-amber-100/90 border border-amber-400 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between text-xs text-black shadow-sm mb-2">
            <div className="flex items-center space-x-2.5">
              <span className="font-extrabold bg-amber-500 text-white px-2.5 py-0.5 rounded text-[11px] tracking-wider uppercase flex items-center gap-1 shadow-sm">
                <Edit3 className="h-3 w-3 text-black stroke-[2.5]" />
                EDITING RECEIPT #{form.transactionNo}
              </span>
              <span className="text-slate-400 font-bold">|</span>
              <span className="text-black font-bold">
                Customer: <strong className="text-black font-extrabold">{custNameText || '—'}</strong>
                {custFatherText && <span className="ml-1 text-[11px] font-semibold text-slate-800">(S/o: {custFatherText})</span>}
              </span>
              <span className="text-slate-400 font-bold">|</span>
              <span className="text-black font-bold">Deal: <strong className="text-black font-mono font-extrabold">#{activeDealInfo?.dealNo || '—'}</strong></span>
              {activeDealInfo?.pageNo && (
                <>
                  <span className="text-slate-400 font-bold">|</span>
                  <span className="text-black font-mono font-extrabold bg-white border border-black/40 px-1.5 py-0.5 rounded text-[11px]">Pg. {activeDealInfo.pageNo}</span>
                </>
              )}
              {activeItemNamesSummary && (
                <>
                  <span className="text-slate-400 font-bold">|</span>
                  <span className="text-black font-bold">Items: <strong className="text-black font-semibold">{activeItemNamesSummary}</strong></span>
                </>
              )}
            </div>
            <div className="flex items-center space-x-2.5">
              <span className="text-[11px] text-black font-bold italic">Saving will update this transaction in-place</span>
              <button
                type="button"
                onClick={handleAddNewTran}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 text-black font-bold rounded text-xs flex items-center space-x-1 border border-slate-400 transition-all cursor-pointer shadow-sm"
                title="Exit edit mode and start a new transaction"
              >
                <Plus className="h-3.5 w-3.5 text-black stroke-[2.5]" />
                <span className="text-black font-bold">New Transaction</span>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-1.5 text-xs">

          {/* === LEFT COLUMN: Customer & Deal Lookup === */}
          <div className="space-y-1.5 lg:border-r lg:border-slate-800/80 lg:pr-8">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-800 pb-0.5 mb-1.5">Customer &amp; Deal</div>

            {/* Customer Name */}
            <div className="flex items-center space-x-2 relative">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Customer Name *:</label>
              <div className="relative flex-1 max-w-[210px]">
                <input
                  type="text"
                  placeholder="Search by name..."
                  value={custNameText}
                  onChange={(e) => {
                    setCustNameText(e.target.value);
                    setCustFocusField('name');
                    setCustDropdownIdx(-1);
                    if (e.target.value === '') setForm(prev => ({ ...prev, customerId: '', dealId: '' }));
                  }}
                  onFocus={() => setCustFocusField('name')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'name')}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-primary-500"
                />
                {custFocusField === 'name' && (() => {
                  const list = getFilteredCustomers('name');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 mt-1 w-64 max-h-48 overflow-y-auto bg-slate-950 border border-slate-800 rounded-lg shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-1.5 text-xs text-slate-300 cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'hover:bg-slate-900'}`}
                        >
                          <div>
                            <span className="font-semibold text-slate-200 block">{c.name}</span>
                            {c.fatherHusbandName && (
                              <span className="text-[9px] text-amber-400/90 font-medium">S/o: {c.fatherHusbandName}</span>
                            )}
                          </div>
                          <span className="text-[9px] text-slate-400 font-mono">{c.mobile || 'No mobile'}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Mobile */}
            <div className="flex items-center space-x-2 relative">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Mobile No.:</label>
              <div className="relative flex-1 max-w-[210px]">
                <input
                  type="text"
                  placeholder="Search by mobile..."
                  value={custMobileText}
                  onChange={(e) => {
                    setCustMobileText(e.target.value);
                    setCustFocusField('mobile');
                    setCustDropdownIdx(-1);
                    if (e.target.value === '') setForm(prev => ({ ...prev, customerId: '', dealId: '' }));
                  }}
                  onFocus={() => setCustFocusField('mobile')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'mobile')}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-primary-500 font-mono"
                />
                {custFocusField === 'mobile' && (() => {
                  const list = getFilteredCustomers('mobile');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 mt-1 w-64 max-h-48 overflow-y-auto bg-slate-950 border border-slate-800 rounded-lg shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-1.5 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'hover:bg-slate-900 text-slate-300'}`}
                        >
                          <div>
                            <span className="font-mono text-slate-200 block">{c.mobile}</span>
                            <span className="text-[9px] text-slate-400">{c.name} {c.fatherHusbandName ? `(S/o: ${c.fatherHusbandName})` : ''}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Customer ID */}
            <div className="flex items-center space-x-2 relative">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Customer ID:</label>
              <div className="relative flex-1 max-w-[210px]">
                <input
                  type="text"
                  placeholder="Search by ID / code..."
                  value={custIdText}
                  onChange={(e) => {
                    setCustIdText(e.target.value);
                    setCustFocusField('id');
                    setCustDropdownIdx(-1);
                    if (e.target.value === '') setForm(prev => ({ ...prev, customerId: '', dealId: '' }));
                  }}
                  onFocus={() => setCustFocusField('id')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'id')}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-primary-500 font-mono"
                />
                {custFocusField === 'id' && (() => {
                  const list = getFilteredCustomers('id');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 mt-1 w-64 max-h-48 overflow-y-auto bg-slate-950 border border-slate-800 rounded-lg shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-1.5 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'hover:bg-slate-900 text-slate-300'}`}
                        >
                          <div>
                            <span className="font-mono text-slate-200 block">{c.idProofNumber || `#${c.customerCode}`}</span>
                            <span className="text-[9px] text-slate-400">{c.name} {c.fatherHusbandName ? `(S/o: ${c.fatherHusbandName})` : ''}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Father's Name */}
            <div className="flex items-center space-x-2 relative">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Father's Name:</label>
              <div className="relative flex-1 max-w-[210px]">
                <input
                  type="text"
                  placeholder="Father's / Husband's Name..."
                  value={custFatherText}
                  onChange={(e) => {
                    setCustFatherText(e.target.value);
                    setCustFocusField('father');
                    setCustDropdownIdx(-1);
                  }}
                  onFocus={() => setCustFocusField('father')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'father')}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-primary-500"
                />
                {custFocusField === 'father' && (() => {
                  const list = getFilteredCustomers('father');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 mt-1 w-64 max-h-48 overflow-y-auto bg-slate-950 border border-slate-800 rounded-lg shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-1.5 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'hover:bg-slate-900 text-slate-300'}`}
                        >
                          <div>
                            <span className="font-semibold text-slate-200 block">{c.fatherHusbandName || 'No father name'}</span>
                            <span className="text-[9px] text-slate-400">Borrower: {c.name}</span>
                          </div>
                          <span className="text-[9px] text-slate-400 font-mono">{c.mobile || ''}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Deal No */}
            <div className="flex items-center space-x-2">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Deal No. *:</label>
              <div className="flex-1 max-w-[210px] flex items-center gap-1.5">
                <select
                  value={form.dealId}
                  onChange={(e) => handleDealChange(e.target.value)}
                  className="flex-1 min-w-0 py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-200 focus:outline-none"
                >
                  <option value="">Select active deal...</option>
                  {dealsToRender.map(d => {
                    const itmSummary = (d.items || []).map(i => i.itemName).filter(Boolean).join(', ');
                    const pgTag = d.pageNo ? ` [Pg. ${d.pageNo}]` : '';
                    return (
                      <option key={d._id} value={d._id}>
                        Deal #{d.dealNo}{pgTag} {itmSummary ? `- ${itmSummary} ` : ''}(₹{formatIndianCurrency(d.dealAmount)})
                      </option>
                    );
                  })}
                </select>
                {activeDealInfo?.pageNo && (
                  <span className="shrink-0 px-2 h-7 flex items-center bg-[#f5ede0] border border-[#1a1208] rounded-md text-[11px] font-mono font-black text-[#1a1208]" title="Deal Page No.">
                    Pg. {activeDealInfo.pageNo}
                  </span>
                )}
              </div>
            </div>

            {/* Pledged Items (Gahne / Jewellery) */}
            <div className="flex items-start space-x-2">
              <label className="w-28 shrink-0 text-amber-400 font-semibold text-[11px] text-left pt-1">
                Item Name(s):
              </label>
              <div className="flex-1 max-w-[210px]">
                {activeDealItems.length > 0 ? (
                  <div className="bg-slate-900 border border-amber-500/40 rounded-md p-1.5 space-y-1">
                    {activeDealItems.map((it, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs border-b border-slate-800/80 pb-0.5 last:border-b-0 last:pb-0"
                      >
                        <div className="font-bold text-amber-300 flex items-center gap-1">
                          <span className="text-[10px]">📦</span>
                          <span>{it.itemName}</span>
                        </div>
                        <div className="text-[10px] text-slate-300 font-mono">
                          {it.pcs ? `${it.pcs} pcs` : ''}
                          {it.pcs && (it.netWeight || it.grossWeight) ? ' • ' : ''}
                          {(it.netWeight || it.grossWeight) ? `${it.netWeight || it.grossWeight}g` : ''}
                        </div>
                      </div>
                    ))}
                    {activeDealItems.length > 1 && (
                      <div className="text-[9px] text-slate-400 font-mono pt-0.5 border-t border-slate-800 flex justify-between">
                        <span>Total: {activeDealItems.reduce((s, it) => s + (Number(it.pcs) || 1), 0)} pcs</span>
                        <span>Wt: {activeDealItems.reduce((s, it) => s + (Number(it.netWeight) || Number(it.grossWeight) || 0), 0).toFixed(2)}g</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-7 py-0.5 px-2 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-500 italic flex items-center">
                    {form.dealId ? 'No items specified in deal' : 'Select a deal to view items...'}
                  </div>
                )}
              </div>
            </div>

            {/* Remarks / Notes when deal is selected */}
            {(() => {
              const itemRemarks = (activeDealInfo?.items || []).map(it => it.remarks?.trim()).filter(Boolean).join('; ');
              const dealRemarkText = activeDealInfo?.remarks?.trim() || itemRemarks || '';
              return dealRemarkText ? (
                <div className="bg-amber-950/40 border border-amber-500/50 rounded-lg p-2 text-xs text-amber-200 shadow-sm flex items-start gap-2">
                  <span className="bg-amber-500/20 text-amber-300 font-bold px-1.5 py-0.5 rounded text-[10px] shrink-0 uppercase tracking-wide">
                    📌 Deal Note
                  </span>
                  <span className="font-medium italic break-words flex-1 text-amber-200">
                    {dealRemarkText}
                  </span>
                </div>
              ) : null;
            })()}

            <div className="flex items-center space-x-2">
              <label className="w-28 shrink-0 text-amber-400/90 font-semibold text-[11px] text-left">Deal Remarks:</label>
              <input
                type="text"
                value={form.remarks || ''}
                onChange={(e) => setForm(prev => ({ ...prev, remarks: e.target.value }))}
                placeholder="Remarks / Note for this deal..."
                className="flex-1 max-w-[210px] py-0.5 px-2 h-7 bg-slate-900 border border-amber-500/40 rounded-md text-xs text-amber-300 font-medium focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Transaction Date */}
            <div className="flex items-center space-x-2">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Tran Date *:</label>
              <div className="flex flex-col flex-1 max-w-[210px]">
                <input
                  type="date"
                  min={getMinAllowedDateForCurrentUser()}
                  value={form.tranDate}
                  onChange={(e) => handleTranDateChange(e.target.value)}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                {form.tranDate && (
                  <span className="text-[9px] text-amber-400 font-mono mt-0.5">
                    {(() => {
                      const [y, m, d] = form.tranDate.split('-');
                      return `${d}/${m}/${y}`;
                    })()}
                  </span>
                )}
              </div>
            </div>

            {/* Deal Date (read-only) */}
            <div className="flex items-center space-x-2">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Deal Date:</label>
              <input
                type="text"
                disabled
                value={activeDealInfo?.dealDate ? (() => {
                  const d = new Date(activeDealInfo.dealDate);
                  const day = String(d.getDate()).padStart(2, '0');
                  const month = String(d.getMonth() + 1).padStart(2, '0');
                  const year = d.getFullYear();
                  const monthName = d.toLocaleDateString('en-IN', { month: 'short' });
                  return `${day}/${month}/${year} (${day} ${monthName} ${year})`;
                })() : '—'}
                className="flex-1 max-w-[210px] py-0.5 px-2 h-7 bg-slate-955 border border-slate-850 rounded-md font-mono text-slate-400 text-xs text-right"
              />
            </div>

            {/* Pay Mode */}
            <div className="flex items-center space-x-2">
              <label className="w-28 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Pay Mode:</label>
              <select
                value={form.payMode}
                onChange={(e) => setForm(prev => ({ ...prev, payMode: e.target.value }))}
                className="flex-1 max-w-[210px] py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-200 focus:outline-none"
              >
                <option value="cash">Cash</option>
                <option value="bank">Bank Transfer</option>
                <option value="cheque">Cheque</option>
                <option value="upi">UPI</option>
              </select>
            </div>
          </div>

          {/* === RIGHT COLUMN: Calculation Details === */}
          <div className="space-y-1.5 lg:pl-2">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-800 pb-0.5 mb-1.5">Calculation &amp; Payment</div>

            {/* Deal Amount */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Deal Amount:</label>
              <div className="relative flex-1 max-w-[144px]">
                <span className="absolute left-2 top-1.5 text-xs text-slate-400 font-mono">₹</span>
                <input
                  type="number"
                  value={form.dealAmount !== undefined && form.dealAmount !== null ? form.dealAmount : ''}
                  onChange={(e) => {
                    let val = Number(e.target.value || 0);
                    const origDeal = deals.find(d => String(d._id) === String(form.dealId));
                    const maxDealAmt = origDeal?.dealAmount;
                    if (maxDealAmt !== undefined && maxDealAmt > 0 && val > maxDealAmt) {
                      triggerToast(`Deal Amount cannot exceed original Deal Amount of ₹${formatIndianCurrency(maxDealAmt)}`, 'error');
                      val = maxDealAmt;
                    }
                    setForm(prev => {
                      const totalDue = val + Number(prev.compound?.toBePaid || 0);
                      const disc = Number(prev.discount || 0);
                      const finalDue = Math.max(0, totalDue - disc);
                      return {
                        ...prev,
                        dealAmount: val,
                        principle: {
                          ...prev.principle,
                          toBePaid: val
                        },
                        totalPaid: finalDue
                      };
                    });
                  }}
                  className="w-full py-0.5 pl-5 pr-2 h-7 bg-slate-900 border border-slate-750 rounded-md font-mono text-slate-100 text-xs text-right font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Interest/Month */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Interest/Month:</label>
              <div className="relative flex-1 max-w-[144px]">
                <span className="absolute left-2 top-1.5 text-xs text-slate-400 font-mono">₹</span>
                <input
                  type="number"
                  value={form.interestPerMonth !== undefined && form.interestPerMonth !== null ? form.interestPerMonth : ''}
                  onChange={(e) => {
                    const val = Number(e.target.value || 0);
                    setForm(prev => ({ ...prev, interestPerMonth: val }));
                  }}
                  className="w-full py-0.5 pl-5 pr-2 h-7 bg-slate-900 border border-slate-750 rounded-md font-mono text-slate-100 text-xs text-right font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Rate (Per Month %) */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Rate (Per Month %):</label>
              <div className="relative flex-1 max-w-[144px]">
                <input
                  type="number"
                  step="0.01"
                  value={form.ratePercentPerMonth !== undefined && form.ratePercentPerMonth !== null ? form.ratePercentPerMonth : ''}
                  onChange={(e) => {
                    const val = Number(e.target.value || 0);
                    setForm(prev => ({
                      ...prev,
                      ratePercentPerMonth: val,
                      interestPerMonth: Number(((Number(prev.dealAmount || 0) * val) / 100).toFixed(2))
                    }));
                  }}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md font-mono text-slate-100 text-xs text-right font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Total Interest (Accrued interest for all months) */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-amber-400 font-semibold text-[11px] text-left">Total Interest:</label>
              <div className="relative flex-1 max-w-[144px]">
                <span className="absolute left-2 top-1.5 text-xs text-amber-400 font-mono">₹</span>
                <input
                  type="number"
                  value={form.compound?.toBePaid !== undefined && form.compound?.toBePaid !== null ? form.compound.toBePaid : ''}
                  onChange={(e) => {
                    const val = Number(e.target.value || 0);
                    setForm(prev => {
                      const totalDue = Number(prev.dealAmount || 0) + val;
                      const disc = Number(prev.discount || 0);
                      const finalDue = Math.max(0, totalDue - disc);
                      return {
                        ...prev,
                        compound: {
                          ...prev.compound,
                          toBePaid: val
                        },
                        totalPaid: finalDue
                      };
                    });
                  }}
                  className="w-full py-0.5 pl-5 pr-2 h-7 bg-slate-900 border border-amber-500/40 rounded-md font-mono text-amber-400 text-xs text-right font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* No. of Years */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">No. of Years:</label>
              <input
                type="number"
                value={form.noOfYears !== undefined && form.noOfYears !== null ? form.noOfYears : Math.floor((form.noOfMonths || 0) / 12)}
                onChange={(e) => {
                  const yrs = Number(e.target.value || 0);
                  const remM = (form.noOfMonths || 0) % 12;
                  const newTotalM = yrs * 12 + remM;
                  setForm(prev => ({
                    ...prev,
                    noOfYears: yrs,
                    noOfMonths: newTotalM
                  }));
                }}
                className="w-36 py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md font-mono text-slate-100 text-xs text-right focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* No. of Months */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">No. of Months:</label>
              <input
                type="number"
                value={form.noOfMonths !== undefined && form.noOfMonths !== null ? form.noOfMonths : ''}
                onChange={(e) => {
                  const m = Number(e.target.value || 0);
                  setForm(prev => ({
                    ...prev,
                    noOfMonths: m,
                    noOfYears: Math.floor(m / 12)
                  }));
                }}
                className="w-36 py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md font-mono text-slate-100 text-xs text-right focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* No. of Days */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">No. of Days:</label>
              <input
                type="number"
                value={form.noOfDays !== undefined && form.noOfDays !== null ? form.noOfDays : ''}
                onChange={(e) => setForm(prev => ({ ...prev, noOfDays: Number(e.target.value || 0) }))}
                className="w-36 py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md font-mono text-slate-100 text-xs text-right focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Total Timeline in Year Month Date format */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-amber-400 font-bold text-[11px] text-left">Total Timeline:</label>
              <div className="w-36 py-0.5 px-2 h-7 bg-amber-500/10 border border-amber-500/40 rounded-md text-[11px] font-mono text-amber-300 font-bold text-center flex items-center justify-center shadow-inner">
                {(() => {
                  const totalM = Number(form.noOfMonths || 0);
                  const days = Number(form.noOfDays || 0);
                  const yrs = Math.floor(totalM / 12);
                  const mos = totalM % 12;
                  return `${yrs}Y - ${mos}M - ${days}D`;
                })()}
              </div>
            </div>

            {/* Total Amount = Deal Amount + Interest */}
            <div className="flex items-center space-x-2 border-t border-slate-800 pt-1">
              <label className="w-36 shrink-0 text-amber-400 font-bold text-[11px] text-left">Total Amount:</label>
              <div className="relative flex-1 max-w-[144px]">
                <span className="absolute left-2 top-1.5 text-xs text-amber-400 font-mono">₹</span>
                <input
                  type="number"
                  value={totalAmount}
                  onChange={(e) => {
                    const newTotal = Number(e.target.value || 0);
                    setForm(prev => {
                      const dAmt = Number(prev.dealAmount || 0);
                      const newInterest = Math.max(0, newTotal - dAmt);
                      const disc = Number(prev.discount || 0);
                      const finalDue = Math.max(0, newTotal - disc);
                      return {
                        ...prev,
                        compound: {
                          ...prev.compound,
                          toBePaid: newInterest
                        },
                        totalPaid: finalDue
                      };
                    });
                  }}
                  className="w-full py-0.5 pl-5 pr-2 h-7 bg-slate-900 border border-amber-500/40 rounded-md font-mono text-amber-400 text-xs font-bold text-right focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Remarks */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Remarks:</label>
              <input
                type="text"
                value={form.remarks || ''}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                placeholder="Transaction & Deal Notes"
                className="flex-1 max-w-[210px] py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Discount */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-400 font-semibold text-[11px] text-left">Discount:</label>
              <input
                type="number"
                value={form.discount !== undefined && form.discount !== null ? form.discount : ''}
                onChange={(e) => handleDiscountChange(e.target.value)}
                placeholder="0"
                className="w-36 py-0.5 px-2 h-7 bg-slate-900 border border-slate-750 rounded-md text-xs text-slate-100 font-mono text-right focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Final Total = Total Amount - Discount */}
            <div className="flex items-center space-x-2 border-t border-slate-800 pt-1">
              <label className="w-36 shrink-0 text-emerald-400 font-bold text-xs text-left">Final Total:</label>
              <div className="relative flex-1 max-w-[144px]">
                <span className="absolute left-2 top-1.5 text-xs text-emerald-400 font-mono font-bold">₹</span>
                <input
                  type="number"
                  value={finalTotal}
                  onChange={(e) => {
                    const fTotal = Number(e.target.value || 0);
                    setForm(prev => {
                      const tAmt = Number(prev.dealAmount || 0) + Number(prev.compound?.toBePaid || 0);
                      const newDisc = Math.max(0, tAmt - fTotal);
                      return {
                        ...prev,
                        discount: newDisc,
                        totalPaid: fTotal
                      };
                    });
                  }}
                  className="w-full py-0.5 pl-5 pr-2 h-7.5 bg-slate-900 border border-emerald-500/40 rounded-md font-mono text-emerald-400 font-extrabold text-xs text-right focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* 1-Click Quick Payment Preset Buttons */}
            {form.dealId && (
              <div className="py-2 px-2.5 bg-slate-950/80 border border-slate-800 rounded-lg space-y-1.5 my-1">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                    <span>⚡ Payment Type (Chunein):</span>
                  </span>
                  <span className="text-[9px] text-slate-400 italic">
                    {paymentModeType === 'interest_only' ? 'Sirf Byaj Mode' : paymentModeType === 'full_settlement' ? 'Full Settlement Mode' : 'Custom Amount'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handlePayInterestOnly}
                    className={`flex-1 min-w-[140px] px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-all text-left flex items-center justify-between cursor-pointer shadow-sm border-2 ${
                      paymentModeType === 'interest_only'
                        ? 'bg-[#1a1208] text-white border-[#1a1208]'
                        : 'bg-white hover:bg-[#f5ede0] text-[#1a1208] border-[#bfae9a]'
                    }`}
                    title="Deposit interest only. Loan and collateral remain active."
                  >
                    <span>⚡ Sirf Byaj (Interest):</span>
                    <span className={`font-mono font-extrabold text-xs ml-1 px-1.5 py-0.5 rounded ${
                      paymentModeType === 'interest_only'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#f5ede0] text-[#1a1208] border border-[#bfae9a]'
                    }`}>
                      ₹{formatIndianCurrency(form.compound?.toBePaid || 0)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePayFullSettlement}
                    className={`flex-1 min-w-[140px] px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-all text-left flex items-center justify-between cursor-pointer shadow-sm border-2 ${
                      paymentModeType === 'full_settlement'
                        ? 'bg-[#1a1208] text-white border-[#1a1208]'
                        : 'bg-white hover:bg-[#f5ede0] text-[#1a1208] border-[#bfae9a]'
                    }`}
                    title="Pay full principal and interest to close loan."
                  >
                    <span>⚡ Pura Hisab (Settle):</span>
                    <span className={`font-mono font-extrabold text-xs ml-1 px-1.5 py-0.5 rounded ${
                      paymentModeType === 'full_settlement'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#f5ede0] text-[#1a1208] border border-[#bfae9a]'
                    }`}>
                      ₹{formatIndianCurrency(finalTotal)}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Amount Paid */}
            <div className="flex items-center space-x-2">
              <label className="w-36 shrink-0 text-slate-200 font-bold text-[11px] text-left">Amount Paid *:</label>
              <input
                type="number"
                placeholder="0"
                value={form.totalPaid !== undefined && form.totalPaid !== null ? form.totalPaid : ''}
                onChange={(e) => {
                  const enteredVal = Number(e.target.value || 0);
                  setForm(prev => {
                    const interestToBePaid = prev.compound?.toBePaid || 0;
                    const principalToBePaid = prev.principle?.toBePaid || prev.dealAmount || 0;
                    if (paymentModeType === 'interest_only') {
                      const cBalance = Math.max(0, interestToBePaid - enteredVal);
                      return {
                        ...prev,
                        principle: {
                          ...prev.principle,
                          amountPaid: 0,
                          balance: principalToBePaid
                        },
                        compound: {
                          ...prev.compound,
                          amountPaid: enteredVal,
                          balance: cBalance
                        },
                        totalPaid: enteredVal,
                        isSettlement: false,
                        closingDate: '',
                        status: 'partial'
                      };
                    }
                    const cPaid = Math.min(enteredVal, interestToBePaid);
                    const pPaid = Math.max(0, enteredVal - cPaid);
                    const pBalance = Math.max(0, principalToBePaid - pPaid);
                    const cBalance = Math.max(0, interestToBePaid - cPaid);
                    const isAllSettled = (pBalance === 0 && cBalance === 0);
                    setPaymentModeType(isAllSettled ? 'full_settlement' : 'custom');
                    return {
                      ...prev,
                      principle: {
                        ...prev.principle,
                        amountPaid: pPaid,
                        balance: pBalance
                      },
                      compound: {
                        ...prev.compound,
                        amountPaid: cPaid,
                        balance: cBalance
                      },
                      totalPaid: enteredVal,
                      isSettlement: isAllSettled,
                      status: isAllSettled ? 'settled' : 'partial'
                    };
                  });
                }}
                className="w-36 py-0.5 px-2 h-7.5 bg-slate-900 border border-amber-500/80 rounded-md text-xs text-slate-100 font-mono font-bold focus:outline-none focus:ring-1 focus:ring-amber-400 text-right"
              />
            </div>

            {/* Live Explanation Badge */}
            {form.dealId && Number(form.totalPaid || 0) > 0 && (() => {
              const interestPaid = Number(form.compound?.amountPaid || 0);
              const principalPaid = Number(form.principle?.amountPaid || 0);
              const remainingPrinc = Number(form.principle?.balance || 0);
              const isInterestOnly = principalPaid === 0 && interestPaid > 0;
              const isFullSettlement = remainingPrinc === 0;

              if (isInterestOnly) {
                return (
                  <div className="p-2 bg-amber-950/40 border border-amber-600/40 rounded-lg text-[11px] text-amber-300 flex items-start space-x-2 animate-fade-in">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400 mt-0.5 shrink-0 animate-pulse"></span>
                    <div>
                      <strong className="text-amber-200">🟢 Sirf Byaj Jama Ho Raha Hai (Interest Only):</strong> Byaj ₹{formatIndianCurrency(interestPaid)} जमा होगा। मूल लोन ₹{formatIndianCurrency(remainingPrinc)} चालू रहेगा और गिरवी एक्टिव रहेगी।
                    </div>
                  </div>
                );
              }
              if (isFullSettlement) {
                return (
                  <div className="p-2 bg-emerald-950/40 border border-emerald-600/40 rounded-lg text-[11px] text-emerald-300 flex items-start space-x-2 animate-fade-in">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 mt-0.5 shrink-0"></span>
                    <div>
                      <strong className="text-emerald-200">🔵 पूरा हिसाब चुकता (Full Settlement):</strong> ब्याज ₹{formatIndianCurrency(interestPaid)} + मूल ₹{formatIndianCurrency(principalPaid)}। डील समाप्त व सेटल हो जाएगी।
                    </div>
                  </div>
                );
              }
              return (
                <div className="p-2 bg-blue-950/40 border border-blue-600/40 rounded-lg text-[11px] text-blue-300 flex items-start space-x-2 animate-fade-in">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-400 mt-0.5 shrink-0"></span>
                  <div>
                    <strong className="text-blue-200">🟡 आंशिक भुगतान (Partial Payment):</strong> ब्याज ₹{formatIndianCurrency(interestPaid)} + मूल ₹{formatIndianCurrency(principalPaid)}। बाकी मूल लोन ₹{formatIndianCurrency(remainingPrinc)} चालू रहेगा।
                  </div>
                </div>
              );
            })()}

            {/* Bottom-right Action Buttons */}
            <div className="col-span-3 flex flex-wrap justify-end items-center gap-2 pt-2 border-t border-slate-800 mt-1">
              <button
                id="toolbar-save-button"
                type="button"
                disabled={isSaving}
                onClick={handleSaveTran}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold shadow transition-all flex items-center space-x-1.5 cursor-pointer ${
                  isSaving
                    ? 'opacity-60 cursor-not-allowed bg-[#524434] text-white'
                    : form._id
                      ? 'bg-amber-600 hover:bg-amber-500 text-white font-extrabold shadow-amber-600/30 ring-1 ring-amber-400'
                      : 'bg-primary-600 hover:bg-primary-500 text-white'
                }`}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    {form._id && <Edit3 className="h-3.5 w-3.5" />}
                    <span>{form._id ? 'Update Transaction' : 'Save Transaction'}</span>
                  </>
                )}
              </button>
              {form._id && (
                <button
                  id="toolbar-delete-button"
                  type="button"
                  onClick={() => handleDeleteTran()}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow shadow-rose-950/40 transition-all flex items-center space-x-1 cursor-pointer"
                  title="Delete this transaction receipt"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Transaction</span>
                </button>
              )}
              <button
                id="toolbar-print-button"
                type="button"
                onClick={handlePrintReceipt}
                disabled={!lastSavedTransactionId && !form._id}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center space-x-1 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                id="toolbar-lookup-button"
                type="button"
                onClick={() => { setShowLookupModal(true); setLookupSearch(''); }}
                className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 border border-amber-500 text-black font-bold rounded-lg text-xs transition-all flex items-center space-x-1 cursor-pointer shadow-sm"
                title="Search and select past transaction to edit (F3 / Ctrl + F)"
              >
                <Search className="h-3.5 w-3.5 text-black stroke-[2.5]" />
                <span className="text-black font-bold">Find / Edit Receipt</span>
              </button>
              <button
                id="toolbar-cancel-button"
                type="button"
                onClick={handleAddNewTran}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded-lg text-xs font-semibold transition-all flex items-center space-x-1 cursor-pointer"
                title="Clear form for a new transaction"
              >
                <Plus className="h-3.5 w-3.5 text-slate-400" />
                <span>New</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Footer (hidden on mobile to prevent overlap) */}
      <div className="hidden md:flex mt-0.5 border-t border-slate-850 pt-1 flex-col md:flex-row justify-between items-start md:items-center gap-1 text-[10px] text-slate-500 no-print">
        <div>
          <p className="font-bold text-slate-350 uppercase tracking-wider">{companyDetails?.name || ''}</p>
          <p className="text-slate-450">{companyDetails?.address || ''}</p>
        </div>
        <div className="md:text-right space-y-0.5 font-sans">
          <p>Date: <span className="font-semibold text-slate-400">{time.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</span></p>
          <p>Time: <span className="font-mono text-amber-500/80 font-bold">{time.toLocaleTimeString()}</span></p>
        </div>
      </div>

      {/* TRANSACTION LOOKUP & EDIT MODAL */}
      {showLookupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
          <div className="w-full max-w-4xl bg-slate-950 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 flex justify-between items-center">
              <div className="flex items-center space-x-2.5">
                <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg">
                  <Search className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span className="text-black font-extrabold">Find &amp; Edit Transaction / Receipt</span>
                    <span className="text-[10px] bg-amber-500/20 text-slate-900 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
                      {modalFilteredTx.length} records
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-600">Select any transaction to load it into the form for editing.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLookupModal(false)}
                className="text-slate-400 hover:text-[#1a1208] p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search Input Bar */}
            <div className="p-3 border-b border-slate-850 bg-slate-900/40">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  ref={lookupSearchInputRef}
                  type="text"
                  autoFocus
                  value={lookupSearch}
                  onChange={(e) => {
                    setLookupSearch(e.target.value);
                    setLookupSelectedIdx(0);
                  }}
                  onKeyDown={handleLookupKeyDown}
                  placeholder="Type receipt #, customer name, mobile, deal #... (↑/↓ to navigate, Enter to select, ESC to close)"
                  className="w-full pl-9 pr-4 py-2 bg-white border border-slate-700 rounded-xl text-xs text-[#1a1208] placeholder-slate-500 focus:outline-none focus:border-amber-500 font-sans"
                />
              </div>
            </div>

            {/* Table Container */}
            <div className="flex-1 overflow-y-auto overflow-x-auto min-h-[300px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-900 text-slate-400 font-semibold border-b border-slate-800 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Receipt #</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Mobile</th>
                    <th className="py-2.5 px-3">Deal #</th>
                    <th className="py-2.5 px-3 text-right">Amount Paid</th>
                    <th className="py-2.5 px-3 text-center">Mode</th>
                    <th className="py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850">
                  {modalFilteredTx.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-500 italic">
                        No transactions match "{lookupSearch}"
                      </td>
                    </tr>
                  ) : (
                    modalFilteredTx.map((tx, idx) => {
                      const isSelected = idx === lookupSelectedIdx;
                      const dDate = tx.tranDate ? tx.tranDate.split('T')[0] : '';
                      return (
                        <tr
                          key={tx._id}
                          onClick={() => {
                            loadTransactionIntoForm(tx);
                            setShowLookupModal(false);
                            triggerToast(`Loaded Receipt #${tx.transactionNo} for editing`);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-amber-500/15 border-l-4 border-amber-500'
                              : 'hover:bg-slate-900/60'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-amber-400">
                            #{tx.transactionNo}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300 font-mono">
                            {dDate}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-100">
                            <div>{tx.customerId?.name || 'N/A'}</div>
                            {tx.customerId?.fatherHusbandName && (
                              <div className="text-[10px] text-amber-400 font-normal">S/o: {tx.customerId.fatherHusbandName}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-400">
                            {tx.customerId?.mobile || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-sky-400">
                            <div>
                              #{tx.dealId?.dealNo || '—'}
                              {tx.dealId?.pageNo && (
                                <span className="ml-1 px-1 py-0.2 bg-[#f5ede0] border border-[#bfae9a] rounded text-[9px] font-mono font-black text-[#1a1208]">
                                  Pg.{tx.dealId.pageNo}
                                </span>
                              )}
                            </div>
                            {(() => {
                              const itms = (tx.dealId?.items || []).map(i => i.itemName).filter(Boolean).join(', ');
                              return itms ? (
                                <div className="text-[10px] text-emerald-400 font-sans font-medium mt-0.5 max-w-[180px] truncate" title={itms}>
                                  📦 {itms}
                                </div>
                              ) : null;
                            })()}
                            {tx.remarks && (
                              <div className="text-[10px] text-amber-300 font-sans italic font-normal mt-0.5 max-w-[180px] truncate" title={tx.remarks}>
                                💬 {tx.remarks}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-400">
                            ₹{formatIndianCurrency(tx.totalPaid || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-center uppercase font-mono text-[10px]">
                            <span className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-slate-300">
                              {tx.payMode || 'cash'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <div className="flex items-center justify-center space-x-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadTransactionIntoForm(tx);
                                  setShowLookupModal(false);
                                  triggerToast(`Loaded Receipt #${tx.transactionNo} for editing`);
                                }}
                                className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-black border border-amber-500 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition-all cursor-pointer shadow-sm"
                              >
                                <Edit3 className="h-3 w-3 text-black stroke-[2.5]" />
                                <span className="text-black font-bold">Select / Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTran(tx);
                                }}
                                className="p-1.5 bg-[#881337] hover:bg-[#70102d] text-white border border-[#70102d] rounded-lg transition-all cursor-pointer"
                                title="Delete Receipt"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-2.5 bg-slate-900 border-t border-slate-800 flex justify-between items-center text-xs text-slate-300">
              <div>
                <span className="font-mono text-amber-400 font-bold">↑ / ↓</span> to navigate rows &nbsp;|&nbsp;{' '}
                <span className="font-mono text-amber-400 font-bold">Enter</span> to select &nbsp;|&nbsp;{' '}
                <span className="font-mono text-amber-400 font-bold">ESC</span> to close
              </div>
              <button
                type="button"
                onClick={() => setShowLookupModal(false)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};

export default Transaction;
