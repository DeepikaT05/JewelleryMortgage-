const express = require('express');
const router = express.Router();
const LedgerAccount = require('../models/LedgerAccount');
const LedgerTransaction = require('../models/LedgerTransaction');
const Deal = require('../models/Deal');
const Transaction = require('../models/Transaction');
const Operation = require('../models/Operation');
const authMiddleware = require('../middleware/auth');
const { syncDefaultLedgersAndOpenings } = require('../utils/ledgerHelper');
const { checkBackdateRestriction } = require('../utils/backdateGuard');

// GET /api/ledgers
router.get('/', authMiddleware, async (req, res) => {
  try {
    // 1. Sync default Cash & Bank accounts with GirviSetup
    await syncDefaultLedgersAndOpenings(req.user.companyId);

    // 2. Fetch all ledger accounts
    const accounts = await LedgerAccount.find({ companyId: req.user.companyId });
    
    // 3. Compute closing balance for each
    const results = await Promise.all(accounts.map(async (acc) => {
      // Calculate period-adjusted opening balance by summing all transactions before startDate
      let periodOpeningBalance = acc.openingBalance || 0;
      if (req.query.startDate) {
        const preTxs = await LedgerTransaction.find({
          accountId: acc._id,
          companyId: req.user.companyId,
          date: { $lt: new Date(req.query.startDate) }
        });
        const preAdd = preTxs.filter(t => t.type === 'add').reduce((sum, t) => sum + t.amount, 0);
        const preDeduct = preTxs.filter(t => t.type === 'deduct').reduce((sum, t) => sum + t.amount, 0);
        periodOpeningBalance += preAdd - preDeduct;
      }

      // Query transactions within the selected period range
      const rangeQuery = { accountId: acc._id, companyId: req.user.companyId };
      if (req.query.startDate || req.query.endDate) {
        rangeQuery.date = {};
        if (req.query.startDate) rangeQuery.date.$gte = new Date(req.query.startDate);
        if (req.query.endDate) {
          const end = new Date(req.query.endDate);
          end.setUTCHours(23, 59, 59, 999);
          rangeQuery.date.$lte = end;
        }
      }

      const txs = await LedgerTransaction.find(rangeQuery);
      const totalAdd = txs.filter(t => t.type === 'add').reduce((sum, t) => sum + t.amount, 0);
      const totalDeduct = txs.filter(t => t.type === 'deduct').reduce((sum, t) => sum + t.amount, 0);
      const closingBalance = periodOpeningBalance + totalAdd - totalDeduct;

      return {
        ...acc.toObject(),
        openingBalance: periodOpeningBalance, // Period-adjusted opening balance
        totalAdd,
        totalDeduct,
        closingBalance
      };
    }));

    res.json(results);
  } catch (err) {
    res.status(500).json({ message: 'Error retrieving ledger accounts', error: err.message });
  }
});

// POST /api/ledgers
router.post('/', authMiddleware, async (req, res) => {
  const { name, group, openingBalance } = req.body;
  if (!name || !group) {
    return res.status(400).json({ message: 'Name and Group are required fields' });
  }
  try {
    const acc = new LedgerAccount({
      name,
      group,
      openingBalance: Number(openingBalance || 0),
      companyId: req.user.companyId
    });
    await acc.save();
    res.status(201).json(acc);
  } catch (err) {
    res.status(500).json({ message: 'Error creating ledger account', error: err.message });
  }
});

// PUT /api/ledgers/:id
router.put('/:id', authMiddleware, async (req, res) => {
  const { name, group, openingBalance } = req.body;
  try {
    const acc = await LedgerAccount.findOneAndUpdate(
      { _id: req.params.id, companyId: req.user.companyId },
      { name, group, openingBalance: Number(openingBalance || 0) },
      { new: true }
    );
    if (!acc) return res.status(404).json({ message: 'Ledger account not found' });
    res.json(acc);
  } catch (err) {
    res.status(500).json({ message: 'Error updating ledger account', error: err.message });
  }
});

