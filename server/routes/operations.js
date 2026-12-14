const express = require('express');
const router = express.Router();
const Operation = require('../models/Operation');
const LedgerAccount = require('../models/LedgerAccount');
const LedgerTransaction = require('../models/LedgerTransaction');
const Counter = require('../models/Counter');
const authMiddleware = require('../middleware/auth');
const { checkBackdateRestriction } = require('../utils/backdateGuard');

// Helper to ensure default Cash and Bank accounts exist
const ensureAccounts = async (companyId) => {
  let cashAcc = await LedgerAccount.findOne({ name: 'Cash', group: 'cash', companyId });
  if (!cashAcc) {
    cashAcc = new LedgerAccount({ name: 'Cash', group: 'cash', openingBalance: 1500000, companyId });
    await cashAcc.save();
  }

  let bankAcc = await LedgerAccount.findOne({ name: 'Main Bank Account', group: 'bank', companyId });
  if (!bankAcc) {
    bankAcc = new LedgerAccount({ name: 'Main Bank Account', group: 'bank', openingBalance: 0, companyId });
    await bankAcc.save();
  }
};

// @route   GET /api/operations/accounts
// @desc    Get all available accounts for the active company
router.get('/accounts', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  try {
    await ensureAccounts(companyId);
    const accounts = await LedgerAccount.find({ companyId }).sort({ name: 1 });
    res.json(accounts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving accounts' });
  }
});

// @route   POST /api/operations/custom-account
// @desc    Create a new custom ledger account / category
router.post('/custom-account', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { name, group, openingBalance } = req.body;

  if (!name || !group) {
    return res.status(400).json({ message: 'Account Name and Group/Type are required' });
  }

  try {
    let existing = await LedgerAccount.findOne({ name: new RegExp(`^${name.trim()}$`, 'i'), companyId });
    if (existing) {
      return res.json(existing);
    }

    const acc = new LedgerAccount({
      name: name.trim(),
      group: group.trim(),
      openingBalance: Number(openingBalance || 0),
      companyId
    });
    await acc.save();

    res.json(acc);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error creating custom account' });
  }
});

// @route   GET /api/operations/vouchers
// @desc    Fetch vouchers with filters (voucherType, startDate, endDate, search)
router.get('/vouchers', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { voucherType, startDate, endDate, search } = req.query;

  try {
    let query = { companyId };
    if (voucherType) {
      query.voucherType = voucherType;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const s = new Date(startDate);
        s.setUTCHours(0, 0, 0, 0);
        query.date.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        e.setUTCHours(23, 59, 59, 999);
        query.date.$lte = e;
      }
    }

    let vouchers = await Operation.find(query).sort({ date: -1, createdAt: -1 });

    if (search) {
      const q = search.toLowerCase().trim();
      vouchers = vouchers.filter(v => 
        (v.voucherNo || '').toLowerCase().includes(q) ||
        (v.partyName || '').toLowerCase().includes(q) ||
        (v.category || '').toLowerCase().includes(q) ||
        (v.fromAccountName || '').toLowerCase().includes(q) ||
        (v.toAccountName || '').toLowerCase().includes(q) ||
        (v.remarks || '').toLowerCase().includes(q) ||
        (v.refNo || '').toLowerCase().includes(q)
      );
    }

    res.json(vouchers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving vouchers' });
  }
});

