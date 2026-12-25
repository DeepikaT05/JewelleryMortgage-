const express = require('express');
const router = express.Router();
const Deal = require('../models/Deal');
const Transaction = require('../models/Transaction');
const Customer = require('../models/Customer');
const Group = require('../models/Group');
const Operation = require('../models/Operation');
const authMiddleware = require('../middleware/auth');
const { calculateInterest, getDealYearlyBreakdown } = require('../utils/calculations');

// ==========================================
// REPORT 1: Unsettled Completed Period Reminder
// ==========================================
router.get('/unsettled-reminder', authMiddleware, async (req, res) => {
  const { upToDate, search } = req.query;
  const companyId = req.user.companyId;
  const targetDate = upToDate ? new Date(upToDate) : new Date();

  try {
    let query = {
      companyId,
      status: { $ne: 'settled' },
      dealEndDate: { $lte: targetDate }
    };

    if (search) {
      const customers = await Customer.find({
        companyId,
        $or: [
          { name: new RegExp(search, 'i') },
          { mobile: new RegExp(search, 'i') }
        ]
      });
      const custIds = customers.map(c => c._id);

      query.$or = [
        { dealNo: new RegExp(search, 'i') },
        { customerId: { $in: custIds } }
      ];
    }

    const deals = await Deal.find(query).populate('customerId');

    // Compile reports with principal balance
    const reportData = [];
    for (const d of deals) {
      const pastTrans = await Transaction.find({ dealId: d._id });
      const principalPaid = pastTrans.reduce((sum, t) => sum + (t.principle.amountPaid || 0), 0);
      const interestPaid = pastTrans.reduce((sum, t) => sum + (t.compound.amountPaid || 0), 0);
      
      const balanceAmount = Math.max(0, d.dealAmount - principalPaid);
      
      reportData.push({
        dealId: d._id,
        dealNo: d.dealNo,
        dealDate: d.dealDate,
        customerName: d.customerId ? d.customerId.name : 'Unknown',
        area: d.customerId ? d.customerId.area : '',
        mobile: d.customerId ? d.customerId.mobile : '',
        returnPeriodMonths: d.returnPeriodMonths,
        dealEndDate: d.dealEndDate,
        dealAmount: d.dealAmount,
        paidAmount: principalPaid + interestPaid,
        balanceAmount // Principal Balance remaining
      });
    }

    res.json(reportData);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error generating unsettled report' });
  }
});

// Mock endpoint to trigger bulk SMS alerts
router.post('/unsettled-reminder/send-sms', authMiddleware, async (req, res) => {
  const { dealIds } = req.body;
  if (!dealIds || !Array.isArray(dealIds)) {
    return res.status(400).json({ message: 'Array of dealIds is required' });
  }
  try {
    // In a real application, you would invoke SMS API provider. Here we log/mock it.
    console.log(`Sending SMS Alerts for Deals: ${dealIds.join(', ')}`);
    res.json({ message: `Successfully sent reminders to ${dealIds.length} customer contacts` });
  } catch (err) {
    res.status(500).json({ message: 'Server error triggering alerts' });
  }
});

