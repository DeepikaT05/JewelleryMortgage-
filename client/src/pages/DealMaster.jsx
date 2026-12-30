import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import ConfirmationModal from '../components/ConfirmationModal';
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
  triggerServerPdfDownload,
  openPrintHtmlWindow
} from '../utils/printHelper';
import { 
  Plus, 
  Trash2, 
  Upload, 
  Search, 
  X,
  Save,
  Printer,
  Download,
  Edit2,
  Edit3,
  Copy,
  XSquare,
  ArrowLeft,
  Loader2,
  CheckCircle2
} from 'lucide-react';

const getImageUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  const baseUrl = axios.defaults.baseURL || '';
  const base = baseUrl.replace(/\/$/, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${base}${path}`;
};

// Allow only digits and a single decimal point while typing, keeping the raw
// string so intermediate values like "0." or "12." are preserved. Downstream
// calculations coerce with Number(), and the payload is normalised before save.
const sanitizeNumericInput = (raw) => {
  if (raw === '' || raw === null || raw === undefined) return '';
  let cleaned = String(raw).replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot !== -1) {
    cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
  }
  return cleaned;
};

// Coerce a possibly-string numeric field to a real number for the API payload.
const toNumber = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const DealMaster = () => {
  const [toast, setToast] = useState(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // Masters cache
  const [customers, setCustomers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [itemsCatalog, setItemsCatalog] = useState([]);

  // Footer Company / Clock details
  const [companyDetails, setCompanyDetails] = useState(null);
  const [time, setTime] = useState(new Date());

  const triggerToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  // --- STATE FOR DEAL MASTER ---
  const [deals, setDeals] = useState([]);
  const [dealIndex, setDealIndex] = useState(-1);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const [showCustModal, setShowCustModal] = useState(false);
  const [showItemModal, setShowItemModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showDealLookupModal, setShowDealLookupModal] = useState(false);
  const [dealLookupSearch, setDealLookupSearch] = useState('');

  const [newCustForm, setNewCustForm] = useState({ name: '', fatherHusbandName: '', mobile: '', city: 'Mumbai', state: 'Maharashtra', interestType: 'simple', interestRate: 2.0 });
  const [newItemForm, setNewItemForm] = useState({ itemName: '', groupId: '' });
  const [newGroupForm, setNewGroupForm] = useState({ groupName: '', defaultRate: 0 });
  const [activeRowIndex, setActiveRowIndex] = useState(-1);
  const [copySearchQuery, setCopySearchQuery] = useState('');

  // Separate customer lookup fields (Name / Father / Mobile / ID). Selecting any one fills the rest.
  const [custNameText, setCustNameText] = useState('');
  const [custFatherText, setCustFatherText] = useState('');
  const [custMobileText, setCustMobileText] = useState('');
  const [custIdText, setCustIdText] = useState('');
  const [custFocusField, setCustFocusField] = useState(null); // 'name' | 'father' | 'mobile' | 'id' | null
  const [custDropdownIdx, setCustDropdownIdx] = useState(-1); // keyboard highlight index

  const [form, setForm] = useState({
    _id: '',
    dealNo: 'Auto',
    pageNo: '',
    dealDate: new Date().toISOString().split('T')[0],
    refNo: '',
    customerId: '',
    items: [],
    groupTotals: [],
    dealAmount: 0,
    paidPercent: 100,
    paidAmount: 0,
    totalValue: 0,
    interestRatePerMonth: 2.0,
    interestAmountPerMonth: 0,
    returnPeriodMonths: 12,
    payMode: 'cash',
    bankId: '',
    chequeNo: '',
    chequeDate: '',
    location: '',
    remarks: '',
    stopDate: '',
    status: 'active'
  });

  // Print Profile & Deal Saved Modal
  const [printProfile, setPrintProfile] = useState(null);
  const [isPrintMode, setIsPrintMode] = useState(false);
  const [showDealPrintModal, setShowDealPrintModal] = useState(false);
  const [dealPrintModalData, setDealPrintModalData] = useState(null);
  const [dealPdfBusy, setDealPdfBusy] = useState(false);
  const [mobilePrintSheet, setMobilePrintSheet] = useState(null);

  const [defaultSettings, setDefaultSettings] = useState({
    defaultArea: '',
    defaultCity: 'Mumbai',
    defaultState: 'Maharashtra',
    defaultCountry: 'India'
  });

  // --- TIME & COMPANY METRICS LOADER ---
  const fetchActiveCompany = async () => {
    try {
      const userRes = await axios.get('/api/auth/me');
      setCurrentUser(userRes.data);
      const compListRes = await axios.get('/api/companies');
      let activeComp = compListRes.data.find(c => c._id === userRes.data.companyId);
      if (!activeComp && compListRes.data.length > 0) {
        activeComp = compListRes.data[0];
      }
      setCompanyDetails(activeComp);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchDefaultSettings = async () => {
    try {
      const res = await axios.get('/api/settings/girvi');
      if (res.data) {
        const defaults = {
          defaultArea: res.data.defaultArea || '',
          defaultCity: res.data.defaultCity || 'Mumbai',
          defaultState: res.data.defaultState || 'Maharashtra',
          defaultCountry: res.data.defaultCountry || 'India'
        };
        setDefaultSettings(defaults);
        setNewCustForm(prev => ({
          ...prev,
          area: defaults.defaultArea,
          city: defaults.defaultCity,
          state: defaults.defaultState,
          country: defaults.defaultCountry
        }));
      }
    } catch (err) {
      console.error('Error loading location defaults:', err);
    }
  };

  useEffect(() => {
    fetchActiveCompany();
    fetchDefaultSettings();
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (form.customerId) {
      const custObj = (typeof form.customerId === 'object' && form.customerId.name)
        ? form.customerId
        : customers.find(c => String(c._id) === String(form.customerId));

      if (custObj) {
        setCustNameText(custObj.name || '');
        setCustFatherText(custObj.fatherHusbandName || '');
        setCustMobileText(custObj.mobile || '');
        setCustIdText(custObj.idProofNumber || (custObj.customerCode ? String(custObj.customerCode) : ''));
        const fullAddr = [custObj.address, custObj.area, custObj.city, custObj.state].filter(Boolean).join(', ');
        if (fullAddr && !form.location) {
          setForm(prev => ({ ...prev, location: fullAddr }));
        }
      }
    } else {
      setCustNameText('');
      setCustFatherText('');
      setCustMobileText('');
      setCustIdText('');
    }
  }, [form.customerId, customers]);

  // Apply a full customer selection to all lookup fields & auto-populate location/address
  const applyCustomerSelection = (c) => {
    handleCustomerChange(c._id);
    setCustNameText(c.name || '');
    setCustFatherText(c.fatherHusbandName || '');
    setCustMobileText(c.mobile || '');
    setCustIdText(c.idProofNumber || (c.customerCode ? String(c.customerCode) : ''));
    
    const fullAddr = [c.address, c.area, c.city, c.state].filter(Boolean).join(', ');
    setForm(prev => ({
      ...prev,
      customerId: c._id,
      location: fullAddr || prev.location
    }));
    
    setCustFocusField(null);
    setCustDropdownIdx(-1);
  };

  // Keyboard navigation helper for customer dropdowns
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
      if (list[idx]) applyCustomerSelection(list[idx]);
    } else if (e.key === 'Escape') {
      setCustFocusField(null);
      setCustDropdownIdx(-1);
    }
  };

  // --- GENERAL LOADER SYSTEM ---
  const loadMasters = async () => {
    try {
      const [custRes, groupRes, catalogRes] = await Promise.all([
        axios.get('/api/customers?limit=1000'),
        axios.get('/api/groups'),
        axios.get('/api/items')
      ]);
      setCustomers(custRes.data.customers);
      setGroups(groupRes.data);
      setItemsCatalog(catalogRes.data);
    } catch (err) {
      triggerToast('Error loading configurations', 'error');
    }
  };

  const location = useLocation();
  const navigate = useNavigate();

  const loadDealsList = async (targetDealParam) => {
    try {
      const res = await axios.get('/api/deals?limit=1000');
      const list = res.data.deals || [];
      setDeals(list);

      const targetDeal = targetDealParam || location.state?.dealNo || location.state?.dealId;
      if (targetDeal) {
        const found = list.find(d => 
          String(d.dealNo).toLowerCase() === String(targetDeal).toLowerCase() ||
          String(d.refNo).toLowerCase() === String(targetDeal).toLowerCase() ||
          String(d._id) === String(targetDeal)
        );
        if (found) {
          await fetchDealDetails(found._id);
          const idx = list.findIndex(d => d._id === found._id);
          if (idx !== -1) setDealIndex(idx);
          return;
        }
      }

      // Otherwise keep form ready for new record entry
      await handleAddNewDeal();
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const init = async () => {
      await loadMasters();
      await loadDealsList(location.state?.dealNo || location.state?.dealId);
    };
    init();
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

  // Return to Statement modal on Escape if opened from Ctrl+L Statement
  useEffect(() => {
    const handleEscapeBack = (e) => {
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
        if (showDealLookupModal) {
          setShowDealLookupModal(false);
          return;
        }
      }
      if (e.key === 'F3' || (e.ctrlKey && e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        setShowDealLookupModal(true);
        setDealLookupSearch('');
      }
    };
    window.addEventListener('keydown', handleEscapeBack, true);
    return () => window.removeEventListener('keydown', handleEscapeBack, true);
  }, [location.state, custFocusField, showDealLookupModal]);

  const fetchDealDetails = async (id) => {
    try {
      const res = await axios.get(`/api/deals/${id}`);
      const d = res.data;
      const custObj = (d.customerId && typeof d.customerId === 'object' && d.customerId.name)
        ? d.customerId
        : customers.find(c => String(c._id) === String(d.customerId?._id || d.customerId));

      if (custObj) {
        setCustNameText(custObj.name || '');
        setCustFatherText(custObj.fatherHusbandName || '');
        setCustMobileText(custObj.mobile || '');
        setCustIdText(custObj.idProofNumber || (custObj.customerCode ? String(custObj.customerCode) : ''));
      }

      const fullAddr = custObj ? [custObj.address, custObj.area, custObj.city, custObj.state].filter(Boolean).join(', ') : '';

      setForm({
        ...d,
        pageNo: d.pageNo || '',
        dealDate: d.dealDate ? d.dealDate.split('T')[0] : '',
        chequeDate: d.chequeDate ? d.chequeDate.split('T')[0] : '',
        stopDate: d.stopDate ? d.stopDate.split('T')[0] : '',
        customerId: custObj?._id || d.customerId?._id || d.customerId,
        bankId: d.bankId?._id || d.bankId || '',
        location: d.location || fullAddr
      });
      setIsEditMode(false);
      setIsNewRecord(false);
    } catch (err) {
      triggerToast('Failed to load deal details', 'error');
    }
  };

  const handleAddItemRow = () => {
    const defaultGroup = groups[0] ? groups[0]._id : '';
    setForm(prev => ({
      ...prev,
      items: [
        ...prev.items,
        {
          groupId: defaultGroup, itemName: '', pcs: 1, remarks: '', grossWeight: '', lessWeight: '',
          netWeight: 0, purityPercent: 100, pureWeight: 0, rate: '', estimatedValue: 0, imageUrl: ''
        }
      ]
    }));
  };

  const handleItemChange = (index, field, value) => {
    setForm(prev => {
      const updatedItems = [...prev.items];
      updatedItems[index] = { ...updatedItems[index], [field]: value };
      
      const gw = parseFloat(updatedItems[index].grossWeight) || 0;
      const lw = parseFloat(updatedItems[index].lessWeight) || 0;
      const nw = Math.max(0, gw - lw);
      updatedItems[index].netWeight = parseFloat(nw.toFixed(3));

      const purity = parseFloat(updatedItems[index].purityPercent) || 0;
      const pureWeight = nw * (purity / 100);
      updatedItems[index].pureWeight = parseFloat(pureWeight.toFixed(3));

      const rate = parseFloat(updatedItems[index].rate) || 0;
      const estimatedValue = nw * rate;
      updatedItems[index].estimatedValue = parseFloat(estimatedValue.toFixed(2));

      // Calculate totals
      let sumValue = 0;
      const groupTotals = {};
      
      updatedItems.forEach(item => {
        sumValue += item.estimatedValue || 0;
        const g = groups.find(grp => grp._id === item.groupId);
        const gName = g ? g.name : 'Unknown';
        if (!groupTotals[gName]) {
          groupTotals[gName] = { pcs: 0, grossWeight: 0, netWeight: 0, value: 0 };
        }
        groupTotals[gName].pcs += parseInt(item.pcs, 10) || 0;
        groupTotals[gName].grossWeight += parseFloat(item.grossWeight) || 0;
        groupTotals[gName].netWeight += item.netWeight || 0;
        groupTotals[gName].value += item.estimatedValue || 0;
      });

      const next = {
        ...prev,
        items: updatedItems,
        groupTotals,
        totalValue: parseFloat(sumValue.toFixed(2)),
        dealAmount: parseFloat(sumValue.toFixed(2))
      };
      const pct = Number(prev.paidPercent || 100);
      next.paidAmount = parseFloat((next.dealAmount * (pct / 100)).toFixed(2));
      next.interestAmountPerMonth = parseFloat((next.dealAmount * (prev.interestRatePerMonth / 100)).toFixed(2));
      return next;
    });
  };

  const handleFinancialChange = (field, val) => {
    setForm(prev => {
      const next = { ...prev, [field]: val };
      if (field === 'dealAmount') {
        const inputAmt = Number(val || 0);
        const maxAllowed = Number(prev.totalValue || 0);
        if (maxAllowed > 0 && inputAmt > maxAllowed) {
          triggerToast(`Deal Amount cannot exceed Jewellery Value (₹${formatIndianCurrency(maxAllowed)}). Kam ka hi amount dalein.`, 'error');
          next.dealAmount = maxAllowed;
        } else {
          next.dealAmount = val === '' ? 0 : inputAmt;
        }
      }
      if (field === 'dealAmount' || field === 'paidPercent') {
        const amt = Number(next.dealAmount || 0);
        const pct = Number(next.paidPercent || 100);
        next.paidAmount = parseFloat((amt * (pct / 100)).toFixed(2));
      }
      if (field === 'paidAmount' && Number(next.dealAmount || 0) > 0) {
        const amt = Number(next.dealAmount || 0);
        const paid = Number(next.paidAmount || 0);
        next.paidPercent = parseFloat(((paid / amt) * 100).toFixed(2));
      }
      if (field === 'dealAmount' || field === 'interestRatePerMonth') {
        const amt = Number(next.dealAmount || 0);
        const rate = Number(next.interestRatePerMonth || 2.0);
        next.interestAmountPerMonth = parseFloat((amt * (rate / 100)).toFixed(2));
      }
      return next;
    });
  };

  const handleCustomerChange = (customerId) => {
    const cust = customers.find(c => String(c._id) === String(customerId));
    if (cust) {
      setCustNameText(cust.name || '');
      setCustMobileText(cust.mobile || '');
      setCustIdText(cust.idProofNumber || (cust.customerCode ? String(cust.customerCode) : ''));
      const fullAddr = [cust.address, cust.area, cust.city, cust.state].filter(Boolean).join(', ');
      setForm(prev => ({
        ...prev,
        customerId: cust._id,
        location: fullAddr || prev.location,
        interestRatePerMonth: cust.interestRate ?? prev.interestRatePerMonth
      }));
      handleFinancialChange('interestRatePerMonth', cust.interestRate ?? form.interestRatePerMonth);
    } else {
      setForm(prev => ({
        ...prev,
        customerId
      }));
    }
  };

  const handleRemoveItemRow = (idx) => {
    const updated = [...form.items];
    updated.splice(idx, 1);
    recomputeTotals(updated);
  };

  const handleRowChange = (idx, field, val) => {
    const updated = [...form.items];
    updated[idx][field] = val;

    if (field === 'grossWeight' || field === 'lessWeight') {
      const gross = Number(updated[idx].grossWeight || 0);
      const less = Number(updated[idx].lessWeight || 0);
      updated[idx].netWeight = parseFloat((gross - less).toFixed(3));
    }

    if (field === 'netWeight' || field === 'purityPercent' || field === 'grossWeight' || field === 'lessWeight') {
      const net = Number(updated[idx].netWeight || 0);
      const purity = Number(updated[idx].purityPercent || 100);
      updated[idx].pureWeight = parseFloat((net * (purity / 100)).toFixed(3));
    }

    if (field === 'pureWeight' || field === 'rate' || field === 'netWeight' || field === 'purityPercent' || field === 'grossWeight' || field === 'lessWeight') {
      const pure = Number(updated[idx].pureWeight || 0);
      const rate = Number(updated[idx].rate || 0);
      const computed = parseFloat((pure * rate).toFixed(2));
      const catEst = Number(updated[idx].catalogEstimateValue || 0);
      updated[idx].estimatedValue = computed > 0 ? computed : (catEst > 0 ? catEst : 0);
    }

    recomputeTotals(updated);
  };

  const recomputeTotals = (updatedItems) => {
    const sumValue = updatedItems.reduce((sum, item) => sum + (item.estimatedValue || 0), 0);
    const rolls = {};
    updatedItems.forEach(item => {
      if (!item.groupId) return;
      const gid = item.groupId.toString();
      if (!rolls[gid]) {
        rolls[gid] = { groupId: item.groupId, grossWeight: 0, lessWeight: 0, netWeight: 0, pureWeight: 0, estimatedValue: 0 };
      }
      rolls[gid].grossWeight += Number(item.grossWeight || 0);
      rolls[gid].lessWeight += Number(item.lessWeight || 0);
      rolls[gid].netWeight += Number(item.netWeight || 0);
      rolls[gid].pureWeight += Number(item.pureWeight || 0);
      rolls[gid].estimatedValue += Number(item.estimatedValue || 0);
    });

    const groupTotals = Object.values(rolls).map(r => ({
      groupId: r.groupId,
      grossWeight: parseFloat(r.grossWeight.toFixed(3)),
      lessWeight: parseFloat(r.lessWeight.toFixed(3)),
      netWeight: parseFloat(r.netWeight.toFixed(3)),
      pureWeight: parseFloat(r.pureWeight.toFixed(3)),
      estimatedValue: parseFloat(r.estimatedValue.toFixed(2))
    }));

    setForm(prev => {
      const sumVal = parseFloat(sumValue.toFixed(2));
      let dAmount = Number(prev.dealAmount || 0);
      if (dAmount <= 0 || dAmount > sumVal) {
        dAmount = sumVal;
      }
      const next = {
        ...prev,
        items: updatedItems,
        groupTotals,
        totalValue: sumVal,
        dealAmount: dAmount
      };
      const pct = Number(prev.paidPercent || 100);
      next.paidAmount = parseFloat((next.dealAmount * (pct / 100)).toFixed(2));
      next.interestAmountPerMonth = parseFloat((next.dealAmount * (prev.interestRatePerMonth / 100)).toFixed(2));
      return next;
    });
  };

  // Previous items history for the selected customer (Settled & Active, grouped item-wise by status)
  const customerPreviousItems = React.useMemo(() => {
    if (!form.customerId) return [];
    const pastDeals = (deals || []).filter(
      d =>
        String(d.customerId?._id || d.customerId) === String(form.customerId) &&
        String(d._id) !== String(form._id || '')
    );
    const byItemMap = new Map();
    pastDeals.forEach(d => {
      const normalizedStatus = d.status === 'settled' ? 'settled' : 'active';
      (d.items || []).forEach(it => {
        const cleanName = (it?.itemName || '').trim();
        if (!cleanName) return;
        const key = `${cleanName.toLowerCase()}__${normalizedStatus}`;
        const gid = it.groupId?._id || it.groupId || '';
        const grpObj = groups.find(g => String(g._id) === String(gid));
        const itemAmt = Number(it.estimatedValue || 0) || Number(d.dealAmount || 0);
        const entryDetail = {
          dealNo: d.dealNo,
          dealDate: d.dealDate,
          dealAmount: Number(d.dealAmount || 0),
          estimatedValue: Number(it.estimatedValue || 0),
          pcs: Number(it.pcs || 1),
          grossWeight: Number(it.grossWeight || 0),
          lessWeight: Number(it.lessWeight || 0),
          netWeight: Number(it.netWeight || 0),
          purityPercent: Number(it.purityPercent ?? 100),
          rate: Number(it.rate || 0)
        };

        if (!byItemMap.has(key)) {
          byItemMap.set(key, {
            ...it,
            itemName: cleanName,
            groupId: gid,
            groupName: it.groupId?.groupName || grpObj?.groupName || '',
            dealNo: d.dealNo,
            dealDate: d.dealDate,
            dealStatus: normalizedStatus,
            latestDealAmount: Number(d.dealAmount || 0),
            totalSettledAmount: itemAmt,
            settledCount: 1,
            historyEntries: [entryDetail]
          });
        } else {
          const existing = byItemMap.get(key);
          existing.settledCount += 1;
          existing.totalSettledAmount = parseFloat((existing.totalSettledAmount + itemAmt).toFixed(2));
          existing.historyEntries.push(entryDetail);
        }
      });
    });
    return Array.from(byItemMap.values()).sort((a, b) =>
      a.dealStatus === b.dealStatus ? 0 : a.dealStatus === 'settled' ? -1 : 1
    );
  }, [deals, form.customerId, form._id, groups]);

  const handleUsePreviousItem = (prevIt) => {
    const gid = prevIt.groupId?._id || prevIt.groupId || groups[0]?._id || '';
    const grpObj = groups.find(g => String(g._id) === String(gid));
    const catalogMatch = itemsCatalog.find(it => it.itemName === prevIt.itemName);
    const gross = Number(prevIt.grossWeight || 0);
    const less = Number(prevIt.lessWeight || 0);
    const net = parseFloat((gross - less).toFixed(3));
    const purity = Number(prevIt.purityPercent ?? 100);
    const pure = parseFloat((net * (purity / 100)).toFixed(3));
    const rate = Number(prevIt.rate || grpObj?.defaultRate || 0);
    const computed = parseFloat((pure * rate).toFixed(2));
    const fallbackEst = Number(prevIt.estimatedValue || 0) || Number(prevIt.latestDealAmount || 0) || Number(catalogMatch?.estimateValue || 0);
    const estVal = computed > 0 ? computed : fallbackEst;

    const newRow = {
      groupId: gid,
      itemName: prevIt.itemName || '',
      pcs: prevIt.pcs || 1,
      remarks: prevIt.remarks || '',
      grossWeight: prevIt.grossWeight || '',
      lessWeight: prevIt.lessWeight || '',
      netWeight: net,
      purityPercent: purity,
      pureWeight: pure,
      rate: rate || '',
      estimatedValue: estVal,
      catalogEstimateValue: Number(catalogMatch?.estimateValue || 0) || fallbackEst,
      imageUrl: prevIt.imageUrl || ''
    };

    const currentItems = [...(form.items || [])];
    if (
      currentItems.length === 1 &&
      !currentItems[0].itemName &&
      !currentItems[0].grossWeight
    ) {
      currentItems[0] = newRow;
    } else {
      currentItems.push(newRow);
    }
    recomputeTotals(currentItems);
    triggerToast(`Added "${prevIt.itemName}" (${net}g) from Deal #${prevIt.dealNo}`);
  };

  const handleAddNewDeal = async () => {
    const yy = new Date().getFullYear().toString().slice(-2);
    const mm = String(new Date().getMonth() + 1).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const autoRef = `REF-${yy}${mm}-${rand}`;
    let nextDealNo = 'Loading...';
    try {
      const res = await axios.get('/api/deals/next-number');
      nextDealNo = res.data.dealNo;
    } catch (err) {
      console.error('Could not preview the next deal number', err);
    }

    const defaultGroup = groups[0]?._id || '';
    setForm({
      _id: '', dealNo: nextDealNo, pageNo: '', dealDate: new Date().toISOString().split('T')[0], refNo: autoRef,
      customerId: '',
      items: [{
        groupId: defaultGroup, itemName: '', pcs: 1, remarks: '', grossWeight: '', lessWeight: '',
        netWeight: 0, purityPercent: 100, pureWeight: 0, rate: '', estimatedValue: 0, imageUrl: ''
      }],
      groupTotals: [], dealAmount: 0,
      paidPercent: 100, paidAmount: 0, totalValue: 0, interestRatePerMonth: 2.0, interestAmountPerMonth: 0,
      returnPeriodMonths: 12, payMode: 'cash', bankId: '', chequeNo: '',
      chequeDate: '', location: '', remarks: '', stopDate: '', status: 'active'
    });
    setCustNameText('');
    setCustFatherText('');
    setCustMobileText('');
    setCustIdText('');
    setDealIndex(-1);
    setIsEditMode(true);
    setIsNewRecord(true);
  };

  const handleSaveDeal = async () => {
    if (isSaving) return;

    if (!form.customerId || !form.dealAmount) {
      triggerToast('Customer and Deal Amount are required', 'error');
      return;
    }
    const dAmt = toNumber(form.dealAmount);
    const tVal = toNumber(form.totalValue);
    if (tVal <= 0) {
      triggerToast('Jewellery items must have a valid estimated value greater than 0', 'error');
      return;
    }
    if (dAmt > tVal) {
      triggerToast(`Deal Amount (₹${formatIndianCurrency(dAmt)}) cannot exceed Jewellery Value (₹${formatIndianCurrency(tVal)}). Kam ka hi amount dalein.`, 'error');
      return;
    }
    const itemRemarks = (form.items || []).map((it) => it.remarks?.trim()).filter(Boolean).join('; ');
    const effectiveRemarks = form.remarks?.trim() || itemRemarks || '';
    if (!form.remarks && effectiveRemarks) {
      setForm(prev => ({ ...prev, remarks: effectiveRemarks }));
    }
    const payload = {
      ...form,
      remarks: effectiveRemarks,
      bankId: (form.bankId && form.bankId !== '') ? form.bankId : undefined,
      chequeDate: form.chequeDate || undefined,
      stopDate: form.stopDate || undefined,
      dealAmount: toNumber(form.dealAmount),
      paidPercent: toNumber(form.paidPercent),
      paidAmount: toNumber(form.paidAmount),
      totalValue: toNumber(form.totalValue),
      interestRatePerMonth: toNumber(form.interestRatePerMonth),
      interestAmountPerMonth: toNumber(form.interestAmountPerMonth),
      returnPeriodMonths: toNumber(form.returnPeriodMonths),
      items: (form.items || []).map((it) => ({
        ...it,
        pcs: toNumber(it.pcs),
        grossWeight: toNumber(it.grossWeight),
        lessWeight: toNumber(it.lessWeight),
        netWeight: toNumber(it.netWeight),
        purityPercent: toNumber(it.purityPercent),
        pureWeight: toNumber(it.pureWeight),
        rate: toNumber(it.rate),
        estimatedValue: toNumber(it.estimatedValue),
      })),
    };

    setIsSaving(true);
    try {
      let savedDealId = form._id;
      let finalDeal = null;

      if (!form._id) {
        // New deal
        const res = await axios.post('/api/deals', payload);
        savedDealId = res.data._id;
        finalDeal = res.data;

        if (res.data.alreadySaved) {
          triggerToast(`Deal pehle se saved hai! (Deal #${res.data.dealNo})`, 'info');
        } else {
          triggerToast(`Deal #${res.data.dealNo} saved successfully!`, 'success');
        }

        // CRITICAL: Update form so _id and dealNo are set. Prevents any duplicate POST!
        setForm(prev => ({
          ...prev,
          _id: res.data._id,
          dealNo: res.data.dealNo || prev.dealNo,
          refNo: res.data.refNo || prev.refNo
        }));
        setIsNewRecord(false);
      } else {
        // Update existing deal
        const res = await axios.put(`/api/deals/${form._id}`, payload);
        savedDealId = res.data._id;
        finalDeal = res.data;
        triggerToast(`Deal #${res.data.dealNo || form.dealNo} updated successfully!`, 'success');
      }

      // Refresh deal list for copy/reference
      try {
        const listRes = await axios.get('/api/deals?limit=1000');
        setDeals(listRes.data.deals || []);
      } catch (e) {
        console.error('Error refreshing deals list:', e);
      }

      // Open print voucher modal right in front of user and stay open until cut (X) is clicked
      try {
        const printRes = await axios.get(`/api/deals/${savedDealId}/print`);
        setDealPrintModalData(printRes.data);
      } catch (err) {
        setDealPrintModalData({
          deal: { ...(finalDeal || payload), _id: savedDealId, dealNo: finalDeal?.dealNo || form.dealNo },
          company: companyDetails
        });
      }
      setShowDealPrintModal(true);
    } catch (err) {
      // Network issue check: If network dropped or timeout occurred, check whether server already saved it!
      if (!form._id && payload.refNo) {
        try {
          const verifyRes = await axios.get(`/api/deals?search=${encodeURIComponent(payload.refNo)}&limit=5`);
          const found = (verifyRes.data?.deals || []).find(d => String(d.refNo).trim() === String(payload.refNo).trim());
          if (found) {
            triggerToast(`Network slow tha, par Deal #${found.dealNo} pehle hi save ho chuka tha!`, 'success');
            setForm(prev => ({
              ...prev,
              _id: found._id,
              dealNo: found.dealNo,
              refNo: found.refNo
            }));
            setIsNewRecord(false);

            // Refresh deals list
            const listRes = await axios.get('/api/deals?limit=1000');
            setDeals(listRes.data.deals || []);

            try {
              const printRes = await axios.get(`/api/deals/${found._id}/print`);
              setDealPrintModalData(printRes.data);
            } catch (e) {
              setDealPrintModalData({
                deal: found,
                company: companyDetails
              });
            }
            setShowDealPrintModal(true);
            return;
          }
        } catch (checkErr) {
          console.error('Could not verify deal after network error:', checkErr);
        }
      }

      triggerToast(err.response?.data?.message || 'Error saving deal. Network issue ho sakta hai, kripya connection check karein.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDeal = () => {
    setConfirmDeleteOpen(true);
  };

  const handleConfirmDeleteDeal = async () => {
    setConfirmDeleteOpen(false);
    try {
      await axios.delete(`/api/deals/${form._id}`);
      triggerToast('Deal deleted');
      loadDealsList();
    } catch (err) {
      triggerToast('Error deleting deal', 'error');
    }
  };

  const handleCopyDeal = async (copyId) => {
    try {
      const res = await axios.get(`/api/deals/copy/${copyId}`);
      const yy = new Date().getFullYear().toString().slice(-2);
      const mm = String(new Date().getMonth() + 1).padStart(2, '0');
      const rand = Math.floor(1000 + Math.random() * 9000);
      const autoRef = `REF-${yy}${mm}-${rand}`;

      setForm(prev => ({
        ...prev,
        ...res.data,
        refNo: autoRef,
        dealNo: 'Auto',
        dealDate: new Date().toISOString().split('T')[0],
        _id: ''
      }));
      setShowCopyModal(false);
      triggerToast('Copied deal configuration as a new deal');
    } catch (err) {
      triggerToast('Error copying deal', 'error');
    }
  };

  const handleSelectDealForEdit = async (dealId) => {
    setShowCopyModal(false);
    setShowDealLookupModal(false);
    try {
      await fetchDealDetails(dealId);
      setIsEditMode(true);
      setIsNewRecord(false);
      triggerToast('Deal loaded in Edit mode');
    } catch (err) {
      triggerToast('Error loading deal for editing', 'error');
    }
  };

  const handleItemImageUpload = async (idx, file) => {
    if (!file) return;
    const data = new FormData();
    data.append('itemImage', file);
    try {
      const res = await axios.post('/api/deals/upload-item-image', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      handleRowChange(idx, 'imageUrl', res.data.imageUrl);
      triggerToast('Collateral image uploaded');
    } catch (err) {
      triggerToast('Image upload failed', 'error');
    }
  };

  const handleCloseDealPrintModal = async () => {
    setShowDealPrintModal(false);
    setDealPrintModalData(null);
    await handleAddNewDeal();
  };

  const getCustomerIdLabel = (cust) => {
    const raw = (cust?.idProofName || '').trim();
    if (!raw || /aadha|adhar/i.test(raw)) return 'Aadhaar No.';
    return raw;
  };

  const buildDealVoucherHtml = (printData) => {
    const pd = printData.deal;
    const pc = printData.company || companyDetails;
    const fmtDealDate = pd.dealDate
      ? new Date(pd.dealDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '-';
    const custCode = pd.customerId?.customerCode || (pd.customerId?._id ? pd.customerId._id.slice(-6) : '-');
    const idLabel = getCustomerIdLabel(pd.customerId);
    const idNumber = pd.customerId?.idProofNumber ? String(pd.customerId.idProofNumber).trim() : '';

    const itemsRowsHtml = (pd.items || []).map((it, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${it.metalType || it.groupId?.groupName || '-'}</td>
        <td><strong>${it.itemName || ''}</strong></td>
        <td style="text-align:right;">${it.pcs || 1}</td>
        <td style="text-align:right;">${Number(it.grossWeight || 0).toFixed(3)}g</td>
        <td style="text-align:right;">${Number(it.lessWeight || 0).toFixed(3)}g</td>
        <td style="text-align:right;"><strong>${Number(it.netWeight || 0).toFixed(3)}g</strong></td>
        <td style="text-align:right;">${it.rate ? '₹' + formatIndianCurrency(it.rate) : '—'}</td>
        <td style="text-align:right;"><strong>₹${formatIndianCurrency(it.estimatedValue || 0)}</strong></td>
      </tr>
    `).join('');

    const totalPcs = (pd.items || []).reduce((sum, i) => sum + Number(i.pcs || 0), 0);
    const totalGross = (pd.items || []).reduce((sum, i) => sum + Number(i.grossWeight || 0), 0).toFixed(3);
    const totalNet = (pd.items || []).reduce((sum, i) => sum + Number(i.netWeight || 0), 0).toFixed(3);
    const totalEst = (pd.items || []).reduce((sum, i) => sum + Number(i.estimatedValue || 0), 0);

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Girvi Deal #${pd.dealNo} - ${pd.customerId?.name || ''}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 10px 12px; color: #000; font-size: 10px; background: #fff; }
            .half-page { max-width: 780px; margin: 0 auto; }
            .top-row { display: flex; justify-content: flex-end; align-items: center; gap: 10px; border-bottom: 1.5px solid #000; padding-bottom: 6px; margin-bottom: 8px; }
            .deal-tag { border: 1.5px solid #000; padding: 2px 10px; text-align: center; background: #faf7f0; }
            .deal-no { font-size: 14px; font-weight: 900; font-family: monospace; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; border: 1px solid #000; padding: 7px 10px; margin-bottom: 8px; background: #fafafa; }
            .info-col-right { border-left: 1px solid #cbd5e1; padding-left: 10px; }
            .section-title { font-weight: 800; font-size: 8.5px; text-transform: uppercase; border-bottom: 1px solid #ccc; padding-bottom: 2px; margin-bottom: 4px; color: #333; }
            .info-grid p { margin-bottom: 2px; line-height: 1.3; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 9.5px; }
            th, td { border: 1px solid #222; padding: 3.5px 5px; }
            th { background: #eee; font-weight: bold; text-transform: uppercase; font-size: 8.5px; }
            tfoot tr { background: #f0f0f0; font-weight: bold; }
            .signatures { display: flex; justify-content: space-between; margin-top: 22px; margin-bottom: 10px; }
            .sig-box { width: 38%; text-align: center; border-top: 1px solid #000; padding-top: 3px; font-weight: 700; font-size: 9.5px; }
            .cut-line { border-top: 1.5px dashed #333; margin: 10px 0 8px 0; text-align: center; position: relative; height: 10px; }
            .cut-line span { position: relative; top: -7px; background: #fff; padding: 0 8px; font-size: 8.5px; font-weight: 700; color: #333; letter-spacing: 0.4px; }
            .cust-slip { border: 1.5px solid #000; padding: 7px 10px; background: #fcfbf7; }
            .cust-slip-hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #999; padding-bottom: 3px; margin-bottom: 5px; font-size: 9.5px; font-weight: 800; text-transform: uppercase; }
            .cust-slip-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 12px; font-size: 9.5px; }
            .slip-lbl { display: block; font-size: 7.5px; text-transform: uppercase; color: #555; font-weight: 700; }
            .slip-val { font-weight: 800; color: #000; font-size: 10.5px; }
            .slip-amt { font-weight: 900; color: #000; font-size: 12.5px; font-family: monospace; }
            @media print {
              body { padding: 4mm 6mm; }
              @page { size: A4 portrait; margin: 6mm; }
              .half-page { page-break-inside: avoid; }
            }
          </style>
        </head>
        <body>
          <div class="half-page">
            <div class="top-row">
              ${pd.pageNo ? `<div style="border:1.5px solid #000;padding:2px 8px;font-family:monospace;font-size:10px;font-weight:900;background:#fff;">Pg. ${pd.pageNo}</div>` : ''}
              <div class="deal-tag">
                <span style="font-size:7.5px;font-weight:bold;display:block;letter-spacing:0.5px;">DEAL NO</span>
                <span class="deal-no">#${pd.dealNo}</span>
              </div>
            </div>

            <div class="info-grid">
              <div>
                <div class="section-title">Borrower Details (ऋणी विवरण)</div>
                <p style="font-size:11.5px;font-weight:800;">${pd.customerId?.name || ''}</p>
                ${pd.customerId?.fatherHusbandName ? `<p>S/o, W/o: <strong>${pd.customerId.fatherHusbandName}</strong></p>` : ''}
                <p>Customer ID: <strong>#${custCode}</strong></p>
                ${idNumber ? `<p style="font-family:monospace;">${idLabel}: <strong>${idNumber}</strong></p>` : ''}
                <p>Address: ${pd.customerId?.address || ''}${pd.customerId?.city ? ', ' + pd.customerId.city : ''}</p>
                <p>Mobile: <strong>${pd.customerId?.mobile || '-'}</strong></p>
                ${pd.refNo ? `<p style="margin-top:3px;font-family:monospace;">Reference: <strong>${pd.refNo}</strong></p>` : ''}
                ${pd.remarks ? `<p>Remarks: <em><strong>${pd.remarks}</strong></em></p>` : ''}
                ${pd.pageNo ? `<p style="font-family:monospace;">Pg.: <strong>${pd.pageNo}</strong></p>` : ''}
              </div>
              <div class="info-col-right">
                <div class="section-title">Pledge &amp; Financials (ऋण विवरण)</div>
                <p style="font-size:10.5px;font-weight:800;">Deal Date: <span style="font-family:monospace;">${fmtDealDate}</span></p>
                <p style="font-size:12px;font-weight:900;color:#1a1208;">Loan Amount: ₹${formatIndianCurrency(pd.dealAmount)}</p>
                <p>Monthly Interest Rate: <strong>${pd.interestRatePerMonth}% / month</strong></p>
                <p>Monthly Interest: <strong>₹${formatIndianCurrency(pd.interestAmountPerMonth)} / mo</strong></p>
                <p>Return Period: <strong>${pd.returnPeriodMonths || 12} Months</strong></p>
              </div>
            </div>

            <div style="font-weight:800;font-size:9px;margin-bottom:3px;text-transform:uppercase;">Pledged Items (गिरवी रखे आभूषण)</div>
            <table>
              <thead>
                <tr>
                  <th style="width:4%;text-align:center;">#</th>
                  <th style="width:11%;">Metal</th>
                  <th style="width:24%;">Item Name</th>
                  <th style="width:6%;text-align:right;">Pcs</th>
                  <th style="width:10%;text-align:right;">Gross Wt</th>
                  <th style="width:10%;text-align:right;">Less Wt</th>
                  <th style="width:10%;text-align:right;">Net Wt</th>
                  <th style="width:11%;text-align:right;">Rate</th>
                  <th style="width:14%;text-align:right;">Est. Value</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRowsHtml}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="3" style="text-align:right;">TOTAL:</td>
                  <td style="text-align:right;">${totalPcs}</td>
                  <td style="text-align:right;">${totalGross}g</td>
                  <td></td>
                  <td style="text-align:right;">${totalNet}g</td>
                  <td></td>
                  <td style="text-align:right;font-size:10px;color:#000;">₹${formatIndianCurrency(totalEst)}</td>
                </tr>
              </tfoot>
            </table>

            <div class="signatures">
              <div class="sig-box">Borrower Signature (ऋणी हस्ताक्षर)</div>
              <div class="sig-box">For ${pc?.name || 'Authorised Signatory'}</div>
            </div>

            <div class="cut-line"><span>✂ Customer Copy — यहाँ से फाड़कर ग्राहक को दें ✂</span></div>

            <div class="cust-slip">
              <div class="cust-slip-hdr">
                <span>Customer Deal Details (ग्राहक विवरण)</span>
                <span style="font-family:monospace;">Deal #${pd.dealNo}${pd.pageNo ? ' | Pg. ' + pd.pageNo : ''}</span>
              </div>
              <div class="cust-slip-grid">
                <div>
                  <span class="slip-lbl">Name</span>
                  <span class="slip-val">${pd.customerId?.name || '-'}</span>
                </div>
                <div>
                  <span class="slip-lbl">Customer Code</span>
                  <span class="slip-val" style="font-family:monospace;">#${custCode}</span>
                </div>
                <div>
                  <span class="slip-lbl">Phone No.</span>
                  <span class="slip-val" style="font-family:monospace;">${pd.customerId?.mobile || '-'}</span>
                </div>
                <div>
                  <span class="slip-lbl">Deal Date</span>
                  <span class="slip-val" style="font-family:monospace;">${fmtDealDate}</span>
                </div>
                <div style="grid-column: span 2;">
                  <span class="slip-lbl">Deal Amount</span>
                  <span class="slip-amt">₹${formatIndianCurrency(pd.dealAmount)}</span>
                </div>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  };

  const prepareDealPdfSnapshot = async (printData, triggerDownload = true) => {
    const dealNo = printData?.deal?.dealNo || 'deal';
    const safeCust = String(printData?.deal?.customerId?.name || '').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 25);
    const filename = `Girvi_Deal_${dealNo}${safeCust ? '_' + safeCust : ''}.pdf`;
    const title = `Girvi Deal #${dealNo}`;
    const html = buildDealVoucherHtml(printData);

    setDealPdfBusy(true);
    try {
      // Always generate PDF from the EXACT fixed-width (794px) standalone HTML so
      // phone PDF, desktop PDF, phone print, and desktop print match 100%.
      const res = await generatePdfFromHtmlString(html, { filename, margin: [4, 4, 4, 4] });
      const pdfBase64 = res.base64;
      const worker = res.worker;

      if (isAndroidWebView()) {
        const snap = await savePrintSnapshot({ html, pdfBase64, filename, title });
        if (triggerDownload && snap.pdfUrl) {
          triggerServerPdfDownload(snap.pdfUrl);
        }
        setMobilePrintSheet({
          title,
          filename: snap.filename,
          pdfUrl: snap.pdfUrl,
          viewUrl: snap.viewUrl,
          html,
          downloadTriggered: Boolean(triggerDownload && snap.pdfUrl)
        });
        triggerToast(triggerDownload ? 'PDF download started! Phone Downloads check karein.' : 'Print options ready!');
      } else if (triggerDownload) {
        if (worker) {
          await worker.save();
          triggerToast(`Downloaded ${filename}`);
        } else {
          const snap = await savePrintSnapshot({ html, pdfBase64, filename, title });
          if (snap.pdfUrl) triggerServerPdfDownload(snap.pdfUrl);
        }
      } else {
        const snap = await savePrintSnapshot({ html, pdfBase64, filename, title });
        setMobilePrintSheet({
          title,
          filename: snap.filename,
          pdfUrl: snap.pdfUrl,
          viewUrl: snap.viewUrl,
          html,
          downloadTriggered: false
        });
      }
    } catch (err) {
      console.error('Deal PDF error:', err);
      triggerToast('PDF banane mein error aaya — Print Preview try karein.', 'error');
      setMobilePrintSheet({
        title,
        filename,
        pdfUrl: '',
        viewUrl: '',
        html,
        downloadTriggered: false
      });
    } finally {
      setDealPdfBusy(false);
    }
  };

  const handlePrintDealVoucher = (printData) => {
    if (!printData) return;
    const html = buildDealVoucherHtml(printData);
    const title = `Girvi Deal #${printData.deal?.dealNo || ''}`;

    // New v1.0.3+ Android APK: open REAL native Android Print / Wi-Fi Printer Dialog directly!
    if (isNativePrintBridgeAvailable()) {
      const sent = nativePrintHtml(html, title);
      if (sent) return;
    }

    if (isAndroidWebView()) {
      prepareDealPdfSnapshot(printData, true);
      return;
    }
    const opened = openPrintHtmlWindow(html, title, true);
    if (!opened) {
      window.print();
    }
  };

  const handleDealPrint = async () => {
    if (!form._id) {
      triggerToast('Save the deal before printing', 'error');
      return;
    }
    try {
      const res = await axios.get(`/api/deals/${form._id}/print`);
      setDealPrintModalData(res.data);
      setShowDealPrintModal(true);
    } catch (err) {
      triggerToast('Error preparing receipt print', 'error');
    }
  };

  const handleQuickCreateCust = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post('/api/customers', {
        ...newCustForm,
        companyId: companyDetails?._id
      });
      triggerToast('Borrower created');
      const custRes = await axios.get('/api/customers?limit=1000');
      setCustomers(custRes.data.customers);
      handleCustomerChange(res.data._id);
      setShowCustModal(false);
    } catch (err) {
      triggerToast('Error creating borrower', 'error');
    }
  };

  const handleQuickCreateItem = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post('/api/items', newItemForm);
      triggerToast('Catalog item added');
      const catalogRes = await axios.get('/api/items');
      setItemsCatalog(catalogRes.data);
      if (activeRowIndex !== -1) {
        handleRowChange(activeRowIndex, 'itemName', res.data.itemName);
      }
      setShowItemModal(false);
      setActiveRowIndex(-1);
    } catch (err) {
      triggerToast('Error adding catalog item', 'error');
    }
  };

  const handleQuickCreateGroup = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post('/api/groups', newGroupForm);
      triggerToast('Metal group added');
      const groupRes = await axios.get('/api/groups');
      setGroups(groupRes.data);
      if (activeRowIndex !== -1) {
        handleRowChange(activeRowIndex, 'groupId', res.data._id);
      }
      setShowGroupModal(false);
      setActiveRowIndex(-1);
    } catch (err) {
      triggerToast('Error adding metal group', 'error');
    }
  };

  const getFilteredItems = (groupId) => {
    if (!groupId) return itemsCatalog;
    const targetGroupId = typeof groupId === 'object' ? (groupId._id || groupId) : groupId;
    const filtered = itemsCatalog.filter(it => {
      const itGroupId = it.groupId?._id || it.groupId;
      return String(itGroupId) === String(targetGroupId);
    });
    return filtered.length > 0 ? filtered : itemsCatalog;
  };

  const handleEdit = () => {
    if (!form._id) {
      triggerToast('Add a new deal or load an existing one to edit', 'error');
      return;
    }
    setIsEditMode(true);
    setIsNewRecord(false);
  };

  const handleCancel = () => {
    setIsNewRecord(false);
    if (deals.length > 0) {
      const idx = dealIndex >= 0 ? dealIndex : 0;
      setDealIndex(idx);
      fetchDealDetails(deals[idx]._id); // resets isEditMode/isNewRecord to false
    } else {
      // No saved deals yet: exit edit mode and clear the form
      setIsEditMode(false);
    }
  };

  if (isPrintMode && printProfile) {
    const { deal: pd, company: pc } = printProfile;
    const fmtDealDate = pd.dealDate
      ? new Date(pd.dealDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '-';
    const custCode = pd.customerId?.customerCode || (pd.customerId?._id ? pd.customerId._id.slice(-6) : '-');
    const totalPcs = (pd.items || []).reduce((s, i) => s + Number(i.pcs || 0), 0);
    const totalGross = (pd.items || []).reduce((s, i) => s + Number(i.grossWeight || 0), 0).toFixed(3);
    const totalNet = (pd.items || []).reduce((s, i) => s + Number(i.netWeight || 0), 0).toFixed(3);
    const totalEst = (pd.items || []).reduce((s, i) => s + Number(i.estimatedValue || 0), 0);

    return (
      <div className="print-area p-4 text-black bg-white min-h-screen text-[11px] max-w-3xl mx-auto">
        {/* Top Row: Deal No (Right Side, No Company Heading) */}
        <div className="flex justify-end items-center gap-2 border-b-2 border-black pb-2 mb-3">
          {pd.pageNo && (
            <div className="border-2 border-black px-2 py-0.5 font-mono text-xs font-black text-black">
              Pg. {pd.pageNo}
            </div>
          )}
          <div className="border-2 border-black px-3 py-0.5 text-center min-w-[96px]">
            <span className="text-[8px] block font-bold uppercase text-black">DEAL NO</span>
            <h2 className="text-sm font-black uppercase font-mono text-black">#{pd.dealNo}</h2>
          </div>
        </div>

        {/* Borrower & Pledge Details */}
        <div className="mb-3 grid grid-cols-2 gap-3 border border-black p-2.5 rounded text-[10.5px]">
          <div className="space-y-0.5">
            <h3 className="font-bold text-[9px] uppercase tracking-wider text-black border-b border-gray-300 pb-0.5 mb-1">BORROWER DETAILS (ऋणी विवरण)</h3>
            <p className="font-black text-xs text-black">{pd.customerId?.name}</p>
            {pd.customerId?.fatherHusbandName && (
              <p className="text-black">S/o, W/o: <strong>{pd.customerId.fatherHusbandName}</strong></p>
            )}
            <p className="font-mono text-black font-bold">Customer ID: #{custCode}</p>
            {pd.customerId?.idProofNumber && (
              <p className="font-mono text-black">{getCustomerIdLabel(pd.customerId)}: <strong>{pd.customerId.idProofNumber}</strong></p>
            )}
            <p className="text-black">{pd.customerId?.address}{pd.customerId?.city ? `, ${pd.customerId?.city}` : ''}</p>
            <p className="font-mono font-bold text-black">Mobile: {pd.customerId?.mobile || '-'}</p>
            {pd.refNo && <p className="font-mono text-black pt-0.5">Reference: <strong>{pd.refNo}</strong></p>}
            {pd.remarks && <p className="text-black italic">Remarks: <strong>{pd.remarks}</strong></p>}
            {pd.pageNo && <p className="font-mono text-black">Pg.: <strong>{pd.pageNo}</strong></p>}
          </div>
          <div className="space-y-0.5 border-l border-gray-300 pl-3">
            <h3 className="font-bold text-[9px] uppercase tracking-wider text-black border-b border-gray-300 pb-0.5 mb-1">PLEDGE &amp; FINANCIALS (ऋण विवरण)</h3>
            <p className="text-black font-bold">Deal Date: <span className="font-mono">{fmtDealDate}</span></p>
            <p className="text-black font-black text-sm">Loan Amount: ₹{formatIndianCurrency(pd.dealAmount)}</p>
            <p className="text-black">Monthly Interest Rate: <strong>{pd.interestRatePerMonth}% / month</strong></p>
            <p className="text-black">Monthly Interest: <strong>₹{formatIndianCurrency(pd.interestAmountPerMonth)} / mo</strong></p>
            <p className="text-black">Return Period: <strong>{pd.returnPeriodMonths || 12} Months</strong></p>
          </div>
        </div>

        {/* Collateral Table with Rate */}
        <div className="font-bold text-[9.5px] uppercase mb-1">Pledged Items (गिरवी रखे आभूषण)</div>
        <table className="w-full text-left border-collapse border border-black text-[10px] font-mono">
          <thead>
            <tr className="bg-gray-100 border-b border-black font-bold text-black">
              <th className="p-1 border-r border-black text-center font-sans">#</th>
              <th className="p-1 border-r border-black font-sans">Metal</th>
              <th className="p-1 border-r border-black font-sans">Item Name</th>
              <th className="p-1 border-r border-black text-right font-sans">Pcs</th>
              <th className="p-1 border-r border-black text-right font-sans">Gross Wt</th>
              <th className="p-1 border-r border-black text-right font-sans">Less Wt</th>
              <th className="p-1 border-r border-black text-right font-sans">Net Wt</th>
              <th className="p-1 border-r border-black text-right font-sans">Rate</th>
              <th className="p-1 text-right font-sans">Est. Value</th>
            </tr>
          </thead>
          <tbody>
            {(pd.items || []).map((it, i) => (
              <tr key={i} className="border-b border-black text-black">
                <td className="p-1 border-r border-black text-center">{i + 1}</td>
                <td className="p-1 border-r border-black font-sans">{it.metalType || it.groupId?.groupName || '-'}</td>
                <td className="p-1 border-r border-black font-sans font-bold">{it.itemName}</td>
                <td className="p-1 border-r border-black text-right">{it.pcs || 1}</td>
                <td className="p-1 border-r border-black text-right">{Number(it.grossWeight || 0).toFixed(3)}g</td>
                <td className="p-1 border-r border-black text-right">{Number(it.lessWeight || 0).toFixed(3)}g</td>
                <td className="p-1 border-r border-black text-right font-bold">{Number(it.netWeight || 0).toFixed(3)}g</td>
                <td className="p-1 border-r border-black text-right">{it.rate ? `₹${formatIndianCurrency(it.rate)}` : '—'}</td>
                <td className="p-1 text-right font-bold">₹{formatIndianCurrency(it.estimatedValue)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-100 font-bold border-t border-black text-black">
              <td colSpan="3" className="p-1 border-r border-black text-right font-sans uppercase">Total:</td>
              <td className="p-1 border-r border-black text-right">{totalPcs}</td>
              <td className="p-1 border-r border-black text-right">{totalGross}g</td>
              <td className="p-1 border-r border-black"></td>
              <td className="p-1 border-r border-black text-right">{totalNet}g</td>
              <td className="p-1 border-r border-black"></td>
              <td className="p-1 text-right font-bold">₹{formatIndianCurrency(totalEst)}</td>
            </tr>
          </tfoot>
        </table>

        {/* Signatures */}
        <div className="mt-6 flex justify-between items-end text-[10px] text-black">
          <div className="text-center border-t border-black pt-1 w-40">
            <p className="font-bold text-black">Borrower Signature (ऋणी हस्ताक्षर)</p>
          </div>
          <div className="text-center border-t border-black pt-1 w-40">
            <p className="font-bold text-black">For {pc?.name || 'Authorised Signatory'}</p>
          </div>
        </div>

        {/* Dashed Cut Line + Customer Tear-off Slip */}
        <div className="my-3 border-t border-dashed border-black relative text-center">
          <span className="relative -top-2.5 bg-white px-2 text-[9px] font-bold text-black">
            ✂ Customer Copy — यहाँ से फाड़कर ग्राहक को दें ✂
          </span>
        </div>
        <div className="border-2 border-black p-2.5 bg-[#fcfbf7]">
          <div className="flex justify-between items-center border-b border-gray-400 pb-1 mb-1.5 text-[10px] font-black uppercase">
            <span>Customer Deal Details (ग्राहक विवरण)</span>
            <span className="font-mono">Deal #{pd.dealNo}{pd.pageNo ? ` | Pg. ${pd.pageNo}` : ''}</span>
          </div>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1.5 text-[10px]">
            <div>
              <span className="block text-[8px] uppercase font-bold text-gray-600">Name</span>
              <span className="font-black text-black">{pd.customerId?.name || '-'}</span>
            </div>
            <div>
              <span className="block text-[8px] uppercase font-bold text-gray-600">Customer Code</span>
              <span className="font-black font-mono text-black">#{custCode}</span>
            </div>
            <div>
              <span className="block text-[8px] uppercase font-bold text-gray-600">Phone No.</span>
              <span className="font-black font-mono text-black">{pd.customerId?.mobile || '-'}</span>
            </div>
            <div>
              <span className="block text-[8px] uppercase font-bold text-gray-600">Deal Date</span>
              <span className="font-black font-mono text-black">{fmtDealDate}</span>
            </div>
            <div className="col-span-2">
              <span className="block text-[8px] uppercase font-bold text-gray-600">Deal Amount</span>
              <span className="font-black font-mono text-sm text-black">₹{formatIndianCurrency(pd.dealAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Return to Ledger Statement Banner */}
      {location.state?.fromCtrlLStatement && (
        <div className="bg-amber-950/40 border border-amber-600/40 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-amber-300 shadow-lg animate-fade-in no-print">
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

      <div className="flex justify-between items-center no-print">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white font-sans">Deal Master</h1>
          <p className="text-slate-400 text-sm mt-1 font-sans font-medium">Issue pledge loans and register dynamic metal collaterals details.</p>
        </div>
      </div>

      <div className="space-y-6 no-print">
        {/* Deal Parameters */}
        <div className="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex flex-wrap justify-between items-center border-b border-slate-855 pb-2 gap-2">
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-bold text-slate-350 uppercase">Deal Parameters</h3>
              {form._id && (
                <span className="text-xs bg-amber-100 text-black border border-amber-400 px-2.5 py-0.5 rounded-full font-mono font-bold flex items-center gap-1 shadow-sm">
                  <Edit3 className="h-3 w-3 text-black stroke-[2.5]" />
                  Editing Deal #{form.dealNo}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="bg-primary-600/10 px-3 py-1 rounded-md text-primary-400 font-bold border border-primary-600/20 font-mono">
                FY {(() => {
                  if (companyDetails?.financialYearStart && companyDetails?.financialYearEnd) {
                    const s = new Date(companyDetails.financialYearStart);
                    const e = new Date(companyDetails.financialYearEnd);
                    return `${s.getFullYear()}-${String(e.getFullYear() % 100).padStart(2, '0')}`;
                  }
                  const now = new Date();
                  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
                  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
                })()}
              </span>
              <span className="bg-slate-950 px-3 py-1 rounded-md text-amber-500 font-bold border border-slate-855 font-mono">
                Deal No: {form.dealNo}
              </span>
              <div className="flex items-center space-x-1 bg-white border border-[#bfae9a] rounded-md px-2 py-0.5 shadow-sm" title="Page No. (Pg.) — also shown during Transaction">
                <span className="text-[11px] font-extrabold text-[#1a1208] font-mono">Pg.</span>
                <input
                  type="text"
                  value={form.pageNo || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, pageNo: e.target.value }))}
                  placeholder="No."
                  className="w-12 text-xs font-mono font-bold text-[#1a1208] bg-transparent focus:outline-none placeholder-[#8c7b68]"
                />
              </div>

              <button
                type="button"
                onClick={() => { setShowDealLookupModal(true); setDealLookupSearch(''); }}
                className="px-3 py-1 bg-amber-400 hover:bg-amber-300 border border-amber-500 text-black font-bold rounded-md text-xs transition-all flex items-center space-x-1.5 shadow-sm cursor-pointer"
                title="Search and edit past deals (F3 / Ctrl + F)"
              >
                <Search className="h-3.5 w-3.5 text-black stroke-[2.5]" />
                <span className="text-black font-bold">Find / Edit Deal</span>
                <span className="text-[10px] bg-black/15 text-black px-1.5 py-0.2 rounded font-mono font-bold">F3</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCopyModal(true)}
                className="px-3 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-amber-400 rounded-md font-semibold transition-all flex items-center space-x-1 cursor-pointer"
                title="Copy configuration from an existing deal"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy from deal</span>
              </button>

              {form._id && (
                <button
                  type="button"
                  onClick={handleAddNewDeal}
                  className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-400 text-black font-bold rounded-md text-xs transition-all flex items-center space-x-1 cursor-pointer shadow-sm"
                  title="Clear and create a new deal"
                >
                  <Plus className="h-3.5 w-3.5 text-black stroke-[2.5]" />
                  <span>+ New Deal</span>
                </button>
              )}
            </div>
          </div>

          {/* Edit Mode Banner */}
          {form._id && (
            <div className="bg-amber-100/90 border border-amber-400 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between text-xs text-black shadow-sm mb-2">
              <div className="flex items-center space-x-2.5">
                <span className="font-extrabold bg-amber-500 text-black px-2.5 py-0.5 rounded text-[11px] tracking-wider uppercase flex items-center gap-1 shadow-sm">
                  <Edit3 className="h-3 w-3 text-black stroke-[2.5]" />
                  EDITING DEAL #{form.dealNo}
                </span>
                <span className="text-slate-400 font-bold">|</span>
                <span className="text-black font-bold">Customer: <strong className="text-black font-extrabold">{custNameText || '—'}</strong></span>
                {custFatherText && (
                  <>
                    <span className="text-slate-400 font-bold">|</span>
                    <span className="text-black font-medium">Father's Name: <strong className="text-black font-bold">{custFatherText}</strong></span>
                  </>
                )}
              </div>
              <div className="flex items-center space-x-2.5">
                <span className="text-[11px] text-black font-bold italic">Saving will update this deal in-place</span>
                <button
                  type="button"
                  onClick={handleAddNewDeal}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 text-black font-bold rounded text-xs flex items-center space-x-1 border border-slate-400 transition-all cursor-pointer shadow-sm"
                  title="Exit edit mode and start a new deal"
                >
                  <Plus className="h-3.5 w-3.5 text-black stroke-[2.5]" />
                  <span className="text-black font-bold">New Deal</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 text-xs">
            {/* Customer Name lookup */}
            <div className="relative">
              <label className="block text-slate-400 font-semibold mb-1">Customer Name *</label>
              <div className="flex space-x-2">
                <div className="flex-1 relative">
                  <input
                    type="text"
                    disabled={false}
                    placeholder="Search by name..."
                    value={custNameText}
                    onChange={(e) => {
                      setCustNameText(e.target.value);
                      setCustFocusField('name');
                      setCustDropdownIdx(-1);
                      if (e.target.value === '') setForm(prev => ({ ...prev, customerId: '' }));
                    }}
                    onFocus={() => setCustFocusField('name')}
                    onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                    onKeyDown={(e) => handleCustKeyDown(e, 'name')}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-primary-500"
                  />
                  {custFocusField === 'name' && (() => {
                    const list = getFilteredCustomers('name');
                    if (!list.length) return <div className="absolute left-0 right-0 mt-1 bg-slate-955 border border-slate-800 rounded-xl shadow-2xl z-50 p-3 text-xs text-slate-500 italic">No matching customers</div>;
                    return (
                      <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-slate-955 border border-slate-800 rounded-xl shadow-2xl z-50 divide-y divide-slate-850">
                        {list.map((c, i) => (
                          <div
                            key={c._id}
                            onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                            onTouchStart={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                            className={`p-3 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'text-slate-300 hover:bg-slate-900'}`}
                          >
                            <div>
                              <span className="font-semibold text-slate-200 block">{c.name}</span>
                              {c.fatherHusbandName && (
                                <span className="text-[10px] text-amber-400/90 font-medium">S/o: {c.fatherHusbandName}</span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">{c.mobile || 'No mobile'}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Customer Mobile lookup */}
            <div className="relative">
              <label className="block text-slate-400 font-semibold mb-1">Mobile No.</label>
              <div className="relative">
                <input
                  type="text"
                  disabled={false}
                  placeholder="Search by mobile..."
                  value={custMobileText}
                  onChange={(e) => {
                    setCustMobileText(e.target.value);
                    setCustFocusField('mobile');
                    setCustDropdownIdx(-1);
                    if (e.target.value === '') setForm(prev => ({ ...prev, customerId: '' }));
                  }}
                  onFocus={() => setCustFocusField('mobile')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'mobile')}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-primary-500 font-mono"
                />
                {custFocusField === 'mobile' && (() => {
                  const list = getFilteredCustomers('mobile');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-slate-955 border border-slate-800 rounded-xl shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          onTouchStart={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-3 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'text-slate-300 hover:bg-slate-900'}`}
                        >
                          <div>
                            <span className="font-mono text-slate-200 block">{c.mobile}</span>
                            <span className="text-[10px] text-slate-400">{c.name} {c.fatherHusbandName ? `(S/o: ${c.fatherHusbandName})` : ''}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Customer ID lookup */}
            <div className="relative">
              <label className="block text-slate-400 font-semibold mb-1">Customer ID</label>
              <div className="relative">
                <input
                  type="text"
                  disabled={false}
                  placeholder="Search by ID / code..."
                  value={custIdText}
                  onChange={(e) => {
                    setCustIdText(e.target.value);
                    setCustFocusField('id');
                    setCustDropdownIdx(-1);
                    if (e.target.value === '') setForm(prev => ({ ...prev, customerId: '' }));
                  }}
                  onFocus={() => setCustFocusField('id')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'id')}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-primary-500 font-mono"
                />
                {custFocusField === 'id' && (() => {
                  const list = getFilteredCustomers('id');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-slate-955 border border-slate-800 rounded-xl shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          onTouchStart={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-3 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'text-slate-300 hover:bg-slate-900'}`}
                        >
                          <div>
                            <span className="font-mono text-slate-200 block">{c.idProofNumber || `#${c.customerCode}`}</span>
                            <span className="text-[10px] text-slate-400">{c.name} {c.fatherHusbandName ? `(S/o: ${c.fatherHusbandName})` : ''}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Customer Father's Name lookup / input */}
            <div className="relative">
              <label className="block text-slate-400 font-semibold mb-1">Father's Name</label>
              <div className="relative">
                <input
                  type="text"
                  disabled={false}
                  placeholder="Father's / Husband's Name"
                  value={custFatherText}
                  onChange={(e) => {
                    setCustFatherText(e.target.value);
                    setCustFocusField('father');
                    setCustDropdownIdx(-1);
                  }}
                  onFocus={() => setCustFocusField('father')}
                  onBlur={() => setTimeout(() => { setCustFocusField(null); setCustDropdownIdx(-1); }, 250)}
                  onKeyDown={(e) => handleCustKeyDown(e, 'father')}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-primary-500"
                />
                {custFocusField === 'father' && (() => {
                  const list = getFilteredCustomers('father');
                  if (!list.length) return null;
                  return (
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-slate-955 border border-slate-800 rounded-xl shadow-2xl z-50 divide-y divide-slate-850">
                      {list.map((c, i) => (
                        <div
                          key={c._id}
                          onMouseDown={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          onTouchStart={(e) => { e.preventDefault(); applyCustomerSelection(c); }}
                          className={`p-3 text-xs cursor-pointer flex justify-between items-center ${i === custDropdownIdx ? 'bg-primary-700/40 text-white' : 'text-slate-300 hover:bg-slate-900'}`}
                        >
                          <div>
                            <span className="font-semibold text-slate-200 block">{c.fatherHusbandName || 'No father name'}</span>
                            <span className="text-[10px] text-slate-400">Borrower: {c.name}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">{c.mobile || ''}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Ref No (auto-generated, non-editable) */}
            <div>
              <label className="block text-slate-400 font-semibold mb-1 flex items-center space-x-1">
                <span>Ref No.</span>
                <span className="text-[10px] text-primary-400 font-mono">(auto-generated)</span>
              </label>
              <input
                type="text"
                readOnly
                disabled
                value={form.refNo}
                placeholder="REF-..."
                className="w-full px-3 py-2 bg-slate-955 border border-slate-850 rounded-lg text-sm text-slate-400 focus:outline-none font-mono cursor-not-allowed"
              />
            </div>

            {/* Deal Date (past/present date selector) */}
            <div>
              <label className="block text-slate-400 font-semibold mb-1">Deal Date *</label>
              <input
                type="date"
                disabled={!isEditMode}
                min={getMinAllowedDateForCurrentUser()}
                value={form.dealDate}
                onChange={(e) => setForm(prev => ({ ...prev, dealDate: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:border-primary-500 font-mono disabled:opacity-60"
              />
            </div>
          </div>
        </div>

        {/* Side-by-Side Compact Container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Group & Item Details (col-span-7) */}
          <div className="lg:col-span-7 glass-panel p-3.5 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-855 pb-2">
              <h3 className="text-xs font-bold text-slate-350 uppercase tracking-wider">Group &amp; Item Details</h3>
            </div>

            {/* Customer Previous Items History (Settled + Active, Item-Wise) */}
            {form.customerId && customerPreviousItems.length > 0 && (
              <div className="bg-amber-950/25 border border-amber-500/40 rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                    📦 Customer ke Purane Items (History: {customerPreviousItems.length})
                  </span>
                  <span className="text-[10px] text-slate-400 italic">Settled par &quot;+ Use&quot; dabayein (Active items locked)</span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {customerPreviousItems.map((pit, pIdx) => (
                    <div
                      key={`${pit.itemName}-${pit.dealStatus}-${pIdx}`}
                      className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-amber-200 truncate">{pit.itemName}</span>
                          {pit.groupName && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                              {pit.groupName}
                            </span>
                          )}
                          <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold ${
                            pit.dealStatus === 'settled'
                              ? 'bg-[#1a1208] text-white border border-[#1a1208]'
                              : 'bg-[#f5ede0] text-[#1a1208] border border-[#1a1208]'
                          }`}>
                            {pit.dealStatus === 'settled'
                              ? (pit.settledCount > 1 ? `${pit.settledCount}x SETTLED` : 'SETTLED')
                              : (pit.settledCount > 1 ? `${pit.settledCount}x ACTIVE` : 'ACTIVE')}
                          </span>
                          <span className="text-[10.5px] font-mono font-extrabold text-[#1a1208]">
                            ₹{formatIndianCurrency(pit.latestDealAmount || pit.estimatedValue || 0)}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#524434] font-mono mt-0.5">
                          Pcs: {pit.pcs || 1} • Gross: {pit.grossWeight || 0}g • Net: {pit.netWeight || 0}g • Purity: {pit.purityPercent || 100}%
                        </div>
                        <div className="text-[9.5px] text-[#33281b] font-semibold font-mono mt-0.5">
                          {(pit.historyEntries || []).map(h => `Deal #${h.dealNo} (₹${formatIndianCurrency(h.dealAmount)})`).join(' • ')}
                        </div>
                      </div>
                      {isEditMode && pit.dealStatus === 'settled' && (
                        <button
                          type="button"
                          onClick={() => handleUsePreviousItem(pit)}
                          className="shrink-0 px-2.5 py-1 bg-[#1a1208] hover:bg-[#33281b] text-white font-bold rounded-md text-[11px] transition-colors cursor-pointer"
                        >
                          + Use
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {form.items.length === 0 ? (
                <div className="py-6 text-center text-slate-500 bg-slate-900/10 border border-slate-800/40 rounded-xl text-xs">
                  No items configured. Click '+ Add Group / Item'.
                </div>
              ) : (
                form.items.map((item, idx) => (
                  <div key={idx} className="bg-slate-950/50 border border-slate-800/70 rounded-xl p-3 space-y-2 relative hover:border-slate-700/60 transition-all">
                    {/* Item Header */}
                    <div className="flex justify-between items-center border-b border-slate-850 pb-1.5">
                      <span className="text-[11px] font-bold text-amber-500 font-mono">Item #{idx + 1}</span>
                      {isEditMode && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          className="p-1 text-rose-500 hover:text-rose-400 hover:bg-rose-550/10 rounded transition-colors"
                          title="Remove Item Row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Compact Item Form Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
                      {/* Metal Group & Item Name & Remarks */}
                      <div className="md:col-span-5 space-y-1.5">
                        <div>
                          <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Group</label>
                          <select
                            disabled={false}
                            value={item.groupId?._id || item.groupId || ''}
                            onChange={(e) => {
                              const selGroupId = e.target.value;
                              handleRowChange(idx, 'groupId', selGroupId);
                              const grpObj = groups.find(g => String(g._id) === String(selGroupId));
                              if (grpObj && grpObj.defaultRate) {
                                handleRowChange(idx, 'rate', grpObj.defaultRate);
                              }
                            }}
                            className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md focus:outline-none text-xs text-slate-200"
                          >
                            <option value="">Select metal group...</option>
                            {groups.map(g => (
                              <option key={g._id} value={g._id}>{g.groupName}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Item Name</label>
                          <select
                            disabled={false}
                            value={item.itemName}
                            onChange={(e) => {
                              const selectedName = e.target.value;
                              const updated = [...form.items];
                              updated[idx].itemName = selectedName;
                              const catalogMatch = itemsCatalog.find(it => it.itemName === selectedName);
                              if (catalogMatch) {
                                const matchedGroupId = catalogMatch.groupId?._id || catalogMatch.groupId;
                                if (matchedGroupId) {
                                  updated[idx].groupId = matchedGroupId;
                                  const grpObj = groups.find(g => String(g._id) === String(matchedGroupId));
                                  if (grpObj && grpObj.defaultRate) {
                                    updated[idx].rate = grpObj.defaultRate;
                                  }
                                }
                                const catEst = Number(catalogMatch.estimateValue || 0);
                                updated[idx].catalogEstimateValue = catEst;
                                const pure = Number(updated[idx].pureWeight || 0);
                                const rate = Number(updated[idx].rate || 0);
                                const computed = parseFloat((pure * rate).toFixed(2));
                                if (catEst > 0 && computed === 0) {
                                  updated[idx].estimatedValue = catEst;
                                } else if (computed > 0) {
                                  updated[idx].estimatedValue = computed;
                                }
                              }
                              recomputeTotals(updated);
                            }}
                            className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md focus:outline-none text-xs text-slate-200"
                          >
                            <option value="">Select item...</option>
                            {getFilteredItems(item.groupId).map(catalogItem => (
                              <option key={catalogItem._id} value={catalogItem.itemName}>
                                {catalogItem.itemName}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Remarks / Notes</label>
                          <input
                            type="text"
                            disabled={false}
                            value={item.remarks}
                            onChange={(e) => handleRowChange(idx, 'remarks', e.target.value)}
                            placeholder="Notes"
                            className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md focus:outline-none text-xs text-slate-200"
                          />
                        </div>
                      </div>

                      {/* Weight Specs (Pcs, Purity, Gross, Less, Net, Pure Wt) */}
                      <div className="md:col-span-5 space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Pcs</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              disabled={false}
                              value={item.pcs}
                              onChange={(e) => handleRowChange(idx, 'pcs', sanitizeNumericInput(e.target.value))}
                              placeholder="0"
                              className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-right focus:outline-none font-mono text-xs text-slate-200"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Purity %</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={false}
                              value={item.purityPercent}
                              onChange={(e) => handleRowChange(idx, 'purityPercent', sanitizeNumericInput(e.target.value))}
                              placeholder="0"
                              className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-right focus:outline-none font-mono text-xs text-slate-200"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Gross Wt</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={false}
                              value={item.grossWeight}
                              onChange={(e) => handleRowChange(idx, 'grossWeight', sanitizeNumericInput(e.target.value))}
                              placeholder="0.000"
                              className="w-full py-0.5 px-1.5 h-7 bg-slate-900 border border-slate-800 rounded-md text-right focus:outline-none font-mono text-[11px] text-slate-200"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Less Wt</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={false}
                              value={item.lessWeight}
                              onChange={(e) => handleRowChange(idx, 'lessWeight', sanitizeNumericInput(e.target.value))}
                              placeholder="0.000"
                              className="w-full py-0.5 px-1.5 h-7 bg-slate-900 border border-slate-800 rounded-md text-right focus:outline-none font-mono text-[11px] text-slate-200"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Net Wt</label>
                            <input
                              type="text"
                              disabled
                              value={item.netWeight?.toFixed(3)}
                              className="w-full py-0.5 px-1.5 h-7 bg-slate-955 border border-slate-850 rounded-md text-right font-mono text-[11px] text-slate-400"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Pure Wt</label>
                            <input
                              type="text"
                              disabled
                              value={item.pureWeight?.toFixed(3)}
                              className="w-full py-0.5 px-2 h-7 bg-slate-955 border border-slate-850 rounded-md text-right font-mono text-[11px] text-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Rate</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={false}
                              value={item.rate}
                              onChange={(e) => handleRowChange(idx, 'rate', sanitizeNumericInput(e.target.value))}
                              placeholder="0"
                              className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-right focus:outline-none font-mono text-xs text-slate-200"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Estimated Value & Photo Upload */}
                      <div className="md:col-span-2 flex flex-col justify-between space-y-1.5 border-l border-slate-850 pl-2">
                        <div>
                          <label className="block text-[9px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider">Est. Value</label>
                          <input
                            type="text"
                            disabled
                            value={`₹${formatIndianCurrency(item.estimatedValue)}`}
                            className="w-full py-0.5 px-1 h-7 bg-slate-955 border border-slate-850 rounded-md text-right font-mono text-[10px] font-bold text-amber-500/80"
                          />
                          {Number(item.catalogEstimateValue || 0) > 0 && (
                            <span className="block text-[8.5px] text-amber-400 font-mono text-right mt-0.5">
                              Master: ₹{formatIndianCurrency(item.catalogEstimateValue)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col items-center">
                          <label className="block text-[8px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wider text-center">Image</label>
                          {item.imageUrl ? (
                            <div className="relative group rounded-md overflow-hidden border border-slate-700 bg-slate-950 w-14 h-12">
                              <img
                                src={getImageUrl(item.imageUrl)}
                                alt="collateral"
                                className="w-full h-full object-cover"
                              />
                              {isEditMode && (
                                <button
                                  type="button"
                                  onClick={() => handleRowChange(idx, 'imageUrl', '')}
                                  className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400 transition-opacity"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            isEditMode ? (
                              <label className="flex flex-col items-center justify-center p-1 bg-slate-900 border border-dashed border-slate-700 hover:border-primary-500 rounded-md cursor-pointer transition-colors w-14 h-12">
                                <Upload className="h-3.5 w-3.5 text-primary-400" />
                                <span className="text-[8px] text-slate-400">Upload</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleItemImageUpload(idx, e.target.files[0])}
                                  className="hidden"
                                />
                              </label>
                            ) : (
                              <div className="flex items-center justify-center border border-slate-800 bg-slate-900/40 rounded-md w-14 h-12 text-slate-500 text-[8px]">
                                No Img
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-855">
              <button
                type="button"
                onClick={handleAddItemRow}
                tabIndex={0}
                className="flex items-center space-x-1.5 px-3 py-1 bg-primary-600 hover:bg-primary-500 text-white rounded-md text-xs font-bold transition-all shadow-md"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Group / Item</span>
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: Deal Financial Parameters & Actions (col-span-5) */}
          <div className="lg:col-span-5 glass-panel p-3.5 rounded-2xl border border-slate-800 space-y-2.5 text-xs">
            <div className="border-b border-slate-855 pb-1.5">
              <h3 className="text-xs font-bold text-slate-350 uppercase tracking-wider">Deal Financial Parameters</h3>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="col-span-2">
                <div className="flex justify-between items-center mb-0.5">
                  <label className="block text-slate-400 font-semibold text-[10px]">Deal Amount : *</label>
                  {form.totalValue > 0 && (
                    <span className="text-[10px] text-amber-400 font-mono font-bold">
                      Max: ₹{formatIndianCurrency(form.totalValue)}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={false}
                  value={form.dealAmount === 0 ? '' : form.dealAmount}
                  onChange={(e) => {
                    const cleanVal = sanitizeNumericInput(e.target.value);
                    const numVal = Number(cleanVal || 0);
                    const maxAllowed = Number(form.totalValue || 0);
                    if (maxAllowed > 0 && numVal > maxAllowed) {
                      triggerToast(`Deal Amount cannot exceed Jewellery Value (₹${formatIndianCurrency(maxAllowed)}). Kam ka hi amount dalein.`, 'error');
                      handleFinancialChange('dealAmount', maxAllowed);
                      return;
                    }
                    handleFinancialChange('dealAmount', cleanVal);
                  }}
                  onBlur={() => {
                    const maxVal = Number(form.totalValue || 0);
                    const curVal = Number(form.dealAmount || 0);
                    if (maxVal > 0 && curVal > maxVal) {
                      triggerToast(`Deal Amount capped at ₹${formatIndianCurrency(maxVal)}`, 'error');
                      handleFinancialChange('dealAmount', maxVal);
                    }
                  }}
                  placeholder="Enter deal amount"
                  className={`w-full py-1 px-2.5 h-7.5 bg-slate-900 border rounded-md text-xs font-mono font-bold placeholder-slate-600 focus:outline-none ${
                    form.totalValue > 0 && Number(form.dealAmount || 0) > Number(form.totalValue)
                      ? 'border-rose-500 text-rose-400'
                      : 'border-slate-800 text-emerald-400'
                  }`}
                />
                {form.totalValue > 0 && Number(form.dealAmount || 0) > Number(form.totalValue) && (
                  <span className="text-[9px] text-rose-400 block mt-0.5 font-semibold">
                    Amount cannot exceed ₹{formatIndianCurrency(form.totalValue)} (Kam ka hi amount deal hoga)
                  </span>
                )}
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-0.5 text-[10px]">Int. Rate/Mnth % :</label>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={false}
                  value={form.interestRatePerMonth === 0 ? '' : form.interestRatePerMonth}
                  onChange={(e) => handleFinancialChange('interestRatePerMonth', sanitizeNumericInput(e.target.value))}
                  placeholder="e.g. 2"
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 font-mono placeholder-slate-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-0.5 text-[10px]">Int. Amt/Mnth :</label>
                <input
                  type="text"
                  disabled
                  value={form.interestAmountPerMonth?.toFixed(2)}
                  className="w-full py-0.5 px-2 h-7 bg-slate-955 border border-slate-850 rounded-md text-xs text-amber-400 font-mono text-right font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-0.5 text-[10px]">Return Period : *</label>
                <div className="flex items-center space-x-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={false}
                    value={form.returnPeriodMonths === 0 ? '' : form.returnPeriodMonths}
                    onChange={(e) => handleFinancialChange('returnPeriodMonths', sanitizeNumericInput(e.target.value))}
                    placeholder="e.g. 12"
                    className="flex-1 py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 font-mono focus:outline-none"
                  />
                  <span className="text-slate-400 font-semibold text-[10px]">Month</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-0.5 text-[10px]">Cash/Bank :</label>
                <select
                  disabled={false}
                  value={form.payMode}
                  onChange={(e) => setForm({ ...form, payMode: e.target.value })}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-200 focus:outline-none"
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank Partner</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-0.5 text-[10px]">Cheque No. :</label>
                <input
                  type="text"
                  disabled={!isEditMode || form.payMode === 'cash'}
                  value={form.chequeNo}
                  onChange={(e) => setForm({ ...form, chequeNo: e.target.value })}
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 font-mono disabled:opacity-30 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-0.5 text-[10px]">Location :</label>
                <input
                  type="text"
                  disabled={false}
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Vault location tag"
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-100 focus:outline-none"
                />
              </div>

              <div className="col-span-2 md:col-span-3">
                <label className="block text-amber-400 font-semibold mb-0.5 text-[10px] flex items-center justify-between">
                  <span>Deal Remarks / Special Notes :</span>
                  <span className="text-[9px] text-slate-500 font-normal">Shows during Transaction</span>
                </label>
                <input
                  type="text"
                  disabled={false}
                  value={form.remarks || ''}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="e.g. 2 Gold Bangles, customer special note, condition..."
                  className="w-full py-0.5 px-2 h-7 bg-slate-900 border border-slate-800 focus:border-amber-400 rounded-md text-xs text-amber-200 placeholder-slate-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Action Buttons Anchored to Bottom Right */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-850 pt-3 no-print">
              <button
                id="toolbar-save-button"
                type="button"
                disabled={isSaving}
                onClick={handleSaveDeal}
                className={`flex items-center gap-1.5 px-4 py-2 text-white rounded-lg text-xs font-bold shadow-md transition-all cursor-pointer ${
                  isSaving
                    ? 'opacity-60 cursor-not-allowed bg-slate-700'
                    : form._id
                      ? 'bg-amber-600 hover:bg-amber-500 font-extrabold ring-1 ring-amber-400'
                      : 'bg-primary-600 hover:bg-primary-500'
                }`}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving Deal...</span>
                  </>
                ) : (
                  <>
                    {form._id ? <Edit3 className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{form._id ? 'Update Deal' : 'Save Deal'}</span>
                  </>
                )}
              </button>

              <button
                id="toolbar-print-button"
                type="button"
                onClick={handleDealPrint}
                disabled={!form._id}
                className="flex items-center gap-1.5 px-4 py-2 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-xs font-bold shadow-md disabled:opacity-40 transition-all"
                title={!form._id ? 'Save the deal first to print' : 'Print / Export PDF'}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>

              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={handleDeleteDeal}
                  disabled={isEditMode || !form._id}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold shadow-md disabled:opacity-40 transition-all"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Company clock footer panel (hidden on mobile to prevent overlap) */}
        <div className="hidden md:grid mt-8 border-t border-slate-850 pt-6 grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-500 font-sans no-print">
          <div>
            <p className="font-bold text-slate-350 uppercase tracking-wider">{companyDetails?.name || 'INDRAVIAJY ENT & JWELLERY-JIJI'}</p>
            <p className="text-slate-450">{companyDetails?.address || 'BORI'}</p>
          </div>
          <div className="md:text-right space-y-0.5 font-sans">
            <p>
              Date :{' '}
              <span className="font-semibold text-slate-400">
                {time.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </p>
            <p>
              Day :{' '}
              <span className="font-semibold text-slate-400">{time.toLocaleDateString('en-US', { weekday: 'long' })}</span>
            </p>
            <p>
              Time :{' '}
              <span className="font-mono text-amber-500/80 font-bold">{time.toLocaleTimeString()}</span>
            </p>
          </div>
        </div>
      </div>

      {/* QUICK ADD CUSTOMER MODAL */}
      {showCustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 glass-panel rounded-2xl border border-slate-850 shadow-2xl">
            <div className="flex justify-between items-center mb-4 border-b border-slate-850 pb-2">
              <h3 className="text-base font-bold text-slate-200">Quick Add Borrower</h3>
              <button onClick={() => setShowCustModal(false)} className="text-slate-400 hover:text-slate-250">
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <form onSubmit={handleQuickCreateCust} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Borrower Name *</label>
                <input
                  type="text"
                  required
                  value={newCustForm.name}
                  onChange={(e) => setNewCustForm({ ...newCustForm, name: e.target.value })}
                  placeholder="Full name"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Father's / Husband's Name</label>
                <input
                  type="text"
                  value={newCustForm.fatherHusbandName || ''}
                  onChange={(e) => setNewCustForm({ ...newCustForm, fatherHusbandName: e.target.value })}
                  placeholder="Father's or husband's name"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Mobile No</label>
                <input
                  type="text"
                  value={newCustForm.mobile}
                  onChange={(e) => setNewCustForm({ ...newCustForm, mobile: e.target.value })}
                  placeholder="Mobile"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-lg"
              >
                Save Profile
              </button>
            </form>
          </div>
        </div>
      )}

      {/* QUICK CREATE CATALOG ITEM MODAL */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 glass-panel rounded-2xl border border-slate-855 shadow-2xl">
            <div className="flex justify-between items-center mb-4 border-b border-slate-850 pb-2">
              <h3 className="text-base font-bold text-slate-200">Create Catalog Item</h3>
              <button onClick={() => setShowItemModal(false)} className="text-slate-400 hover:text-slate-255">
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <form onSubmit={handleQuickCreateItem} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  value={newItemForm.itemName}
                  onChange={(e) => setNewItemForm({ ...newItemForm, itemName: e.target.value })}
                  placeholder="Item name"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Metal Group *</label>
                <select
                  required
                  value={newItemForm.groupId}
                  onChange={(e) => setNewItemForm({ ...newItemForm, groupId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-355 focus:outline-none"
                >
                  <option value="">Select group...</option>
                  {groups.map(g => (
                    <option key={g._id} value={g._id}>{g.groupName}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-lg"
              >
                Create Item
              </button>
            </form>
          </div>
        </div>
      )}

      {/* QUICK CREATE METAL GROUP MODAL */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 glass-panel rounded-2xl border border-slate-855 shadow-2xl">
            <div className="flex justify-between items-center mb-4 border-b border-slate-850 pb-2">
              <h3 className="text-base font-bold text-slate-200">Create Metal Group</h3>
              <button onClick={() => setShowGroupModal(false)} className="text-slate-400 hover:text-slate-255">
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <form onSubmit={handleQuickCreateGroup} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Group Name *</label>
                <input
                  type="text"
                  required
                  value={newGroupForm.groupName}
                  onChange={(e) => setNewGroupForm({ ...newGroupForm, groupName: e.target.value })}
                  placeholder="e.g. Gold 22k, Silver 925"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">Default Rate per gram (optional)</label>
                <input
                  type="number"
                  step="0.01"
                  value={newGroupForm.defaultRate || ''}
                  onChange={(e) => setNewGroupForm({ ...newGroupForm, defaultRate: parseFloat(e.target.value) || 0 })}
                  placeholder="e.g. 6200"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-lg"
              >
                Create Group
              </button>
            </form>
          </div>
        </div>
      )}

      {/* FIND / EDIT / COPY DEAL MODAL */}
      {(showCopyModal || showDealLookupModal) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg p-6 glass-panel rounded-2xl border border-slate-850 shadow-2xl">
            <div className="flex justify-between items-center mb-4 border-b border-slate-855 pb-2">
              <div>
                <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Search className="h-4 w-4 text-amber-400" />
                  <span>Find &amp; Edit Deal / Copy Deal</span>
                </h3>
                <p className="text-[11px] text-slate-400">Search past deals to edit in-place or copy to a new deal</p>
              </div>
              <button 
                onClick={() => { setShowCopyModal(false); setShowDealLookupModal(false); }} 
                className="text-slate-400 hover:text-[#1a1208] p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="relative mb-3">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Search className="h-4 w-4" />
              </div>
              <input
                type="text"
                autoFocus
                value={dealLookupSearch || copySearchQuery}
                onChange={(e) => {
                  setDealLookupSearch(e.target.value);
                  setCopySearchQuery(e.target.value);
                }}
                placeholder="Search by Deal #, Customer Name, Father's Name, Mobile..."
                className="w-full pl-10 pr-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2 divide-y divide-slate-850/50 pr-1">
              {deals
                .filter(d => {
                  const q = (dealLookupSearch || copySearchQuery).toLowerCase();
                  if (!q) return true;
                  return (
                    String(d.dealNo).toLowerCase().includes(q) || 
                    String(d.refNo || '').toLowerCase().includes(q) || 
                    d.customerId?.name?.toLowerCase().includes(q) ||
                    d.customerId?.fatherHusbandName?.toLowerCase().includes(q) ||
                    d.customerId?.mobile?.toLowerCase().includes(q) ||
                    (d.customerId?.idProofNumber && d.customerId.idProofNumber.toLowerCase().includes(q))
                  );
                })
                .map(d => (
                  <div
                    key={d._id}
                    className="pt-2 flex flex-wrap justify-between items-center gap-2 hover:bg-slate-900/40 p-2 rounded-lg"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-100">{d.customerId?.name || '—'}</span>
                        {d.customerId?.fatherHusbandName && (
                          <span className="text-[10px] text-amber-400/90 font-medium">S/o: {d.customerId.fatherHusbandName}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                        <span className="font-mono text-amber-400 font-bold">Deal #{d.dealNo}</span>
                        <span>•</span>
                        <span className="font-mono text-emerald-400 font-bold">₹{formatIndianCurrency(d.dealAmount)}</span>
                        <span>•</span>
                        <span>{d.dealDate ? new Date(d.dealDate).toLocaleDateString('en-IN') : ''}</span>
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${d.status === 'settled' ? 'bg-slate-800 text-slate-400' : 'bg-emerald-950/60 text-emerald-400'}`}>
                          {d.status || 'active'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectDealForEdit(d._id)}
                        className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-black font-extrabold rounded-md text-[11px] shadow-sm flex items-center space-x-1 cursor-pointer"
                        title="Edit this deal in-place (updates the existing deal)"
                      >
                        <Edit3 className="h-3 w-3 text-black stroke-[2.5]" />
                        <span>Edit Deal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyDeal(d._id)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-md text-[11px] border border-slate-700 flex items-center space-x-1 cursor-pointer"
                        title="Copy items into a fresh deal"
                      >
                        <Copy className="h-3 w-3 text-slate-300" />
                        <span>Copy as New</span>
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={confirmDeleteOpen}
        title="Delete Deal"
        message="Are you sure you want to delete this deal master record?"
        onConfirm={handleConfirmDeleteDeal}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      {/* DEAL SAVED / PRINT VOUCHER MODAL */}
      {showDealPrintModal && dealPrintModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 animate-fade-in no-print">
          <div className="w-full max-w-4xl bg-slate-950 border-2 border-amber-500/50 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex justify-between items-center px-4 sm:px-6 py-3.5 bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 border-b border-amber-500/30">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <Printer className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>Girvi Deal Voucher</span>
                    <span className="text-xs font-mono bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded">
                      #{dealPrintModalData.deal?.dealNo}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">Review &amp; print voucher. Click close (X) when finished.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={dealPdfBusy}
                  onClick={() => prepareDealPdfSnapshot(dealPrintModalData, true)}
                  className="px-3 py-1.5 bg-[#14532d] hover:bg-[#166534] text-white border border-[#14532d] font-black rounded-lg text-xs flex items-center space-x-1.5 shadow transition-all cursor-pointer disabled:opacity-60"
                  title="Download PDF to Phone / Computer"
                >
                  <Download className="h-4 w-4" />
                  <span>{dealPdfBusy ? 'Preparing...' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={dealPdfBusy}
                  onClick={() => handlePrintDealVoucher(dealPrintModalData)}
                  className="px-3 py-1.5 bg-[#1a1208] hover:bg-[#33281b] text-white border border-[#1a1208] font-black rounded-lg text-xs flex items-center space-x-1.5 shadow transition-all cursor-pointer disabled:opacity-60"
                  title="Print to WiFi / Network / USB Printer"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseDealPrintModal}
                  className="p-1.5 text-[#1a1208] bg-white hover:bg-[#f5ede0] border border-[#bfae9a] rounded-lg transition-colors cursor-pointer"
                  title="Close (Cut)"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Content - Scrollable Printable Voucher Sheet */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-900/60">
              <div id="deal-receipt-pdf-content" className="bg-white text-black p-4 sm:p-5 rounded-xl shadow-lg border border-gray-300 text-[11px] font-sans max-w-3xl mx-auto">
                {/* Top Row: Deal No (Right Side — No Company Heading) */}
                <div className="flex justify-end items-center gap-2 border-b-2 border-black pb-2 mb-3">
                  {dealPrintModalData.deal?.pageNo && (
                    <div className="border-2 border-black px-2 py-0.5 font-mono text-xs font-black text-black bg-white">
                      Pg. {dealPrintModalData.deal.pageNo}
                    </div>
                  )}
                  <div className="border-2 border-black px-3 py-0.5 text-center bg-[#faf7f0]">
                    <span className="text-[8px] block font-bold uppercase text-gray-700">DEAL NO</span>
                    <h2 className="text-base font-black uppercase text-black font-mono leading-tight">#{dealPrintModalData.deal?.dealNo}</h2>
                  </div>
                </div>

                {/* Borrower & Pledge Grid */}
                <div className="grid grid-cols-2 gap-3 border border-black p-3 rounded-lg bg-gray-50/70 mb-3 text-[11px]">
                  <div className="space-y-0.5">
                    <div className="font-bold text-[9px] uppercase tracking-wider text-gray-600 border-b border-gray-300 pb-0.5 mb-1">BORROWER DETAILS (ऋणी विवरण)</div>
                    <p className="font-black text-sm text-black">{dealPrintModalData.deal?.customerId?.name || '—'}</p>
                    {dealPrintModalData.deal?.customerId?.fatherHusbandName && (
                      <p className="text-gray-800">S/o, W/o: <strong>{dealPrintModalData.deal.customerId.fatherHusbandName}</strong></p>
                    )}
                    <p className="text-gray-700 font-mono text-[10.5px]">
                      Customer ID: <strong>#{dealPrintModalData.deal?.customerId?.customerCode || (dealPrintModalData.deal?.customerId?._id ? dealPrintModalData.deal.customerId._id.slice(-6) : '')}</strong>
                    </p>
                    {dealPrintModalData.deal?.customerId?.idProofNumber && (
                      <p className="text-black font-mono text-[10.5px]">
                        {getCustomerIdLabel(dealPrintModalData.deal?.customerId)}: <strong>{dealPrintModalData.deal.customerId.idProofNumber}</strong>
                      </p>
                    )}
                    <p className="text-gray-700">{dealPrintModalData.deal?.customerId?.address || ''}{dealPrintModalData.deal?.customerId?.city ? `, ${dealPrintModalData.deal.customerId.city}` : ''}</p>
                    <p className="text-gray-900 font-mono font-bold">Mobile: {dealPrintModalData.deal?.customerId?.mobile || '-'}</p>
                    {dealPrintModalData.deal?.refNo && (
                      <p className="text-black font-mono pt-0.5">Reference: <strong>{dealPrintModalData.deal.refNo}</strong></p>
                    )}
                    {dealPrintModalData.deal?.remarks && (
                      <p className="text-black italic">Remarks: <strong>{dealPrintModalData.deal.remarks}</strong></p>
                    )}
                    {dealPrintModalData.deal?.pageNo && (
                      <p className="text-black font-mono">Pg.: <strong>{dealPrintModalData.deal.pageNo}</strong></p>
                    )}
                  </div>

                  <div className="space-y-0.5 border-l border-gray-300 pl-3">
                    <div className="font-bold text-[9px] uppercase tracking-wider text-gray-600 border-b border-gray-300 pb-0.5 mb-1">PLEDGE &amp; FINANCIALS (ऋण विवरण)</div>
                    <p className="text-black font-bold text-xs">
                      Deal Date: <span className="font-mono">{dealPrintModalData.deal?.dealDate ? new Date(dealPrintModalData.deal.dealDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</span>
                    </p>
                    <p className="text-black font-black text-sm">Loan Amount: ₹{formatIndianCurrency(dealPrintModalData.deal?.dealAmount)}</p>
                    <p className="text-gray-800">Monthly Interest Rate: <strong>{dealPrintModalData.deal?.interestRatePerMonth}% / month</strong></p>
                    <p className="text-gray-800">Monthly Interest: <strong>₹{formatIndianCurrency(dealPrintModalData.deal?.interestAmountPerMonth)} / mo</strong></p>
                    <p className="text-gray-800">Return Period: <strong>{dealPrintModalData.deal?.returnPeriodMonths || 12} Months</strong></p>
                  </div>
                </div>

                {/* Collateral Table (with Rate column) */}
                <div className="mb-2">
                  <div className="font-bold text-[9.5px] uppercase tracking-wider text-gray-700 mb-1">PLEDGED ITEMS (गिरवी रखे आभूषण)</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse border border-black text-[10px] font-mono">
                      <thead>
                        <tr className="bg-gray-100 border-b border-black text-black font-bold">
                          <th className="p-1 border-r border-black text-center w-[4%] font-sans">#</th>
                          <th className="p-1 border-r border-black w-[11%] font-sans">Metal</th>
                          <th className="p-1 border-r border-black w-[24%] font-sans">Item Name</th>
                          <th className="p-1 border-r border-black text-right w-[6%] font-sans">Pcs</th>
                          <th className="p-1 border-r border-black text-right w-[10%] font-sans">Gross Wt</th>
                          <th className="p-1 border-r border-black text-right w-[10%] font-sans">Less Wt</th>
                          <th className="p-1 border-r border-black text-right w-[10%] font-sans">Net Wt</th>
                          <th className="p-1 border-r border-black text-right w-[11%] font-sans">Rate</th>
                          <th className="p-1 text-right w-[14%] font-sans">Est. Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(dealPrintModalData.deal?.items || []).map((it, idx) => (
                          <tr key={idx} className="border-b border-gray-300">
                            <td className="p-1 border-r border-black text-center">{idx + 1}</td>
                            <td className="p-1 border-r border-black font-sans">{it.metalType || it.groupId?.groupName || '-'}</td>
                            <td className="p-1 border-r border-black font-sans font-semibold">{it.itemName || ''}</td>
                            <td className="p-1 border-r border-black text-right">{it.pcs || 1}</td>
                            <td className="p-1 border-r border-black text-right">{Number(it.grossWeight || 0).toFixed(3)}g</td>
                            <td className="p-1 border-r border-black text-right">{Number(it.lessWeight || 0).toFixed(3)}g</td>
                            <td className="p-1 border-r border-black text-right font-bold">{Number(it.netWeight || 0).toFixed(3)}g</td>
                            <td className="p-1 border-r border-black text-right">{it.rate ? `₹${formatIndianCurrency(it.rate)}` : '—'}</td>
                            <td className="p-1 text-right font-bold">₹{formatIndianCurrency(it.estimatedValue || 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-100 font-bold border-t border-black text-black">
                          <td colSpan="3" className="p-1 border-r border-black text-right font-sans uppercase">Total:</td>
                          <td className="p-1 border-r border-black text-right">
                            {(dealPrintModalData.deal?.items || []).reduce((s, i) => s + Number(i.pcs || 0), 0)}
                          </td>
                          <td className="p-1 border-r border-black text-right">
                            {(dealPrintModalData.deal?.items || []).reduce((s, i) => s + Number(i.grossWeight || 0), 0).toFixed(3)}g
                          </td>
                          <td className="p-1 border-r border-black text-right"></td>
                          <td className="p-1 border-r border-black text-right">
                            {(dealPrintModalData.deal?.items || []).reduce((s, i) => s + Number(i.netWeight || 0), 0).toFixed(3)}g
                          </td>
                          <td className="p-1 border-r border-black"></td>
                          <td className="p-1 text-right font-bold text-black">
                            ₹{formatIndianCurrency((dealPrintModalData.deal?.items || []).reduce((s, i) => s + Number(i.estimatedValue || 0), 0))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Signatures */}
                <div className="flex justify-between items-center pt-5 mt-3">
                  <div className="w-[38%] text-center border-t border-black pt-1 font-semibold text-[10px]">
                    Borrower Signature (ऋणी हस्ताक्षर)
                  </div>
                  <div className="w-[38%] text-center border-t border-black pt-1 font-semibold text-[10px]">
                    For {dealPrintModalData.company?.name || companyDetails?.name || 'Authorized Signatory'}
                  </div>
                </div>

                {/* Dashed Tear-Off Line & Customer Copy Slip */}
                <div className="mt-4 mb-2 border-t border-dashed border-black relative text-center">
                  <span className="relative -top-2.5 bg-white px-2 text-[9px] font-bold text-black">
                    ✂ Customer Copy — यहाँ से फाड़कर ग्राहक को दें ✂
                  </span>
                </div>
                <div className="border-2 border-black p-2.5 rounded bg-[#fcfbf7]">
                  <div className="flex justify-between items-center border-b border-gray-400 pb-1 mb-1.5 text-[10px] font-black uppercase text-black">
                    <span>Customer Deal Details (ग्राहक विवरण)</span>
                    <span className="font-mono">Deal #{dealPrintModalData.deal?.dealNo}{dealPrintModalData.deal?.pageNo ? ` | Pg. ${dealPrintModalData.deal.pageNo}` : ''}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-[10.5px]">
                    <div>
                      <span className="block text-[8px] uppercase font-bold text-gray-600">Name</span>
                      <span className="font-black text-black">{dealPrintModalData.deal?.customerId?.name || '-'}</span>
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase font-bold text-gray-600">Customer Code</span>
                      <span className="font-black font-mono text-black">
                        #{dealPrintModalData.deal?.customerId?.customerCode || (dealPrintModalData.deal?.customerId?._id ? dealPrintModalData.deal.customerId._id.slice(-6) : '-')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase font-bold text-gray-600">Phone No.</span>
                      <span className="font-black font-mono text-black">{dealPrintModalData.deal?.customerId?.mobile || '-'}</span>
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase font-bold text-gray-600">Deal Date</span>
                      <span className="font-black font-mono text-black">
                        {dealPrintModalData.deal?.dealDate ? new Date(dealPrintModalData.deal.dealDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="block text-[8px] uppercase font-bold text-gray-600">Deal Amount</span>
                      <span className="font-black font-mono text-sm text-black">₹{formatIndianCurrency(dealPrintModalData.deal?.dealAmount)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap justify-between items-center gap-2 px-4 sm:px-6 py-3 bg-[#f5ede0] border-t border-[#bfae9a]">
              <span className="text-xs text-[#524434] font-medium">
                Phone par <strong>Download PDF</strong> ya <strong>Print Receipt</strong> (Chrome link) use karein.
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={dealPdfBusy}
                  onClick={() => prepareDealPdfSnapshot(dealPrintModalData, true)}
                  className="px-4 py-2 bg-[#14532d] hover:bg-[#166534] text-white border border-[#14532d] font-black rounded-xl text-xs flex items-center space-x-1.5 shadow cursor-pointer disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  <span>{dealPdfBusy ? 'Preparing...' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={dealPdfBusy}
                  onClick={() => handlePrintDealVoucher(dealPrintModalData)}
                  className="px-4 py-2 bg-[#1a1208] hover:bg-[#33281b] text-white border border-[#1a1208] font-black rounded-xl text-xs flex items-center space-x-1.5 shadow cursor-pointer disabled:opacity-60"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseDealPrintModal}
                  className="px-4 py-2 bg-white hover:bg-[#eaddcd] text-[#1a1208] border border-[#bfae9a] font-bold rounded-xl text-xs flex items-center space-x-1 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                  <span>Close &amp; Next Deal</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <MobilePrintSheet
        isOpen={Boolean(mobilePrintSheet)}
        data={mobilePrintSheet}
        onClose={() => setMobilePrintSheet(null)}
      />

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

export default DealMaster;
