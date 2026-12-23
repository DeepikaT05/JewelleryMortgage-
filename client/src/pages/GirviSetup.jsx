import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Toast from '../components/Toast';
import { Save, Upload, ShieldCheck, KeyRound, Image, X, Building2, Pencil, Trash2, Plus, Eye, EyeOff } from 'lucide-react';

const getImageUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  const baseUrl = axios.defaults.baseURL || '';
  const base = baseUrl.replace(/\/$/, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${base}${path}`;
};

const GirviSetup = () => {
  const [toast, setToast] = useState(null);
  const [activeTab, setActiveTab] = useState('general'); // 'general', 'sms', 'users', 'companies'

  // User Management State
  const [currentUser, setCurrentUser] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [userForm, setUserForm] = useState({ name: '', username: '', password: '', role: 'operator', companyId: '', isActive: true, restrictBackdate7Days: false });

  // Store Management State
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState(null);
  const [companyForm, setCompanyForm] = useState({
    name: '', address: '', city: '', area: '', pin: '', gstin: '', phone: '', email: '', financialYearStart: '', financialYearEnd: '', loginId: '', password: ''
  });
  const [storeProfileForm, setStoreProfileForm] = useState({
    _id: '',
    name: '',
    address: '',
    city: '',
    area: '',
    pin: '',
    gstin: '',
    phone: '',
    email: '',
    financialYearStart: '',
    financialYearEnd: ''
  });
  const [showStorePassword, setShowStorePassword] = useState(false);

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post('/api/companies', companyForm);
      
      // Auto-create manager user for this store if credentials are provided
      if (companyForm.loginId && companyForm.password) {
        await axios.post('/api/auth/register', {
          name: `${companyForm.name} Manager`,
          username: companyForm.loginId,
          password: companyForm.password,
          role: 'manager',
          companyId: res.data._id
        });
      }
      
      triggerToast('Store & Manager created successfully');
      setShowCompanyModal(false);
      setCompanyForm({ name: '', address: '', city: '', area: '', pin: '', gstin: '', phone: '', email: '', financialYearStart: '', financialYearEnd: '', loginId: '', password: '' });
      loadUserAndCompanies();
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error creating store', 'error');
    }
  };

  const handleUpdateCompany = async (e) => {
    e.preventDefault();
    try {
      await axios.put(`/api/companies/${editingCompanyId}`, companyForm);
      triggerToast('Store updated successfully');
      setShowCompanyModal(false);
      setEditingCompanyId(null);
      setCompanyForm({ name: '', address: '', city: '', area: '', pin: '', gstin: '', phone: '', email: '', financialYearStart: '', financialYearEnd: '', loginId: '', password: '' });
      loadUserAndCompanies();
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error updating store', 'error');
    }
  };

  const handleDeleteCompany = async (id) => {
    if (!window.confirm('Are you sure you want to delete this store? All associated records will be affected.')) return;
    try {
      await axios.delete(`/api/companies/${id}`);
      triggerToast('Store deleted successfully');
      loadUserAndCompanies();
    } catch (err) {
      triggerToast('Error deleting store', 'error');
    }
  };

  const handleToggleCompanyActive = async (company) => {
    try {
      const updatedStatus = company.isActive === undefined ? false : !company.isActive;
      await axios.put(`/api/companies/${company._id}`, { isActive: updatedStatus });
      triggerToast(`Store ${updatedStatus ? 'activated' : 'deactivated'} successfully`);
      loadUserAndCompanies();
    } catch (err) {
      triggerToast('Error toggling store status', 'error');
    }
  };

  const handleSaveActiveStore = async (e) => {
    e.preventDefault();
    if (!storeProfileForm.name?.trim()) {
      triggerToast('Store name is required', 'error');
      return;
    }
    try {
      let updated;
      if (storeProfileForm._id) {
        const res = await axios.put(`/api/companies/${storeProfileForm._id}`, storeProfileForm);
        updated = res.data;
      } else {
        const res = await axios.post('/api/companies', storeProfileForm);
        updated = res.data;
      }

      triggerToast('Store address & details updated successfully!');
      localStorage.setItem('companyDetails', JSON.stringify(updated));
      window.dispatchEvent(new Event('companyDetailsUpdated'));
      loadUserAndCompanies();
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error updating store address', 'error');
    }
  };

  const triggerToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const loadSettingsData = async () => {
    try {
      // Fetch general setup
      const setupRes = await axios.get('/api/settings/girvi');
      if (setupRes.data) {
        setGirviForm({
          ...setupRes.data,
          defaultRateOfInterest: setupRes.data.defaultRateOfInterest || 3.00,
          openingBalance: setupRes.data.openingBalance || 641860.00,
          openingBalanceMode: setupRes.data.openingBalanceMode || 'cash',
          openingBalanceCustomSource: setupRes.data.openingBalanceCustomSource || '',
          defaultArea: setupRes.data.defaultArea || '',
          defaultCity: setupRes.data.defaultCity || 'Mumbai',
          defaultState: setupRes.data.defaultState || 'Maharashtra',
          defaultCountry: setupRes.data.defaultCountry || 'India'
        });
        if (setupRes.data.logoFileUrl) {
          setLogoPreview(getImageUrl(setupRes.data.logoFileUrl));
        }
      }

      // Fetch SMS setup
      const smsRes = await axios.get('/api/settings/sms');
      if (smsRes.data) {
        setSmsForm(smsRes.data);
      }
    } catch (err) {
      triggerToast('Error loading configuration parameters', 'error');
    }
  };

  const loadUserAndCompanies = async () => {
    try {
      const meRes = await axios.get('/api/auth/me');
      setCurrentUser(meRes.data);
      
      const compRes = await axios.get('/api/companies?all=true');
      const comps = compRes.data || [];
      setCompanies(comps);

      const savedComp = localStorage.getItem('companyDetails');
      let activeComp = null;
      if (savedComp) {
        try {
          const parsed = JSON.parse(savedComp);
          activeComp = comps.find(c => c._id === parsed._id) || comps[0];
        } catch (e) {}
      } else if (comps.length > 0) {
        activeComp = comps[0];
      }

      if (activeComp) {
        setStoreProfileForm({
          _id: activeComp._id || '',
          name: activeComp.name || '',
          address: activeComp.address || '',
          city: activeComp.city || '',
          area: activeComp.area || '',
          pin: activeComp.pin || '',
          gstin: activeComp.gstin || '',
          phone: activeComp.phone || activeComp.mobile || '',
          email: activeComp.email || '',
          financialYearStart: activeComp.financialYearStart ? activeComp.financialYearStart.split('T')[0] : '',
          financialYearEnd: activeComp.financialYearEnd ? activeComp.financialYearEnd.split('T')[0] : ''
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const [girviForm, setGirviForm] = useState({
    printCompanyNameAddress: true,
    displayLogoInReceipt: true,
    autoReminderUnsettledGirvi: false,
    allowIssueMoreThanEstimatedAmount: false,
    defaultRateOfInterest: 3.00,
    customerNoticeSubject: 'Outstanding Pledge Loan Reminder',
    openingBalance: 641860.00,
    openingBalanceMode: 'cash',
    openingBalanceCustomSource: '',
    dealPrintHeading: 'Girvi Mortgage Loan Receipt',
    logoFileUrl: '',
    defaultArea: '',
    defaultCity: 'Mumbai',
    defaultState: 'Maharashtra',
    defaultCountry: 'India'
  });

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);

  const [smsForm, setSmsForm] = useState({
    smsApiProvider: 'mock',
    apiKey: '',
    senderId: 'SHOPGR',
    autoReminderTemplate: 'Dear {customerName}, your deal #{dealNo} has outstanding balance of {balanceAmount}.',
    isEnabled: false
  });

  const fetchUsers = async () => {
    try {
      const res = await axios.get('/api/auth/users');
      setUsersList(res.data);
    } catch (err) {
      console.error('Error fetching users:', err);
    }
  };

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    }
  }, [activeTab]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await axios.post('/api/auth/register', {
        name: userForm.name,
        username: userForm.username,
        password: userForm.password,
        role: userForm.role,
        companyId: userForm.role === 'admin' ? undefined : userForm.companyId,
        restrictBackdate7Days: Boolean(userForm.restrictBackdate7Days)
      });
      triggerToast('User created successfully');
      setShowUserModal(false);
      setUserForm({ name: '', username: '', password: '', role: 'operator', companyId: '', isActive: true, restrictBackdate7Days: false });
      fetchUsers();
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error creating user', 'error');
    }
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    try {
      await axios.put(`/api/auth/users/${editingUserId}`, {
        name: userForm.name,
        role: userForm.role,
        companyId: userForm.role === 'admin' ? undefined : userForm.companyId,
        isActive: userForm.isActive,
        password: userForm.password || undefined,
        restrictBackdate7Days: Boolean(userForm.restrictBackdate7Days)
      });
      triggerToast('User updated successfully');
      setShowUserModal(false);
      setEditingUserId(null);
      setUserForm({ name: '', username: '', password: '', role: 'operator', companyId: '', isActive: true, restrictBackdate7Days: false });
      fetchUsers();
    } catch (err) {
      triggerToast(err.response?.data?.message || 'Error updating user', 'error');
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm('Are you sure you want to delete this user account?')) return;
    try {
      await axios.delete(`/api/auth/users/${id}`);
      triggerToast('User deleted successfully');
      fetchUsers();
    } catch (err) {
      triggerToast('Error deleting user', 'error');
    }
  };

  useEffect(() => {
    loadSettingsData();
    loadUserAndCompanies();
  }, []);

  const handleSaveGirvi = async (e) => {
    e.preventDefault();
    const data = new FormData();
    Object.keys(girviForm).forEach(key => {
      if (key !== 'logoFileUrl') {
        data.append(key, girviForm[key]);
      }
    });

    if (logoFile) {
      data.append('logo', logoFile);
    }

    try {
      await axios.put('/api/settings/girvi', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      triggerToast('General setup entries updated successfully');
      loadSettingsData();
    } catch (err) {
      triggerToast('Error saving configuration details', 'error');
    }
  };

  const handleSaveSms = async (e) => {
    e.preventDefault();
    try {
      await axios.put('/api/settings/sms', smsForm);
      triggerToast('SMS dispatch entries updated successfully');
      loadSettingsData();
    } catch (err) {
      triggerToast('Error updating SMS gateway rules', 'error');
    }
  };

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">Girvi Setup</h1>
        <p className="text-slate-400 text-sm mt-1">Configure company profiles, receipt templates, lock values, and notification APIs.</p>
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl max-w-md">
        <button
          onClick={() => setActiveTab('general')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'general' ? 'bg-primary-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          General Setup
        </button>
        <button
          onClick={() => setActiveTab('store')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'store' ? 'bg-primary-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Store & Address Profile
        </button>
        {(currentUser?.role === 'admin' || currentUser?.role === 'superadmin' || currentUser?.role === 'super admin') && (
          <button
            onClick={() => setActiveTab('users')}
            className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'users' ? 'bg-primary-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            User Management
          </button>
        )}
      </div>

      <div className="glass-panel p-6 rounded-2xl border border-slate-800 shadow-xl max-w-4xl">
        {/* TAB 1: GENERAL SETUP */}
        {activeTab === 'general' && (
          <form onSubmit={handleSaveGirvi} className="space-y-6">
            {/* Store & Address Banner */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <div className="flex items-center space-x-2">
                  <Building2 className="h-4 w-4 text-amber-500" />
                  <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">{storeProfileForm.name || 'Store Name Not Set'}</span>
                </div>
                <p className="text-xs text-slate-300 font-medium mt-0.5">
                  {storeProfileForm.address ? `${storeProfileForm.address}${storeProfileForm.city ? `, ${storeProfileForm.city}` : ''}` : 'Store address is not set yet.'}
                  {storeProfileForm.phone && ` • Ph: ${storeProfileForm.phone}`}
                  {storeProfileForm.gstin && ` • GSTIN: ${storeProfileForm.gstin}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('store')}
                style={{ backgroundColor: '#000000', color: '#ffffff' }}
                className="px-3.5 py-2 !bg-[#1a1208] hover:!bg-[#33281b] !text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shrink-0 cursor-pointer shadow-md border border-[#1a1208]"
              >
                <Pencil className="h-3.5 w-3.5 text-white" style={{ color: '#ffffff' }} />
                <span className="text-white font-bold" style={{ color: '#ffffff' }}>Update Store Address</span>
              </button>
            </div>

            <h3 className="text-base font-bold text-slate-200 border-b border-slate-850 pb-2 flex items-center space-x-2">
              <ShieldCheck className="h-5 w-5 text-primary-400" />
              <span>General Configuration</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-300">
              <div className="space-y-4">
                
                {/* 1) Want to Print Company Name, Address */}
                <div className="flex justify-between items-center bg-slate-950/20 p-3 rounded-lg border border-slate-850">
                  <span className="font-semibold text-slate-350">1) Want to Print Company Name, Address</span>
                  <div className="flex space-x-3">
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="printCompanyNameAddress"
                        checked={girviForm.printCompanyNameAddress === true}
                        onChange={() => setGirviForm({ ...girviForm, printCompanyNameAddress: true })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>Yes</span>
                    </label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="printCompanyNameAddress"
                        checked={girviForm.printCompanyNameAddress === false}
                        onChange={() => setGirviForm({ ...girviForm, printCompanyNameAddress: false })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>No</span>
                    </label>
                  </div>
                </div>

                {/* 2) Display Company Logo in Receipt */}
                <div className="flex justify-between items-center bg-slate-950/20 p-3 rounded-lg border border-slate-850">
                  <span className="font-semibold text-slate-350">2) Display Company Logo in Receipt</span>
                  <div className="flex space-x-3">
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="displayLogoInReceipt"
                        checked={girviForm.displayLogoInReceipt === true}
                        onChange={() => setGirviForm({ ...girviForm, displayLogoInReceipt: true })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>Yes</span>
                    </label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="displayLogoInReceipt"
                        checked={girviForm.displayLogoInReceipt === false}
                        onChange={() => setGirviForm({ ...girviForm, displayLogoInReceipt: false })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>No</span>
                    </label>
                  </div>
                </div>

                {/* 3) Auto Reminder of Unsettled Girvi but completed as per time */}
                <div className="flex justify-between items-center bg-slate-950/20 p-3 rounded-lg border border-slate-850">
                  <span className="font-semibold text-slate-350">3) Auto Reminder of Unsettled Girvi but completed as per time</span>
                  <div className="flex space-x-3">
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="autoReminderUnsettledGirvi"
                        checked={girviForm.autoReminderUnsettledGirvi === true}
                        onChange={() => setGirviForm({ ...girviForm, autoReminderUnsettledGirvi: true })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>Yes</span>
                    </label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="autoReminderUnsettledGirvi"
                        checked={girviForm.autoReminderUnsettledGirvi === false}
                        onChange={() => setGirviForm({ ...girviForm, autoReminderUnsettledGirvi: false })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>No</span>
                    </label>
                  </div>
                </div>

                {/* 4) Want to Issue more than estimated amount in Deal Master */}
                <div className="flex justify-between items-center bg-slate-950/20 p-3 rounded-lg border border-slate-850">
                  <span className="font-semibold text-slate-350">4) Want to Issue more than estimated amount in Deal Master</span>
                  <div className="flex space-x-3">
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="allowIssueMoreThanEstimatedAmount"
                        checked={girviForm.allowIssueMoreThanEstimatedAmount === true}
                        onChange={() => setGirviForm({ ...girviForm, allowIssueMoreThanEstimatedAmount: true })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>Yes</span>
                    </label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="allowIssueMoreThanEstimatedAmount"
                        checked={girviForm.allowIssueMoreThanEstimatedAmount === false}
                        onChange={() => setGirviForm({ ...girviForm, allowIssueMoreThanEstimatedAmount: false })}
                        className="accent-primary-500 h-4 w-4"
                      />
                      <span>No</span>
                    </label>
                  </div>
                </div>

                {/* 5) Rate of Interest */}
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">5) Rate of Interest</label>
                  <input
                    type="number"
                    step="0.01"
                    value={girviForm.defaultRateOfInterest}
                    onChange={(e) => setGirviForm({ ...girviForm, defaultRateOfInterest: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 font-mono focus:outline-none"
                  />
                </div>

                {/* Default Customer Location Fields */}
                <div className="border-t border-slate-800/60 pt-4 mt-4 space-y-4">
                  <span className="block text-slate-400 font-bold uppercase tracking-wider text-[10px]">Default Customer Address defaults</span>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 font-semibold mb-1">Default Country</label>
                      <input
                        type="text"
                        value={girviForm.defaultCountry}
                        onChange={(e) => setGirviForm({ ...girviForm, defaultCountry: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none"
                        placeholder="e.g. India"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-semibold mb-1">Default State</label>
                      <input
                        type="text"
                        value={girviForm.defaultState}
                        onChange={(e) => setGirviForm({ ...girviForm, defaultState: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none"
                        placeholder="e.g. Maharashtra"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-semibold mb-1">Default City</label>
                      <input
                        type="text"
                        value={girviForm.defaultCity}
                        onChange={(e) => setGirviForm({ ...girviForm, defaultCity: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none"
                        placeholder="e.g. Mumbai"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 font-semibold mb-1">Default Area</label>
                      <input
                        type="text"
                        value={girviForm.defaultArea}
                        onChange={(e) => setGirviForm({ ...girviForm, defaultArea: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none"
                        placeholder="e.g. Bandra"
                      />
                    </div>
                  </div>
                </div>

              </div>

              <div className="space-y-4">
                {/* 6) Customer Notice Subject */}
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">6) Customer Notice Subject</label>
                  <input
                    type="text"
                    value={girviForm.customerNoticeSubject}
                    onChange={(e) => setGirviForm({ ...girviForm, customerNoticeSubject: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none"
                  />
                </div>

                {/* 7) Opening Balance & Source */}
                <div className="space-y-3 p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Opening Balance Source (आरंभिक बैलेंस माध्यम)</label>
                    <select
                      value={
                        ['cash', 'bank', 'both'].includes(girviForm.openingBalanceMode)
                          ? girviForm.openingBalanceMode
                          : (girviForm.openingBalanceCustomSource || 'other')
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (['cash', 'bank', 'both'].includes(val)) {
                          setGirviForm({ ...girviForm, openingBalanceMode: val, openingBalanceCustomSource: '' });
                        } else if (val === 'other') {
                          setGirviForm({ ...girviForm, openingBalanceMode: 'other', openingBalanceCustomSource: '' });
                        } else {
                          // Selected a saved custom source (e.g., deepika)
                          setGirviForm({ ...girviForm, openingBalanceMode: 'other', openingBalanceCustomSource: val });
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-amber-500 font-semibold"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank">Bank</option>
                      <option value="both">Cash + Bank</option>
                      {(girviForm.customSourcesList || []).map((src, idx) => (
                        <option key={idx} value={src}>{src}</option>
                      ))}
                      <option value="other">+ Add New Other Source</option>
                    </select>
                  </div>

                  {girviForm.openingBalanceMode === 'both' ? (
                    <div className="space-y-3 pt-1 border-t border-slate-800/80 animate-fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-emerald-400 font-semibold mb-1">Cash Opening (नकद आरंभिक)</label>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="e.g. 1000"
                            value={girviForm.openingCashBalance || ''}
                            onChange={(e) => {
                              const cash = Number(e.target.value || 0);
                              setGirviForm({
                                ...girviForm,
                                openingCashBalance: cash,
                                openingBalance: cash + (girviForm.openingBankBalance || 0)
                              });
                            }}
                            className="w-full px-3 py-2 bg-slate-950 border border-emerald-500/40 rounded-lg text-sm text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-blue-400 font-semibold mb-1">Bank Opening (बैंक आरंभिक)</label>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="e.g. 2000"
                            value={girviForm.openingBankBalance || ''}
                            onChange={(e) => {
                              const bank = Number(e.target.value || 0);
                              setGirviForm({
                                ...girviForm,
                                openingBankBalance: bank,
                                openingBalance: (girviForm.openingCashBalance || 0) + bank
                              });
                            }}
                            className="w-full px-3 py-2 bg-slate-950 border border-blue-500/40 rounded-lg text-sm text-slate-100 font-mono focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                      <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg flex justify-between items-center text-xs font-mono text-amber-300">
                        <span>Total Opening Balance (कुल आरंभिक = Cash + Bank):</span>
                        <span className="font-bold text-sm text-amber-400">
                          ₹{((Number(girviForm.openingCashBalance || 0)) + (Number(girviForm.openingBankBalance || 0))).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">7) Opening Balance (आरंभिक बैलेंस)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={girviForm.openingBalance}
                        onChange={(e) => setGirviForm({ ...girviForm, openingBalance: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}

                  {(girviForm.openingBalanceMode === 'other' && !girviForm.customSourcesList?.includes(girviForm.openingBalanceCustomSource)) && (
                    <div className="mt-2 animate-fade-in">
                      <label className="block text-xs text-purple-400 font-semibold mb-1">New Custom Source Name (नया माध्यम नाम)</label>
                      <input
                        type="text"
                        placeholder="e.g. deepika, Owner Capital..."
                        value={girviForm.openingBalanceCustomSource}
                        onChange={(e) => setGirviForm({ ...girviForm, openingBalanceCustomSource: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-purple-500/40 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  )}
                </div>

                {/* 8) Deal Print Heading */}
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">8) Deal Print Heading</label>
                  <input
                    type="text"
                    value={girviForm.dealPrintHeading}
                    onChange={(e) => setGirviForm({ ...girviForm, dealPrintHeading: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none"
                  />
                </div>

                {/* Logo file */}
                <div className="space-y-2">
                  <span className="block text-slate-400 font-semibold">Logo File</span>
                  {logoPreview ? (
                    <div className="relative border border-slate-800 rounded-xl overflow-hidden aspect-video bg-slate-950 flex items-center justify-center">
                      <img src={logoPreview} alt="Logo" className="max-h-full max-w-full object-contain" />
                      <button
                        type="button"
                        onClick={() => { setLogoFile(null); setLogoPreview(null); }}
                        className="absolute top-2 right-2 p-1 bg-red-650 text-white rounded-full"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="border border-dashed border-slate-800 rounded-xl p-4 text-center text-slate-500 bg-slate-950/20 text-xs">
                      <Image className="h-6 w-6 mx-auto opacity-35 mb-1" />
                      <span>No image attached</span>
                    </div>
                  )}

                  {!logoPreview && (
                    <label className="flex items-center justify-center space-x-1.5 px-3 py-1.5 bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer transition-all">
                      <Upload className="h-4 w-4 text-primary-400" />
                      <span>Upload Logo</span>
                      <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                    </label>
                  )}
                </div>

              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="submit"
                className="px-6 py-2.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold shadow-md flex items-center space-x-1.5"
              >
                <Save className="h-4 w-4" />
                <span>Update Entries</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: STORE & ADDRESS PROFILE */}
        {activeTab === 'store' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b border-slate-850 pb-3">
              <h3 className="text-base font-bold text-slate-200 flex items-center space-x-2">
                <Building2 className="h-5 w-5 text-primary-400" />
                <span>Store & Address Profile (दुकान / कंपनी का पता और विवरण)</span>
              </h3>
            </div>

            <form onSubmit={handleSaveActiveStore} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Store Name */}
                <div className="md:col-span-2">
                  <label className="block text-slate-300 font-bold mb-1">Store / Business Name (दुकान / फर्म का नाम) *</label>
                  <input
                    type="text"
                    required
                    value={storeProfileForm.name}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, name: e.target.value })}
                    placeholder="e.g. Jewellery & Pawnbrokers"
                    className="w-full px-3 py-2.5 bg-slate-900 border border-slate-750 rounded-xl text-sm font-bold text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Full Address */}
                <div className="md:col-span-2">
                  <label className="block text-slate-300 font-bold mb-1">Store Address (दुकान का पूरा पता / सड़क / बाजार) *</label>
                  <textarea
                    rows="2"
                    required
                    value={storeProfileForm.address}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, address: e.target.value })}
                    placeholder="e.g. 123, Gold Bazaar Street, Jewel City"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Area / Station */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Area / Locality / Station (क्षेत्र / मोहल्ला)</label>
                  <input
                    type="text"
                    value={storeProfileForm.area}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, area: e.target.value })}
                    placeholder="e.g. Gold Market"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* City */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">City / Town (शहर)</label>
                  <input
                    type="text"
                    value={storeProfileForm.city}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, city: e.target.value })}
                    placeholder="e.g. Mumbai"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* PIN Code */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Pincode (पिन कोड)</label>
                  <input
                    type="text"
                    value={storeProfileForm.pin}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, pin: e.target.value })}
                    placeholder="e.g. 400001"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* GSTIN */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">GSTIN Number (जीएसटी नंबर)</label>
                  <input
                    type="text"
                    value={storeProfileForm.gstin}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, gstin: e.target.value })}
                    placeholder="e.g. 22AAAAA0000A1Z5"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:border-amber-500 uppercase"
                  />
                </div>

                {/* Phone / Mobile */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Contact Phone / Mobile (फोन / मोबाइल नंबर)</label>
                  <input
                    type="text"
                    value={storeProfileForm.phone}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, phone: e.target.value })}
                    placeholder="e.g. 9876543210"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Email Address (ईमेल)</label>
                  <input
                    type="email"
                    value={storeProfileForm.email}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, email: e.target.value })}
                    placeholder="e.g. contact@jewellery.com"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Financial Year Start & End */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Financial Year Start (वित्तीय वर्ष प्रारंभ)</label>
                  <input
                    type="date"
                    value={storeProfileForm.financialYearStart}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, financialYearStart: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Financial Year End (वित्तीय वर्ष समाप्ति)</label>
                  <input
                    type="date"
                    value={storeProfileForm.financialYearEnd}
                    onChange={(e) => setStoreProfileForm({ ...storeProfileForm, financialYearEnd: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-750 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-850 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl font-bold text-sm shadow-lg flex items-center space-x-2 transition-all cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Update Address & Store Profile</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: USER MANAGEMENT */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b border-slate-850 pb-2">
              <h3 className="text-base font-bold text-slate-200 flex items-center space-x-2">
                <ShieldCheck className="h-5 w-5 text-primary-400" />
                <span>Store Users Management</span>
              </h3>
              <button
                onClick={() => {
                  setEditingUserId(null);
                  setUserForm({ name: '', username: '', password: '', role: 'operator', companyId: companies[0]?._id || '', isActive: true, restrictBackdate7Days: false });
                  setShowUserModal(true);
                }}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white text-xs font-semibold rounded-lg shadow-md"
              >
                Register New User
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-850 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/40 border-b border-slate-800 text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                    <th className="py-3 px-4">Full Name</th>
                    <th className="py-3 px-4">Username</th>
                    <th className="py-3 px-4 font-mono">Role</th>
                    <th className="py-3 px-4">Scope Store / Company</th>
                    <th className="py-3 px-4 text-center">Permissions</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850 text-xs text-slate-300">
                  {usersList.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-4 text-center text-slate-500 italic">No users found.</td>
                    </tr>
                  ) : (
                    usersList.map(u => (
                      <tr key={u._id} className="hover:bg-slate-950/10">
                        <td className="py-3 px-4 font-semibold text-slate-200">{u.name}</td>
                        <td className="py-3 px-4 font-mono">{u.username}</td>
                        <td className="py-3 px-4 uppercase text-[10px] text-primary-400 font-bold">{u.role}</td>
                        <td className="py-3 px-4 text-slate-400">{u.companyId?.name || 'ALL STORES (Global)'}</td>
                        <td className="py-3 px-4 text-center">
                          {u.restrictBackdate7Days ? (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-950/60 text-amber-300 border border-amber-500/30">
                              7-Day Backdate Lock
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[9px] font-medium bg-slate-900 text-slate-400 border border-slate-800">
                              All Dates Allowed
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                            u.isActive ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-500/20' : 'bg-rose-950/50 text-rose-455 border border-rose-500/20'
                          }`}>
                            {u.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex justify-center space-x-2">
                            <button
                              onClick={() => {
                                setEditingUserId(u._id);
                                setUserForm({
                                  name: u.name,
                                  username: u.username,
                                  password: '',
                                  role: u.role,
                                  companyId: u.companyId?._id || companies[0]?._id || '',
                                  isActive: u.isActive,
                                  restrictBackdate7Days: Boolean(u.restrictBackdate7Days)
                                });
                                setShowUserModal(true);
                              }}
                              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px]"
                            >
                              Edit
                            </button>
                            {u.username !== 'admin' && (
                              <button
                                onClick={() => handleDeleteUser(u._id)}
                                className="p-1 text-rose-500 hover:text-rose-400"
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

            {/* REGISTER / EDIT USER DIALOG MODAL */}
            {showUserModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
                  <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                    <h4 className="text-sm font-bold text-white">
                      {editingUserId ? 'Edit User Credentials' : 'Register Store User'}
                    </h4>
                    <button onClick={() => setShowUserModal(false)} className="text-slate-400 hover:text-[#1a1208]">
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={editingUserId ? handleUpdateUser : handleCreateUser} className="space-y-4 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={userForm.name}
                        onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-400 mb-1">Username</label>
                      <input
                        type="text"
                        required
                        disabled={!!editingUserId}
                        value={userForm.username}
                        onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none disabled:opacity-40"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-400 mb-1">
                        Password {editingUserId && '(Leave blank to keep same)'}
                      </label>
                      <input
                        type="password"
                        required={!editingUserId}
                        value={userForm.password}
                        onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-slate-400 mb-1">Role</label>
                        <select
                          value={userForm.role}
                          onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-955 border border-slate-800 rounded-lg text-slate-300 focus:outline-none"
                        >
                          <option value="operator">Operator</option>
                          <option value="manager">Manager</option>
                          <option value="admin">Admin</option>

                        </select>
                      </div>

                      {userForm.role !== 'admin' && (
                        <div>
                          <label className="block text-slate-400 mb-1">Assign Store</label>
                          <select
                            required
                            value={userForm.companyId}
                            onChange={(e) => setUserForm({ ...userForm, companyId: e.target.value })}
                            className="w-full px-3 py-2 bg-slate-955 border border-slate-800 rounded-lg text-slate-300 focus:outline-none"
                          >
                            {companies.map(c => (
                              <option key={c._id} value={c._id}>{c.name}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Backdate Permission */}
                    <div className="p-3 bg-amber-950/20 border border-amber-500/30 rounded-lg space-y-1">
                      <label htmlFor="restrictBackdate7Days" className="flex items-start space-x-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          id="restrictBackdate7Days"
                          checked={Boolean(userForm.restrictBackdate7Days)}
                          onChange={(e) => setUserForm({ ...userForm, restrictBackdate7Days: e.target.checked })}
                          className="accent-amber-500 rounded h-4 w-4 mt-0.5 shrink-0"
                        />
                        <div>
                          <span className="text-amber-300 font-bold block">
                            Restrict 7-Day Backdate Entry
                          </span>
                          <span className="text-[10px] text-slate-400 block leading-tight mt-0.5">
                            If enabled, this user cannot create or edit deals, transactions, or vouchers dated 7 or more days in the past.
                          </span>
                        </div>
                      </label>
                    </div>

                    {editingUserId && (
                      <div className="flex items-center space-x-2 pt-1">
                        <input
                          type="checkbox"
                          id="userActive"
                          checked={userForm.isActive}
                          onChange={(e) => setUserForm({ ...userForm, isActive: e.target.checked })}
                          className="accent-primary-500 rounded h-4 w-4"
                        />
                        <label htmlFor="userActive" className="text-slate-300 font-bold select-none cursor-pointer">
                          Account is Active
                        </label>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full py-2.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg font-semibold tracking-wide"
                    >
                      {editingUserId ? 'Save User Settings' : 'Register User'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

      </div>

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

export default GirviSetup;