// ==========================================
// REPORT 2: Customer Ledger
// ==========================================
router.get('/customer-ledger/:customerId', authMiddleware, async (req, res) => {
  const { customerId } = req.params;
  const companyId = req.user.companyId;

  try {
    const customer = await Customer.findOne({ _id: customerId, companyId });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const deals = await Deal.find({ customerId, companyId }).sort({ dealDate: 1 });
    const transactions = await Transaction.find({ customerId, companyId }).sort({ tranDate: 1 });

    const ledger = [];
    
    // Merge deals and transactions chronologically
    deals.forEach(d => {
      ledger.push({
        type: 'Deal',
        date: d.dealDate,
        no: d.dealNo,
        amount: d.dealAmount,
        particulars: `Pledged collateral. Monthly Interest Rate: ${d.interestRatePerMonth}%`,
        principalImpact: d.dealAmount, // Positive balance owed
        interestImpact: 0,
        discount: 0,
        totalPaid: 0
      });
    });

    transactions.forEach(t => {
      ledger.push({
        type: 'Receipt',
        date: t.tranDate,
        no: t.transactionNo,
        amount: t.totalPaid,
        particulars: `Payment received. Mode: ${t.payMode}. Principal Paid: ${t.principle.amountPaid}, Interest Paid: ${t.compound.amountPaid}`,
        principalImpact: -t.principle.amountPaid, // Red Owed
        interestImpact: -t.compound.amountPaid,
        discount: t.discount,
        totalPaid: t.totalPaid
      });
    });

    // Sort chronologically
    ledger.sort((a, b) => new Date(a.date) - new Date(b.date));

    // Calculate running balances
    let runningPrincipalOwed = 0;
    const ledgerWithBalances = ledger.map(item => {
      runningPrincipalOwed += item.principalImpact;
      return {
        ...item,
        runningPrincipalOwed: parseFloat(runningPrincipalOwed.toFixed(2))
      };
    });

    res.json({
      customer,
      ledger: ledgerWithBalances
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error compiling customer ledger' });
  }
});

// ==========================================
// REPORT 2b: Customer Statement (deals + transactions + summary)
// Used by the dedicated Customer detail view (web + mobile)
// ==========================================
router.get('/customer-statement/:customerId', authMiddleware, async (req, res) => {
  const { customerId } = req.params;
  const companyId = req.user.companyId;

  try {
    const customer = await Customer.findOne({ _id: customerId, companyId });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const deals = await Deal.find({ customerId, companyId })
      .populate('items.groupId')
      .sort({ dealDate: -1 })
      .lean();

    // Attach a year-by-year value breakdown for deals older than a year
    deals.forEach(d => {
      d.yearlyBreakdown = getDealYearlyBreakdown(d, customer, new Date());
    });

    const transactions = await Transaction.find({ customerId, companyId })
      .populate('dealId', 'dealNo')
      .sort({ tranDate: -1 })
      .lean();

    // Summary figures
    const totalDealAmount = deals.reduce((s, d) => s + Number(d.dealAmount || 0), 0);
    const totalPrincipalPaid = transactions.reduce((s, t) => s + Number(t.principle?.amountPaid || 0), 0);
    const totalInterestPaid = transactions.reduce((s, t) => s + Number(t.compound?.amountPaid || 0), 0);
    const totalPaid = transactions.reduce((s, t) => s + Number(t.totalPaid || 0), 0);
    const activeDeals = deals.filter(d => d.status !== 'settled').length;
    const outstandingPrincipal = Math.max(0, totalDealAmount - totalPrincipalPaid);

    res.json({
      customer,
      deals,
      transactions,
      summary: {
        dealCount: deals.length,
        activeDeals,
        totalDealAmount: parseFloat(totalDealAmount.toFixed(2)),
        totalPrincipalPaid: parseFloat(totalPrincipalPaid.toFixed(2)),
        totalInterestPaid: parseFloat(totalInterestPaid.toFixed(2)),
        totalPaid: parseFloat(totalPaid.toFixed(2)),
        outstandingPrincipal: parseFloat(outstandingPrincipal.toFixed(2))
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error compiling customer statement' });
  }
});

// ==========================================
// REPORT 3: Stock Summary (Collaterals)
// ==========================================
router.get('/stock-summary', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;

  try {
    // Find all active (unsettled) deals
    const activeDeals = await Deal.find({ companyId, status: { $ne: 'settled' } })
      .populate('items.groupId');

    const stock = {};

    activeDeals.forEach(deal => {
      deal.items.forEach(item => {
        const group = item.groupId;
        if (!group) return;

        const gid = group._id.toString();
        if (!stock[gid]) {
          stock[gid] = {
            groupName: group.groupName,
            pcs: 0,
            grossWeight: 0,
            lessWeight: 0,
            netWeight: 0,
            pureWeight: 0,
            estimatedValue: 0
          };
        }

        stock[gid].pcs += item.pcs || 1;
        stock[gid].grossWeight += item.grossWeight || 0;
        stock[gid].lessWeight += item.lessWeight || 0;
        stock[gid].netWeight += item.netWeight || 0;
        stock[gid].pureWeight += item.pureWeight || 0;
        stock[gid].estimatedValue += item.estimatedValue || 0;
      });
    });

    // Format weights
    const formatted = Object.values(stock).map(s => ({
      groupName: s.groupName,
      pcs: s.pcs,
      grossWeight: parseFloat(s.grossWeight.toFixed(3)),
      lessWeight: parseFloat(s.lessWeight.toFixed(3)),
      netWeight: parseFloat(s.netWeight.toFixed(3)),
      pureWeight: parseFloat(s.pureWeight.toFixed(3)),
      estimatedValue: parseFloat(s.estimatedValue.toFixed(2))
    }));

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error generating stock summary' });
  }
});

// ==========================================
// REPORT 4: Profit & Loss
// ==========================================
router.get('/profit-loss', authMiddleware, async (req, res) => {
  const { startDate, endDate } = req.query;
  const companyId = req.user.companyId;

  let query = { companyId };
  if (startDate || endDate) {
    query.tranDate = {};
    if (startDate) query.tranDate.$gte = new Date(startDate);
    if (endDate) query.tranDate.$lte = new Date(endDate);
  }

  try {
    const transactions = await Transaction.find(query);
    
    const totalInterestEarned = transactions.reduce((sum, t) => sum + (t.compound.amountPaid || 0), 0);
    const totalDiscountsGiven = transactions.reduce((sum, t) => sum + (t.discount || 0), 0);
    const netProfit = totalInterestEarned - totalDiscountsGiven;

    res.json({
      totalInterestEarned: parseFloat(totalInterestEarned.toFixed(2)),
      totalDiscountsGiven: parseFloat(totalDiscountsGiven.toFixed(2)),
      netProfit: parseFloat(netProfit.toFixed(2)),
      transactionCount: transactions.length
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error calculating profit & loss details' });
  }
});

// ==========================================
// REPORT 5: Outstanding Balance Report
// ==========================================
router.get('/outstanding', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const today = new Date();

  try {
    // Find all active deals
    const activeDeals = await Deal.find({ companyId, status: { $ne: 'settled' } }).populate('customerId');
    const report = [];

    for (const deal of activeDeals) {
      const pastTrans = await Transaction.find({ dealId: deal._id });
      
      const principalPaid = pastTrans.reduce((sum, t) => sum + (t.principle.amountPaid || 0), 0);
      const remainingPrincipal = Math.max(0, deal.dealAmount - principalPaid);

      // Compute accrued interest up to now
      const cust = deal.customerId;
      let interestToBePaid = 0;

      if (cust) {
        const calc = calculateInterest({
          startDate: deal.lastPaidUpto || deal.dealStartDate,
          endDate: today,
          principalAmount: remainingPrincipal,
          ratePercentPerMonth: deal.interestRatePerMonth,
          interestType: cust.interestType,
          interestFrequency: cust.interestFrequency,
          compoundMonth: cust.compoundMonth,
          minimumInterestPeriod: cust.minimumInterestPeriod,
          lastCompoundBalance: 0
        });

        // Add outstanding balance from previous transaction if any
        let outstandingInterestBalance = 0;
        if (pastTrans.length > 0) {
          const sorted = [...pastTrans].sort((a, b) => new Date(b.tranDate) - new Date(a.tranDate));
          outstandingInterestBalance = sorted[0].compound.balance || 0;
        }

        interestToBePaid = calc.interestAmount + outstandingInterestBalance;
      }

      const totalOutstanding = remainingPrincipal + interestToBePaid;

      report.push({
        dealNo: deal.dealNo,
        dealDate: deal.dealDate,
        customerName: deal.customerId ? deal.customerId.name : 'Unknown',
        mobile: deal.customerId ? deal.customerId.mobile : '',
        dealAmount: deal.dealAmount,
        principalOwed: parseFloat(remainingPrincipal.toFixed(2)),
        interestOwed: parseFloat(interestToBePaid.toFixed(2)),
        totalOutstanding: parseFloat(totalOutstanding.toFixed(2))
      });
    }

    // Sort by outstanding descending
    report.sort((a, b) => b.totalOutstanding - a.totalOutstanding);

    res.json(report);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error generating outstanding report' });
  }
});

// CUSTOM REPORT: Accounting Group Ledger (Single or All Customers + Financial Year Date Range)
router.get('/accounting-group-ledger', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { customerId, startDate, endDate } = req.query;

  try {
    let customerFilter = {};
    if (customerId && customerId !== 'all') {
      customerFilter._id = customerId;
    }

    const customersList = await Customer.find({ ...customerFilter, companyId });
    const customerIds = customersList.map(c => c._id);

    // Fetch all deals and transactions for these customers
    const deals = await Deal.find({ customerId: { $in: customerIds }, companyId }).sort({ dealDate: 1 }).populate('customerId');
    const transactions = await Transaction.find({ customerId: { $in: customerIds }, companyId }).sort({ tranDate: 1 }).populate('customerId');

    // Let's build a chronological ledger of all events
    const rawLedger = [];
    
    deals.forEach(d => {
      rawLedger.push({
        type: 'Deal',
        id: d._id,
        date: d.dealDate,
        no: d.dealNo,
        amount: d.dealAmount,
        particulars: `Pledged collateral (Deal #${d.dealNo})`,
        customerId: d.customerId?._id || d.customerId,
        customerName: d.customerId?.name || 'Unknown',
        customerCode: d.customerId?.customerCode || '',
        principalImpact: d.dealAmount,
        interestImpact: 0,
        discount: 0,
        totalPaid: 0
      });
    });

    transactions.forEach(t => {
      rawLedger.push({
        type: 'Receipt',
        id: t._id,
        date: t.tranDate,
        no: t.transactionNo,
        amount: t.totalPaid,
        particulars: `Receipt #${t.transactionNo} - Mode: ${t.payMode}. Principal Paid: ${t.principle.amountPaid}, Interest Paid: ${t.compound.amountPaid}`,
        customerId: t.customerId?._id || t.customerId,
        customerName: t.customerId?.name || 'Unknown',
        customerCode: t.customerId?.customerCode || '',
        principalImpact: -t.principle.amountPaid,
        interestImpact: -t.compound.amountPaid,
        discount: t.discount,
        totalPaid: t.totalPaid
      });
    });

    // Sort chronologically
    rawLedger.sort((a, b) => new Date(a.date) - new Date(b.date));

    // Calculate opening balances before startDate, and range items
    let openingPrincipal = 0;
    const ledgerItems = [];

    const start = startDate ? new Date(startDate) : null;
    const end = endDate ? new Date(endDate) : null;
    if (end) end.setUTCHours(23, 59, 59, 999);

    rawLedger.forEach(item => {
      const itemDate = new Date(item.date);
      if (start && itemDate < start) {
        openingPrincipal += item.principalImpact;
      } else if ((!start || itemDate >= start) && (!end || itemDate <= end)) {
        ledgerItems.push(item);
      }
    });

    // Calculate running balances for the selected range
    let runningPrincipal = openingPrincipal;
    const ledgerWithBalances = ledgerItems.map(item => {
      runningPrincipal += item.principalImpact;
      return {
        ...item,
        runningPrincipalOwed: parseFloat(runningPrincipal.toFixed(2))
      };
    });

    res.json({
      customers: customersList,
      openingPrincipal: parseFloat(openingPrincipal.toFixed(2)),
      closingPrincipal: parseFloat(runningPrincipal.toFixed(2)),
      ledger: ledgerWithBalances
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error compiling accounting group ledger' });
  }
});

// ==========================================
// REPORT 6: Period Report (custom / weekly / monthly audit)
// ==========================================
router.get('/period-report', authMiddleware, async (req, res) => {
  const { startDate, endDate, reportType = 'custom' } = req.query;
  const companyId = req.user.companyId;

  if (!startDate || !endDate) {
    return res.status(400).json({ message: 'startDate and endDate are required (YYYY-MM-DD)' });
  }

  try {
    const periodStart = new Date(startDate);
    const periodEnd = new Date(endDate);
    periodStart.setUTCHours(0, 0, 0, 0);
    periodEnd.setUTCHours(23, 59, 59, 999);

    if (periodEnd < periodStart) {
      return res.status(400).json({ message: 'End date cannot be before start date' });
    }

    const { syncDefaultLedgersAndOpenings, getAccountBalanceDetailed } = require('../utils/ledgerHelper');
    const { cashAcc, girviSetup } = await syncDefaultLedgersAndOpenings(companyId);

    const LedgerAccount = require('../models/LedgerAccount');
    const actualCashAcc = cashAcc || await LedgerAccount.findOne({ name: 'Cash', group: 'cash', companyId });
    if (!actualCashAcc) {
      return res.status(404).json({ message: 'Cash ledger account not found' });
    }

    // Opening balance at the beginning of the period
    const endOfPrev = new Date(periodStart.getTime() - 1);
    const prevBal = await getAccountBalanceDetailed(actualCashAcc._id, companyId, endOfPrev);
    const openingBalance = parseFloat((prevBal.closingBalance || 0).toFixed(2));

    // Ledger transactions within period
    const LedgerTransaction = require('../models/LedgerTransaction');
    const periodTxs = await LedgerTransaction.find({
      accountId: actualCashAcc._id,
      companyId,
      date: { $gte: periodStart, $lte: periodEnd }
    }).sort({ date: 1, createdAt: 1, _id: 1 });

    const dealIds = periodTxs.filter(t => t.refType === 'deal' && t.refId).map(t => t.refId);
    const trnIds = periodTxs.filter(t => t.refType === 'transaction' && t.refId).map(t => t.refId);
    const opIds = periodTxs.filter(t => t.refId && (t.refType === 'operation' || t.refType === 'manual' || !['deal', 'transaction'].includes(t.refType))).map(t => t.refId);

    const [deals, transactions, operations] = await Promise.all([
      dealIds.length > 0 ? Deal.find({ _id: { $in: dealIds }, companyId }).populate('customerId') : [],
      trnIds.length > 0 ? Transaction.find({ _id: { $in: trnIds }, companyId }).populate('customerId dealId') : [],
      opIds.length > 0 ? Operation.find({ _id: { $in: opIds }, companyId }) : []
    ]);

    const dealMap = new Map(deals.map(d => [String(d._id), d]));
    const trnMap = new Map(transactions.map(t => [String(t._id), t]));
    const opMap = new Map(operations.map(o => [String(o._id), o]));

    const rows = [];
    let runningBalance = openingBalance;
    let serial = 1;

    for (const t of periodTxs) {
      let type = t.type === 'add' ? 'Receipt' : 'Payment';
      let customerName = 'Unknown';
      let customerFather = '';
      let customerMobile = '';
      let customerAddress = '';
      let customerCode = '';
      let itemSummary = '';
      let refNo1 = '';
      let refNo2 = '';
      let principalAmt = 0;
      let interestAmt = 0;
      let payAmt = 0;
      let sourceType = 'voucher';
      const amt = Number(t.amount || 0);

      if (t.refType === 'deal' && t.refId) {
        const deal = dealMap.get(String(t.refId));
        const cust = deal?.customerId;
        type = 'Deal';
        sourceType = 'deal';
        customerName = cust?.name || 'Customer';
        customerFather = cust?.fatherHusbandName || '';
        customerMobile = cust?.mobile || cust?.phone1 || '';
        customerAddress = [cust?.address, cust?.city].filter(Boolean).join(', ') || cust?.area || '';
        customerCode = cust?.customerCode ? String(cust.customerCode) : '';
        itemSummary = (deal?.items || []).map(i => `${i.itemName || i.name || 'Gold'} (${i.grossWeight || 0}g)`).join(', ');
        refNo1 = deal?.refNo || (deal?.dealNo ? `REF-${deal.dealNo}` : '');
        refNo2 = deal?.dealNo || '';
        payAmt = amt;
        runningBalance -= amt;
      } else if (t.refType === 'transaction' && t.refId) {
        const trn = trnMap.get(String(t.refId));
        const cust = trn?.customerId;
        type = 'Receipt';
        sourceType = 'transaction';
        customerName = cust?.name || 'Customer';
        customerFather = cust?.fatherHusbandName || '';
        customerMobile = cust?.mobile || cust?.phone1 || '';
        customerAddress = [cust?.address, cust?.city].filter(Boolean).join(', ') || cust?.area || '';
        customerCode = cust?.customerCode ? String(cust.customerCode) : '';
        refNo1 = trn?.transactionNo ? String(trn.transactionNo) : '';
        refNo2 = trn?.transactionNo ? String(trn.transactionNo) : '';
        principalAmt = Number(trn?.principle?.amountPaid || 0);
        interestAmt = Number(trn?.compound?.amountPaid || 0);
        if (principalAmt === 0 && interestAmt === 0) {
          principalAmt = amt;
        } else if (Math.abs((principalAmt + interestAmt) - amt) > 0.01) {
          const disc = (principalAmt + interestAmt) - amt;
          if (disc > 0) {
            const fromInterest = Math.min(interestAmt, disc);
            interestAmt = Math.max(0, interestAmt - fromInterest);
            const remDisc = disc - fromInterest;
            if (remDisc > 0) {
              principalAmt = Math.max(0, principalAmt - remDisc);
            }
          }
        }
        payAmt = 0;
        runningBalance += amt;
      } else {
        const op = opMap.get(String(t.refId));
        sourceType = 'voucher';
        if (op) {
          refNo1 = op.voucherNo || `V-${String(op._id).slice(-4)}`;
          customerName = op.partyName || op.category || (t.type === 'add' ? 'Receipt Voucher' : 'Payment Voucher');
          customerAddress = op.category || '';
        } else {
          customerName = t.particulars || t.remarks || (t.type === 'add' ? 'Receipt Entry' : 'Payment Entry');
          refNo1 = t.refId ? `#${String(t.refId).slice(-6)}` : '-';
        }

        if (t.type === 'add') {
          type = 'Receipt';
          principalAmt = amt;
          interestAmt = 0;
          payAmt = 0;
          runningBalance += amt;
        } else {
          type = 'Payment';
          principalAmt = 0;
          interestAmt = 0;
          payAmt = amt;
          runningBalance -= amt;
        }
      }

      rows.push({
        serial: serial++,
        date: t.date,
        type,
        sourceType,
        customerName,
        customerFather,
        customerMobile,
        customerAddress,
        customerCode,
        itemSummary,
        refNo1,
        refNo2,
        principalAmt: parseFloat(principalAmt.toFixed(2)),
        interestAmt: parseFloat(interestAmt.toFixed(2)),
        payAmt: parseFloat(payAmt.toFixed(2)),
        balance: parseFloat(runningBalance.toFixed(2))
      });
    }

    const totals = rows.reduce((result, row) => ({
      principalAmt: result.principalAmt + row.principalAmt,
      interestAmt: result.interestAmt + row.interestAmt,
      payAmt: result.payAmt + row.payAmt
    }), { principalAmt: 0, interestAmt: 0, payAmt: 0 });

    totals.principalAmt = parseFloat(totals.principalAmt.toFixed(2));
    totals.interestAmt = parseFloat(totals.interestAmt.toFixed(2));
    totals.payAmt = parseFloat(totals.payAmt.toFixed(2));

    const closingBalance = parseFloat(runningBalance.toFixed(2));

    res.json({
      reportType,
      startDate,
      endDate,
      date: startDate,
      openingBalance,
      openingBalanceMode: girviSetup?.openingBalanceMode || 'cash',
      rows,
      totals,
      closingBalance
    });
  } catch (err) {
    console.error('Error generating period report:', err);
    res.status(500).json({ message: 'Server error generating period report', error: err.message });
  }
});

// ==========================================
// REPORT 7: Day Report (Daily Audit / Closing Report)
// ==========================================
router.get('/day-report', authMiddleware, async (req, res) => {
  const { date } = req.query;
  const companyId = req.user.companyId;

  if (!date) {
    return res.status(400).json({ message: 'date query param is required (YYYY-MM-DD)' });
  }

  try {
    const targetDate = new Date(date);
    const dayStart = new Date(targetDate);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(targetDate);
    dayEnd.setUTCHours(23, 59, 59, 999);

    const { syncDefaultLedgersAndOpenings, getAccountBalanceDetailed } = require('../utils/ledgerHelper');
    const { cashAcc, girviSetup } = await syncDefaultLedgersAndOpenings(companyId);

    const LedgerAccount = require('../models/LedgerAccount');
    const actualCashAcc = cashAcc || await LedgerAccount.findOne({ name: 'Cash', group: 'cash', companyId });
    if (!actualCashAcc) {
      return res.status(404).json({ message: 'Cash ledger account not found' });
    }

    // 1. Opening balance of the day = Cash Ledger closing balance at the end of the previous day
    const endOfPrevDay = new Date(dayStart.getTime() - 1);
    const prevDayBal = await getAccountBalanceDetailed(actualCashAcc._id, companyId, endOfPrevDay);
    const openingBalance = parseFloat((prevDayBal.closingBalance || 0).toFixed(2));

    // 2. Fetch all Cash Ledger transactions for the day in chronological order
    const LedgerTransaction = require('../models/LedgerTransaction');
    const dayTxs = await LedgerTransaction.find({
      accountId: actualCashAcc._id,
      companyId,
      date: { $gte: dayStart, $lte: dayEnd }
    }).sort({ date: 1, createdAt: 1, _id: 1 });

    // 3. Batch enrich referenced Deals, Transactions, Operations
    const dealIds = dayTxs.filter(t => t.refType === 'deal' && t.refId).map(t => t.refId);
    const trnIds = dayTxs.filter(t => t.refType === 'transaction' && t.refId).map(t => t.refId);
    const opIds = dayTxs.filter(t => t.refId && (t.refType === 'operation' || t.refType === 'manual' || !['deal', 'transaction'].includes(t.refType))).map(t => t.refId);

    const [deals, transactions, operations] = await Promise.all([
      dealIds.length > 0 ? Deal.find({ _id: { $in: dealIds }, companyId }).populate('customerId') : [],
      trnIds.length > 0 ? Transaction.find({ _id: { $in: trnIds }, companyId }).populate('customerId dealId') : [],
      opIds.length > 0 ? Operation.find({ _id: { $in: opIds }, companyId }) : []
    ]);

    const dealMap = new Map(deals.map(d => [String(d._id), d]));
    const trnMap = new Map(transactions.map(t => [String(t._id), t]));
    const opMap = new Map(operations.map(o => [String(o._id), o]));

    // 4. Build report rows matching the exact cash flow
    const rows = [];
    let runningBalance = openingBalance;
    let serial = 1;

    for (const t of dayTxs) {
      let type = t.type === 'add' ? 'Receipt' : 'Payment';
      let customerName = 'Unknown';
      let customerFather = '';
      let customerMobile = '';
      let customerAddress = '';
      let customerCode = '';
      let itemSummary = '';
      let refNo1 = '';
      let refNo2 = '';
      let principalAmt = 0;
      let interestAmt = 0;
      let payAmt = 0;
      const amt = Number(t.amount || 0);

      if (t.refType === 'deal' && t.refId) {
        const deal = dealMap.get(String(t.refId));
        const cust = deal?.customerId;
        type = 'Deal';
        customerName = cust?.name || 'Customer';
        customerFather = cust?.fatherHusbandName || '';
        customerMobile = cust?.mobile || cust?.phone1 || '';
        customerAddress = [cust?.address, cust?.city].filter(Boolean).join(', ') || cust?.area || '';
        customerCode = cust?.customerCode ? String(cust.customerCode) : '';
        itemSummary = (deal?.items || []).map(i => `${i.itemName || i.name || 'Gold'} (${i.grossWeight || 0}g)`).join(', ');
        refNo1 = deal?.refNo || (deal?.dealNo ? `REF-${deal.dealNo}` : '');
        refNo2 = deal?.dealNo || '';
        payAmt = amt;
        runningBalance -= amt;
      } else if (t.refType === 'transaction' && t.refId) {
        const trn = trnMap.get(String(t.refId));
        const cust = trn?.customerId;
        type = 'Receipt';
        customerName = cust?.name || 'Customer';
        customerFather = cust?.fatherHusbandName || '';
        customerMobile = cust?.mobile || cust?.phone1 || '';
        customerAddress = [cust?.address, cust?.city].filter(Boolean).join(', ') || cust?.area || '';
        customerCode = cust?.customerCode ? String(cust.customerCode) : '';
        refNo1 = trn?.transactionNo ? String(trn.transactionNo) : '';
        refNo2 = trn?.transactionNo ? String(trn.transactionNo) : '';
        principalAmt = Number(trn?.principle?.amountPaid || 0);
        interestAmt = Number(trn?.compound?.amountPaid || 0);
        if (principalAmt === 0 && interestAmt === 0) {
          principalAmt = amt;
        }
        payAmt = 0;
        runningBalance += amt;
      } else {
        const op = opMap.get(String(t.refId));
        if (op) {
          refNo1 = op.voucherNo || `V-${String(op._id).slice(-4)}`;
          customerName = op.partyName || op.category || (t.type === 'add' ? 'Receipt Voucher' : 'Payment Voucher');
          customerAddress = op.category || '';
        } else {
          customerName = t.particulars || t.remarks || (t.type === 'add' ? 'Receipt Entry' : 'Payment Entry');
          refNo1 = t.refId ? `#${String(t.refId).slice(-6)}` : '-';
        }

        if (t.type === 'add') {
          type = 'Receipt';
          principalAmt = amt;
          interestAmt = 0;
          payAmt = 0;
          runningBalance += amt;
        } else {
          type = 'Payment';
          principalAmt = 0;
          interestAmt = 0;
          payAmt = amt;
          runningBalance -= amt;
        }
      }

      rows.push({
        serial: serial++,
        type,
        customerName,
        customerFather,
        customerMobile,
        customerAddress,
        customerCode,
        itemSummary,
        refNo1,
        refNo2,
        principalAmt: parseFloat(principalAmt.toFixed(2)),
        interestAmt: parseFloat(interestAmt.toFixed(2)),
        payAmt: parseFloat(payAmt.toFixed(2)),
        balance: parseFloat(runningBalance.toFixed(2))
      });
    }

    // 5. Totals
    const totals = rows.reduce((acc, r) => ({
      principalAmt: acc.principalAmt + r.principalAmt,
      interestAmt: acc.interestAmt + r.interestAmt,
      payAmt: acc.payAmt + r.payAmt
    }), { principalAmt: 0, interestAmt: 0, payAmt: 0 });

    totals.principalAmt = parseFloat(totals.principalAmt.toFixed(2));
    totals.interestAmt = parseFloat(totals.interestAmt.toFixed(2));
    totals.payAmt = parseFloat(totals.payAmt.toFixed(2));

    const closingBalance = parseFloat(runningBalance.toFixed(2));

    res.json({
      date,
      openingBalance,
      rows,
      totals,
      closingBalance,
      openingBalanceMode: girviSetup?.openingBalanceMode || 'cash'
    });
  } catch (err) {
    console.error('Error generating day report:', err);
    res.status(500).json({ message: 'Server error generating day report', error: err.message });
  }
});

const crypto = require('crypto');
const { redis, isRedisAvailable } = require('../utils/redisClient');

// ==========================================
// PRINT SNAPSHOTS (for Android WebView DownloadManager & external Chrome Print)
// Short-lived (30 min) opaque capability IDs — zero JWT exposed in URLs.
// ==========================================
const PRINT_SNAP_TTL_SEC = 1800;
const memorySnapshots = new Map();

const sanitizePdfName = (name) => {
  const base = String(name || 'document')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'document';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
};

const pruneMemorySnapshots = () => {
  const now = Date.now();
  for (const [k, v] of memorySnapshots.entries()) {
    if (now > v.expiresAt) memorySnapshots.delete(k);
  }
  while (memorySnapshots.size > 25) {
    const oldestKey = memorySnapshots.keys().next().value;
    memorySnapshots.delete(oldestKey);
  }
};

const saveSnapshotData = async (id, { html, pdfBase64, filename, title }) => {
  const meta = {
    filename: sanitizePdfName(filename),
    title: String(title || 'Print Document').slice(0, 120),
    hasHtml: Boolean(html),
    hasPdf: Boolean(pdfBase64)
  };
  if (isRedisAvailable() && redis) {
    try {
      const pipe = redis.pipeline();
      pipe.setex(`print:snap:${id}:meta`, PRINT_SNAP_TTL_SEC, JSON.stringify(meta));
      if (html) pipe.setex(`print:snap:${id}:html`, PRINT_SNAP_TTL_SEC, html);
      if (pdfBase64) pipe.setex(`print:snap:${id}:pdf`, PRINT_SNAP_TTL_SEC, pdfBase64);
      await pipe.exec();
      return meta;
    } catch (e) {
      console.warn('Print snapshot Redis write failed, using memory fallback:', e.message);
    }
  }
  pruneMemorySnapshots();
  memorySnapshots.set(id, {
    meta,
    html: html || null,
    pdfBase64: pdfBase64 || null,
    expiresAt: Date.now() + PRINT_SNAP_TTL_SEC * 1000
  });
  return meta;
};

const loadSnapshotField = async (id, field) => {
  if (!/^[a-f0-9]{32}$/.test(String(id || ''))) return null;
  if (isRedisAvailable() && redis) {
    try {
      const val = await redis.get(`print:snap:${id}:${field}`);
      if (val !== null) return val;
    } catch (e) {
      // fall through to memory
    }
  }
  const entry = memorySnapshots.get(id);
  if (!entry || Date.now() > entry.expiresAt) {
    if (entry) memorySnapshots.delete(id);
    return null;
  }
  if (field === 'meta') return JSON.stringify(entry.meta);
  if (field === 'html') return entry.html;
  if (field === 'pdf') return entry.pdfBase64;
  return null;
};

// POST /api/reports/print-snapshot (auth required)
router.post('/print-snapshot', authMiddleware, async (req, res) => {
  try {
    const { html, pdfBase64, filename, title } = req.body || {};
    if (!html && !pdfBase64) {
      return res.status(400).json({ message: 'html or pdfBase64 is required' });
    }
    const cleanPdfB64 = pdfBase64
      ? String(pdfBase64).replace(/^data:application\/pdf;[^,]*,/, '').trim()
      : null;

    if (cleanPdfB64 && cleanPdfB64.length > 14 * 1024 * 1024) {
      return res.status(413).json({ message: 'PDF is too large' });
    }

    const id = crypto.randomBytes(16).toString('hex');
    const meta = await saveSnapshotData(id, {
      html: html ? String(html) : null,
      pdfBase64: cleanPdfB64,
      filename,
      title
    });

    res.json({
      id,
      filename: meta.filename,
      viewUrl: `/api/reports/print-snapshot/${id}/view`,
      pdfUrl: `/api/reports/print-snapshot/${id}/pdf`,
      pdfInlineUrl: `/api/reports/print-snapshot/${id}/pdf?inline=1`
    });
  } catch (err) {
    console.error('Error saving print snapshot:', err);
    res.status(500).json({ message: 'Failed to prepare print snapshot' });
  }
});

// GET /api/reports/print-snapshot/:id/view (HTML view with optional ?autoprint=1)
router.get('/print-snapshot/:id/view', async (req, res) => {
  try {
    const html = await loadSnapshotField(req.params.id, 'html');
    if (!html) {
      return res.status(404).send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Print Link Expired</title></head><body style="font-family:Arial,sans-serif;padding:32px;text-align:center;color:#1a1208;background:#fbf9f4;"><h2>Print link expire ho gaya hai</h2><p>App mein wapas jakar dubara <strong>Print / Download PDF</strong> dabayein.</p><button onclick="history.back()" style="margin-top:12px;padding:10px 20px;background:#1a1208;color:#fff;border:none;border-radius:8px;font-weight:bold;">Back</button></body></html>`);
    }
    let outHtml = html;
    if (req.query.autoprint === '1' && !outHtml.includes('__AUTO_PRINT_TRIGGERED__')) {
      const autoScript = `<script>/*__AUTO_PRINT_TRIGGERED__*/window.addEventListener('load',function(){setTimeout(function(){try{window.print();}catch(e){}},400);});</script>`;
      outHtml = outHtml.includes('</body>') ? outHtml.replace('</body>', `${autoScript}</body>`) : outHtml + autoScript;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(outHtml);
  } catch (err) {
    res.status(500).send('Failed to load print view');
  }
});

// GET /api/reports/print-snapshot/:id/pdf (Real PDF download via Android DownloadManager)
router.get('/print-snapshot/:id/pdf', async (req, res) => {
  try {
    const metaRaw = await loadSnapshotField(req.params.id, 'meta');
    const pdfBase64 = await loadSnapshotField(req.params.id, 'pdf');
    if (!metaRaw || !pdfBase64) {
      return res.status(404).send('PDF link expired. Please generate PDF again from the app.');
    }
    const meta = JSON.parse(metaRaw);
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${sanitizePdfName(meta.filename)}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Error streaming print PDF:', err);
    res.status(500).send('Failed to stream PDF');
  }
});

module.exports = router;

