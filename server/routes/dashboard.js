const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const Deal = require('../models/Deal');
const Transaction = require('../models/Transaction');
const LedgerAccount = require('../models/LedgerAccount');
const LedgerTransaction = require('../models/LedgerTransaction');
const authMiddleware = require('../middleware/auth');
const { syncDefaultLedgersAndOpenings, getAccountBalanceDetailed } = require('../utils/ledgerHelper');

// @route   GET /api/dashboard
// @desc    Retrieve date-scoped metrics for Dashboard
router.get('/', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const dateStr = req.query.date || new Date().toISOString().split('T')[0];
  
  try {
    const activeDate = new Date(dateStr);
    
    // Set start & end of active day
    const startOfDay = new Date(activeDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(activeDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    // Start & end of previous day
    const prevDate = new Date(activeDate);
    prevDate.setDate(prevDate.getDate() - 1);
    const startOfPrevDay = new Date(prevDate);
    startOfPrevDay.setUTCHours(0, 0, 0, 0);
    const endOfPrevDay = new Date(prevDate);
    endOfPrevDay.setUTCHours(23, 59, 59, 999);

    // Ensure default ledgers exist and sync with GirviSetup opening balance
    const { cashAcc, bankAcc, girviSetup } = await syncDefaultLedgersAndOpenings(companyId);

    const accounts = await LedgerAccount.find({ companyId, group: { $in: ['cash', 'bank'] } });

    // 1. Calculate Previous Day Closing (which is today's base opening)
    let baseOpeningBalance = 0;
    let prevCash = 0;
    let prevBank = 0;

    for (const acc of accounts) {
      const balRes = await getAccountBalanceDetailed(acc._id, companyId, endOfPrevDay);
      const bal = balRes.closingBalance;
      baseOpeningBalance += bal;
      if (acc.group === 'cash') prevCash += bal;
      if (acc.group === 'bank') prevBank += bal;
    }

    // 2. Fetch today's manual adjustments for opening balance
    const adjustments = await LedgerTransaction.find({
      companyId,
      remarks: 'Opening Balance Adjustment',
      date: { $gte: startOfDay, $lte: endOfDay }
    });
    const todayAdjustments = adjustments.reduce((sum, t) => sum + t.amount, 0);

    const openingBalance = baseOpeningBalance + todayAdjustments;

    // 3. Calculate Today's closing positions (Cash in Hand, Bank Balance, and Store Closing Balance)
    let cashInHand = 0;
    let bankBalance = 0;

    // Use endOfDay cutoff so Cash in Hand reflects transactions up to today and matches Cash Ledger
    for (const acc of accounts) {
      const balRes = await getAccountBalanceDetailed(acc._id, companyId, endOfDay);
      const bal = balRes.closingBalance;
      if (acc.group === 'cash') cashInHand += bal;
      if (acc.group === 'bank') bankBalance += bal;
    }

    // Set closingBalance based on store configuration (if cash mode, closing balance matches Cash Ledger exactly)
    let closingBalance = cashInHand;
    if (girviSetup?.openingBalanceMode === 'bank') {
      closingBalance = bankBalance;
    } else if (girviSetup?.openingBalanceMode === 'both') {
      closingBalance = cashInHand + bankBalance;
    } else {
      closingBalance = cashInHand;
    }


    // 4. Calculate Customer Lending and Interest Details for the date D
    const dealsToday = await Deal.find({
      companyId,
      dealDate: { $gte: startOfDay, $lte: endOfDay }
    });
    const totalPay = dealsToday.reduce((sum, d) => sum + d.dealAmount, 0);

    const txsToday = await Transaction.find({
      companyId,
      tranDate: { $gte: startOfDay, $lte: endOfDay }
    });
    const totalInterest = txsToday.reduce((sum, t) => sum + (t.compound?.amountPaid || 0), 0);
    const totalReceive = txsToday.reduce((sum, t) => sum + (t.totalPaid || 0), 0);

    // 5. Total Receivable Principal Remaining
    const allDealsUpToToday = await Deal.find({
      companyId,
      dealDate: { $lte: endOfDay }
    });
    let totalReceivable = 0;
    for (const d of allDealsUpToToday) {
      const pTxs = await Transaction.find({
        dealId: d._id,
        companyId,
        tranDate: { $lte: endOfDay }
      });
      const principalPaid = pTxs.reduce((sum, t) => sum + (t.principle?.amountPaid || 0), 0);
      const outstanding = d.dealAmount - principalPaid;
      if (outstanding > 0 && d.status !== 'settled') {
        totalReceivable += outstanding;
      }
    }

    // 6. Interest collected from closed/settled deals today
    const closedTxsToday = txsToday.filter(t => t.isSettlement || t.status === 'settled');
    const totalInterestAfterClose = closedTxsToday.reduce((sum, t) => sum + (t.compound?.amountPaid || 0), 0);

    // Total Customers Count
    const totalCustomers = await Customer.countDocuments({ companyId });

    res.json({
      date: dateStr,
      totalCustomers,
      cashInHand: Math.abs(cashInHand),
      bankBalance: Math.abs(bankBalance),
      closingBalance: Math.abs(closingBalance),
      openingBalance: Math.abs(openingBalance),
      openingCashBalance: girviSetup?.openingCashBalance || Math.abs(prevCash),
      openingBankBalance: girviSetup?.openingBankBalance || Math.abs(prevBank),
      openingBalanceMode: girviSetup?.openingBalanceMode || 'cash',
      openingBalanceCustomSource: girviSetup?.openingBalanceCustomSource || '',
      todayAdjustments,
      previousDay: {
        cash: Math.abs(prevCash),
        bank: Math.abs(prevBank),
        total: Math.abs(baseOpeningBalance)
      },
      totalPay,
      totalInterest,
      totalReceive,
      totalReceivable,
      totalInterestAfterClose
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error compiling dashboard metrics' });
  }
});

// @route   POST /api/dashboard/opening-balance
// @desc    Initialize or adjust starting cash capital for the store
router.post('/opening-balance', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { amount, cashAmount, bankAmount, mode = 'cash', customSource = '' } = req.body;

  try {
    const modeVal = mode || 'cash';
    let cashVal = Number(cashAmount || 0);
    let bankVal = Number(bankAmount || 0);
    let totalVal = Number(amount || 0);

    if (modeVal === 'cash') {
      cashVal = totalVal || cashVal;
      bankVal = 0;
      totalVal = cashVal;
    } else if (modeVal === 'bank') {
      bankVal = totalVal || bankVal;
      cashVal = 0;
      totalVal = bankVal;
    } else if (modeVal === 'both') {
      totalVal = cashVal + bankVal;
    }

    const customSrcVal = String(customSource || '').trim();

    // Update GirviSetup openingBalance and mode
    const GirviSetup = require('../models/GirviSetup');
    await GirviSetup.findOneAndUpdate(
      { companyId },
      { 
        openingBalance: totalVal, 
        openingCashBalance: cashVal, 
        openingBankBalance: bankVal, 
        openingBalanceMode: modeVal, 
        openingBalanceCustomSource: customSrcVal 
      },
      { upsert: true }
    );

    // Sync with corresponding Ledger Account
    if (modeVal === 'cash') {
      await LedgerAccount.findOneAndUpdate(
        { name: 'Cash', group: 'cash', companyId },
        { openingBalance: cashVal },
        { upsert: true }
      );
    } else if (modeVal === 'bank') {
      await LedgerAccount.findOneAndUpdate(
        { name: 'Main Bank Account', group: 'bank', companyId },
        { openingBalance: bankVal },
        { upsert: true }
      );
    } else if (modeVal === 'both') {
      await LedgerAccount.findOneAndUpdate(
        { name: 'Cash', group: 'cash', companyId },
        { openingBalance: cashVal },
        { upsert: true }
      );
      await LedgerAccount.findOneAndUpdate(
        { name: 'Main Bank Account', group: 'bank', companyId },
        { openingBalance: bankVal },
        { upsert: true }
      );
    } else if (modeVal === 'other') {
      const customName = customSrcVal || 'Other Opening Capital';
      await LedgerAccount.findOneAndUpdate(
        { name: customName, companyId },
        { group: 'cash', openingBalance: totalVal },
        { upsert: true }
      );
    }

    res.json({ 
      message: 'Store starting balance updated successfully', 
      openingBalance: totalVal, 
      openingCashBalance: cashVal,
      openingBankBalance: bankVal,
      openingBalanceMode: modeVal, 
      openingBalanceCustomSource: customSrcVal 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error saving opening balance' });
  }
});

module.exports = router;
