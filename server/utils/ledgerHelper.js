const LedgerAccount = require('../models/LedgerAccount');
const LedgerTransaction = require('../models/LedgerTransaction');
const GirviSetup = require('../models/GirviSetup');

/**
 * Synchronizes default "Cash" and "Main Bank Account" ledger accounts
 * with the settings defined in GirviSetup (Opening Balance, Mode, etc.)
 */
const syncDefaultLedgersAndOpenings = async (companyId) => {
  const girviSetup = await GirviSetup.findOne({ companyId });

  const cashOpening = girviSetup?.openingCashBalance !== undefined 
    ? Number(girviSetup.openingCashBalance) 
    : Number(girviSetup?.openingBalance || 0);
  const bankOpening = Number(girviSetup?.openingBankBalance || 0);

  // 1. Ensure / update Cash account
  let cashAcc = await LedgerAccount.findOne({ name: 'Cash', group: 'cash', companyId });
  if (!cashAcc) {
    cashAcc = new LedgerAccount({
      name: 'Cash',
      group: 'cash',
      openingBalance: cashOpening,
      companyId
    });
    await cashAcc.save();
  } else if (girviSetup && (girviSetup.openingBalanceMode === 'cash' || girviSetup.openingBalanceMode === 'both')) {
    const expected = girviSetup.openingBalanceMode === 'cash' 
      ? Number(girviSetup.openingBalance || 0) 
      : Number(girviSetup.openingCashBalance || 0);
    if (cashAcc.openingBalance !== expected) {
      cashAcc.openingBalance = expected;
      await cashAcc.save();
    }
  }

  // 2. Ensure / update Bank account
  let bankAcc = await LedgerAccount.findOne({ name: 'Main Bank Account', group: 'bank', companyId });
  if (!bankAcc) {
    bankAcc = new LedgerAccount({
      name: 'Main Bank Account',
      group: 'bank',
      openingBalance: bankOpening,
      companyId
    });
    await bankAcc.save();
  } else if (girviSetup && (girviSetup.openingBalanceMode === 'bank' || girviSetup.openingBalanceMode === 'both')) {
    const expected = girviSetup.openingBalanceMode === 'bank' 
      ? Number(girviSetup.openingBalance || 0) 
      : Number(girviSetup.openingBankBalance || 0);
    if (bankAcc.openingBalance !== expected) {
      bankAcc.openingBalance = expected;
      await bankAcc.save();
    }
  }

  return { cashAcc, bankAcc, girviSetup };
};

const ensureDefaultLedgers = async (companyId) => {
  await syncDefaultLedgersAndOpenings(companyId);
};

/**
 * Calculates detailed balances for a specific account up to an optional cutoff date
 */
const getAccountBalanceDetailed = async (accountId, companyId, cutoffDate = null) => {
  const acc = await LedgerAccount.findOne({ _id: accountId, companyId });
  if (!acc) {
    return { openingBalance: 0, totalAdd: 0, totalDeduct: 0, closingBalance: 0, account: null };
  }

  const query = { accountId: acc._id, companyId };
  if (cutoffDate) {
    query.date = { $lte: cutoffDate };
  }

  const txs = await LedgerTransaction.find(query);
  const totalAdd = txs.filter(t => t.type === 'add').reduce((sum, t) => sum + t.amount, 0);
  const totalDeduct = txs.filter(t => t.type === 'deduct').reduce((sum, t) => sum + t.amount, 0);
  const closingBalance = (acc.openingBalance || 0) + totalAdd - totalDeduct;

  return {
    account: acc,
    openingBalance: acc.openingBalance || 0,
    totalAdd,
    totalDeduct,
    closingBalance
  };
};

const postToLedger = async ({ accountId, name, group, date, type, amount, refType, refId, remarks, companyId }) => {
  await ensureDefaultLedgers(companyId);

  let targetAccountId = accountId;
  
  if (!targetAccountId) {
    // Look up matching ledger account
    let acc = await LedgerAccount.findOne({ name, group, companyId });
    if (!acc) {
      acc = new LedgerAccount({ name, group, companyId });
      await acc.save();
    }
    targetAccountId = acc._id;
  }
  
  // Create ledger transaction
  const tx = new LedgerTransaction({
    accountId: targetAccountId,
    date: date || new Date(),
    type,
    amount,
    refType: refType || 'manual',
    refId,
    remarks,
    companyId
  });
  await tx.save();
  return tx;
};

const deleteRefTransactions = async (refId) => {
  await LedgerTransaction.deleteMany({ refId });
};

module.exports = {
  syncDefaultLedgersAndOpenings,
  ensureDefaultLedgers,
  getAccountBalanceDetailed,
  postToLedger,
  deleteRefTransactions
};

