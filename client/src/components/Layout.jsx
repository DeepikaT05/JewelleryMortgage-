import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import { formatIndianCurrency } from '../utils/format';
import { 
  LayoutDashboard, 
  Users, 
  Settings, 
  FileText, 
  Coins, 
  ArrowLeftRight, 
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeft,
  TrendingUp, 
  Database, 
  Briefcase,
  LogOut,
  Building,
  ChevronDown,
  Menu,
  X,
  Plus,
  Trash2,
  Printer,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Layers,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Edit3
} from 'lucide-react';

const Layout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('currentUser');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('currentUser');
    return token && savedUser ? false : true;
  });
  const [companyDetails, setCompanyDetails] = useState(() => {
    try {
      const saved = localStorage.getItem('companyDetails');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const handleCompanyUpdated = () => {
      try {
        const saved = localStorage.getItem('companyDetails');
        if (saved) {
          setCompanyDetails(JSON.parse(saved));
        }
      } catch (e) {
        console.error(e);
      }
    };
    window.addEventListener('companyDetailsUpdated', handleCompanyUpdated);
    return () => window.removeEventListener('companyDetailsUpdated', handleCompanyUpdated);
  }, []);

  const [companies, setCompanies] = useState(() => {
    try {
      const saved = localStorage.getItem('companies');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [time, setTime] = useState(new Date());
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  // --- LEDGER MODAL SYSTEM STATES ---
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [ledgers, setLedgers] = useState([]);
  const [selectedLedgerId, setSelectedLedgerId] = useState('');
  const [ledgerTransactions, setLedgerTransactions] = useState([]);
  const [ledgerTxActiveIndex, setLedgerTxActiveIndex] = useState(0);
  const [ledgerSubTab, setLedgerSubTab] = useState('details'); // Default to details for full ledger statements
  const [statementSummary, setStatementSummary] = useState({ openingBalance: 0, totalAdd: 0, totalDeduct: 0, closingBalance: 0 });
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showTxForm, setShowTxForm] = useState(false);
  const [showEditVoucherModal, setShowEditVoucherModal] = useState(false);
  const [editVoucherForm, setEditVoucherForm] = useState({
    id: '',
    txId: '',
    isOperation: false,
    voucherNo: '',
    voucherType: 'receipt',
    date: new Date().toISOString().split('T')[0],
    category: '',
    accountId: '',
    amount: '',
    partyName: '',
    remarks: '',
    saving: false
  });
  const [isPrintLedgerHovered, setIsPrintLedgerHovered] = useState(false);
  const [detailSearchQuery, setDetailSearchQuery] = useState('');
  const detailSearchInputRef = useRef(null);

  // Auto-focus search input when opening detailed statements
  useEffect(() => {
    if (showLedgerModal && ledgerSubTab === 'details') {
      const timer = setTimeout(() => {
        detailSearchInputRef.current?.focus();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [showLedgerModal, ledgerSubTab]);

  const getFYStartDate = () => {
    const now = new Date();
    const year = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
    return `${year}-04-01`;
  };
  const [detailFromDate, setDetailFromDate] = useState(getFYStartDate);
  const [detailToDate, setDetailToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [detailFilterPeriod, setDetailFilterPeriod] = useState('fy'); // 'fy' | 'month' | 'today' | 'all' | 'custom'

  // Filtered transactions for Detailed Statement type-search
  const filteredLedgerTransactions = useMemo(() => {
    if (!ledgerTransactions || ledgerTransactions.length === 0) return [];
    const q = detailSearchQuery.trim().toLowerCase();
    if (!q) return ledgerTransactions;
    return ledgerTransactions.filter(t => {
      const dealNo = String(t.dealNo || '').toLowerCase();
      const trnNo = String(t.transactionNo || '').toLowerCase();
      const refNo = String(t.refNo || '').toLowerCase();
      const party = String(t.partyName || '').toLowerCase();
      const phone = String(t.partyPhone || '').toLowerCase();
      const station = String(t.partyStation || '').toLowerCase();
      const narration = String(t.particulars || t.remarks || '').toLowerCase();
      const voucherType = String(t.voucherType || '').toLowerCase();
      const type = String(t.type || '').toLowerCase();
      const amt = String(t.amount || '');
      const date = t.date ? new Date(t.date).toLocaleDateString('en-IN') : '';

      return (
        dealNo.includes(q) ||
        trnNo.includes(q) ||
        refNo.includes(q) ||
        party.includes(q) ||
        phone.includes(q) ||
        station.includes(q) ||
        narration.includes(q) ||
        voucherType.includes(q) ||
        type.includes(q) ||
        amt.includes(q) ||
        date.includes(q)
      );
    });
  }, [ledgerTransactions, detailSearchQuery]);

  // Forms
  const [newAccForm, setNewAccForm] = useState({ name: '', group: 'cash', customGroup: '', openingBalance: 0 });
  const [newTxForm, setNewTxForm] = useState({ date: new Date().toISOString().split('T')[0], type: 'add', amount: '', remarks: '' });
  
  const [editingAccId, setEditingAccId] = useState(null);
  const [editAccForm, setEditAccForm] = useState({ name: '', group: 'cash', customGroup: '', openingBalance: 0 });

  // --- CTRL + L GLOBAL MARG-STYLE LEDGER LOOKUP SYSTEM STATES ---
  const [showCtrlLLookup, setShowCtrlLLookup] = useState(false);
  const [ctrlLStep, setCtrlLStep] = useState('list'); // 'list' | 'datePrompt' | 'statement'
  const [ctrlLSearchQuery, setCtrlLSearchQuery] = useState('');
  const [ctrlLActiveIndex, setCtrlLActiveIndex] = useState(0);
  const [allCombinedLedgers, setAllCombinedLedgers] = useState([]);
  const [ctrlLLoading, setCtrlLLoading] = useState(false);
  const ctrlLSearchInputRef = useRef(null);

  useEffect(() => {
    if (showCtrlLLookup && ctrlLStep === 'list') {
      const timer = setTimeout(() => {
        ctrlLSearchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [showCtrlLLookup, ctrlLStep]);

  // Active ledger item for statement
  const [selectedLedgerItem, setSelectedLedgerItem] = useState(null);

  // Admin Ledger Modification (Name / No. Correction) Modal
  const [showModifyLedgerModal, setShowModifyLedgerModal] = useState(false);
  const [modifyLedgerSaving, setModifyLedgerSaving] = useState(false);
  const [modifyLedgerForm, setModifyLedgerForm] = useState({
    id: '',
    target: '',
    name: '',
    code: '',
    mobile: '',
    address: '',
    area: '',
    group: '',
    openingBalance: 0
  });

  const isAdminUser = currentUser?.role === 'admin' || currentUser?.role === 'super admin';

  const handleOpenModifyLedger = (item) => {
    if (!item || !item.rawId || !isAdminUser) return;
    setModifyLedgerForm({
      id: item.rawId,
      target: item.target,
      name: item.name || '',
      code: (item.code || '').replace(/^#/, ''),
      mobile: item.mobile || '',
      address: item.address || '',
      area: item.area || '',
      group: item.group || 'general',
      openingBalance: Number(item.opening || 0)
    });
    setShowModifyLedgerModal(true);
  };

  const handleSaveModifyLedger = async (e) => {
    e.preventDefault();
    if (!modifyLedgerForm.name.trim()) {
      alert('Ledger Name cannot be empty');
      return;
    }
    setModifyLedgerSaving(true);
    try {
      if (modifyLedgerForm.target === 'customer') {
        await axios.put(`/api/customers/${modifyLedgerForm.id}`, {
          name: modifyLedgerForm.name.trim(),
          mobile: modifyLedgerForm.mobile.trim(),
          customerCode: modifyLedgerForm.code ? Number(modifyLedgerForm.code) || modifyLedgerForm.code : undefined,
          address: modifyLedgerForm.address.trim(),
          area: modifyLedgerForm.area.trim()
        });
      } else if (modifyLedgerForm.target === 'bankLedger') {
        await axios.put(`/api/ledgers/${modifyLedgerForm.id}`, {
          name: modifyLedgerForm.name.trim(),
          group: modifyLedgerForm.group,
          openingBalance: Number(modifyLedgerForm.openingBalance || 0)
        });
      } else if (modifyLedgerForm.target === 'customerGroup') {
        await axios.put(`/api/customer-groups/${modifyLedgerForm.id}`, {
          groupName: modifyLedgerForm.name.trim(),
          groupCode: modifyLedgerForm.code.trim(),
          description: modifyLedgerForm.area.trim()
        });
      } else if (modifyLedgerForm.target === 'supplier') {
        await axios.put(`/api/suppliers/${modifyLedgerForm.id}`, {
          name: modifyLedgerForm.name.trim(),
          mobile: modifyLedgerForm.mobile.trim(),
          address: modifyLedgerForm.address.trim()
        });
      }
      setShowModifyLedgerModal(false);
      await fetchCombinedLedgersList();
      fetchLedgers();
    } catch (err) {
      console.error('Error modifying ledger:', err);
      alert(err.response?.data?.message || 'Error updating ledger details');
    } finally {
      setModifyLedgerSaving(false);
    }
  };

  // Date Range Prompt States (Screen 2)
  const getFYStart = () => {
    const now = new Date();
    const year = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
    return `${year}-04-01`;
  };
  const [ctrlLFromDate, setCtrlLFromDate] = useState(getFYStart);
  const [ctrlLToDate, setCtrlLToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [datePromptActiveBtn, setDatePromptActiveBtn] = useState(0); // 0: Ledger, 1: Monthly, 2: Daily, 3: Cancel

  // Statement Data States (Screen 3)
  const [ctrlLStatement, setCtrlLStatement] = useState([]);
  const [ctrlLSummary, setCtrlLSummary] = useState({ opening: 0, totalReceipt: 0, totalPayment: 0, closing: 0 });
  const [ctrlLStatementIndex, setCtrlLStatementIndex] = useState(0);
  const [ctrlLStatementLoading, setCtrlLStatementLoading] = useState(false);

  const fetchCombinedLedgersList = async () => {
    setCtrlLLoading(true);
    try {
      const [custRes, groupRes, bankRes, suppRes, dealsRes, txsRes] = await Promise.all([
        axios.get('/api/customers?limit=1000').catch(() => ({ data: { customers: [] } })),
        axios.get('/api/customer-groups').catch(() => ({ data: [] })),
        axios.get('/api/ledgers').catch(() => ({ data: [] })),
        axios.get('/api/suppliers').catch(() => ({ data: [] })),
        axios.get('/api/deals?limit=2000').catch(() => ({ data: { deals: [] } })),
        axios.get('/api/transactions?limit=2000').catch(() => ({ data: { transactions: [] } }))
      ]);

      const allDeals = dealsRes.data.deals || dealsRes.data || [];
      const allTxs = txsRes.data.transactions || txsRes.data || [];

      const custItems = (custRes.data.customers || []).map(c => {
        const custDeals = allDeals.filter(d => (d.customerId?._id || d.customerId) === c._id);
        const custReceipts = allTxs.filter(t => (t.customerId?._id || t.customerId) === c._id);

        const totalDebit = custDeals.reduce((sum, d) => sum + (d.dealAmount || 0), 0);
        const totalCredit = custReceipts.reduce((sum, t) => sum + (t.totalPaid || 0), 0);
        const netBal = totalDebit - totalCredit;

        return {
          id: c._id,
          rawId: c._id,
          name: c.name,
          code: c.customerCode ? `#${c.customerCode}` : '',
          type: 'Customer',
          group: c.customerGroup || 'General',
          mobile: c.mobile || '',
          address: c.address || '',
          area: c.area ? `${c.area}, ${c.city || ''}` : c.city || '',
          state: c.state || '22-CHHATTISGARH',
          gstin: c.gstin || '',
          opening: 0,
          debit: totalDebit,
          credit: totalCredit,
          balance: Math.abs(netBal),
          balanceType: netBal >= 0 ? 'Dr' : 'Cr',
          target: 'customer'
        };
      });

      const groupItems = (groupRes.data || []).map(cg => ({
        id: cg._id,
        rawId: cg._id,
        name: cg.groupName,
        code: cg.groupCode ? `#${cg.groupCode}` : '',
        type: 'Customer Group',
        group: 'Ledger Group',
        mobile: '',
        address: '',
        area: cg.description || '',
        state: '22-CHHATTISGARH',
        gstin: '',
        opening: 0,
        debit: 0,
        credit: 0,
        balance: 0,
        balanceType: 'Dr',
        target: 'customerGroup'
      }));

      const bankItems = (bankRes.data || []).map(l => {
        const debit = l.totalAdd || 0;
        const credit = l.totalDeduct || 0;
        const bal = l.closingBalance !== undefined ? l.closingBalance : (l.openingBalance + debit - credit);
        const typeLabel = l.group === 'cash' ? 'Cash Ledger' : l.group === 'bank' ? 'Bank Ledger' : 'General Ledger';
        return {
          id: l._id,
          rawId: l._id,
          name: l.name,
          code: l.group ? l.group.toUpperCase() : '',
          type: typeLabel,
          group: l.group || 'general',
          mobile: '',
          address: '',
          area: l.group ? l.group.toUpperCase() : '',
          state: '22-CHHATTISGARH',
          gstin: '',
          opening: l.openingBalance || 0,
          debit: debit,
          credit: credit,
          balance: Math.abs(bal),
          balanceType: bal >= 0 ? 'Dr' : 'Cr',
          target: 'bankLedger'
        };
      });

      const suppItems = (suppRes.data || []).map(s => ({
        id: s._id,
        rawId: s._id,
        name: s.name,
        code: s.code || '#SUPP',
        type: 'Supplier Account',
        group: 'Supplier',
        mobile: s.phone || s.mobile || '',
        address: s.address || '',
        area: s.city || '',
        state: '22-CHHATTISGARH',
        gstin: s.gstin || '',
        opening: 0,
        debit: 0,
        credit: 0,
        balance: 0,
        balanceType: 'Dr',
        target: 'supplier'
      }));

      const combined = [...custItems, ...groupItems, ...bankItems, ...suppItems];
      combined.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setAllCombinedLedgers(combined);
    } catch (err) {
      console.error('Error fetching combined ledgers:', err);
    } finally {
      setCtrlLLoading(false);
    }
  };

  // Source voucher of a cash/bank ledger row. Receipts also carry their parent dealNo, so check them first.
  const ledgerTxTarget = (tx) => (
    tx.refType !== 'deal' && tx.transactionNo ? { target: 'transaction', refNo: tx.transactionNo }
    : tx.dealNo ? { target: 'deal', refNo: tx.dealNo }
    : { target: null, refNo: tx._id }
  );

  // Open the Deal / Receipt page pre-filled with the clicked voucher
  const openVoucher = (target, refNo, statementContext) => {
    navigate(target === 'deal' ? '/deal-master' : '/transaction', {
      state: {
        [target === 'deal' ? 'dealNo' : 'transactionNo']: refNo,
        fromCtrlLStatement: true,
        statementContext
      }
    });
  };

  const openLedgerModalTx = (t) => {
    const { target, refNo } = ledgerTxTarget(t);
    if (!target) {
      handleOpenEditVoucher(t);
      return;
    }
    setShowLedgerModal(false);
    openVoucher(target, refNo, {
      selectedLedgerId,
      detailFromDate,
      detailToDate,
      detailFilterPeriod,
      ledgerSubTab: 'details',
      fromPage: location.pathname
    });
  };

  const fetchLedgerStatement = async (item, fromD, toD) => {
    if (!item) return;
    setCtrlLStatementLoading(true);
    try {
      if (item.target === 'customer') {
        const res = await axios.get(`/api/reports/accounting-group-ledger?customerId=${item.rawId}&startDate=${fromD}&endDate=${toD}`);
        const rawLedger = res.data.ledger || [];
        const opening = res.data.openingPrincipal || 0;
        
        let runningBal = opening;
        let totalReceipt = 0;
        let totalPayment = 0;

        const formatted = rawLedger.map(row => {
          const dateStr = row.date ? new Date(row.date).toLocaleDateString('en-IN', { month: 'short', day: '2-digit' }) : '';
          const isDeal = row.type === 'Deal';
          const isReceipt = row.type === 'Receipt';

          const debit = isDeal ? row.amount : 0;
          const credit = isReceipt ? row.amount : 0;

          totalReceipt += debit;
          totalPayment += credit;
          runningBal += (debit - credit);

          return {
            raw: row,
            date: dateStr,
            fullDate: row.date,
            type: isDeal ? 'Sale' : 'Rcpt',
            narration: row.particulars || `Bill / Receipt #${row.no}`,
            receipt: debit,
            payment: credit,
            balance: runningBal,
            balanceType: runningBal >= 0 ? 'Dr' : 'Cr',
            target: isDeal ? 'deal' : 'transaction',
            refNo: row.no
          };
        });

        setCtrlLStatement(formatted);
        setCtrlLSummary({
          opening,
          totalReceipt,
          totalPayment,
          closing: runningBal
        });
      } else if (item.target === 'bankLedger') {
        const res = await axios.get(`/api/ledgers/${item.rawId}/transactions?startDate=${fromD}&endDate=${toD}`);
        const data = res.data;
        const txs = Array.isArray(data) ? data : (data.transactions || []);
        const acc = data.account || {};
        const opening = (data.openingBalance !== undefined) ? data.openingBalance : (item.opening || acc.openingBalance || 0);

        let runningBal = opening;
        let totalAdd = 0;
        let totalDeduct = 0;

        const formatted = txs.map(tx => {
          const dateStr = tx.date ? new Date(tx.date).toLocaleDateString('en-IN', { month: 'short', day: '2-digit' }) : '';
          const debit = tx.type === 'add' ? tx.amount : 0;
          const credit = tx.type === 'deduct' ? tx.amount : 0;

          totalAdd += debit;
          totalDeduct += credit;
          runningBal += (debit - credit);

          let typeLabel = tx.type === 'add' ? 'Rcpt' : 'Pymt';
          if (tx.remarks && tx.remarks.toLowerCase().includes('contra')) {
            typeLabel = 'Contra';
          } else if (tx.remarks && tx.remarks.toLowerCase().includes('journal')) {
            typeLabel = 'Jrn';
          }

          return {
            raw: tx,
            date: dateStr,
            fullDate: tx.date,
            type: typeLabel,
            narration: tx.particulars || tx.remarks || `Ledger Tx #${tx._id.slice(-6)}`,
            receipt: debit,
            payment: credit,
            balance: runningBal,
            balanceType: runningBal >= 0 ? 'Dr' : 'Cr',
            ...ledgerTxTarget(tx)
          };
        });

        setCtrlLStatement(formatted);
        setCtrlLSummary({
          opening,
          totalReceipt: totalAdd,
          totalPayment: totalDeduct,
          closing: runningBal
        });
      } else {
        setCtrlLStatement([]);
        setCtrlLSummary({ opening: 0, totalReceipt: 0, totalPayment: 0, closing: 0 });
      }
    } catch (err) {
      console.error('Error loading ledger statement:', err);
    } finally {
      setCtrlLStatementLoading(false);
    }
  };

  const handleSelectCombinedLedger = (item) => {
    if (!item) return;
    setSelectedLedgerItem(item);
    setDatePromptActiveBtn(0);
    setCtrlLStep('datePrompt');
  };

  const handleAlterTransaction = (txRow) => {
    if (!txRow) return;
    if (txRow.target) {
      setShowCtrlLLookup(false);
      openVoucher(txRow.target, txRow.refNo, {
        selectedLedgerItem,
        ctrlLFromDate,
        ctrlLToDate,
        ctrlLStatementIndex,
        fromPage: location.pathname
      });
    } else {
      // Manual entry / Operation voucher (Receipt, Payment, Contra, Journal)
      handleOpenEditVoucher(txRow.raw || txRow);
    }
  };

  const handleDeleteCtrlLRow = async (row) => {
    if (!row) return;
    const tx = row.raw || row;

    // 1. Transaction / Repayment Receipt
    if (row.target === 'transaction' || tx.refType === 'transaction') {
      const tranId = tx.refId || tx.id || tx._id;
      const tranNo = row.refNo || tx.transactionNo || '';
      if (!window.confirm(`Are you sure you want to delete Transaction / Receipt ${tranNo ? '#' + tranNo : ''}? This will revert deal status and delete its accounting entries.`)) {
        return;
      }
      try {
        await axios.delete(`/api/transactions/${tranId}`);
        fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
        fetchLedgers();
      } catch (err) {
        console.error('Error deleting transaction:', err);
        alert(err.response?.data?.message || 'Error deleting transaction');
      }
      return;
    }

    // 2. Deal
    if (row.target === 'deal' || tx.refType === 'deal') {
      const dealId = tx.refId || tx.id || tx._id;
      const dealNo = row.refNo || tx.dealNo || '';
      if (!window.confirm(`Are you sure you want to delete Deal #${dealNo}? This will delete the deal and all its pledge items.`)) {
        return;
      }
      try {
        await axios.delete(`/api/deals/${dealId}`);
        fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
        fetchLedgers();
      } catch (err) {
        console.error('Error deleting deal:', err);
        alert(err.response?.data?.message || 'Error deleting deal');
      }
      return;
    }

    // 3. Operation Voucher or Manual Ledger Entry (Receipt, Payment, Contra, Journal)
    const opId = tx.refId || tx.operation?._id || tx.operationId;
    const txId = tx._id;
    const vName = row.narration || tx.remarks || 'this entry';
    if (!window.confirm(`Are you sure you want to delete "${vName}"? This will reverse the ledger balance.`)) {
      return;
    }
    try {
      if (opId) {
        await axios.delete(`/api/operations/voucher/${opId}`);
      } else if (txId) {
        await axios.delete(`/api/ledgers/transactions/${txId}`);
      }
      fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
      if (selectedLedgerId) fetchLedgerTx(selectedLedgerId);
      fetchLedgers();
    } catch (err) {
      console.error('Error deleting voucher/entry:', err);
      alert(err.response?.data?.message || 'Error deleting entry');
    }
  };

  const handleCloseLedgerModal = () => setShowLedgerModal(false);


  const fetchLedgers = async () => {
    try {
      const res = await axios.get('/api/ledgers');
      const data = Array.isArray(res.data) ? res.data : [];
      setLedgers(data);
      if (data.length > 0 && !selectedLedgerId) {
        setSelectedLedgerId(data[0]._id);
      }
    } catch (err) {
      console.error('Error fetching ledgers:', err);
      setLedgers([]);
    }
  };


  const fetchLedgerTx = async (id, fromD = detailFromDate, toD = detailToDate, period = detailFilterPeriod) => {
    if (!id) return;
    try {
      const queryParams = [];
      if (period !== 'all') {
        const start = fromD || getFYStartDate();
        const end = toD || new Date().toISOString().split('T')[0];
        queryParams.push(`startDate=${start}`);
        queryParams.push(`endDate=${end}`);
      }
      const qs = queryParams.length ? `?${queryParams.join('&')}` : '';
      const res = await axios.get(`/api/ledgers/${id}/transactions${qs}`);
      const txs = Array.isArray(res.data) ? res.data : (res.data?.transactions || []);
      setLedgerTransactions(txs);
      if (res.data && res.data.closingBalance !== undefined) {
        setStatementSummary({
          openingBalance: res.data.openingBalance || 0,
          totalAdd: res.data.totalAdd || 0,
          totalDeduct: res.data.totalDeduct || 0,
          closingBalance: res.data.closingBalance || 0
        });
      }
      setLedgerTxActiveIndex(0);
    } catch (err) {
      console.error('Error fetching ledger transactions:', err);
      setLedgerTransactions([]);
    }
  };

  const handleDetailPeriodChange = (period) => {
    setDetailFilterPeriod(period);
    const today = new Date().toISOString().split('T')[0];
    let fromD = '';
    let toD = today;
    if (period === 'fy') {
      fromD = getFYStartDate();
    } else if (period === 'month') {
      const now = new Date();
      fromD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    } else if (period === 'today') {
      fromD = today;
    } else if (period === 'all') {
      fromD = '';
      toD = '';
    }
    setDetailFromDate(fromD);
    setDetailToDate(toD);
    if (selectedLedgerId) {
      fetchLedgerTx(selectedLedgerId, fromD, toD, period);
    }
  };

  // Reopen Ctrl+L Statement modal when coming back from deal-master or transaction
  useEffect(() => {
    const handleReopenStatement = (e) => {
      // Consumed here; a leftover copy would pop the statement open on some later, unrelated navigation
      sessionStorage.removeItem('reopen_ledger_ctx');
      const ctx = e.detail;
      if (ctx) {
        if (ctx.detailFromDate) setDetailFromDate(ctx.detailFromDate);
        if (ctx.detailToDate) setDetailToDate(ctx.detailToDate);
        if (ctx.detailFilterPeriod) setDetailFilterPeriod(ctx.detailFilterPeriod);
        if (ctx.selectedLedgerId) {
          setSelectedLedgerId(ctx.selectedLedgerId);
          fetchLedgerTx(ctx.selectedLedgerId, ctx.detailFromDate || detailFromDate, ctx.detailToDate || detailToDate, ctx.detailFilterPeriod || detailFilterPeriod);
        }
        if (ctx.selectedLedgerItem) {
          setSelectedLedgerItem(ctx.selectedLedgerItem);
          if (ctx.ctrlLFromDate) setCtrlLFromDate(ctx.ctrlLFromDate);
          if (ctx.ctrlLToDate) setCtrlLToDate(ctx.ctrlLToDate);
          fetchLedgerStatement(ctx.selectedLedgerItem, ctx.ctrlLFromDate || ctrlLFromDate, ctx.ctrlLToDate || ctrlLToDate);
          setCtrlLStep('statement');
          if (ctx.ctrlLStatementIndex !== undefined) {
            setCtrlLStatementIndex(ctx.ctrlLStatementIndex);
          }
          setShowCtrlLLookup(true);
          setShowLedgerModal(false);
        } else {
          setLedgerSubTab('details');
          fetchLedgers();
          setShowLedgerModal(true);
        }
      }
    };

    window.addEventListener('reopen-ctrl-l-statement', handleReopenStatement);
    return () => window.removeEventListener('reopen-ctrl-l-statement', handleReopenStatement);
  }, [ctrlLFromDate, ctrlLToDate, detailFromDate, detailToDate, detailFilterPeriod]);

  useEffect(() => {
    if (showLedgerModal) {
      fetchLedgers();
    }
  }, [showLedgerModal]);

  useEffect(() => {
    if (selectedLedgerId && showLedgerModal && ledgerSubTab === 'details') {
      fetchLedgerTx(selectedLedgerId, detailFromDate, detailToDate, detailFilterPeriod);
    }
  }, [selectedLedgerId, showLedgerModal, ledgerSubTab]);

  // Reopen ledger modal on navigation if return context is saved in sessionStorage
  useEffect(() => {
    const savedCtx = sessionStorage.getItem('reopen_ledger_ctx');
    if (savedCtx) {
      sessionStorage.removeItem('reopen_ledger_ctx');
      try {
        const ctx = JSON.parse(savedCtx);
        window.dispatchEvent(new CustomEvent('reopen-ctrl-l-statement', { detail: ctx }));
      } catch (e) {}
    }
  }, [location.pathname]);

  // Auto-focus first input box on page navigation
  useEffect(() => {
    const timer = setTimeout(() => {
      const firstInput = document.querySelector('main input:not([disabled]):not([type=hidden]):not([readonly]), main select:not([disabled]), main textarea:not([disabled])');
      if (firstInput) {
        firstInput.focus();
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  const ledgerSubTabRef = useRef(ledgerSubTab);
  ledgerSubTabRef.current = ledgerSubTab;
  const showLedgerModalRef = useRef(showLedgerModal);
  showLedgerModalRef.current = showLedgerModal;
  const showTxFormRef = useRef(showTxForm);
  showTxFormRef.current = showTxForm;
  const showCreateFormRef = useRef(showCreateForm);
  showCreateFormRef.current = showCreateForm;
  const showCtrlLLookupRef = useRef(showCtrlLLookup);
  showCtrlLLookupRef.current = showCtrlLLookup;

  // Global Keyboard Shortcuts (F2 for New, ESC for Back/Cancel, Alt + L for Ledger, PageUp/PageDown/Enter navigation, Arrow Key field navigation)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // 1. Alt + L: Toggle Ledger Modal (Ctrl+L handled in handleCtrlLShortcut)
      if (e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setLedgerSubTab('list');
        setShowCreateForm(false);
        setShowTxForm(false);
        fetchLedgers();
        setShowLedgerModal(prev => !prev);
      }
      
      // 2. F2: Add new record
      if (e.key === 'F2') {
        e.preventDefault();
        const addBtn = document.getElementById('toolbar-add-button');
        if (addBtn) addBtn.click();
      }

      // 3. Escape: Back / Cancel
      if (e.key === 'Escape') {
        if (showCtrlLLookupRef.current) {
          // Handled exclusively by Marg ERP handleCtrlLNavigation
          return;
        }
        if (showLedgerModalRef.current) {
          e.preventDefault();
          e.stopPropagation();
          if (showTxFormRef.current) {
            setShowTxForm(false);
          } else if (showCreateFormRef.current) {
            setShowCreateForm(false);
          } else {
            if (ledgerSubTabRef.current === 'details') {
              setLedgerSubTab('list');
            } else {
              setShowLedgerModal(false);
            }
          }
          return;
        } else {
          // A page's own popup is open: its handler closes it, nothing else should fire
          if (document.querySelector('main .fixed.inset-0')) return;
          // Page opened from a ledger statement: Esc returns to that statement (not clear/cancel the form)
          const cancelBtn = document.getElementById('return-to-ledger-button') || document.getElementById('toolbar-cancel-button');
          if (cancelBtn) {
            e.preventDefault();
            cancelBtn.click();
          }
        }
      }

      // 4. PageUp: Previous Record
      if (e.key === 'PageUp') {
        const prevBtn = document.getElementById('toolbar-prev-button');
        if (prevBtn) {
          e.preventDefault();
          prevBtn.click();
        }
      }

      // 5. PageDown: Next Record
      if (e.key === 'PageDown') {
        const nextBtn = document.getElementById('toolbar-next-button');
        if (nextBtn) {
          e.preventDefault();
          nextBtn.click();
        }
      }

      // 6. Enter & Arrow Key Navigation between form input fields and dropdowns
      const target = e.target;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(target.tagName)) {
        if (e.key === 'Enter') {
          // A. If target is a Save/Update button, execute click to Save!
          if (target.tagName === 'BUTTON' || target.type === 'submit' || target.type === 'button') {
            const btnText = (target.innerText || target.value || '').toLowerCase();
            if (target.id === 'toolbar-save-button' || target.type === 'submit' || target.classList.contains('submit-btn') || btnText.includes('save') || btnText.includes('update')) {
              e.preventDefault();
              target.click();
              return;
            }
          }

          // B. If target is an INPUT, SELECT dropdown, or TEXTAREA
          if (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
            if (target.tagName === 'TEXTAREA' && e.shiftKey) {
              return;
            }
            
            e.preventDefault();
            const form = target.form || target.closest('form') || document.querySelector('main') || document;
            const selector = 'input:not([disabled]):not([readonly]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), button[type=submit]:not([disabled]), button.submit-btn:not([disabled]), #toolbar-save-button:not([disabled])';
            const focusables = Array.from(form.querySelectorAll(selector)).filter(el => {
              const style = window.getComputedStyle(el);
              return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetWidth > 0 && el.offsetHeight > 0;
            });
            const index = focusables.indexOf(target);

            if (index > -1 && index < focusables.length - 1) {
              focusables[index + 1].focus();
            } else if (index === focusables.length - 1) {
              // Pressing enter on last input field automatically triggers Save!
              const saveBtn = document.getElementById('toolbar-save-button') || form.querySelector('button[type=submit]') || form.querySelector('.submit-btn') || document.querySelector('button[type=submit]');
              if (saveBtn && !saveBtn.disabled) {
                saveBtn.focus();
                saveBtn.click();
              }
            }
          }
        } else if (e.key === 'ArrowDown') {
          if (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
            if (target.type === 'radio' || target.type === 'checkbox' || target.selectionStart === (target.value ? target.value.length : 0)) {
              e.preventDefault();
              const form = target.form || target.closest('form') || document.querySelector('main') || document;
              const selector = 'input:not([disabled]):not([readonly]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), button[type=submit]:not([disabled]), button.submit-btn:not([disabled]), #toolbar-save-button:not([disabled])';
              const focusables = Array.from(form.querySelectorAll(selector)).filter(el => {
                const style = window.getComputedStyle(el);
                return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetWidth > 0 && el.offsetHeight > 0;
              });
              const index = focusables.indexOf(target);
              if (index > -1 && index < focusables.length - 1) {
                focusables[index + 1].focus();
              }
            }
          }
        } else if (e.key === 'ArrowUp') {
          if (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
            if (target.type === 'radio' || target.type === 'checkbox' || target.selectionStart === 0) {
              e.preventDefault();
              const form = target.form || target.closest('form') || document.querySelector('main') || document;
              const selector = 'input:not([disabled]):not([readonly]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), button[type=submit]:not([disabled]), button.submit-btn:not([disabled]), #toolbar-save-button:not([disabled])';
              const focusables = Array.from(form.querySelectorAll(selector)).filter(el => {
                const style = window.getComputedStyle(el);
                return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetWidth > 0 && el.offsetHeight > 0;
              });
              const index = focusables.indexOf(target);
              if (index > 0) {
                focusables[index - 1].focus();
              }
            }
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [showLedgerModal]);

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    try {
      const groupValue = newAccForm.group === 'custom' ? newAccForm.customGroup : newAccForm.group;
      await axios.post('/api/ledgers', {
        name: newAccForm.name,
        group: groupValue,
        openingBalance: newAccForm.openingBalance
      });
      setNewAccForm({ name: '', group: 'cash', customGroup: '', openingBalance: 0 });
      setShowCreateForm(false);
      fetchLedgers();
    } catch (err) {
      console.error('Error creating ledger account:', err);
    }
  };

  const handleUpdateAccount = async (e) => {
    e.preventDefault();
    try {
      const groupValue = editAccForm.group === 'custom' ? editAccForm.customGroup : editAccForm.group;
      await axios.put(`/api/ledgers/${editingAccId}`, {
        name: editAccForm.name,
        group: groupValue,
        openingBalance: editAccForm.openingBalance
      });
      setEditingAccId(null);
      setShowCreateForm(false);
      fetchLedgers();
    } catch (err) {
      console.error('Error updating ledger account:', err);
    }
  };

  const handleDeleteAccount = async (id) => {
    if (!window.confirm('Are you sure you want to delete this ledger account? All its transactions will be deleted.')) return;
    try {
      await axios.delete(`/api/ledgers/${id}`);
      if (selectedLedgerId === id) setSelectedLedgerId('');
      fetchLedgers();
    } catch (err) {
      console.error('Error deleting account:', err);
    }
  };

  const handleCreateTx = async (e) => {
    e.preventDefault();
    if (!newTxForm.amount) return;
    try {
      await axios.post(`/api/ledgers/${selectedLedgerId}/transactions`, newTxForm);
      setNewTxForm({ date: new Date().toISOString().split('T')[0], type: 'add', amount: '', remarks: '' });
      setShowTxForm(false);
      fetchLedgerTx(selectedLedgerId);
      fetchLedgers();
    } catch (err) {
      console.error('Error creating transaction:', err);
    }
  };

  const handleOpenEditVoucher = (t) => {
    if (!t) return;
    if (!ledgers || ledgers.length === 0) {
      fetchLedgers();
    }
    const rawTx = t.raw || t;
    const op = rawTx.operation;
    const isOp = Boolean(rawTx.refId || op || rawTx.operationId);
    const opId = rawTx.refId || op?._id || rawTx.operationId;
    const vType = (op?.voucherType || rawTx.voucherType || (rawTx.type === 'add' ? 'receipt' : 'payment')).toLowerCase();

    const rawParticulars = rawTx.particulars || '';
    const cleanParticulars = (rawParticulars === 'RECEIPT Entry' || rawParticulars === 'PAYMENT Entry') ? '' : rawParticulars;

    setEditVoucherForm({
      id: isOp ? String(opId) : String(rawTx._id),
      txId: rawTx._id,
      isOperation: isOp,
      voucherNo: rawTx.refNo || op?.voucherNo || (isOp ? `V-${String(opId).slice(-4)}` : `#${String(rawTx._id || '').slice(-6)}`),
      voucherType: vType,
      date: rawTx.date || rawTx.fullDate ? new Date(rawTx.date || rawTx.fullDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      category: op?.category || cleanParticulars || (vType === 'receipt' ? 'Receipt Voucher' : 'Payment Voucher'),
      accountId: rawTx.accountId || selectedLedgerId || selectedLedgerItem?.rawId,
      amount: rawTx.amount || rawTx.receipt || rawTx.payment || '',
      partyName: rawTx.partyName !== 'Cash Counter' && rawTx.partyName !== '-' ? rawTx.partyName : (op?.partyName || ''),
      remarks: rawTx.remarks || cleanParticulars || '',
      saving: false
    });
    setShowEditVoucherModal(true);
  };

  const handleSaveEditVoucher = async (e) => {
    e?.preventDefault();
    if (!editVoucherForm.amount || Number(editVoucherForm.amount) <= 0) {
      alert('Please enter a valid amount');
      return;
    }
    setEditVoucherForm(prev => ({ ...prev, saving: true }));
    try {
      if (editVoucherForm.isOperation && editVoucherForm.id) {
        await axios.put(`/api/operations/voucher/${editVoucherForm.id}`, {
          date: editVoucherForm.date,
          category: editVoucherForm.category,
          depositToAccountId: editVoucherForm.accountId,
          toAccountId: editVoucherForm.accountId,
          paidFromAccountId: editVoucherForm.accountId,
          fromAccountId: editVoucherForm.accountId,
          amount: Number(editVoucherForm.amount),
          partyName: editVoucherForm.partyName,
          remarks: editVoucherForm.remarks
        });
      } else {
        await axios.put(`/api/ledgers/transactions/${editVoucherForm.txId}`, {
          date: editVoucherForm.date,
          amount: Number(editVoucherForm.amount),
          remarks: editVoucherForm.remarks,
          accountId: editVoucherForm.accountId
        });
      }
      setShowEditVoucherModal(false);
      if (selectedLedgerId) fetchLedgerTx(selectedLedgerId);
      fetchLedgers();
      if (selectedLedgerItem && ctrlLStep === 'statement') {
        fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
      }
    } catch (err) {
      console.error('Error saving voucher:', err);
      alert(err.response?.data?.message || 'Error updating voucher');
    } finally {
      setEditVoucherForm(prev => ({ ...prev, saving: false }));
    }
  };

  const handleDeleteVoucher = async () => {
    if (!window.confirm(`Are you sure you want to delete this ${editVoucherForm.voucherType} voucher? This will remove the voucher and reverse its ledger balance.`)) {
      return;
    }
    setEditVoucherForm(prev => ({ ...prev, saving: true }));
    try {
      if (editVoucherForm.isOperation && editVoucherForm.id) {
        await axios.delete(`/api/operations/voucher/${editVoucherForm.id}`);
      } else {
        await axios.delete(`/api/ledgers/transactions/${editVoucherForm.txId}`);
      }
      setShowEditVoucherModal(false);
      if (selectedLedgerId) fetchLedgerTx(selectedLedgerId);
      fetchLedgers();
      if (selectedLedgerItem && ctrlLStep === 'statement') {
        fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
      }
    } catch (err) {
      console.error('Error deleting voucher:', err);
      alert(err.response?.data?.message || 'Error deleting voucher');
    } finally {
      setEditVoucherForm(prev => ({ ...prev, saving: false }));
    }
  };

  const handleDeleteTx = async (txOrId) => {
    const isObj = txOrId && typeof txOrId === 'object';
    const txId = isObj ? txOrId._id : txOrId;
    const opId = isObj ? (txOrId.refId || txOrId.operation?._id) : null;
    const vName = isObj ? (txOrId.refNo || 'this entry') : 'this transaction';

    if (!window.confirm(`Are you sure you want to delete ${vName}? This will remove the voucher and reverse its ledger balance.`)) return;
    try {
      if (opId) {
        await axios.delete(`/api/operations/voucher/${opId}`);
      } else {
        await axios.delete(`/api/ledgers/transactions/${txId}`);
      }
      fetchLedgerTx(selectedLedgerId);
      fetchLedgers();
    } catch (err) {
      console.error('Error deleting transaction:', err);
      alert(err.response?.data?.message || 'Error deleting transaction');
    }
  };

  const handlePrintLedger = () => {
    const acc = ledgers.find(l => l._id === selectedLedgerId);
    if (!acc) return;

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <html>
        <head>
          <title>${acc.name} - Ledger Report</title>
          <style>
            body { font-family: sans-serif; padding: 20px; color: #333; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ccc; padding: 10px; text-align: left; }
            th { background-color: #f2f2f2; }
            .header { margin-bottom: 30px; }
            .summary { display: flex; justify-content: space-between; margin-bottom: 20px; background: #fafafa; padding: 15px; border: 1px solid #eee; }
            .amount { font-family: monospace; font-size: 14px; text-align: right; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>Ledger Account Statement</h2>
            <p><strong>Account Name:</strong> ${acc.name} (${acc.group.toUpperCase()})</p>
            <p><strong>Date Generated:</strong> ${new Date().toLocaleDateString()}</p>
          </div>
          <div class="summary">
            <div>Opening Balance: <strong>₹${acc.openingBalance.toFixed(2)}</strong></div>
            <div>Total Additions (DD): <strong>₹${acc.totalAdd.toFixed(2)}</strong></div>
            <div>Total Deductions: <strong>₹${acc.totalDeduct.toFixed(2)}</strong></div>
            <div>Closing Balance: <strong>₹${acc.closingBalance.toFixed(2)}</strong></div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Source</th>
                <th>Remarks</th>
                <th style="text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${(ledgerTransactions || []).map(t => `
                <tr>
                  <td>${new Date(t.date).toLocaleDateString()}</td>
                  <td style="color: ${t.type === 'add' ? 'green' : 'red'}; text-transform: uppercase; font-weight: bold;">
                    ${t.type === 'add' ? 'Addition (DD)' : 'Deduction'}
                  </td>
                  <td>${t.refType.toUpperCase()}</td>
                  <td>${t.remarks || ''}</td>
                  <td class="amount">₹${t.amount.toFixed(2)}</td>
                </tr>
              `).join('')}
              ${(!ledgerTransactions || ledgerTransactions.length === 0) ? '<tr><td colspan="5" style="text-align: center;">No transactions found.</td></tr>' : ''}
            </tbody>
          </table>
          <script>window.print();</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  useEffect(() => {
    // Live clock update
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Fetch Session data
  const fetchSession = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    try {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      const checkIsStoreUser = (u) => {
        if (!u) return false;
        const r = (u.role || '').toLowerCase().replace(/[\s_-]+/g, '');
        return !r.includes('admin') && !r.includes('super');
      };

      if (currentUser) {
        // Refresh company details in the background so the financial year
        // badge stays current even when the user session is cached.
        try {
          const compListRes = await axios.get('/api/companies');
          setCompanies(compListRes.data);
          localStorage.setItem('companies', JSON.stringify(compListRes.data));
          if (currentUser.companyId) {
            const activeComp = compListRes.data.find(c => c._id === currentUser.companyId);
            if (activeComp) {
              setCompanyDetails(activeComp);
              localStorage.setItem('companyDetails', JSON.stringify(activeComp));
            }
          } else if (compListRes.data.length > 0) {
            const savedComp = localStorage.getItem('companyDetails');
            let activeComp = null;
            if (savedComp) {
              try {
                const parsed = JSON.parse(savedComp);
                activeComp = compListRes.data.find(c => c._id === parsed._id) || compListRes.data[0];
              } catch (e) {}
            } else {
              activeComp = compListRes.data[0];
            }
            if (activeComp) {
              setCompanyDetails(activeComp);
              localStorage.setItem('companyDetails', JSON.stringify(activeComp));
            }
          }
        } catch (refreshErr) {
          console.error('Company refresh failed:', refreshErr);
        }
        const rawR = (currentUser?.role || '').toLowerCase().replace(/[\s_-]+/g, '');
        const isSuper = rawR.includes('superadmin') || rawR.includes('super');
        if (isSuper) {
          if (location.pathname !== '/superadmin-portal') {
            navigate('/superadmin-portal');
          }
          return;
        }

        // Redirect store users to deal-master if they try to access restricted paths (like /)
        const isStoreUser = checkIsStoreUser(currentUser);
        const allowedPaths = ['/deal-master', '/transaction', '/day-report', '/customers'];
        if (isStoreUser && !allowedPaths.includes(location.pathname)) {
          navigate('/deal-master');
        }
        setLoading(false);
        return;
      }
      
      // Get current user
      const userRes = await axios.get('/api/auth/me');
      setCurrentUser(userRes.data);
      localStorage.setItem('currentUser', JSON.stringify(userRes.data));

      // Get all companies
      const compListRes = await axios.get('/api/companies');
      setCompanies(compListRes.data);
      localStorage.setItem('companies', JSON.stringify(compListRes.data));

      // Get current active company
      if (userRes.data.companyId) {
        const activeComp = compListRes.data.find(c => c._id === userRes.data.companyId);
        setCompanyDetails(activeComp);
        if (activeComp) {
          localStorage.setItem('companyDetails', JSON.stringify(activeComp));
        }
      } else if (compListRes.data.length > 0) {
        const savedComp = localStorage.getItem('companyDetails');
        let activeComp = null;
        if (savedComp) {
          try {
            const parsed = JSON.parse(savedComp);
            activeComp = compListRes.data.find(c => c._id === parsed._id) || compListRes.data[0];
          } catch (e) {}
        } else {
          activeComp = compListRes.data[0];
        }
        if (activeComp) {
          setCompanyDetails(activeComp);
          localStorage.setItem('companyDetails', JSON.stringify(activeComp));
        }
      }
      
      const rawR = (userRes.data?.role || '').toLowerCase().replace(/[\s_-]+/g, '');
      const isSuper = rawR.includes('superadmin') || rawR.includes('super');
      if (isSuper) {
        if (location.pathname !== '/superadmin-portal') {
          navigate('/superadmin-portal');
        }
      } else {
        // Redirect store users to deal-master if they try to access restricted paths (like /)
        const isStoreUser = checkIsStoreUser(userRes.data);
        const allowedPaths = ['/deal-master', '/transaction', '/day-report', '/customers'];
        if (isStoreUser && !allowedPaths.includes(location.pathname)) {
          navigate('/deal-master');
        }
      }
      setLoading(false);
    } catch (err) {
      console.error('Session validation failed:', err);
      localStorage.removeItem('token');
      localStorage.removeItem('currentUser');
      localStorage.removeItem('companyDetails');
      localStorage.removeItem('companies');
      navigate('/login');
    }
  };

  useEffect(() => {
    fetchSession();
  }, [location.pathname]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
    localStorage.removeItem('companyDetails');
    localStorage.removeItem('companies');
    navigate('/login');
  };

  const handleCompanySwitch = async (companyId) => {
    try {
      const res = await axios.post('/api/companies/switch', { companyId });
      const activeComp = companies.find(c => c._id === companyId);
      if (activeComp) {
        localStorage.setItem('companyDetails', JSON.stringify(activeComp));
      }
      // Reload page to refresh all scoped database calls
      window.location.reload();
    } catch (err) {
      console.error('Error switching company', err);
    }
  };

  const rawRole = (currentUser?.role || '').toLowerCase().trim();
  const normalizedRole = rawRole.replace(/[\s_-]+/g, '');
  const isSuperAdmin = normalizedRole.includes('superadmin') || normalizedRole.includes('superadministrator') || rawRole.includes('super');
  const isAdmin = (normalizedRole.includes('admin') || isSuperAdmin) && !isSuperAdmin;
  const isManager = normalizedRole.includes('manager');
  const isOperator = normalizedRole.includes('operator') || normalizedRole.includes('staff');

  const [sidebarGroups, setSidebarGroups] = useState([]);
  const [isGroupsSubmenuOpen, setIsGroupsSubmenuOpen] = useState(false);
  const [showCreateSidebarGroupModal, setShowCreateSidebarGroupModal] = useState(false);
  const [newSidebarGroupName, setNewSidebarGroupName] = useState('');

  const fetchSidebarGroups = async () => {
    try {
      const [cgRes, custRes] = await Promise.all([
        axios.get('/api/customer-groups').catch(() => ({ data: [] })),
        axios.get('/api/customers?limit=1000').catch(() => ({ data: { customers: [] } }))
      ]);
      const dbG = (Array.isArray(cgRes.data) ? cgRes.data : []).map(g => g.groupName);
      const custG = (Array.isArray(custRes.data?.customers) ? custRes.data.customers : []).map(c => c.area || c.group || c.city).filter(Boolean);
      const unique = Array.from(new Set([...dbG, ...custG])).filter(Boolean).sort();
      setSidebarGroups(unique);
    } catch (err) {
      console.error(err);
      setSidebarGroups([]);
    }
  };

  useEffect(() => {
    fetchSidebarGroups();
  }, []);

  const handleCreateSidebarGroup = async (e) => {
    e.preventDefault();
    if (!newSidebarGroupName.trim()) return;
    try {
      await axios.post('/api/customer-groups', { groupName: newSidebarGroupName.trim() });
      setNewSidebarGroupName('');
      setShowCreateSidebarGroupModal(false);
      await fetchSidebarGroups();
      navigate(`/accounting-group?groupName=${encodeURIComponent(newSidebarGroupName.trim())}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating group');
    }
  };

  const [isOperationsSubmenuOpen, setIsOperationsSubmenuOpen] = useState(() => {
    return location.pathname.startsWith('/operations');
  });

  useEffect(() => {
    if (location.pathname.startsWith('/operations')) {
      setIsOperationsSubmenuOpen(true);
    }
  }, [location.pathname]);

  const allMenuItems = [
    { name: 'Superadmin Portal', path: '/superadmin-portal', icon: <ShieldCheck className="h-5 w-5" />, roles: ['superadmin', 'super admin'] },
    { name: 'Dashboard', path: '/', icon: <LayoutDashboard className="h-5 w-5" />, roles: ['admin'] },
    { name: 'Operations', path: '/operations', icon: <Layers className="h-5 w-5" />, roles: ['admin'], hasSubmenu: true, isOperations: true },
    { name: 'General Masters', path: '/general-masters', icon: <Briefcase className="h-5 w-5" />, roles: ['admin'] },
    { name: 'Deal Master', path: '/deal-master', icon: <Coins className="h-5 w-5" />, roles: ['admin', 'manager', 'operator', 'staff'] },
    { name: 'Transaction', path: '/transaction', icon: <ArrowLeftRight className="h-5 w-5" />, roles: ['admin', 'manager', 'operator', 'staff'] },
    { name: 'Customers', path: '/customers', icon: <Users className="h-5 w-5" />, roles: ['admin', 'manager', 'operator', 'staff'] },
    { name: 'Reports', path: '/reports', icon: <FileText className="h-5 w-5" />, roles: ['admin'] },
    { name: 'Ledger Groups', path: '/accounting-group', icon: <BookOpen className="h-5 w-5" />, roles: ['admin'], hasSubmenu: true, isLedgerGroups: true },
    { name: 'Day Report', path: '/day-report', icon: <CalendarDays className="h-5 w-5" />, roles: ['admin', 'manager', 'operator', 'staff'] },
    { name: 'Girvi Setup', path: '/girvi-setup', icon: <Settings className="h-5 w-5" />, roles: ['admin'] }
  ];

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    return localStorage.getItem('sidebar_collapsed') === 'true';
  });

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('sidebar_collapsed', String(next));
      return next;
    });
  };

  const menuItems = allMenuItems.filter(item => {
    if (!currentUser) return false;
    if (isSuperAdmin) {
      return item.path === '/superadmin-portal'; // ONLY Superadmin Portal for Super Admin!
    }
    if (isAdmin) {
      return item.roles.includes('admin') && item.path !== '/superadmin-portal';
    }
    return item.roles.some(r => r.toLowerCase().replace(/[\s_-]+/g, '') === normalizedRole);
  });

  const [focusedMenuIdx, setFocusedMenuIdx] = useState(-1);

  // Sync focused index with active location path
  useEffect(() => {
    const activeIdx = menuItems.findIndex(i => i.path === location.pathname);
    if (activeIdx >= 0) setFocusedMenuIdx(activeIdx);
  }, [location.pathname, menuItems.length]);

  // Global keydown listener for sidebar menu navigation using ArrowUp / ArrowDown / Enter
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      const isInput = ['input', 'textarea', 'select'].includes(activeTag) || document.activeElement?.isContentEditable;

      // Allow normal input typing; skip keys a modal/page handler already consumed (else Enter in Ctrl+L also opens a sidebar page)
      if (isInput || e.defaultPrevented || showCtrlLLookupRef.current || showLedgerModalRef.current) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedMenuIdx(prev => (prev + 1) % menuItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedMenuIdx(prev => (prev - 1 + menuItems.length) % menuItems.length);
      } else if (e.key === 'Enter') {
        if (focusedMenuIdx >= 0 && focusedMenuIdx < menuItems.length) {
          e.preventDefault();
          navigate(menuItems[focusedMenuIdx].path);
          setIsMobileMenuOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [menuItems, focusedMenuIdx, navigate]);

  // Global Ctrl + L / Cmd + L shortcut listener (works everywhere in app)
  useEffect(() => {
    const handleCtrlLShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        e.stopPropagation();
        setShowLedgerModal(false);
        setShowCreateSidebarGroupModal(false);
        setShowCtrlLLookup(prev => {
          if (!prev) {
            setCtrlLStep('list');
            setCtrlLSearchQuery('');
            setCtrlLActiveIndex(0);
            fetchCombinedLedgersList();
            setTimeout(() => {
              ctrlLSearchInputRef.current?.focus();
            }, 100);
            return true;
          }
          return false;
        });
      }
    };

    window.addEventListener('keydown', handleCtrlLShortcut, true);
    return () => window.removeEventListener('keydown', handleCtrlLShortcut, true);
  }, []);

  // Global Keydown Listener for showLedgerModal arrow navigation & Enter/Escape & Keyboard Type-Search
  useEffect(() => {
    if (!showLedgerModal) return;

    const handleLedgerModalKeyDown = (e) => {
      const isSearchInput = document.activeElement === detailSearchInputRef.current;
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      const isOtherInput = !isSearchInput && (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select');

      if (isOtherInput) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          document.activeElement.blur();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (showTxForm) {
          setShowTxForm(false);
          return;
        }
        if (showCreateForm) {
          setShowCreateForm(false);
          return;
        }
        if (detailSearchQuery) {
          setDetailSearchQuery('');
          setLedgerTxActiveIndex(0);
          return;
        }
        handleCloseLedgerModal();
        return;
      }

      if (ledgerSubTab === 'details') {
        const txList = filteredLedgerTransactions || [];

        if (e.key === 'ArrowDown') {
          if (txList.length === 0) return;
          e.preventDefault();
          e.stopPropagation();
          setLedgerTxActiveIndex(prev => (prev + 1) % txList.length);
          return;
        }

        if (e.key === 'ArrowUp') {
          if (txList.length === 0) return;
          e.preventDefault();
          e.stopPropagation();
          setLedgerTxActiveIndex(prev => (prev - 1 + txList.length) % txList.length);
          return;
        }

        if (e.key === 'Backspace' && !isSearchInput) {
          e.preventDefault();
          e.stopPropagation();
          setLedgerSubTab('list');
          return;
        }

        if (e.key === 'Enter') {
          if (txList.length === 0) return;
          e.preventDefault();
          e.stopPropagation();
          const tx = txList[ledgerTxActiveIndex] || txList[0];
          if (tx) openLedgerModalTx(tx);
          return;
        }

        // Auto-focus search input when pressing typing characters (a-z, 0-9, space, symbols)
        if (!isSearchInput && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
          if (document.activeElement !== detailSearchInputRef.current) {
            detailSearchInputRef.current?.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleLedgerModalKeyDown, true);
    return () => window.removeEventListener('keydown', handleLedgerModalKeyDown, true);
  }, [showLedgerModal, ledgerSubTab, showTxForm, showCreateForm, filteredLedgerTransactions, ledgerTxActiveIndex, selectedLedgerId, detailFromDate, detailToDate, detailFilterPeriod, location.pathname, navigate, detailSearchQuery]);

  // Global Keydown Listener for showCtrlLLookup Marg ERP 4-screen navigation & Esc hierarchical back
  useEffect(() => {
    if (!showCtrlLLookup) return;

    const handleCtrlLNavigation = (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      
      // Screen 3: Statement
      if (ctrlLStep === 'statement') {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setCtrlLStatementIndex(prev => (ctrlLStatement.length ? (prev + 1) % ctrlLStatement.length : 0));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setCtrlLStatementIndex(prev => (ctrlLStatement.length ? (prev - 1 + ctrlLStatement.length) % ctrlLStatement.length : 0));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const row = ctrlLStatement[ctrlLStatementIndex];
          if (row) {
            handleAlterTransaction(row);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setCtrlLStep('datePrompt');
        }
      }
      // Screen 2: Date Prompt
      else if (ctrlLStep === 'datePrompt') {
        if (['input', 'textarea', 'select'].includes(activeTag) && (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter' && e.key !== 'Escape')) {
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          setDatePromptActiveBtn(prev => (prev + 1) % 4);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          setDatePromptActiveBtn(prev => (prev - 1 + 4) % 4);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (datePromptActiveBtn === 0 || datePromptActiveBtn === 1 || datePromptActiveBtn === 2) {
            fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
            setCtrlLStep('statement');
          } else if (datePromptActiveBtn === 3) {
            setCtrlLStep('list');
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setCtrlLStep('list');
        }
      }
      // Screen 1: List
      else if (ctrlLStep === 'list') {
        const q = ctrlLSearchQuery.trim().toLowerCase();
        const filteredList = allCombinedLedgers.filter(item => {
          if (!q) return true;
          return (
            (item.name && item.name.toLowerCase().includes(q)) ||
            (item.code && item.code.toLowerCase().includes(q)) ||
            (item.type && item.type.toLowerCase().includes(q)) ||
            (item.group && item.group.toLowerCase().includes(q)) ||
            (item.mobile && item.mobile.includes(q)) ||
            (item.area && item.area.toLowerCase().includes(q))
          );
        });

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setCtrlLActiveIndex(prev => (filteredList.length ? (prev + 1) % filteredList.length : 0));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setCtrlLActiveIndex(prev => (filteredList.length ? (prev - 1 + filteredList.length) % filteredList.length : 0));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const activeLedger = filteredList[ctrlLActiveIndex] || filteredList[0];
          if (activeLedger && activeLedger.id) {
            handleSelectCombinedLedger(activeLedger);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (ctrlLSearchQuery) {
            setCtrlLSearchQuery('');
            setCtrlLActiveIndex(0);
          } else {
            setShowCtrlLLookup(false);
          }
        } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
          if (document.activeElement !== ctrlLSearchInputRef.current) {
            ctrlLSearchInputRef.current?.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleCtrlLNavigation, true);
    return () => window.removeEventListener('keydown', handleCtrlLNavigation, true);
  }, [showCtrlLLookup, ctrlLStep, ctrlLStatement, ctrlLStatementIndex, datePromptActiveBtn, selectedLedgerItem, ctrlLFromDate, ctrlLToDate, allCombinedLedgers, ctrlLSearchQuery, ctrlLActiveIndex]);

  // Format date nicely
  const formatDate = (date) => {
    const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  };

  const formatTime = (date) => {
    return date.toLocaleTimeString('en-US', { hour12: true });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-955 text-slate-100 font-sans">
        <div className="flex flex-col items-center space-y-4">
          <Coins className="h-10 w-10 text-primary-500 animate-spin" />
          <span className="text-sm font-semibold text-slate-450 tracking-wide">Verifying session...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 font-sans overflow-hidden">
      {/* 1. TOP HEADER */}
      <header className="glass-panel sticky top-0 z-40 flex items-center justify-between px-4 md:px-6 py-3 border-b border-slate-800 shadow-md no-print">
        {/* Left Side: Brand info & Financial Period & Hamburger Toggle */}
        <div className="flex items-center space-x-3 md:space-x-6">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 rounded-lg focus:outline-none transition-all"
            aria-label="Toggle navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex items-center space-x-2">
            <Coins className="h-5 w-5 md:h-6 md:w-6 text-primary-500" />
            <span className="text-sm md:text-lg font-heading font-black tracking-wide text-slate-100 truncate max-w-[150px] sm:max-w-xs md:max-w-none">
              {companyDetails ? companyDetails.name : 'Girvi Management'}
            </span>
          </div>

          <div className="hidden md:flex items-center space-x-2 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full text-xs font-semibold text-amber-400">
            <span>Financial Period:</span>
            <span>
              {companyDetails?.financialYearStart && companyDetails?.financialYearEnd
                ? `${new Date(companyDetails.financialYearStart).getFullYear()} - ${String(new Date(companyDetails.financialYearEnd).getFullYear() % 100).padStart(2, '0')}`
                : '2026 - 27'}
            </span>
          </div>
        </div>

        {/* Right Side: Live Clock, Switcher, User Dropdown */}
        <div className="flex items-center space-x-6">
          {/* Live Clock */}
          <div className="hidden lg:flex flex-col items-end text-xs text-slate-400">
            <span className="font-semibold text-slate-300">{formatDate(time)}</span>
            <span className="font-mono text-amber-500/80">{formatTime(time)}</span>
          </div>

          {/* Switch Company (Admin Only Dropdown) */}
          {companies.length > 1 && currentUser?.role === 'admin' && (
            <div className="flex items-center space-x-1.5 text-sm bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg">
              <Building className="h-4 w-4 text-slate-400" />
              <select
                value={currentUser.companyId || ''}
                onChange={(e) => handleCompanySwitch(e.target.value)}
                className="bg-transparent focus:outline-none text-slate-300 font-medium cursor-pointer"
              >
                {companies.map(c => (
                  <option key={c._id} value={c._id} className="bg-slate-900 text-slate-200">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Logged in User */}
          <div className="relative" ref={dropdownRef}>
            <button 
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className="flex items-center space-x-2 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-850 text-slate-200 text-sm font-semibold transition-all"
            >
              <div className="h-6 w-6 rounded-full bg-primary-600 flex items-center justify-center text-xs font-bold text-white uppercase">
                {currentUser?.name?.slice(0, 2) || 'ST'}
              </div>
              <span className="hidden sm:inline">{currentUser?.name || 'Staff User'}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>

            {showUserDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl py-1 text-slate-200 animate-slide-in">
                <div className="px-4 py-2 border-b border-slate-800 text-xs text-slate-400">
                  Logged in as <span className="font-semibold text-slate-300">{currentUser?.username}</span> ({currentUser?.role})
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full text-left flex items-center space-x-2 px-4 py-2.5 text-sm text-rose-400 hover:bg-rose-950/20 hover:text-rose-300 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Core Frame: Sidebar + Content */}
      <div className="flex flex-1 relative overflow-hidden">
        {/* Backdrop for mobile drawer */}
        {isMobileMenuOpen && (
          <div 
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 top-[56px] z-40 bg-black/50 backdrop-blur-sm md:hidden transition-all duration-300"
          />
        )}

        {/* 2. SIDEBAR */}
        <aside className={`
          fixed top-[56px] bottom-0 left-0 z-50 bg-slate-900 md:bg-slate-900/60 border-r border-slate-850 p-3 flex flex-col justify-between transition-all duration-300 ease-in-out md:static md:translate-x-0 md:flex no-print shrink-0
          ${isSidebarCollapsed ? 'w-20' : 'w-64'}
          ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}>
          <div className="space-y-1.5">
            {/* Sidebar Desktop Collapse Toggle Header */}
            <div className="hidden md:flex items-center justify-between pb-2 mb-1 border-b border-slate-800/60">
              {!isSidebarCollapsed && (
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">Navigation</span>
              )}
              <button
                type="button"
                onClick={toggleSidebarCollapse}
                className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-all mx-auto md:ml-auto"
                title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              >
                {isSidebarCollapsed ? <ChevronRight className="h-5 w-5 text-primary-400" /> : <ChevronLeft className="h-5 w-5" />}
              </button>
            </div>

            {/* Mobile Sidebar Close Header */}
            <div className="flex items-center justify-between md:hidden mb-4 pb-2 border-b border-slate-800">
              <span className="font-bold text-slate-100 text-sm">Navigation</span>
              <button 
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {menuItems.map((item, idx) => {
              const isActive = location.pathname === item.path;
              const isFocused = focusedMenuIdx === idx;

              if (item.isOperations) {
                const isSubmenuActive = location.pathname.startsWith('/operations');
                const searchParams = new URLSearchParams(location.search);
                const currentTab = searchParams.get('tab') || 'contra';
                const operationsSubItems = [
                  { key: 'contra', label: 'Contra Transfer', path: '/operations?tab=contra', icon: <ArrowLeftRight className="h-3.5 w-3.5 text-amber-400" /> },
                  { key: 'receipt', label: 'Receipt (Credit)', path: '/operations?tab=receipt', icon: <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-400" /> },
                  { key: 'payment', label: 'Payment (Expense)', path: '/operations?tab=payment', icon: <ArrowUpRight className="h-3.5 w-3.5 text-rose-400" /> },
                  { key: 'general', label: 'General (Journal)', path: '/operations?tab=general', icon: <FileText className="h-3.5 w-3.5 text-sky-400" /> }
                ];

                return (
                  <div key={item.name} className="space-y-1">
                    <div
                      onClick={() => {
                        setIsOperationsSubmenuOpen(!isOperationsSubmenuOpen);
                        if (!isSubmenuActive) {
                          navigate('/operations?tab=contra');
                        }
                      }}
                      className={`flex items-center justify-between space-x-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                        isSidebarCollapsed ? 'px-3 py-3 justify-center' : 'px-4 py-3'
                      } ${
                        isSubmenuActive 
                          ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30 font-bold' 
                          : isFocused
                          ? 'bg-[#1a1208] text-white ring-2 ring-primary-500 font-bold'
                          : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center space-x-3 truncate">
                        <div className="shrink-0">{item.icon}</div>
                        {!isSidebarCollapsed && <span className="truncate">{item.name}</span>}
                      </div>
                      {!isSidebarCollapsed && (
                        <ChevronDown className={`h-4 w-4 transition-transform duration-200 shrink-0 ${isOperationsSubmenuOpen ? 'rotate-180' : ''}`} />
                      )}
                    </div>

                    {!isSidebarCollapsed && isOperationsSubmenuOpen && (
                      <div className="pl-6 pr-1 space-y-1 text-xs font-mono">
                        {operationsSubItems.map((sub) => {
                          const isSubSelected = isSubmenuActive && (currentTab === sub.key || (sub.key === 'general' && currentTab === 'journal'));
                          return (
                            <Link
                              key={sub.key}
                              to={sub.path}
                              onClick={() => setIsMobileMenuOpen(false)}
                              className={`block py-1.5 px-2.5 rounded-lg transition-all truncate ${
                                isSubSelected
                                  ? 'bg-primary-600 text-white font-bold'
                                  : 'text-slate-300 hover:bg-slate-800/60'
                              }`}
                            >
                              {sub.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              if (item.isLedgerGroups || item.hasSubmenu) {
                const isSubmenuActive = location.pathname.startsWith('/accounting-group');
                return (
                  <div key={item.name} className="space-y-1">
                    <div
                      onClick={() => setIsGroupsSubmenuOpen(!isGroupsSubmenuOpen)}
                      className={`flex items-center justify-between space-x-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                        isSidebarCollapsed ? 'px-3 py-3 justify-center' : 'px-4 py-3'
                      } ${
                        isSubmenuActive 
                          ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30 font-bold' 
                          : isFocused
                          ? 'bg-[#1a1208] text-white ring-2 ring-primary-500 font-bold'
                          : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center space-x-3 truncate">
                        <div className="shrink-0">{item.icon}</div>
                        {!isSidebarCollapsed && <span className="truncate">{item.name}</span>}
                      </div>
                      {!isSidebarCollapsed && (
                        <ChevronDown className={`h-4 w-4 transition-transform duration-200 shrink-0 ${isGroupsSubmenuOpen ? 'rotate-180' : ''}`} />
                      )}
                    </div>

                    {!isSidebarCollapsed && isGroupsSubmenuOpen && (
                      <div className="pl-6 pr-1 space-y-1 text-xs font-mono max-h-56 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => setShowCreateSidebarGroupModal(true)}
                          className="w-full flex items-center space-x-2 py-1.5 px-2.5 rounded-lg text-slate-950 font-black hover:bg-slate-200 transition-all text-left border border-slate-300 bg-slate-100 shadow-sm"
                        >
                          <Plus className="h-3.5 w-3.5 text-slate-950 stroke-[3]" />
                          <span className="text-slate-950 font-black">Create New Group</span>
                        </button>

                        <Link
                          to="/accounting-group"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className={`block py-1.5 px-2.5 rounded-lg transition-all font-bold ${
                            location.pathname === '/accounting-group' && !location.search
                              ? 'bg-primary-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800/60'
                          }`}
                        >
                          All Ledger Groups
                        </Link>

                        {sidebarGroups.map((g) => {
                          const isGroupSelected = location.search.includes(encodeURIComponent(g));
                          return (
                            <Link
                              key={g}
                              to={`/accounting-group?groupName=${encodeURIComponent(g)}`}
                              onClick={() => setIsMobileMenuOpen(false)}
                              className={`block py-1.5 px-2.5 rounded-lg transition-all truncate ${
                                isGroupSelected
                                  ? 'bg-primary-600 text-white font-bold'
                                  : 'text-slate-300 hover:bg-slate-800/60'
                              }`}
                            >
                              {g}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.name}
                  to={item.path}
                  title={isSidebarCollapsed ? item.name : undefined}
                  onClick={() => { setFocusedMenuIdx(idx); setIsMobileMenuOpen(false); }}
                  className={`flex items-center space-x-3 rounded-xl text-sm font-medium transition-all ${
                    isSidebarCollapsed ? 'px-3 py-3 justify-center' : 'px-4 py-3'
                  } ${
                    isActive 
                      ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30 font-bold' 
                      : isFocused
                      ? 'bg-[#1a1208] text-white ring-2 ring-primary-500 font-bold'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                  }`}
                >
                  <div className="shrink-0">{item.icon}</div>
                  {!isSidebarCollapsed && <span className="truncate">{item.name}</span>}
                </Link>
              );
            })}
          </div>

          <div className="mt-auto space-y-1.5 pt-4 border-t border-slate-850">
            <button
              onClick={handleLogout}
              title={isSidebarCollapsed ? 'Logout' : undefined}
              className={`w-full flex items-center space-x-3 rounded-xl text-sm font-medium text-rose-400 hover:bg-rose-950/20 hover:text-rose-300 transition-all text-left ${
                isSidebarCollapsed ? 'px-3 py-3 justify-center' : 'px-4 py-3'
              }`}
            >
              <LogOut className="h-5 w-5 shrink-0" />
              {!isSidebarCollapsed && <span>Logout</span>}
            </button>
            {!isSidebarCollapsed && (
              <div className="text-center pt-2">
                <span className="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">
                  {isSuperAdmin ? 'Superadmin Portal' : (isAdmin ? 'Girvi Management' : 'Store Manager Panel')}
                </span>
                <span className="text-[9px] text-slate-600 font-mono mt-0.5 block">
                  v1.0.0 (Financial Apr26)
                </span>
              </div>
            )}
          </div>
        </aside>

        {/* 3. CREATE NEW GROUP MODAL FROM SIDEBAR */}
        {showCreateSidebarGroupModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 font-sans">
            <div className="w-full max-w-md bg-slate-950 border-2 border-emerald-500/60 rounded-2xl p-6 shadow-2xl space-y-4 text-slate-200">
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <h3 className="text-base font-extrabold text-white flex items-center space-x-2">
                  <Plus className="h-5 w-5 text-emerald-400" />
                  <span>Create New Customer Group</span>
                </h3>
                <button 
                  onClick={() => setShowCreateSidebarGroupModal(false)}
                  className="p-1 text-slate-400 hover:text-[#1a1208] rounded-lg hover:bg-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateSidebarGroup} className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-300 font-bold mb-1.5 uppercase tracking-wide">
                    Group / Area / Station Name *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={newSidebarGroupName}
                    onChange={(e) => setNewSidebarGroupName(e.target.value)}
                    placeholder="e.g. Potiyakala, Funda, Durg, Dania..."
                    className="w-full px-3 py-2 bg-slate-900 border border-emerald-500/50 rounded-lg text-emerald-300 font-bold placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Customers assigned to this group/station will be organized under this section.
                  </p>
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t border-slate-850">
                  <button
                    type="button"
                    onClick={() => setShowCreateSidebarGroupModal(false)}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-850 text-slate-300 font-bold rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black rounded-lg shadow-md"
                  >
                    Save Group
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 3. MAIN CONTENT VIEW */}
        <main className="flex-1 p-3 md:p-3.5 overflow-y-auto max-w-full print:p-0">
          {children}
        </main>
      </div>

      {/* 4. PERSISTENT FOOTER */}
      <footer className="hidden md:flex bg-slate-950 border-t border-slate-850 px-4 py-1.5 text-center text-[11px] text-slate-500 flex-col md:flex-row justify-between items-center no-print mt-auto">
        <div>
          <span className="font-semibold text-slate-400">
            {companyDetails ? companyDetails.name : 'Gold-Silver Loan System'}
          </span>
          {companyDetails?.address && ` — ${companyDetails.address}, ${companyDetails.city}`}
        </div>
        <div className="mt-0.5 md:mt-0 flex space-x-4">
          {companyDetails?.gstin && (
            <span>
              GSTIN: <span className="font-mono text-slate-400">{companyDetails.gstin}</span>
            </span>
          )}
          {companyDetails?.phone && (
            <span>
              Ph: <span className="text-slate-400">{companyDetails.phone}</span>
            </span>
          )}
        </div>
      </footer>

      {/* LEDGER OVERLAY MODAL (CTRL+L Shortcut) */}
      {showLedgerModal && (
        <div id="ledger-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in no-print">
          <div className="w-full max-w-7xl bg-[#fffdfa] border-2 border-[#dccbb5] rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex justify-between items-center px-6 py-3.5 border-b-2 border-[#dccbb5] bg-[#f5ede0]">
              <div className="flex items-center space-x-2.5">
                <BookOpen className="h-6 w-6 text-[#1a1208]" />
                <h2 className="text-xl font-black text-[#1a1208] tracking-wide">General Ledger & Accounts</h2>
              </div>
              <button 
                type="button"
                onClick={handleCloseLedgerModal}
                className="p-1.5 text-[#1a1208] hover:text-rose-600 rounded-lg hover:bg-[#ebdcc8] transition-all cursor-pointer"
                title="Close (ESC)"
              >
                <X className="h-6 w-6 text-[#1a1208]" />
              </button>
            </div>

            {/* Modal Tabs Selector */}
            <div className="flex border-b-2 border-[#dccbb5] bg-[#ebdcc8] p-2 space-x-2">
              <button
                type="button"
                onClick={() => setLedgerSubTab('list')}
                className={`px-4 py-2 text-xs font-black rounded-lg transition-all cursor-pointer ${
                  ledgerSubTab === 'list' ? 'bg-[#875522] text-white shadow-sm' : 'bg-white/80 hover:bg-white text-[#2b1b0e] border border-[#dccbb5]'
                }`}
              >
                Ledger Accounts List
              </button>
              <button
                type="button"
                onClick={() => {
                  setLedgerSubTab('details');
                  if (selectedLedgerId) fetchLedgerTx(selectedLedgerId, detailFromDate, detailToDate, detailFilterPeriod);
                }}
                className={`px-4 py-2 text-xs font-black rounded-lg transition-all cursor-pointer ${
                  ledgerSubTab === 'details' ? 'bg-[#875522] text-white shadow-sm' : 'bg-white/80 hover:bg-white text-[#2b1b0e] border border-[#dccbb5]'
                }`}
              >
                Detailed Statements & DDs
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-[#1a1208] bg-[#fcfaf7]">
              {/* TAB 1: ACCOUNTS LIST VIEW */}
              {ledgerSubTab === 'list' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-white p-3.5 border-2 border-[#dccbb5] rounded-xl shadow-xs">
                    <h3 className="text-sm font-black text-[#1a1208]">Registered Ledger Accounts</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAccId(null);
                        setShowCreateForm(!showCreateForm);
                      }}
                      className="px-3.5 py-1.5 bg-[#875522] hover:bg-[#724619] text-white text-xs font-black rounded-lg transition-colors flex items-center space-x-1.5 shadow-xs cursor-pointer"
                    >
                      {showCreateForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      <span>{showCreateForm ? 'Hide Form' : 'Create Account'}</span>
                    </button>
                  </div>

                  <div className={showCreateForm ? "grid grid-cols-1 lg:grid-cols-3 gap-6" : "block"}>
                    {/* Account Creation/Editing Form */}
                    {showCreateForm && (
                      <div className="lg:col-span-1 bg-[#faf6ee] p-4 border-2 border-[#dccbb5] rounded-xl space-y-3 h-fit">
                        <h3 className="text-sm font-black text-[#1a1208] border-b border-[#dccbb5] pb-2">
                          {editingAccId ? 'Edit Ledger Account' : 'Create Custom Account'}
                        </h3>
                        {editingAccId ? (
                          <form onSubmit={handleUpdateAccount} className="space-y-3 text-xs">
                            <div>
                              <label className="block text-[#1a1208] font-black mb-1">Account Name</label>
                              <input
                                type="text"
                                required
                                value={editAccForm.name}
                                onChange={(e) => setEditAccForm({ ...editAccForm, name: e.target.value })}
                                className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                              />
                            </div>
                            <div>
                              <label className="block text-[#1a1208] font-black mb-1">Accounting Group</label>
                              <select
                                value={editAccForm.group}
                                onChange={(e) => setEditAccForm({ ...editAccForm, group: e.target.value })}
                                className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                              >
                                <option value="cash">Cash</option>
                                <option value="bank">Bank</option>
                                <option value="crediter">Creditor</option>
                                <option value="debiter">Debtor</option>
                                <option value="custom">Custom...</option>
                              </select>
                            </div>
                            {editAccForm.group === 'custom' && (
                              <div>
                                <label className="block text-[#1a1208] font-black mb-1">Custom Group Name</label>
                                <input
                                  type="text"
                                  required
                                  value={editAccForm.customGroup}
                                  onChange={(e) => setEditAccForm({ ...editAccForm, customGroup: e.target.value })}
                                  placeholder="e.g. expenses"
                                  className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                                />
                              </div>
                            )}
                            <div>
                              <label className="block text-[#1a1208] font-black mb-1">Opening Balance (₹)</label>
                              <input
                                type="number"
                                required
                                value={editAccForm.openingBalance}
                                onChange={(e) => setEditAccForm({ ...editAccForm, openingBalance: Number(e.target.value) })}
                                className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black font-mono focus:outline-none focus:border-[#875522]"
                              />
                            </div>
                            <div className="flex space-x-2 pt-2">
                              <button type="submit" className="flex-1 py-2 bg-[#875522] hover:bg-[#724619] text-white rounded-lg font-black">
                                Update
                              </button>
                              <button type="button" onClick={() => { setEditingAccId(null); setShowCreateForm(false); }} className="flex-1 py-2 bg-[#e5d8c3] hover:bg-[#d5c7b3] text-[#1a1208] rounded-lg font-black">
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <form onSubmit={handleCreateAccount} className="space-y-3 text-xs">
                            <div>
                              <label className="block text-[#1a1208] font-black mb-1">Account Name</label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. HDFC Current A/C"
                                value={newAccForm.name}
                                onChange={(e) => setNewAccForm({ ...newAccForm, name: e.target.value })}
                                className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black placeholder-[#8c7b68] focus:outline-none focus:border-[#875522]"
                              />
                            </div>
                            <div>
                              <label className="block text-[#1a1208] font-black mb-1">Accounting Group</label>
                              <select
                                value={newAccForm.group}
                                onChange={(e) => setNewAccForm({ ...newAccForm, group: e.target.value })}
                                className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                              >
                                <option value="cash">Cash</option>
                                <option value="bank">Bank</option>
                                <option value="crediter">Creditor</option>
                                <option value="debiter">Debtor</option>
                                <option value="custom">Custom...</option>
                              </select>
                            </div>
                            {newAccForm.group === 'custom' && (
                              <div>
                                <label className="block text-[#1a1208] font-black mb-1">Custom Group Name</label>
                                <input
                                  type="text"
                                  required
                                  value={newAccForm.customGroup}
                                  onChange={(e) => setNewAccForm({ ...newAccForm, customGroup: e.target.value })}
                                  placeholder="e.g. expenses"
                                  className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                                />
                              </div>
                            )}
                            <div>
                              <label className="block text-[#1a1208] font-black mb-1">Opening Balance (₹)</label>
                              <input
                                type="number"
                                placeholder="0.00"
                                value={newAccForm.openingBalance || ''}
                                onChange={(e) => setNewAccForm({ ...newAccForm, openingBalance: Number(e.target.value) })}
                                className="w-full px-3 py-2 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black font-mono focus:outline-none focus:border-[#875522]"
                              />
                            </div>
                            <button type="submit" className="w-full py-2 bg-[#875522] hover:bg-[#724619] text-white rounded-lg font-black flex items-center justify-center space-x-1 shadow-xs">
                              <Plus className="h-4 w-4" />
                              <span>Add Account</span>
                            </button>
                          </form>
                        )}
                      </div>
                    )}

                    {/* Accounts List Table */}
                    <div className={showCreateForm ? "lg:col-span-2" : "w-full"}>
                      <div className="overflow-x-auto border-2 border-[#dccbb5] rounded-xl shadow-xs bg-white">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#ebe1d1] border-b-2 border-[#dccbb5] text-xs text-[#1a1208] uppercase font-black tracking-wider">
                              <th className="py-2.5 px-4 text-[#1a1208] font-black">Account Name</th>
                              <th className="py-2.5 px-4 text-[#1a1208] font-black">Group</th>
                              <th className="py-2.5 px-4 text-right text-[#1a1208] font-black">Opening Bal</th>
                              <th className="py-2.5 px-4 text-right text-[#1a1208] font-black">Additions (Inflows)</th>
                              <th className="py-2.5 px-4 text-right text-[#b71c1c] font-black">Deductions (Outflows)</th>
                              <th className="py-2.5 px-4 text-right text-[#1a1208] font-black">Closing Balance</th>
                              <th className="py-2.5 px-4 text-center text-[#1a1208] font-black">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#dccbb5] text-xs">
                            {ledgers.length === 0 ? (
                              <tr>
                                <td colSpan="7" className="py-8 text-center text-[#6e5e4d] font-bold italic">No ledger accounts registered.</td>
                              </tr>
                            ) : (
                              ledgers.map(acc => (
                                <tr 
                                  key={acc._id} 
                                  onClick={() => {
                                    setSelectedLedgerId(acc._id);
                                    setLedgerSubTab('details');
                                    fetchLedgerTx(acc._id, detailFromDate, detailToDate, detailFilterPeriod);
                                  }}
                                  className="hover:bg-[#faf6ee] cursor-pointer transition-all text-[#1a1208]"
                                >
                                  <td className="py-2.5 px-4 font-black text-[#1a1208] flex items-center space-x-2">
                                    <span>{acc.name}</span>
                                    {acc.name === 'Cash' && (
                                      <span className="px-2 py-0.5 bg-[#f5ede0] border border-[#dccbb5] text-[#1a1208] text-[10px] font-black rounded">
                                        MAIN VAULT
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 uppercase text-xs font-black text-[#524434]">{acc.group}</td>
                                  <td className="py-2.5 px-4 text-right font-mono font-black text-[#1a1208]">₹{formatIndianCurrency(acc.openingBalance || 0)}</td>
                                  <td className="py-2.5 px-4 text-right font-mono font-black text-[#1a1208]">+₹{formatIndianCurrency(acc.totalAdd || 0)}</td>
                                  <td className="py-2.5 px-4 text-right font-mono font-black text-[#b71c1c]">-₹{formatIndianCurrency(acc.totalDeduct || 0)}</td>
                                  <td className="py-2.5 px-4 text-right font-mono font-black text-sm">
                                    <span className="bg-[#fff8e1] text-[#1a1208] px-2 py-0.5 rounded border border-[#1a1208] font-black">
                                      ₹{formatIndianCurrency(acc.closingBalance || 0)}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex justify-center items-center space-x-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedLedgerId(acc._id);
                                          setLedgerSubTab('details');
                                          fetchLedgerTx(acc._id, detailFromDate, detailToDate, detailFilterPeriod);
                                        }}
                                        className="px-3 py-1 bg-[#875522] hover:bg-[#724619] text-white rounded text-xs font-black shadow-xs cursor-pointer"
                                      >
                                        Statement →
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAccId(acc._id);
                                          setEditAccForm({
                                            name: acc.name,
                                            group: ['cash', 'bank', 'crediter', 'debiter'].includes(acc.group) ? acc.group : 'custom',
                                            customGroup: ['cash', 'bank', 'crediter', 'debiter'].includes(acc.group) ? '' : acc.group,
                                            openingBalance: acc.openingBalance
                                          });
                                          setShowCreateForm(true);
                                        }}
                                        className="px-2.5 py-1 bg-white hover:bg-[#faf6ee] text-[#1a1208] border border-[#dccbb5] rounded text-xs font-black shadow-xs cursor-pointer"
                                      >
                                        Edit
                                      </button>
                                      {acc.name !== 'Cash' && !acc.bankId && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteAccount(acc._id)}
                                          className="p-1 text-rose-600 hover:text-rose-800 cursor-pointer"
                                          title="Delete Account"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: DETAILED STATEMENT VIEW */}
              {ledgerSubTab === 'details' && (
                <div className="space-y-2">
                  {/* Row 1: Left: Back Button + Account Selector. Right: Summary Balances & Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-xl border-2 border-[#dccbb5] shadow-xs">
                    {/* Left: Back & Account Selector */}
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => setLedgerSubTab('list')}
                        className="px-2.5 py-1 bg-[#2b1b0e] hover:bg-black text-white text-[11px] font-black rounded-lg transition-all flex items-center space-x-1.5 shadow-sm cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5 text-white" />
                        <span>Back (ESC)</span>
                      </button>
                      <div className="flex items-center space-x-1">
                        <span className="font-black text-[#1a1208] text-[11px]">A/C:</span>
                        <select
                          value={selectedLedgerId}
                          onChange={(e) => {
                            setSelectedLedgerId(e.target.value);
                            fetchLedgerTx(e.target.value, detailFromDate, detailToDate, detailFilterPeriod);
                          }}
                          className="px-2 py-1 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] text-[11px] font-black focus:outline-none focus:border-[#875522] shadow-xs cursor-pointer"
                        >
                          {ledgers.map(l => (
                            <option key={l._id} value={l._id} className="text-[#1a1208] font-bold">
                              {l.name} ({l.group.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Right: Summary Balances & Actions */}
                    {(() => {
                      const acc = ledgers.find(l => l._id === selectedLedgerId) || {};
                      const opening = statementSummary.openingBalance !== undefined ? statementSummary.openingBalance : (acc.openingBalance || 0);
                      const totalAdd = statementSummary.totalAdd !== undefined ? statementSummary.totalAdd : (acc.totalAdd || 0);
                      const totalDeduct = statementSummary.totalDeduct !== undefined ? statementSummary.totalDeduct : (acc.totalDeduct || 0);
                      const closing = statementSummary.closingBalance !== undefined ? statementSummary.closingBalance : (acc.closingBalance || (opening + totalAdd - totalDeduct));

                      return (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Opening Balance */}
                          <div className="bg-[#fbf9f4] px-2 py-0.5 rounded-lg border border-[#dccbb5] shadow-xs">
                            <span className="text-[#6e5e4d] block text-[8px] uppercase font-black tracking-wider">Opening Bal</span>
                            <span className="text-[#1a1208] font-black font-mono text-[11.5px]">₹{formatIndianCurrency(opening)}</span>
                          </div>

                          {/* Total Inflow */}
                          <div className="bg-[#f5ede0] px-2 py-0.5 rounded-lg border border-[#dccbb5] shadow-xs">
                            <span className="text-[#1a1208] block text-[8px] uppercase font-black tracking-wider">Inflow (+)</span>
                            <span className="text-[#1a1208] font-black font-mono text-[11.5px]">+₹{formatIndianCurrency(totalAdd)}</span>
                          </div>

                          {/* Total Outflow */}
                          <div className="bg-[#fdf2f2] px-2 py-0.5 rounded-lg border border-[#ef9a9a] shadow-xs">
                            <span className="text-[#b71c1c] block text-[8px] uppercase font-black tracking-wider">Outflow (-)</span>
                            <span className="text-[#b71c1c] font-black font-mono text-[11.5px]">-₹{formatIndianCurrency(totalDeduct)}</span>
                          </div>

                          {/* Closing Balance */}
                          <div className="bg-[#fff8e1] px-2.5 py-0.5 rounded-lg border-2 border-[#1a1208] shadow-sm">
                            <span className="text-[#78350f] block text-[8px] uppercase font-black tracking-wider">Closing Bal</span>
                            <span className="text-[#1a1208] font-black font-mono text-xs">₹{formatIndianCurrency(closing)}</span>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center space-x-1 ml-0.5">
                            <button
                              type="button"
                              onClick={handlePrintLedger}
                              className="px-2.5 py-1 bg-white hover:bg-[#f5ede0] border-2 border-[#dccbb5] text-[#1a1208] rounded-lg flex items-center space-x-1 font-black text-[11px] shadow-xs transition-all cursor-pointer"
                            >
                              <Printer className="h-3 w-3 text-[#1a1208]" />
                              <span className="text-[#1a1208]">Print</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowTxForm(!showTxForm)}
                              className="px-2.5 py-1 bg-[#875522] hover:bg-[#724619] text-white text-[11px] font-black rounded-lg transition-colors flex items-center space-x-1 shadow-xs cursor-pointer"
                            >
                              {showTxForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                              <span>{showTxForm ? 'Hide' : '+ Post'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Row 2: Period Filter Bar */}
                  <div className="flex items-center justify-between flex-wrap gap-1.5 bg-white p-2 rounded-xl border-2 border-[#dccbb5] shadow-xs">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-[#1a1208] font-black text-[10.5px] uppercase tracking-wider">Period:</span>
                      <button
                        type="button"
                        onClick={() => handleDetailPeriodChange('fy')}
                        className={`px-2.5 py-0.5 rounded font-black text-[10.5px] transition cursor-pointer ${
                          detailFilterPeriod === 'fy'
                            ? 'bg-[#875522] text-white shadow-sm'
                            : 'bg-white text-[#1a1208] border border-[#dccbb5] hover:bg-[#f5ede0]'
                        }`}
                      >
                        This FY (2026-27)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDetailPeriodChange('month')}
                        className={`px-2.5 py-0.5 rounded font-black text-[10.5px] transition cursor-pointer ${
                          detailFilterPeriod === 'month'
                            ? 'bg-[#875522] text-white shadow-sm'
                            : 'bg-white text-[#1a1208] border border-[#dccbb5] hover:bg-[#f5ede0]'
                        }`}
                      >
                        This Month
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDetailPeriodChange('today')}
                        className={`px-2.5 py-0.5 rounded font-black text-[10.5px] transition cursor-pointer ${
                          detailFilterPeriod === 'today'
                            ? 'bg-[#875522] text-white shadow-sm'
                            : 'bg-white text-[#1a1208] border border-[#dccbb5] hover:bg-[#f5ede0]'
                        }`}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDetailPeriodChange('all')}
                        className={`px-2.5 py-0.5 rounded font-black text-[10.5px] transition cursor-pointer ${
                          detailFilterPeriod === 'all'
                            ? 'bg-[#875522] text-white shadow-sm'
                            : 'bg-white text-[#1a1208] border border-[#dccbb5] hover:bg-[#f5ede0]'
                        }`}
                      >
                        All Time
                      </button>
                    </div>

                    {/* KEYBOARD TYPE-SEARCH INPUT */}
                    <div className="relative flex-1 min-w-[200px] max-w-sm mx-1">
                      <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#1a1208]" />
                      <input
                        ref={detailSearchInputRef}
                        type="text"
                        value={detailSearchQuery}
                        onChange={(e) => {
                          setDetailSearchQuery(e.target.value);
                          setLedgerTxActiveIndex(0);
                        }}
                        placeholder="Type to search Deal #, Party, Details, Amt..."
                        className="w-full pl-8 pr-7 py-0.5 bg-[#faf6ee] border-2 border-[#dccbb5] rounded-lg text-[#1a1208] text-[11px] font-bold placeholder-[#8c7e6d] focus:outline-none focus:border-[#875522] focus:bg-white shadow-xs"
                      />
                      {detailSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setDetailSearchQuery('');
                            setLedgerTxActiveIndex(0);
                            detailSearchInputRef.current?.focus();
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#1a1208] hover:text-black font-black text-xs cursor-pointer"
                          title="Clear Search (ESC)"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="flex items-center space-x-1.5 font-mono text-[10.5px]">
                      <span className="text-[#1a1208] font-black text-[10.5px]">From:</span>
                      <input
                        type="date"
                        value={detailFromDate}
                        onChange={(e) => {
                          setDetailFromDate(e.target.value);
                          setDetailFilterPeriod('custom');
                          if (selectedLedgerId) fetchLedgerTx(selectedLedgerId, e.target.value, detailToDate, 'custom');
                        }}
                        className="bg-white border border-[#dccbb5] px-2 py-0.5 rounded text-[#1a1208] text-[10.5px] font-black focus:outline-none focus:border-[#875522] shadow-xs"
                      />
                      <span className="text-[#1a1208] font-black text-[10.5px]">To:</span>
                      <input
                        type="date"
                        value={detailToDate}
                        onChange={(e) => {
                          setDetailToDate(e.target.value);
                          setDetailFilterPeriod('custom');
                          if (selectedLedgerId) fetchLedgerTx(selectedLedgerId, detailFromDate, e.target.value, 'custom');
                        }}
                        className="bg-white border border-[#dccbb5] px-2 py-0.5 rounded text-[#1a1208] text-[10.5px] font-black focus:outline-none focus:border-[#875522] shadow-xs"
                      />
                    </div>
                  </div>

                  <div className={showTxForm ? "grid grid-cols-1 lg:grid-cols-3 gap-4" : "block"}>
                    {/* Add manual entry form */}
                    {showTxForm && (
                      <div className="lg:col-span-1 bg-[#faf6ee] p-3 border-2 border-[#dccbb5] rounded-xl space-y-2.5 h-fit text-[11px]">
                        <h3 className="text-xs font-black text-[#1a1208] border-b border-[#dccbb5] pb-1.5">Add Manual Transaction</h3>
                        <form onSubmit={handleCreateTx} className="space-y-2 text-[11px]">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[#1a1208] font-black mb-0.5">Date</label>
                              <input
                                type="date"
                                required
                                value={newTxForm.date}
                                onChange={(e) => setNewTxForm({ ...newTxForm, date: e.target.value })}
                                className="w-full px-2 py-1 bg-white border border-[#dccbb5] rounded text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                              />
                            </div>
                            <div>
                              <label className="block text-[#1a1208] font-black mb-0.5">Type</label>
                              <select
                                value={newTxForm.type}
                                onChange={(e) => setNewTxForm({ ...newTxForm, type: e.target.value })}
                                className="w-full px-2 py-1 bg-white border border-[#dccbb5] rounded text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                              >
                                <option value="add">Deposit / DD (+)</option>
                                <option value="deduct">Payment / Deduct (-)</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block text-[#1a1208] font-black mb-0.5">Amount (₹) *</label>
                            <input
                              type="number"
                              required
                              placeholder="0.00"
                              value={newTxForm.amount}
                              onChange={(e) => setNewTxForm({ ...newTxForm, amount: Number(e.target.value) })}
                              className="w-full px-2 py-1 bg-white border border-[#dccbb5] rounded text-[#1a1208] font-black font-mono focus:outline-none focus:border-[#875522]"
                            />
                          </div>
                          <div>
                            <label className="block text-[#1a1208] font-black mb-0.5">Remarks / Narrative</label>
                            <textarea
                              rows="2"
                              placeholder="Transaction notes"
                              value={newTxForm.remarks}
                              onChange={(e) => setNewTxForm({ ...newTxForm, remarks: e.target.value })}
                              className="w-full px-2 py-1 bg-white border border-[#dccbb5] rounded text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full py-1.5 bg-[#875522] hover:bg-[#724619] text-white font-black rounded transition-colors flex items-center justify-center space-x-1 shadow-xs cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Save Transaction</span>
                          </button>
                        </form>
                      </div>
                    )}

                    {/* Transaction Statement Table */}
                    <div className={showTxForm ? "lg:col-span-2 w-full" : "w-full"}>
                      <div className="border-2 border-[#dccbb5] rounded-xl overflow-hidden bg-white shadow-xs">
                        <div className="overflow-y-auto max-h-[58vh]">
                          <table className="w-full text-left border-collapse table-auto">
                            <thead className="sticky top-0 z-10 bg-[#ebe1d1] border-b-2 border-[#dccbb5] text-[10px] text-[#1a1208] font-black uppercase tracking-wider">
                              <tr>
                                <th className="py-2 px-1.5 text-center w-7 text-[#1a1208] font-black">#</th>
                                <th className="py-2 px-2 text-[#1a1208] font-black whitespace-nowrap">Date</th>
                                <th className="py-2 px-2 text-[#1a1208] font-black whitespace-nowrap">Ref / Deal</th>
                                <th className="py-2 px-2 text-[#1a1208] font-black">Party / Customer</th>
                                <th className="py-2 px-2 text-[#1a1208] font-black">Particulars / Details</th>
                                <th className="py-2 px-1 text-center text-[#1a1208] font-black">Type</th>
                                <th className="py-2 px-2 text-right text-[#1a1208] font-black whitespace-nowrap">Inflow (Dr +)</th>
                                <th className="py-2 px-2 text-right text-[#b71c1c] font-black whitespace-nowrap">Outflow (Cr -)</th>
                                <th className="py-2 px-2 text-right text-[#1a1208] font-black whitespace-nowrap">Balance</th>
                                <th className="py-2 px-1 text-center text-[#1a1208] font-black w-7">Act</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#dccbb5] text-[11px]">
                              {(!filteredLedgerTransactions || filteredLedgerTransactions.length === 0) ? (
                                <tr>
                                  <td colSpan="10" className="py-8 text-center text-[#6e5e4d] font-bold italic text-xs">
                                    {detailSearchQuery ? `No transactions found matching "${detailSearchQuery}". Press ESC to clear search.` : 'No transactions recorded for this period.'}
                                  </td>
                                </tr>
                              ) : (
                                filteredLedgerTransactions.map((t, idx) => {
                                  const isActive = ledgerTxActiveIndex === idx;
                                  const isAdd = t.type === 'add';
                                  return (
                                    <tr
                                      key={t._id}
                                      ref={(el) => {
                                        if (isActive && el) {
                                          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                                        }
                                      }}
                                      onClick={() => openLedgerModalTx(t)}
                                      onMouseEnter={() => setLedgerTxActiveIndex(idx)}
                                      className={`cursor-pointer transition-all ${
                                        isActive
                                          ? 'bg-[#fff3cd] font-bold text-[#1a1208] border-l-4 border-l-[#1a1208] shadow-xs'
                                          : 'hover:bg-[#faf6ee] text-[#1a1208]'
                                      }`}
                                    >
                                      <td className="py-1.5 px-1 text-center text-[#524434] font-mono font-black text-[10px]">{idx + 1}</td>
                                      <td className="py-1.5 px-2 font-mono text-[#1a1208] font-black whitespace-nowrap text-[10.5px]">{new Date(t.date).toLocaleDateString()}</td>
                                      <td className="py-1.5 px-2 whitespace-nowrap">
                                        {t.refNo ? (
                                          <span className="font-mono font-black text-[#78350f] bg-[#fff8e1] px-1.5 py-0.5 rounded border border-[#1a1208] text-[9.5px]">
                                            {t.refNo}
                                          </span>
                                        ) : (
                                          <span className="text-[#8c7b68] font-mono text-[10px]">-</span>
                                        )}
                                      </td>
                                      <td className="py-1.5 px-2 max-w-[125px] truncate">
                                        <div className="font-black text-[#1a1208] text-[10.5px] truncate">{t.partyName || '-'}</div>
                                        {t.partyStation && <div className="text-[9px] text-[#6e5e4d] font-bold truncate">{t.partyStation}</div>}
                                      </td>
                                      <td className="py-1.5 px-2 max-w-[210px] truncate text-[#1a1208] font-medium text-[10.5px]" title={t.particulars || t.remarks}>
                                        {t.particulars || t.remarks || '-'}
                                      </td>
                                      <td className="py-1.5 px-1 text-center whitespace-nowrap">
                                        <span className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider ${
                                          t.voucherType === 'PLEDGE LOAN' ? 'bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5]' :
                                          t.voucherType === 'SETTLEMENT' ? 'bg-[#f5ede0] text-[#1a1208] border border-[#dccbb5]' :
                                          t.voucherType === 'REPAYMENT' ? 'bg-[#dbeafe] text-[#1e40af] border border-[#93c5fd]' :
                                          isAdd ? 'bg-[#f5ede0] text-[#1a1208] border border-[#dccbb5]' : 'bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5]'
                                        }`}>
                                          {t.voucherType || (isAdd ? 'RECEIPT' : 'PAYMENT')}
                                        </span>
                                      </td>
                                      <td className="py-1.5 px-2 text-right font-mono font-black text-[#1a1208] text-[11px] whitespace-nowrap">
                                        {isAdd ? `+₹${formatIndianCurrency(t.amount)}` : '-'}
                                      </td>
                                      <td className="py-1.5 px-2 text-right font-mono font-black text-[#b71c1c] text-[11px] whitespace-nowrap">
                                        {!isAdd ? `-₹${formatIndianCurrency(t.amount)}` : '-'}
                                      </td>
                                      <td className="py-1.5 px-2 text-right font-mono font-black text-[#1a1208] text-[11px] whitespace-nowrap">
                                        ₹{formatIndianCurrency(t.runningBalance !== undefined ? t.runningBalance : 0)}
                                      </td>
                                      <td className="py-1.5 px-1 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                        {t.refType === 'deal' || t.refType === 'transaction' ? (
                                          <button 
                                            type="button"
                                            onClick={() => openLedgerModalTx(t)} 
                                            className="p-1 text-[#875522] hover:text-black rounded hover:bg-[#ebe1d1] transition-colors cursor-pointer"
                                            title="Edit Voucher / Deal"
                                          >
                                            <Edit3 className="h-3.5 w-3.5" />
                                          </button>
                                        ) : (
                                          <div className="flex items-center justify-center space-x-1">
                                            <button 
                                              type="button"
                                              onClick={() => handleOpenEditVoucher(t)} 
                                              className="p-1 text-[#875522] hover:text-black rounded hover:bg-[#ebe1d1] transition-colors cursor-pointer" 
                                              title="Edit Receipt / Voucher"
                                            >
                                              <Edit3 className="h-3.5 w-3.5" />
                                            </button>
                                            <button 
                                              type="button"
                                              onClick={() => handleDeleteTx(t)} 
                                              className="p-1 text-rose-600 hover:text-rose-800 rounded hover:bg-rose-50 transition-colors cursor-pointer" 
                                              title="Delete Receipt / Voucher"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                            {ledgerTransactions && ledgerTransactions.length > 0 && (() => {
                              const acc = ledgers.find(l => l._id === selectedLedgerId) || {};
                              const totalAdd = statementSummary.totalAdd !== undefined ? statementSummary.totalAdd : (acc.totalAdd || 0);
                              const totalDeduct = statementSummary.totalDeduct !== undefined ? statementSummary.totalDeduct : (acc.totalDeduct || 0);
                              const closing = statementSummary.closingBalance !== undefined ? statementSummary.closingBalance : (acc.closingBalance || 0);
                              return (
                                <tfoot className="sticky bottom-0 z-10 bg-[#ebe1d1] border-t-2 border-[#dccbb5] font-mono text-[10.5px]">
                                  <tr>
                                    <td colSpan="6" className="py-2 px-2 font-sans font-black uppercase tracking-wider text-[#1a1208] text-right text-[10px]">
                                      TOTALS / CLOSING BALANCE:
                                    </td>
                                    <td className="py-2 px-2 text-right text-[#1a1208] font-black text-[11px] whitespace-nowrap">
                                      +₹{formatIndianCurrency(totalAdd)}
                                    </td>
                                    <td className="py-2 px-2 text-right text-[#b71c1c] font-black text-[11px] whitespace-nowrap">
                                      -₹{formatIndianCurrency(totalDeduct)}
                                    </td>
                                    <td className="py-2 px-2 text-right whitespace-nowrap">
                                      <span className="bg-[#fff8e1] text-[#1a1208] px-2 py-0.5 rounded border-2 border-[#1a1208] font-black text-[11px]">
                                        ₹{formatIndianCurrency(closing)}
                                      </span>
                                    </td>
                                    <td></td>
                                  </tr>
                                </tfoot>
                              );
                            })()}
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer hint */}
            <div className="px-6 py-2 border-t-2 border-[#dccbb5] bg-[#f5ede0] text-center text-xs text-[#1a1208] font-bold flex justify-between items-center">
              <span>Press <kbd className="bg-[#2b1b0e] text-white px-2 py-0.5 rounded font-black font-mono">ESC</kbd> to return / clear search, or type directly from keyboard to filter transactions.</span>
              <span className="text-[#6e5e4d] font-black">Jeweller Mortgage Ledger v1.0</span>
            </div>
          </div>
        </div>
      )}

      {/* EDIT RECEIPT / VOUCHER MODAL */}
      {showEditVoucherModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans no-print animate-fade-in">
          <div className="w-full max-w-lg bg-[#faf6ee] border-2 border-[#dccbb5] rounded-2xl shadow-2xl overflow-hidden flex flex-col text-[#1a1208]">
            {/* Header */}
            <div className="bg-[#f5ede0] border-b-2 border-[#dccbb5] px-5 py-3.5 flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <span className="p-1.5 bg-[#875522] text-white rounded-lg">
                  <Edit3 className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#1a1208] uppercase tracking-wide">
                    Edit {editVoucherForm.voucherType.toUpperCase()} Voucher
                  </h3>
                  <span className="text-[10px] text-[#6e5e4d] font-mono font-bold">
                    {editVoucherForm.voucherNo}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditVoucherModal(false)}
                className="p-1 text-[#6e5e4d] hover:text-[#1a1208] rounded-lg hover:bg-[#ebe1d1] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveEditVoucher} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#1a1208] font-black mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={editVoucherForm.date}
                    onChange={e => setEditVoucherForm({ ...editVoucherForm, date: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                  />
                </div>
                <div>
                  <label className="block text-[#1a1208] font-black mb-1">Category / Head</label>
                  <input
                    type="text"
                    placeholder="e.g. Owner Capital / Receipt"
                    value={editVoucherForm.category}
                    onChange={e => setEditVoucherForm({ ...editVoucherForm, category: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-bold focus:outline-none focus:border-[#875522]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#1a1208] font-black mb-1">
                    {editVoucherForm.voucherType === 'payment' ? 'Paid From A/C *' : 'Deposit To A/C *'}
                  </label>
                  <select
                    value={editVoucherForm.accountId}
                    onChange={e => setEditVoucherForm({ ...editVoucherForm, accountId: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black focus:outline-none focus:border-[#875522]"
                  >
                    {ledgers.map(l => (
                      <option key={l._id} value={l._id}>
                        {l.name} ({l.group.toUpperCase()})
                      </option>
                    ))}
                    {!ledgers.some(l => String(l._id) === String(editVoucherForm.accountId)) && editVoucherForm.accountId && (
                      <option value={editVoucherForm.accountId}>
                        {selectedLedgerItem?.name || 'Selected Account'}
                      </option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[#1a1208] font-black mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    placeholder="0.00"
                    value={editVoucherForm.amount}
                    onChange={e => setEditVoucherForm({ ...editVoucherForm, amount: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-black font-mono focus:outline-none focus:border-[#875522]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#1a1208] font-black mb-1">Party / Payer Name</label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Kumar..."
                  value={editVoucherForm.partyName}
                  onChange={e => setEditVoucherForm({ ...editVoucherForm, partyName: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-bold focus:outline-none focus:border-[#875522]"
                />
              </div>

              <div>
                <label className="block text-[#1a1208] font-black mb-1">Remarks / Particulars</label>
                <textarea
                  rows="2"
                  placeholder="Enter notes..."
                  value={editVoucherForm.remarks}
                  onChange={e => setEditVoucherForm({ ...editVoucherForm, remarks: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border-2 border-[#dccbb5] rounded-lg text-[#1a1208] font-bold focus:outline-none focus:border-[#875522]"
                />
              </div>

              {/* Actions */}
              <div className="flex justify-between items-center pt-3 border-t-2 border-[#dccbb5]">
                <button
                  type="button"
                  onClick={handleDeleteVoucher}
                  disabled={editVoucherForm.saving}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-lg transition-colors flex items-center space-x-1 shadow-sm cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Voucher</span>
                </button>

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowEditVoucherModal(false)}
                    className="px-3.5 py-1.5 bg-white hover:bg-[#f5ede0] border border-[#dccbb5] text-[#1a1208] font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editVoucherForm.saving}
                    className="px-4 py-1.5 bg-[#875522] hover:bg-[#724619] text-white font-black rounded-lg transition-colors flex items-center space-x-1 shadow-sm cursor-pointer"
                  >
                    <span>{editVoucherForm.saving ? 'Updating...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CTRL + L GLOBAL MARG ERP STYLE 4-SCREEN LEDGER SYSTEM */}
      {showCtrlLLookup && (() => {
        const q = ctrlLSearchQuery.trim().toLowerCase();
        const filteredList = allCombinedLedgers.filter(item => {
          if (!q) return true;
          return (
            (item.name && item.name.toLowerCase().includes(q)) ||
            (item.code && item.code.toLowerCase().includes(q)) ||
            (item.type && item.type.toLowerCase().includes(q)) ||
            (item.group && item.group.toLowerCase().includes(q)) ||
            (item.mobile && item.mobile.includes(q)) ||
            (item.area && item.area.toLowerCase().includes(q))
          );
        });

        const activeLedger = filteredList[ctrlLActiveIndex] || filteredList[0] || {};
        const companyName = companyDetails?.name || 'Jewellery & Pawnbrokers';
        const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });

        return (
          <div id="ctrl-l-lookup-overlay" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-1 md:p-3 no-print font-mono">
            <div className="bg-slate-950 border-2 border-emerald-600/70 rounded-2xl w-[98vw] max-w-[1750px] h-[95vh] shadow-2xl overflow-hidden text-slate-200 flex flex-col text-xs md:text-sm">
              
              {/* TOP MARG ERP GREEN BANNER */}
              <div className="bg-emerald-950/90 border-b border-emerald-600/60 px-5 py-3 flex justify-between items-center text-emerald-300 font-bold shrink-0">
                <div className="flex items-center space-x-3">
                  <span className="bg-emerald-800 text-slate-950 px-2.5 py-1 rounded font-extrabold uppercase text-xs md:text-sm">
                    {ctrlLStep === 'list' ? 'LEDGER ACCOUNTS' : ctrlLStep === 'datePrompt' ? 'LEDGER DISPLAY' : 'STATEMENT OF ACCOUNT'}
                  </span>
                  <span className="text-emerald-100 text-base md:text-lg font-black tracking-wide">{companyName}</span>
                </div>
                <div className="flex items-center space-x-4">
                  <span className="text-xs md:text-sm text-emerald-400 font-bold">Upto : {todayStr}</span>
                  <button
                    type="button"
                    onClick={() => setShowCtrlLLookup(false)}
                    className="text-slate-400 hover:text-[#1a1208] p-1 rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="h-5 w-5 text-emerald-400" />
                  </button>
                </div>
              </div>

              {/* SCREEN 1: LEDGER ACCOUNTS TABLE VIEW */}
              {ctrlLStep === 'list' && (
                <div className="flex flex-col flex-1 overflow-hidden">
                  {/* Filter Search Input */}
                  <div className="p-3.5 bg-slate-900 border-b border-slate-800 flex items-center space-x-3 shrink-0">
                    <Search className="h-5 w-5 text-emerald-400 shrink-0" />
                    <input
                      ref={ctrlLSearchInputRef}
                      type="text"
                      autoFocus
                      value={ctrlLSearchQuery}
                      onChange={(e) => {
                        setCtrlLSearchQuery(e.target.value);
                        setCtrlLActiveIndex(0);
                      }}
                      placeholder="Type any alphabet / name / station / code (Use ↓ ↑ & Enter)..."
                      className="w-full bg-white border-2 border-emerald-500 rounded-xl px-4 py-2 text-sm text-black placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                    />
                    <span className="text-xs text-slate-400 shrink-0 font-bold px-2">
                      {ctrlLLoading ? 'Loading...' : `${filteredList.length} Ledgers`}
                    </span>
                  </div>

                  {/* Split Table View */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
                    {/* Left: Ledgers Table (8 Cols) */}
                    <div className="lg:col-span-8 border-r border-slate-800 flex flex-col overflow-hidden bg-slate-955">
                      <div className="grid grid-cols-12 bg-slate-900 border-b border-slate-800 p-3 text-xs md:text-sm font-bold text-emerald-400 tracking-wider shrink-0">
                        <span className="col-span-5">LEDGER NAME</span>
                        <span className="col-span-3 text-center">STATION / AREA</span>
                        <span className="col-span-2 text-right">DEBIT (Dr)</span>
                        <span className="col-span-2 text-right">CREDIT (Cr)</span>
                      </div>

                      <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                        {filteredList.map((item, idx) => {
                          const isActive = ctrlLActiveIndex === idx;
                          return (
                            <div
                              key={`${item.type}-${item.id}-${idx}`}
                              ref={(el) => {
                                if (isActive && el) {
                                  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                                }
                              }}
                              onClick={() => handleSelectCombinedLedger(item)}
                              onMouseEnter={() => setCtrlLActiveIndex(idx)}
                              className={`grid grid-cols-12 p-2.5 rounded-lg text-xs md:text-sm cursor-pointer items-center transition-all ${
                                isActive
                                  ? 'bg-emerald-600 text-slate-950 font-extrabold shadow-md scale-[1.002]'
                                  : 'hover:bg-slate-900 text-slate-200 border-b border-slate-900/60'
                              }`}
                            >
                              <div className="col-span-5 truncate flex items-center space-x-2">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isActive ? 'bg-slate-950' : 'bg-emerald-400'}`} />
                                <span className="truncate uppercase font-bold">{item.name}</span>
                              </div>
                              <span className={`col-span-3 text-center truncate ${isActive ? 'text-slate-900' : 'text-rose-300 font-semibold'}`}>
                                {item.area || '-'}
                              </span>
                              <span className="col-span-2 text-right font-mono font-bold">
                                {item.debit > 0 ? item.debit.toFixed(2) : ''}
                              </span>
                              <span className="col-span-2 text-right font-mono font-bold">
                                {item.credit > 0 ? item.credit.toFixed(2) : ''}
                              </span>
                            </div>
                          );
                        })}

                        {!ctrlLLoading && filteredList.length === 0 && (
                          <div className="p-12 text-center text-slate-500 italic text-sm">No matching ledgers found.</div>
                        )}
                      </div>
                    </div>

                    {/* Right: Marg ERP Status Panel (4 Cols) */}
                    <div className="lg:col-span-4 bg-slate-900 p-5 flex flex-col justify-between overflow-y-auto space-y-4 text-xs md:text-sm border-l border-slate-800">
                      <div className="space-y-4">
                        <div className="border-b border-slate-800 pb-3 flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs text-emerald-400 font-bold uppercase tracking-wider block">Current Status</span>
                            <span className="text-base font-bold text-white uppercase block mt-1">{activeLedger.name || 'CASH'}</span>
                            <span className="text-xs text-slate-400 font-mono block">{activeLedger.type} • {activeLedger.code}</span>
                          </div>
                          {isAdminUser && activeLedger?.rawId && (
                            <button
                              type="button"
                              onClick={() => handleOpenModifyLedger(activeLedger)}
                              className="px-2.5 py-1.5 bg-[#1a1208] hover:bg-[#33281b] text-white rounded-lg text-[11px] font-black uppercase tracking-wide shadow cursor-pointer shrink-0"
                              title="Admin: Modify Ledger Name / No."
                            >
                              ✏️ Modify
                            </button>
                          )}
                        </div>

                        <div className="space-y-2.5 font-mono text-xs md:text-sm">
                          <div className="flex justify-between border-b border-slate-800/60 pb-1.5">
                            <span className="text-slate-400">Opening :</span>
                            <span className="text-slate-200 font-bold">{(activeLedger.opening || 0).toFixed(2)} Dr</span>
                          </div>
                          <div className="flex justify-between border-b border-slate-800/60 pb-1.5">
                            <span className="text-slate-400">Debit :</span>
                            <span className="text-emerald-400 font-bold">{(activeLedger.debit || 0).toFixed(2)} Dr</span>
                          </div>
                          <div className="flex justify-between border-b border-slate-800/60 pb-1.5">
                            <span className="text-slate-400">Credit :</span>
                            <span className="text-rose-400 font-bold">{(activeLedger.credit || 0).toFixed(2)} Cr</span>
                          </div>
                          <div className="flex justify-between border-b border-slate-800/60 pb-1.5">
                            <span className="text-slate-400">Balance :</span>
                            <span className="text-amber-400 font-extrabold font-mono">{(activeLedger.balance || 0).toFixed(2)} {activeLedger.balanceType || 'Dr'}</span>
                          </div>
                          <div className="flex justify-between pt-1 font-bold">
                            <span className="text-emerald-300">Net :</span>
                            <span className="text-emerald-300 font-mono font-extrabold text-base">{(activeLedger.balance || 0).toFixed(2)} {activeLedger.balanceType || 'Dr'}</span>
                          </div>
                        </div>

                        <div className="border-t border-slate-800 pt-3.5 space-y-2 text-xs">
                          <span className="text-[11px] text-slate-500 font-bold uppercase block">Master Details</span>
                          <div><span className="text-slate-500">Address:</span> <span className="text-slate-300 font-bold">{activeLedger.address || activeLedger.area || '-'}</span></div>
                          <div><span className="text-slate-500">Phone:</span> <span className="text-slate-300 font-bold">{activeLedger.mobile || '-'}</span></div>
                          <div><span className="text-slate-500">GSTN:</span> <span className="text-slate-300 font-bold">{activeLedger.gstin || '-'}</span></div>
                          <div><span className="text-slate-500">State:</span> <span className="text-slate-300 font-bold">{activeLedger.state || '22-CHHATTISGARH'}</span></div>
                        </div>
                      </div>

                      <div className="bg-slate-955 p-3 rounded-xl border border-slate-800 text-xs text-slate-400 font-mono text-center">
                        Press <kbd className="bg-emerald-950 text-emerald-400 px-1.5 py-0.5 rounded font-bold">Enter</kbd> to view statement
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SCREEN 2: LEDGER DISPLAY DATE RANGE PROMPT MODAL */}
              {ctrlLStep === 'datePrompt' && (
                <div className="flex-1 flex items-center justify-center p-6 bg-slate-955 relative">
                  <div className="bg-slate-900 border-2 border-emerald-500 rounded-2xl p-8 max-w-xl w-full shadow-2xl space-y-6 animate-in fade-in zoom-in duration-150">
                    <div className="border-b border-emerald-600/50 pb-3 flex justify-between items-center">
                      <h3 className="text-base font-black text-emerald-400 uppercase tracking-wider">LEDGER DISPLAY</h3>
                      <span className="text-sm font-bold text-white uppercase">{selectedLedgerItem?.name}</span>
                    </div>

                    <div className="bg-slate-955 p-5 rounded-2xl border border-slate-800 space-y-5">
                      <div className="flex items-center justify-center space-x-4 text-sm">
                        <span className="font-black text-slate-300 uppercase">FROM</span>
                        <input
                          type="date"
                          autoFocus
                          value={ctrlLFromDate}
                          onChange={(e) => setCtrlLFromDate(e.target.value)}
                          className="bg-slate-900 border-2 border-emerald-500 rounded-xl px-4 py-2 text-emerald-300 font-black focus:outline-none"
                        />
                        <span className="font-black text-slate-300 uppercase">TO</span>
                        <input
                          type="date"
                          value={ctrlLToDate}
                          onChange={(e) => setCtrlLToDate(e.target.value)}
                          className="bg-slate-900 border-2 border-emerald-500 rounded-xl px-4 py-2 text-emerald-300 font-black focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3">
                        {[
                          { label: 'LEDGER', idx: 0 },
                          { label: 'MONTHLY', idx: 1 },
                          { label: 'DAILY', idx: 2 },
                          { label: 'CANCEL', idx: 3 }
                        ].map((btn) => {
                          const isActive = datePromptActiveBtn === btn.idx;
                          return (
                            <button
                              key={btn.label}
                              type="button"
                              onClick={() => {
                                setDatePromptActiveBtn(btn.idx);
                                if (btn.idx === 3) {
                                  setCtrlLStep('list');
                                } else {
                                  fetchLedgerStatement(selectedLedgerItem, ctrlLFromDate, ctrlLToDate);
                                  setCtrlLStep('statement');
                                }
                              }}
                              onMouseEnter={() => setDatePromptActiveBtn(btn.idx)}
                              className={`px-4 py-3 rounded-xl text-xs font-black shadow-lg uppercase transition-all flex items-center justify-center cursor-pointer ${
                                isActive
                                  ? 'bg-emerald-500 text-slate-955 ring-4 ring-emerald-400 scale-105 shadow-2xl font-black'
                                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-750'
                              }`}
                            >
                              {btn.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="text-xs text-slate-400 font-mono text-center">
                      Use <kbd className="bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded">←</kbd> <kbd className="bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded">→</kbd> Arrow keys &amp; <kbd className="bg-emerald-950 text-emerald-400 px-2 py-0.5 rounded">Enter</kbd> to Select Option
                    </div>
                  </div>
                </div>
              )}

              {/* SCREEN 3: STATEMENT OF ACCOUNT TRANSACTIONS LIST */}
              {ctrlLStep === 'statement' && (
                <div className="flex flex-col flex-1 overflow-hidden bg-slate-955">
                  {/* Header info */}
                  <div className="p-4 bg-slate-900 border-b border-slate-800 flex justify-between items-center text-xs md:text-sm shrink-0">
                    <div className="flex items-center space-x-3">
                      <span className="text-slate-300 uppercase font-bold">LEDGER STATEMENT: </span>
                      <span className="text-emerald-300 font-black text-sm md:text-base uppercase bg-slate-950 px-4 py-1.5 rounded-xl border border-emerald-500/60 tracking-wider shadow-md">
                        {selectedLedgerItem?.name}
                      </span>
                      <span className="text-emerald-400 font-mono text-xs md:text-sm font-bold">({selectedLedgerItem?.type})</span>
                    </div>
                    <div className="flex items-center space-x-4">
                      <span className="text-emerald-400 font-mono font-bold text-xs md:text-sm">Period: {ctrlLFromDate} to {ctrlLToDate}</span>
                      <button
                        type="button"
                        onClick={() => setCtrlLStep('datePrompt')}
                        className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                      >
                        Change Period
                      </button>
                    </div>
                  </div>

                  {/* Transactions Table */}
                  <div className="flex-1 overflow-y-auto p-3">
                    <table className="w-full text-left text-xs md:text-sm border-collapse">
                      <thead>
                        <tr className="bg-slate-900 border-b-2 border-slate-800 text-xs md:text-sm font-black text-emerald-400 uppercase sticky top-0 z-10">
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4">Narration / Particulars</th>
                          <th className="py-3 px-4 text-right">Receipt (Dr)</th>
                          <th className="py-3 px-4 text-right">Payment (Cr)</th>
                          <th className="py-3 px-4 text-right">Balance</th>
                          <th className="py-3 px-4 text-center">Act</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/60 font-mono">
                        {ctrlLStatementLoading ? (
                          <tr><td colSpan="7" className="p-12 text-center text-emerald-400 font-bold text-base">Loading statement...</td></tr>
                        ) : ctrlLStatement.map((row, idx) => {
                          const isActive = ctrlLStatementIndex === idx;
                          return (
                            <tr
                              key={idx}
                              ref={(el) => {
                                if (isActive && el) {
                                  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                                }
                              }}
                              onClick={() => handleAlterTransaction(row)}
                              onMouseEnter={() => setCtrlLStatementIndex(idx)}
                              title={row.target ? 'Open voucher' : 'Edit / Delete Voucher'}
                              className={`cursor-pointer transition-all ${
                                isActive
                                  ? 'bg-emerald-600 text-slate-950 font-extrabold shadow-md'
                                  : 'hover:bg-slate-900 text-slate-200'
                              }`}
                            >
                              <td className="py-2.5 px-4 font-bold whitespace-nowrap">{row.date}</td>
                              <td className="py-2.5 px-4 font-bold">{row.type}</td>
                              <td className="py-2.5 px-4 max-w-sm truncate" title={row.narration}>{row.narration}</td>
                              <td className="py-2.5 px-4 text-right font-bold">{row.receipt > 0 ? row.receipt.toFixed(2) : '-'}</td>
                              <td className="py-2.5 px-4 text-right font-bold">{row.payment > 0 ? row.payment.toFixed(2) : '-'}</td>
                              <td className="py-2.5 px-4 text-right font-bold whitespace-nowrap">
                                {Math.abs(row.balance).toFixed(2)} {row.balanceType}
                              </td>
                              <td className="py-2 px-3 text-center whitespace-nowrap" onClick={e => e.stopPropagation()}>
                                <button
                                  type="button"
                                  title="Edit Voucher / Entry"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAlterTransaction(row);
                                  }}
                                  className={`p-1.5 rounded transition cursor-pointer mr-1.5 border ${
                                    isActive
                                      ? 'bg-white hover:bg-[#f5ede0] text-[#1a1208] border-white'
                                      : 'bg-[#1a1208] hover:bg-[#33281b] text-white border-[#1a1208]'
                                  }`}
                                >
                                  <Edit3 className="h-3.5 w-3.5 inline" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Voucher / Entry"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteCtrlLRow(row);
                                  }}
                                  className={`p-1.5 rounded transition cursor-pointer border ${
                                    isActive
                                      ? 'bg-[#fce7ea] hover:bg-white text-[#881337] border-[#fce7ea]'
                                      : 'bg-[#881337] hover:bg-[#70102d] text-white border-[#881337]'
                                  }`}
                                >
                                  <Trash2 className="h-3.5 w-3.5 inline" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}

                        {!ctrlLStatementLoading && ctrlLStatement.length === 0 && (
                          <tr><td colSpan="7" className="p-12 text-center text-slate-500 italic text-sm">No bills or transactions in this period.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Footer */}
                  <div className="p-4 bg-slate-900 border-t-2 border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs md:text-sm font-mono shrink-0">
                    <div className="bg-slate-955 p-3 rounded-xl border border-slate-800 shadow-sm">
                      <span className="text-xs text-slate-500 font-sans block uppercase font-bold">Opening</span>
                      <span className="text-slate-200 font-bold text-sm md:text-base mt-0.5 block">{ctrlLSummary.opening.toFixed(2)} Dr</span>
                    </div>
                    <div className="bg-slate-955 p-3 rounded-xl border border-slate-800 shadow-sm">
                      <span className="text-xs text-emerald-400 font-sans block uppercase font-bold">Total Receipt</span>
                      <span className="text-emerald-400 font-bold text-sm md:text-base mt-0.5 block">{ctrlLSummary.totalReceipt.toFixed(2)}</span>
                    </div>
                    <div className="bg-slate-955 p-3 rounded-xl border border-slate-800 shadow-sm">
                      <span className="text-xs text-rose-400 font-sans block uppercase font-bold">Total Payment</span>
                      <span className="text-rose-400 font-bold text-sm md:text-base mt-0.5 block">{ctrlLSummary.totalPayment.toFixed(2)}</span>
                    </div>
                    <div className="bg-slate-955 p-3 rounded-xl border-2 border-emerald-500/60 shadow-sm">
                      <span className="text-xs text-emerald-400 font-sans block uppercase font-bold">Closing Balance</span>
                      <span className="text-emerald-300 font-black text-sm md:text-lg mt-0.5 block">{Math.abs(ctrlLSummary.closing).toFixed(2)} {ctrlLSummary.closing >= 0 ? 'Dr' : 'Cr'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* FOOTER SHORTCUT HINT */}
              <div className="bg-slate-955 px-6 py-2.5 border-t border-slate-900 flex justify-between items-center text-xs text-slate-400 font-mono shrink-0">
                <span>Use <kbd className="bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded">↑</kbd> <kbd className="bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded">↓</kbd> Arrow keys &amp; <kbd className="bg-emerald-950 text-emerald-400 px-2 py-0.5 rounded">Enter</kbd> to Edit / Open Voucher</span>
                <span>Press <kbd className="bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded">Esc</kbd> to Go Back / Close</span>
              </div>

            </div>
          </div>
        );
      })()}

      {/* ADMIN LEDGER MODIFICATION (NAME / NO. CORRECTION) MODAL */}
      {showModifyLedgerModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans">
          <div className="bg-slate-900 border-2 border-amber-500/70 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="bg-slate-950 px-5 py-3.5 border-b border-slate-800 flex justify-between items-center">
              <div>
                <h3 className="text-sm font-black text-amber-400 uppercase tracking-wider">
                  Modify Ledger (Name / No. Correction)
                </h3>
                <p className="text-[11px] text-slate-400">Admin Ledger Correction</p>
              </div>
              <button
                type="button"
                onClick={() => setShowModifyLedgerModal(false)}
                className="p-1 text-slate-400 hover:text-[#1a1208] rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveModifyLedger} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Ledger Name *</label>
                <input
                  type="text"
                  required
                  value={modifyLedgerForm.name}
                  onChange={(e) => setModifyLedgerForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-bold focus:outline-none focus:border-amber-400"
                />
              </div>
              {(modifyLedgerForm.target === 'customer' || modifyLedgerForm.target === 'customerGroup') && (
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Code / No.</label>
                  <input
                    type="text"
                    value={modifyLedgerForm.code}
                    onChange={(e) => setModifyLedgerForm(prev => ({ ...prev, code: e.target.value }))}
                    placeholder="e.g. 101"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}
              {(modifyLedgerForm.target === 'customer' || modifyLedgerForm.target === 'supplier') && (
                <>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Mobile / Phone No.</label>
                    <input
                      type="text"
                      value={modifyLedgerForm.mobile}
                      onChange={(e) => setModifyLedgerForm(prev => ({ ...prev, mobile: e.target.value }))}
                      placeholder="10-digit mobile no."
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Address</label>
                    <input
                      type="text"
                      value={modifyLedgerForm.address}
                      onChange={(e) => setModifyLedgerForm(prev => ({ ...prev, address: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </>
              )}
              {modifyLedgerForm.target === 'customer' && (
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Station / Area</label>
                  <input
                    type="text"
                    value={modifyLedgerForm.area}
                    onChange={(e) => setModifyLedgerForm(prev => ({ ...prev, area: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}
              {modifyLedgerForm.target === 'bankLedger' && (
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Opening Balance (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={modifyLedgerForm.openingBalance}
                    onChange={(e) => setModifyLedgerForm(prev => ({ ...prev, openingBalance: Number(e.target.value || 0) }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModifyLedgerModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modifyLedgerSaving}
                  className="px-4 py-2 bg-[#1a1208] hover:bg-[#33281b] text-white rounded-lg font-black disabled:opacity-50 cursor-pointer"
                >
                  {modifyLedgerSaving ? 'Saving...' : 'Save Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