// @route   POST /api/operations/contra
// @desc    Create Contra transfer voucher (C to B, B to C, B to B, Custom)
router.post('/contra', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { subType, date, fromAccountId, toAccountId, amount, payMode, customPayMode, refNo, remarks } = req.body;

  if (!fromAccountId || !toAccountId || !amount) {
    return res.status(400).json({ message: 'From Account, To Account, and Amount are required' });
  }

  if (fromAccountId.toString() === toAccountId.toString()) {
    return res.status(400).json({ message: 'Source and Destination accounts cannot be the same' });
  }

  const backdateCheck = checkBackdateRestriction(req.user, date || new Date(), 'Contra Voucher Date');
  if (!backdateCheck.allowed) {
    return res.status(403).json({ message: backdateCheck.message });
  }

  try {
    const fromAcc = await LedgerAccount.findById(fromAccountId);
    const toAcc = await LedgerAccount.findById(toAccountId);
    if (!fromAcc || !toAcc) {
      return res.status(404).json({ message: 'Selected account not found' });
    }

    let counter = await Counter.findOneAndUpdate(
      { id: 'contraVoucherNo' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const voucherNo = `CN-${counter.seq}`;

    const voucherDate = date ? new Date(date) : new Date();

    const op = new Operation({
      voucherNo,
      voucherType: 'contra',
      subType: subType || 'custom',
      date: voucherDate,
      fromAccountId: fromAcc._id,
      toAccountId: toAcc._id,
      fromAccountName: fromAcc.name,
      toAccountName: toAcc.name,
      amount: Number(amount),
      payMode: payMode || 'cash',
      customPayMode,
      refNo,
      remarks,
      companyId
    });
    await op.save();

    // 1. Deduct from source account
    const txFrom = new LedgerTransaction({
      accountId: fromAcc._id,
      date: voucherDate,
      type: 'deduct',
      amount: Number(amount),
      refType: 'manual',
      refId: op._id,
      remarks: `Contra Transfer to ${toAcc.name} (${voucherNo})`,
      companyId
    });
    await txFrom.save();

    // 2. Add to destination account
    const txTo = new LedgerTransaction({
      accountId: toAcc._id,
      date: voucherDate,
      type: 'add',
      amount: Number(amount),
      refType: 'manual',
      refId: op._id,
      remarks: `Contra Transfer from ${fromAcc.name} (${voucherNo})`,
      companyId
    });
    await txTo.save();

    res.json({ message: 'Contra transfer saved successfully', operation: op });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error saving contra transfer' });
  }
});

// @route   POST /api/operations/receipt
// @desc    Create Receipt (Credit / Money In) entry
router.post('/receipt', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { date, category, depositToAccountId, amount, payMode, customPayMode, refNo, partyName, remarks } = req.body;

  if (!depositToAccountId || !amount) {
    return res.status(400).json({ message: 'Deposit Account and Amount are required' });
  }

  const backdateCheck = checkBackdateRestriction(req.user, date || new Date(), 'Receipt Date');
  if (!backdateCheck.allowed) {
    return res.status(403).json({ message: backdateCheck.message });
  }

  try {
    const depositAcc = await LedgerAccount.findById(depositToAccountId);
    if (!depositAcc) {
      return res.status(404).json({ message: 'Deposit account not found' });
    }

    let counter = await Counter.findOneAndUpdate(
      { id: 'receiptVoucherNo' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const voucherNo = `RCT-${counter.seq}`;

    const voucherDate = date ? new Date(date) : new Date();

    const op = new Operation({
      voucherNo,
      voucherType: 'receipt',
      category: category || 'Capital / Receipt',
      date: voucherDate,
      toAccountId: depositAcc._id,
      toAccountName: depositAcc.name,
      amount: Number(amount),
      payMode: payMode || 'cash',
      customPayMode,
      refNo,
      partyName,
      remarks,
      companyId
    });
    await op.save();

    // Add credit transaction to target Cash/Bank account
    const tx = new LedgerTransaction({
      accountId: depositAcc._id,
      date: voucherDate,
      type: 'add',
      amount: Number(amount),
      refType: 'manual',
      refId: op._id,
      remarks: `Receipt (${category || 'Credit'}): ${partyName ? partyName + ' - ' : ''}${remarks || voucherNo}`,
      companyId
    });
    await tx.save();

    res.json({ message: 'Receipt entry saved successfully', operation: op });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error saving receipt' });
  }
});

// @route   POST /api/operations/payment
// @desc    Create Payment (Expense / Money Out) entry
router.post('/payment', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { date, category, paidFromAccountId, amount, payMode, customPayMode, refNo, partyName, remarks } = req.body;

  if (!paidFromAccountId || !amount) {
    return res.status(400).json({ message: 'Paid From Account and Amount are required' });
  }

  const backdateCheck = checkBackdateRestriction(req.user, date || new Date(), 'Payment Date');
  if (!backdateCheck.allowed) {
    return res.status(403).json({ message: backdateCheck.message });
  }

  try {
    const paidFromAcc = await LedgerAccount.findById(paidFromAccountId);
    if (!paidFromAcc) {
      return res.status(404).json({ message: 'Payment account not found' });
    }

    let counter = await Counter.findOneAndUpdate(
      { id: 'paymentVoucherNo' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const voucherNo = `PMT-${counter.seq}`;

    const voucherDate = date ? new Date(date) : new Date();

    const op = new Operation({
      voucherNo,
      voucherType: 'payment',
      category: category || 'General Expense',
      date: voucherDate,
      fromAccountId: paidFromAcc._id,
      fromAccountName: paidFromAcc.name,
      amount: Number(amount),
      payMode: payMode || 'cash',
      customPayMode,
      refNo,
      partyName,
      remarks,
      companyId
    });
    await op.save();

    // Add debit transaction to source Cash/Bank account
    const tx = new LedgerTransaction({
      accountId: paidFromAcc._id,
      date: voucherDate,
      type: 'deduct',
      amount: Number(amount),
      refType: 'manual',
      refId: op._id,
      remarks: `Payment (${category || 'Expense'}): ${partyName ? partyName + ' - ' : ''}${remarks || voucherNo}`,
      companyId
    });
    await tx.save();

    res.json({ message: 'Payment entry saved successfully', operation: op });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error saving payment' });
  }
});

// @route   POST /api/operations/general
// @desc    Create General Journal / GST entry
router.post('/general', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const { date, category, debitAccountId, creditAccountId, amount, refNo, partyName, remarks } = req.body;

  if (!debitAccountId || !creditAccountId || !amount) {
    return res.status(400).json({ message: 'Debit Account, Credit Account and Amount are required' });
  }

  if (debitAccountId.toString() === creditAccountId.toString()) {
    return res.status(400).json({ message: 'Debit Account and Credit Account cannot be the same' });
  }

  const backdateCheck = checkBackdateRestriction(req.user, date || new Date(), 'Journal Entry Date');
  if (!backdateCheck.allowed) {
    return res.status(403).json({ message: backdateCheck.message });
  }

  try {
    const debitAcc = await LedgerAccount.findById(debitAccountId);
    const creditAcc = await LedgerAccount.findById(creditAccountId);
    if (!debitAcc || !creditAcc) {
      return res.status(404).json({ message: 'Debit or Credit account not found' });
    }

    let counter = await Counter.findOneAndUpdate(
      { id: 'generalVoucherNo' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const voucherNo = `JRN-${counter.seq}`;

    const voucherDate = date ? new Date(date) : new Date();

    const op = new Operation({
      voucherNo,
      voucherType: 'general',
      category: category || 'General Journal',
      date: voucherDate,
      debitAccountId: debitAcc._id,
      debitAccountName: debitAcc.name,
      creditAccountId: creditAcc._id,
      creditAccountName: creditAcc.name,
      fromAccountId: creditAcc._id,
      fromAccountName: creditAcc.name,
      toAccountId: debitAcc._id,
      toAccountName: debitAcc.name,
      amount: Number(amount),
      refNo,
      partyName,
      remarks,
      companyId
    });
    await op.save();

    // 1. Debit Account transaction (+ Add)
    const txDebit = new LedgerTransaction({
      accountId: debitAcc._id,
      date: voucherDate,
      type: 'add',
      amount: Number(amount),
      refType: 'manual',
      refId: op._id,
      remarks: `Journal Dr (${category || 'General'}): To ${creditAcc.name}${partyName ? ' - ' + partyName : ''} (${voucherNo})`,
      companyId
    });
    await txDebit.save();

    // 2. Credit Account transaction (- Deduct)
    const txCredit = new LedgerTransaction({
      accountId: creditAcc._id,
      date: voucherDate,
      type: 'deduct',
      amount: Number(amount),
      refType: 'manual',
      refId: op._id,
      remarks: `Journal Cr (${category || 'General'}): By ${debitAcc.name}${partyName ? ' - ' + partyName : ''} (${voucherNo})`,
      companyId
    });
    await txCredit.save();

    res.json({ message: 'General Journal entry saved successfully', operation: op });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error saving general journal entry' });
  }
});

// @route   DELETE /api/operations/voucher/:id
// @desc    Delete a voucher and remove its ledger entries
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const op = await Operation.findOne({ _id: req.params.id, companyId: req.user.companyId });
    if (!op) return res.status(404).json({ message: 'Voucher not found' });
    res.json(op);
  } catch (err) {
    res.status(500).json({ message: 'Server error fetching voucher' });
  }
});

// @route   PUT /api/operations/voucher/:id
// @desc    Update an existing voucher (receipt, payment, contra, general) and its ledger transactions
router.put('/voucher/:id', authMiddleware, async (req, res) => {
  const companyId = req.user.companyId;
  const {
    date,
    category,
    depositToAccountId,
    paidFromAccountId,
    fromAccountId,
    toAccountId,
    debitAccountId,
    creditAccountId,
    amount,
    payMode,
    customPayMode,
    refNo,
    partyName,
    remarks
  } = req.body;

  try {
    const op = await Operation.findOne({ _id: req.params.id, companyId });
    if (!op) {
      return res.status(404).json({ message: 'Voucher not found' });
    }

    const voucherDate = date ? new Date(date) : op.date;
    const backdateCheck = checkBackdateRestriction(req.user, voucherDate, 'Voucher Date');
    if (!backdateCheck.allowed) {
      return res.status(403).json({ message: backdateCheck.message });
    }
    const newAmount = amount !== undefined ? Number(amount) : op.amount;

    if (op.voucherType === 'receipt') {
      const targetAccId = depositToAccountId || toAccountId || op.toAccountId;
      const targetAcc = targetAccId ? await LedgerAccount.findById(targetAccId) : null;

      op.date = voucherDate;
      if (category !== undefined) op.category = category;
      if (targetAcc) {
        op.toAccountId = targetAcc._id;
        op.toAccountName = targetAcc.name;
      }
      op.amount = newAmount;
      if (payMode !== undefined) op.payMode = payMode;
      if (customPayMode !== undefined) op.customPayMode = customPayMode;
      if (refNo !== undefined) op.refNo = refNo;
      if (partyName !== undefined) op.partyName = partyName;
      if (remarks !== undefined) op.remarks = remarks;
      await op.save();

      // Update associated LedgerTransaction
      const targetRemarks = `Receipt (${op.category || 'Credit'}): ${op.partyName ? op.partyName + ' - ' : ''}${op.remarks || op.voucherNo}`;
      let tx = await LedgerTransaction.findOne({ refId: op._id });
      if (tx) {
        if (targetAcc) tx.accountId = targetAcc._id;
        tx.date = voucherDate;
        tx.amount = newAmount;
        tx.type = 'add';
        tx.remarks = targetRemarks;
        await tx.save();
      } else if (op.toAccountId) {
        await LedgerTransaction.create({
          accountId: op.toAccountId,
          date: voucherDate,
          type: 'add',
          amount: newAmount,
          refType: 'manual',
          refId: op._id,
          remarks: targetRemarks,
          companyId
        });
      }
    } else if (op.voucherType === 'payment') {
      const srcAccId = paidFromAccountId || fromAccountId || op.fromAccountId;
      const srcAcc = srcAccId ? await LedgerAccount.findById(srcAccId) : null;

      op.date = voucherDate;
      if (category !== undefined) op.category = category;
      if (srcAcc) {
        op.fromAccountId = srcAcc._id;
        op.fromAccountName = srcAcc.name;
      }
      op.amount = newAmount;
      if (payMode !== undefined) op.payMode = payMode;
      if (customPayMode !== undefined) op.customPayMode = customPayMode;
      if (refNo !== undefined) op.refNo = refNo;
      if (partyName !== undefined) op.partyName = partyName;
      if (remarks !== undefined) op.remarks = remarks;
      await op.save();

      const targetRemarks = `Payment (${op.category || 'Expense'}): ${op.partyName ? op.partyName + ' - ' : ''}${op.remarks || op.voucherNo}`;
      let tx = await LedgerTransaction.findOne({ refId: op._id });
      if (tx) {
        if (srcAcc) tx.accountId = srcAcc._id;
        tx.date = voucherDate;
        tx.amount = newAmount;
        tx.type = 'deduct';
        tx.remarks = targetRemarks;
        await tx.save();
      } else if (op.fromAccountId) {
        await LedgerTransaction.create({
          accountId: op.fromAccountId,
          date: voucherDate,
          type: 'deduct',
          amount: newAmount,
          refType: 'manual',
          refId: op._id,
          remarks: targetRemarks,
          companyId
        });
      }
    } else if (op.voucherType === 'contra') {
      const srcAccId = fromAccountId || op.fromAccountId;
      const dstAccId = toAccountId || op.toAccountId;
      const srcAcc = srcAccId ? await LedgerAccount.findById(srcAccId) : null;
      const dstAcc = dstAccId ? await LedgerAccount.findById(dstAccId) : null;

      op.date = voucherDate;
      if (srcAcc) {
        op.fromAccountId = srcAcc._id;
        op.fromAccountName = srcAcc.name;
      }
      if (dstAcc) {
        op.toAccountId = dstAcc._id;
        op.toAccountName = dstAcc.name;
      }
      op.amount = newAmount;
      if (payMode !== undefined) op.payMode = payMode;
      if (refNo !== undefined) op.refNo = refNo;
      if (remarks !== undefined) op.remarks = remarks;
      await op.save();

      await LedgerTransaction.deleteMany({ refId: op._id });
      await LedgerTransaction.create([
        {
          accountId: op.fromAccountId,
          date: voucherDate,
          type: 'deduct',
          amount: newAmount,
          refType: 'manual',
          refId: op._id,
          remarks: `Contra Transfer to ${op.toAccountName} (${op.voucherNo})`,
          companyId
        },
        {
          accountId: op.toAccountId,
          date: voucherDate,
          type: 'add',
          amount: newAmount,
          refType: 'manual',
          refId: op._id,
          remarks: `Contra Transfer from ${op.fromAccountName} (${op.voucherNo})`,
          companyId
        }
      ]);
    } else if (op.voucherType === 'general' || op.voucherType === 'journal') {
      const dAccId = debitAccountId || op.debitAccountId;
      const cAccId = creditAccountId || op.creditAccountId;
      const dAcc = dAccId ? await LedgerAccount.findById(dAccId) : null;
      const cAcc = cAccId ? await LedgerAccount.findById(cAccId) : null;

      op.date = voucherDate;
      if (category !== undefined) op.category = category;
      if (dAcc) {
        op.debitAccountId = dAcc._id;
        op.debitAccountName = dAcc.name;
        op.toAccountId = dAcc._id;
        op.toAccountName = dAcc.name;
      }
      if (cAcc) {
        op.creditAccountId = cAcc._id;
        op.creditAccountName = cAcc.name;
        op.fromAccountId = cAcc._id;
        op.fromAccountName = cAcc.name;
      }
      op.amount = newAmount;
      if (refNo !== undefined) op.refNo = refNo;
      if (partyName !== undefined) op.partyName = partyName;
      if (remarks !== undefined) op.remarks = remarks;
      await op.save();

      await LedgerTransaction.deleteMany({ refId: op._id });
      await LedgerTransaction.create([
        {
          accountId: op.debitAccountId,
          date: voucherDate,
          type: 'add',
          amount: newAmount,
          refType: 'manual',
          refId: op._id,
          remarks: `Journal Dr (${op.category || 'General'}): To ${op.creditAccountName}${op.partyName ? ' - ' + op.partyName : ''} (${op.voucherNo})`,
          companyId
        },
        {
          accountId: op.creditAccountId,
          date: voucherDate,
          type: 'deduct',
          amount: newAmount,
          refType: 'manual',
          refId: op._id,
          remarks: `Journal Cr (${op.category || 'General'}): By ${op.debitAccountName}${op.partyName ? ' - ' + op.partyName : ''} (${op.voucherNo})`,
          companyId
        }
      ]);
    }

    res.json({ message: 'Voucher updated successfully', operation: op });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating voucher', error: err.message });
  }
});

router.delete('/voucher/:id', authMiddleware, async (req, res) => {
  try {
    const op = await Operation.findOneAndDelete({ _id: req.params.id, companyId: req.user.companyId });
    if (!op) {
      return res.status(404).json({ message: 'Voucher not found' });
    }

    // Delete corresponding ledger transactions
    await LedgerTransaction.deleteMany({ refId: op._id });

    res.json({ message: 'Voucher and associated entries deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting voucher' });
  }
});

module.exports = router;