// DELETE /api/ledgers/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const acc = await LedgerAccount.findOneAndDelete({ _id: req.params.id, companyId: req.user.companyId });
    if (!acc) return res.status(404).json({ message: 'Ledger account not found' });
    // Cleanup ledger transactions
    await LedgerTransaction.deleteMany({ accountId: req.params.id, companyId: req.user.companyId });
    res.json({ message: 'Ledger account and related transactions deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Error deleting ledger account', error: err.message });
  }
});

// GET /api/ledgers/:id/transactions or /api/ledgers/transactions/:id
const handleGetTransactions = async (req, res) => {
  try {
    console.log('[handleGetTransactions] ID:', req.params.id, 'Query:', req.query);
    await syncDefaultLedgersAndOpenings(req.user.companyId);

    const acc = await LedgerAccount.findOne({ _id: req.params.id, companyId: req.user.companyId });
    if (!acc) return res.status(404).json({ message: 'Ledger account not found' });

    let opening = acc.openingBalance || 0;
    if (req.query.startDate) {
      const preTxs = await LedgerTransaction.find({
        accountId: acc._id,
        companyId: req.user.companyId,
        date: { $lt: new Date(req.query.startDate) }
      });
      const preAdd = preTxs.filter(t => t.type === 'add').reduce((sum, t) => sum + t.amount, 0);
      const preDeduct = preTxs.filter(t => t.type === 'deduct').reduce((sum, t) => sum + t.amount, 0);
      opening += (preAdd - preDeduct);
    }

    const query = { accountId: acc._id, companyId: req.user.companyId };
    if (req.query.startDate || req.query.endDate) {
      query.date = {};
      if (req.query.startDate) query.date.$gte = new Date(req.query.startDate);
      if (req.query.endDate) {
        const end = new Date(req.query.endDate);
        end.setUTCHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    }

    const txs = await LedgerTransaction.find(query).sort({ date: 1, createdAt: 1, _id: 1 });

    // Batch enrich referenced Deals, Transactions, and Operations
    const dealIds = txs.filter(t => t.refType === 'deal' && t.refId).map(t => t.refId);
    const trnIds = txs.filter(t => t.refType === 'transaction' && t.refId).map(t => t.refId);
    const opIds = txs.filter(t => t.refId && (t.refType === 'manual' || !['deal', 'transaction'].includes(t.refType))).map(t => t.refId);

    const [deals, transactions, operations] = await Promise.all([
      dealIds.length > 0 ? Deal.find({ _id: { $in: dealIds }, companyId: req.user.companyId }).populate('customerId') : [],
      trnIds.length > 0 ? Transaction.find({ _id: { $in: trnIds }, companyId: req.user.companyId }).populate('customerId dealId') : [],
      opIds.length > 0 ? Operation.find({ _id: { $in: opIds }, companyId: req.user.companyId }) : []
    ]);

    const dealMap = new Map(deals.map(d => [String(d._id), d]));
    const trnMap = new Map(transactions.map(t => [String(t._id), t]));
    const opMap = new Map(operations.map(o => [String(o._id), o]));

    let runningBal = opening;
    let totalAdd = 0;
    let totalDeduct = 0;

    const enrichedTransactions = txs.map(t => {
      const isAdd = t.type === 'add';
      const amt = Number(t.amount || 0);
      if (isAdd) {
        totalAdd += amt;
        runningBal += amt;
      } else {
        totalDeduct += amt;
        runningBal -= amt;
      }

      let refNo = '';
      let partyName = '';
      let partyPhone = '';
      let partyStation = '';
      let particulars = t.remarks || '';
      let voucherType = isAdd ? 'RECEIPT' : 'PAYMENT';
      let dealNo = '';
      let transactionNo = '';
      let opData = null;

      if (t.refType === 'deal' && t.refId) {
        const deal = dealMap.get(String(t.refId));
        if (deal) {
          dealNo = deal.dealNo || '';
          refNo = deal.dealNo ? `Deal #${deal.dealNo}` : '';
          partyName = deal.customerId?.name || '';
          partyPhone = deal.customerId?.mobile || '';
          partyStation = deal.customerId?.station || deal.customerId?.city || '';
          voucherType = 'PLEDGE LOAN';
          const itemsStr = deal.items?.map(i => i.itemName || i.name).filter(Boolean).join(', ');
          const totalGross = deal.items?.reduce((s, i) => s + (Number(i.grossWeight) || 0), 0);
          const weightStr = totalGross ? `${totalGross.toFixed(2)}g` : (deal.totalWeight ? `${deal.totalWeight}g` : '');
          const metaStr = [itemsStr, weightStr].filter(Boolean).join(' | ');
          particulars = `Pledge Loan Issued (Deal #${deal.dealNo})${metaStr ? ` - ${metaStr}` : ''}`.trim();
        }
      } else if (t.refType === 'transaction' && t.refId) {
        const trn = trnMap.get(String(t.refId));
        if (trn) {
          transactionNo = trn.transactionNo || '';
          dealNo = trn.dealId?.dealNo || '';
          refNo = trn.transactionNo ? `Rcpt #${trn.transactionNo}` : '';
          partyName = trn.customerId?.name || '';
          partyPhone = trn.customerId?.mobile || '';
          partyStation = trn.customerId?.station || trn.customerId?.city || '';
          voucherType = trn.isSettlement ? 'SETTLEMENT' : 'REPAYMENT';
          const dealNoStr = trn.dealId?.dealNo ? ` (Deal #${trn.dealId.dealNo})` : '';
          const pPaid = trn.principle?.amountPaid ? `Prin: ₹${trn.principle.amountPaid}` : '';
          const cPaid = trn.compound?.amountPaid ? `Int: ₹${trn.compound.amountPaid}` : '';
          const breakdown = [pPaid, cPaid].filter(Boolean).join(', ');
          particulars = `Pledge Payment Received${dealNoStr}${breakdown ? ` [${breakdown}]` : ''}`.trim();
        }
      } else if (t.refId) {
        const op = opMap.get(String(t.refId));
        if (op) {
          opData = op;
          refNo = op.voucherNo || `V-${String(op._id).slice(-4)}`;
          voucherType = (op.voucherType || 'VOUCHER').toUpperCase();
          partyName = op.partyName || '';
          particulars = op.remarks || `${voucherType} Entry`;
        }
      }

      if (!dealNo && t.remarks) {
        const m = t.remarks.match(/Deal\s*#([A-Za-z0-9]+)/i);
        if (m) {
          dealNo = m[1];
          if (!refNo) refNo = `Deal #${m[1]}`;
        }
      }
      if (!transactionNo && t.remarks) {
        const m = t.remarks.match(/Receipt\s*#([A-Za-z0-9]+)/i);
        if (m) {
          transactionNo = m[1];
          if (!refNo) refNo = `Rcpt #${m[1]}`;
        }
      }

      return {
        ...t.toObject(),
        refNo: refNo || (t.refId ? `#${String(t.refId).slice(-6)}` : '-'),
        dealNo,
        transactionNo,
        partyName: partyName || (acc.group === 'cash' ? 'Cash Counter' : '-'),
        partyPhone,
        partyStation,
        voucherType,
        particulars: particulars || t.remarks || (isAdd ? 'Deposit / Cash In' : 'Payment / Cash Out'),
        runningBalance: runningBal,
        operation: opData,
        operationId: opData?._id
      };
    });

    const closingBalance = opening + totalAdd - totalDeduct;

    res.json({
      account: acc,
      openingBalance: opening,
      totalAdd,
      totalDeduct,
      closingBalance,
      transactions: enrichedTransactions
    });
  } catch (err) {
    console.error('Error fetching ledger transactions:', err);
    res.status(500).json({ message: 'Error fetching ledger transactions', error: err.message });
  }
};

router.get('/:id/transactions', authMiddleware, handleGetTransactions);
router.get('/transactions/:id', authMiddleware, handleGetTransactions);

// POST /api/ledgers/:id/transactions
router.post('/:id/transactions', authMiddleware, async (req, res) => {
  const { date, type, amount, remarks } = req.body;
  if (!type || !amount) {
    return res.status(400).json({ message: 'Type and Amount are required' });
  }
  const backdateCheck = checkBackdateRestriction(req.user, date || new Date(), 'Ledger Entry Date');
  if (!backdateCheck.allowed) {
    return res.status(403).json({ message: backdateCheck.message });
  }
  try {
    const tx = new LedgerTransaction({
      accountId: req.params.id,
      date: date || new Date(),
      type,
      amount: Number(amount),
      refType: 'manual',
      remarks,
      companyId: req.user.companyId
    });
    await tx.save();
    res.status(201).json(tx);
  } catch (err) {
    res.status(500).json({ message: 'Error creating manual transaction', error: err.message });
  }
});

// PUT /api/ledgers/transactions/:txId
router.put('/transactions/:txId', authMiddleware, async (req, res) => {
  const { date, type, amount, remarks, accountId } = req.body;
  try {
    const tx = await LedgerTransaction.findOne({ _id: req.params.txId, companyId: req.user.companyId });
    if (!tx) return res.status(404).json({ message: 'Transaction not found' });

    const effectiveDate = date ? new Date(date) : tx.date;
    const backdateCheck = checkBackdateRestriction(req.user, effectiveDate, 'Ledger Entry Date');
    if (!backdateCheck.allowed) {
      return res.status(403).json({ message: backdateCheck.message });
    }

    if (date) tx.date = new Date(date);
    if (type) tx.type = type;
    if (amount !== undefined) tx.amount = Number(amount);
    if (remarks !== undefined) tx.remarks = remarks;
    if (accountId) tx.accountId = accountId;
    await tx.save();

    // If linked to an Operation, keep operation updated as well
    if (tx.refId) {
      const Operation = require('../models/Operation');
      const op = await Operation.findOne({ _id: tx.refId, companyId: req.user.companyId });
      if (op) {
        if (date) op.date = new Date(date);
        if (amount !== undefined) op.amount = Number(amount);
        if (remarks !== undefined) op.remarks = remarks;
        await op.save();
      }
    }

    res.json({ message: 'Transaction updated successfully', transaction: tx });
  } catch (err) {
    res.status(500).json({ message: 'Error updating ledger transaction', error: err.message });
  }
});

// DELETE /api/ledgers/transactions/:txId
router.delete('/transactions/:txId', authMiddleware, async (req, res) => {
  try {
    const tx = await LedgerTransaction.findOne({ _id: req.params.txId, companyId: req.user.companyId });
    if (!tx) return res.status(404).json({ message: 'Transaction not found' });

    const effectiveDate = date ? new Date(date) : tx.date;
    const backdateCheck = checkBackdateRestriction(req.user, effectiveDate, 'Ledger Entry Date');
    if (!backdateCheck.allowed) {
      return res.status(403).json({ message: backdateCheck.message });
    }

    if (tx.refId) {
      const Operation = require('../models/Operation');
      await Operation.findOneAndDelete({ _id: tx.refId, companyId: req.user.companyId });
      await LedgerTransaction.deleteMany({ refId: tx.refId, companyId: req.user.companyId });
    } else {
      await LedgerTransaction.findByIdAndDelete(tx._id);
    }

    res.json({ message: 'Transaction deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Error deleting ledger transaction', error: err.message });
  }
});

module.exports = router;

