import {
  AccountType,
  CategoryType,
  GoalStatus,
  InvoiceStatus,
  PrismaClient,
  RecurrenceFrequency,
  TransactionStatus,
  TransactionType,
} from "@prisma/client";

const prisma = new PrismaClient();

function utcDate(year: number, month: number, day: number): Date {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return new Date(Date.UTC(year, month - 1, clampedDay));
}

function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const totalMonths = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

async function seedAccounts() {
  const accounts = [
    {
      id: "seed_acc_checking",
      name: "Conta Corrente Principal",
      type: AccountType.CHECKING,
      initialBalanceCents: 350_000, // R$ 3.500,00
      color: "#2563eb",
      icon: "landmark",
    },
    {
      id: "seed_acc_savings",
      name: "Reserva de Emergência",
      type: AccountType.SAVINGS,
      initialBalanceCents: 1_500_000, // R$ 15.000,00
      color: "#16a34a",
      icon: "piggy-bank",
    },
    {
      id: "seed_acc_cash",
      name: "Carteira",
      type: AccountType.CASH,
      initialBalanceCents: 25_000, // R$ 250,00
      color: "#d97706",
      icon: "wallet",
    },
  ] as const;

  for (const account of accounts) {
    await prisma.account.upsert({
      where: { id: account.id },
      update: {
        name: account.name,
        type: account.type,
        initialBalanceCents: account.initialBalanceCents,
        color: account.color,
        icon: account.icon,
      },
      create: account,
    });
  }
}

async function seedCreditCards() {
  await prisma.creditCard.upsert({
    where: { id: "seed_card_main" },
    update: {
      name: "Cartão Principal",
      brand: "Mastercard",
      lastFourDigits: "4821",
      limitCents: 800_000, // R$ 8.000,00
      closingDay: 10,
      dueDay: 17,
      color: "#7c3aed",
      defaultPaymentAccountId: "seed_acc_checking",
    },
    create: {
      id: "seed_card_main",
      name: "Cartão Principal",
      brand: "Mastercard",
      lastFourDigits: "4821",
      limitCents: 800_000, // R$ 8.000,00
      closingDay: 10,
      dueDay: 17,
      color: "#7c3aed",
      defaultPaymentAccountId: "seed_acc_checking",
    },
  });
}

async function seedCategories() {
  const parentCategories = [
    // Expense parents
    { id: "seed_cat_food", name: "Alimentação", type: CategoryType.EXPENSE, icon: "utensils", color: "#ea580c" },
    { id: "seed_cat_housing", name: "Moradia", type: CategoryType.EXPENSE, icon: "home", color: "#2563eb" },
    { id: "seed_cat_transport", name: "Transporte", type: CategoryType.EXPENSE, icon: "car", color: "#0891b2" },
    { id: "seed_cat_leisure", name: "Lazer", type: CategoryType.EXPENSE, icon: "gamepad-2", color: "#9333ea" },
    { id: "seed_cat_health", name: "Saúde", type: CategoryType.EXPENSE, icon: "heart-pulse", color: "#dc2626" },
    { id: "seed_cat_shopping", name: "Compras", type: CategoryType.EXPENSE, icon: "shopping-bag", color: "#db2777" },
    // Income parents
    { id: "seed_cat_salary", name: "Salário", type: CategoryType.INCOME, icon: "briefcase", color: "#16a34a" },
    { id: "seed_cat_investments", name: "Investimentos", type: CategoryType.INCOME, icon: "trending-up", color: "#059669" },
  ] as const;

  for (const category of parentCategories) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: {
        name: category.name,
        type: category.type,
        icon: category.icon,
        color: category.color,
        parentId: null,
      },
      create: category,
    });
  }

  const childCategories = [
    { id: "seed_cat_food_market", name: "Mercado", type: CategoryType.EXPENSE, parentId: "seed_cat_food", icon: "shopping-cart", color: "#f97316" },
    { id: "seed_cat_food_delivery", name: "Delivery", type: CategoryType.EXPENSE, parentId: "seed_cat_food", icon: "bike", color: "#fb923c" },
    { id: "seed_cat_housing_rent", name: "Aluguel", type: CategoryType.EXPENSE, parentId: "seed_cat_housing", icon: "key", color: "#3b82f6" },
    { id: "seed_cat_housing_utilities", name: "Contas", type: CategoryType.EXPENSE, parentId: "seed_cat_housing", icon: "zap", color: "#60a5fa" },
    { id: "seed_cat_transport_fuel", name: "Combustível", type: CategoryType.EXPENSE, parentId: "seed_cat_transport", icon: "fuel", color: "#06b6d4" },
    { id: "seed_cat_transport_rides", name: "Aplicativos", type: CategoryType.EXPENSE, parentId: "seed_cat_transport", icon: "navigation", color: "#22d3ee" },
    { id: "seed_cat_leisure_subs", name: "Assinaturas", type: CategoryType.EXPENSE, parentId: "seed_cat_leisure", icon: "tv", color: "#a855f7" },
    { id: "seed_cat_health_pharmacy", name: "Farmácia", type: CategoryType.EXPENSE, parentId: "seed_cat_health", icon: "pill", color: "#ef4444" },
    { id: "seed_cat_investments_dividends", name: "Dividendos", type: CategoryType.INCOME, parentId: "seed_cat_investments", icon: "coins", color: "#10b981" },
  ] as const;

  for (const child of childCategories) {
    await prisma.category.upsert({
      where: { id: child.id },
      update: {
        name: child.name,
        type: child.type,
        parentId: child.parentId,
        icon: child.icon,
        color: child.color,
      },
      create: child,
    });
  }
}

async function seedTags() {
  const tags = [
    { id: "seed_tag_viagem", name: "viagem", normalizedName: "viagem", color: "#0ea5e9" },
    { id: "seed_tag_fixo", name: "fixo", normalizedName: "fixo", color: "#64748b" },
    { id: "seed_tag_reembolsavel", name: "reembolsavel", normalizedName: "reembolsavel", color: "#eab308" },
  ] as const;

  for (const tag of tags) {
    await prisma.tag.upsert({
      where: { id: tag.id },
      update: {
        name: tag.name,
        normalizedName: tag.normalizedName,
        color: tag.color,
      },
      create: tag,
    });
  }
}

async function linkTag(transactionId: string, tagId: string) {
  await prisma.transactionTag.upsert({
    where: { transactionId_tagId: { transactionId, tagId } },
    update: {},
    create: { transactionId, tagId },
  });
}

async function seedTransactionsAndInvoices() {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const prev = addMonths(currentYear, currentMonth, -1);
  const next1 = addMonths(currentYear, currentMonth, 1);
  const next2 = addMonths(currentYear, currentMonth, 2);

  // Invoices for the 3-installment purchase (R$ 1.000,00 in 3x: 33334 + 33333 + 33333)
  // Plus a single R$ 89,90 delivery expense in the current month's invoice
  const invoiceCurrent = await prisma.creditCardInvoice.upsert({
    where: {
      creditCardId_referenceYear_referenceMonth: {
        creditCardId: "seed_card_main",
        referenceYear: currentYear,
        referenceMonth: currentMonth,
      },
    },
    update: {
      closingDate: utcDate(currentYear, currentMonth, 10),
      dueDate: utcDate(currentYear, currentMonth, 17),
      totalAmountCents: 33_334 + 8_990,
      paidAmountCents: 0,
      status: InvoiceStatus.OPEN,
    },
    create: {
      id: "seed_inv_current",
      creditCardId: "seed_card_main",
      referenceYear: currentYear,
      referenceMonth: currentMonth,
      closingDate: utcDate(currentYear, currentMonth, 10),
      dueDate: utcDate(currentYear, currentMonth, 17),
      totalAmountCents: 33_334 + 8_990,
      paidAmountCents: 0,
      status: InvoiceStatus.OPEN,
    },
  });

  const invoiceNext1 = await prisma.creditCardInvoice.upsert({
    where: {
      creditCardId_referenceYear_referenceMonth: {
        creditCardId: "seed_card_main",
        referenceYear: next1.year,
        referenceMonth: next1.month,
      },
    },
    update: {
      closingDate: utcDate(next1.year, next1.month, 10),
      dueDate: utcDate(next1.year, next1.month, 17),
      totalAmountCents: 33_333,
      paidAmountCents: 0,
      status: InvoiceStatus.OPEN,
    },
    create: {
      id: "seed_inv_next1",
      creditCardId: "seed_card_main",
      referenceYear: next1.year,
      referenceMonth: next1.month,
      closingDate: utcDate(next1.year, next1.month, 10),
      dueDate: utcDate(next1.year, next1.month, 17),
      totalAmountCents: 33_333,
      paidAmountCents: 0,
      status: InvoiceStatus.OPEN,
    },
  });

  const invoiceNext2 = await prisma.creditCardInvoice.upsert({
    where: {
      creditCardId_referenceYear_referenceMonth: {
        creditCardId: "seed_card_main",
        referenceYear: next2.year,
        referenceMonth: next2.month,
      },
    },
    update: {
      closingDate: utcDate(next2.year, next2.month, 10),
      dueDate: utcDate(next2.year, next2.month, 17),
      totalAmountCents: 33_333,
      paidAmountCents: 0,
      status: InvoiceStatus.OPEN,
    },
    create: {
      id: "seed_inv_next2",
      creditCardId: "seed_card_main",
      referenceYear: next2.year,
      referenceMonth: next2.month,
      closingDate: utcDate(next2.year, next2.month, 10),
      dueDate: utcDate(next2.year, next2.month, 17),
      totalAmountCents: 33_333,
      paidAmountCents: 0,
      status: InvoiceStatus.OPEN,
    },
  });

  const installmentGroupId = "seed_inst_grp_notebook";
  const purchaseDate = utcDate(currentYear, currentMonth, 5);

  const transactions = [
    // Previous month
    {
      id: "seed_tx_prev_salary",
      description: "Salário Mensal",
      amountCents: 850_000, // R$ 8.500,00
      type: TransactionType.INCOME,
      status: TransactionStatus.CLEARED,
      date: utcDate(prev.year, prev.month, 5),
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_salary",
    },
    {
      id: "seed_tx_prev_rent",
      description: "Aluguel do Apartamento",
      amountCents: 220_000, // R$ 2.200,00
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(prev.year, prev.month, 10),
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_housing_rent",
    },
    {
      id: "seed_tx_prev_market",
      description: "Supermercado do Mês",
      amountCents: 84_590, // R$ 845,90
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(prev.year, prev.month, 14),
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_food_market",
    },
    {
      id: "seed_tx_prev_transfer",
      description: "Aporte Reserva de Emergência",
      amountCents: 150_000, // R$ 1.500,00
      type: TransactionType.TRANSFER,
      status: TransactionStatus.CLEARED,
      date: utcDate(prev.year, prev.month, 15),
      accountId: "seed_acc_checking",
      destinationAccountId: "seed_acc_savings",
    },

    // Current month — bank & wallet
    {
      id: "seed_tx_curr_salary",
      description: "Salário Mensal",
      amountCents: 850_000, // R$ 8.500,00
      type: TransactionType.INCOME,
      status: TransactionStatus.CLEARED,
      date: utcDate(currentYear, currentMonth, 5),
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_salary",
    },
    {
      id: "seed_tx_curr_rent",
      description: "Aluguel do Apartamento",
      amountCents: 220_000, // R$ 2.200,00
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(currentYear, currentMonth, 10),
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_housing_rent",
    },
    {
      id: "seed_tx_curr_bakery",
      description: "Padaria e Café",
      amountCents: 4_250, // R$ 42,50
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(currentYear, currentMonth, 8),
      accountId: "seed_acc_cash",
      categoryId: "seed_cat_food_market",
    },
    {
      id: "seed_tx_curr_utilities_pending",
      description: "Energia Elétrica e Internet",
      amountCents: 38_990, // R$ 389,90
      type: TransactionType.EXPENSE,
      status: TransactionStatus.PENDING,
      date: utcDate(currentYear, currentMonth, 25),
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_housing_utilities",
    },
    {
      id: "seed_tx_curr_transfer",
      description: "Transferência para Reserva",
      amountCents: 100_000, // R$ 1.000,00
      type: TransactionType.TRANSFER,
      status: TransactionStatus.CLEARED,
      date: utcDate(currentYear, currentMonth, 12),
      accountId: "seed_acc_checking",
      destinationAccountId: "seed_acc_savings",
    },

    // Current month — single credit card purchase
    {
      id: "seed_tx_cc_delivery",
      description: "Pedido Delivery Jantar",
      amountCents: 8_990, // R$ 89,90
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(currentYear, currentMonth, 7),
      purchaseDate: utcDate(currentYear, currentMonth, 7),
      creditCardId: "seed_card_main",
      invoiceId: invoiceCurrent.id,
      categoryId: "seed_cat_food_delivery",
    },

    // Installment purchase on credit card (R$ 1.000,00 in 3x: 333,34 + 333,33 + 333,33)
    {
      id: "seed_tx_cc_inst_1",
      description: "Monitor Ultrawide (Trabalho)",
      amountCents: 33_334, // First installment receives the residual 1 cent
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: purchaseDate,
      purchaseDate,
      creditCardId: "seed_card_main",
      invoiceId: invoiceCurrent.id,
      categoryId: "seed_cat_shopping",
      installmentGroupId,
      installmentNumber: 1,
      installmentTotal: 3,
    },
    {
      id: "seed_tx_cc_inst_2",
      description: "Monitor Ultrawide (Trabalho)",
      amountCents: 33_333,
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(next1.year, next1.month, 5),
      purchaseDate,
      creditCardId: "seed_card_main",
      invoiceId: invoiceNext1.id,
      categoryId: "seed_cat_shopping",
      installmentGroupId,
      installmentNumber: 2,
      installmentTotal: 3,
    },
    {
      id: "seed_tx_cc_inst_3",
      description: "Monitor Ultrawide (Trabalho)",
      amountCents: 33_333,
      type: TransactionType.EXPENSE,
      status: TransactionStatus.CLEARED,
      date: utcDate(next2.year, next2.month, 5),
      purchaseDate,
      creditCardId: "seed_card_main",
      invoiceId: invoiceNext2.id,
      categoryId: "seed_cat_shopping",
      installmentGroupId,
      installmentNumber: 3,
      installmentTotal: 3,
    },
  ];

  for (const tx of transactions) {
    await prisma.transaction.upsert({
      where: { id: tx.id },
      update: tx,
      create: tx,
    });
  }

  // Link tags idempotently
  await linkTag("seed_tx_prev_salary", "seed_tag_fixo");
  await linkTag("seed_tx_prev_rent", "seed_tag_fixo");
  await linkTag("seed_tx_curr_salary", "seed_tag_fixo");
  await linkTag("seed_tx_curr_rent", "seed_tag_fixo");
  await linkTag("seed_tx_curr_utilities_pending", "seed_tag_fixo");
  await linkTag("seed_tx_cc_inst_1", "seed_tag_reembolsavel");
  await linkTag("seed_tx_cc_inst_2", "seed_tag_reembolsavel");
  await linkTag("seed_tx_cc_inst_3", "seed_tag_reembolsavel");
}

async function seedPlanningEntities() {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  await prisma.budget.upsert({
    where: {
      categoryId_year_month: {
        categoryId: "seed_cat_food",
        year: currentYear,
        month: currentMonth,
      },
    },
    update: {
      limitCents: 150_000, // R$ 1.500,00
      rolloverEnabled: true,
    },
    create: {
      id: "seed_budget_food_current",
      categoryId: "seed_cat_food",
      year: currentYear,
      month: currentMonth,
      limitCents: 150_000,
      rolloverEnabled: true,
    },
  });

  await prisma.financialGoal.upsert({
    where: { id: "seed_goal_trip" },
    update: {
      name: "Viagem de Férias",
      description: "Reserva dedicada para passagens e hospedagem",
      icon: "plane",
      color: "#0ea5e9",
      targetCents: 600_000, // R$ 6.000,00
      currentCents: 180_000, // R$ 1.800,00
      deadline: utcDate(currentYear + 1, 7, 1),
      status: GoalStatus.ACTIVE,
      linkedAccountId: "seed_acc_savings",
    },
    create: {
      id: "seed_goal_trip",
      name: "Viagem de Férias",
      description: "Reserva dedicada para passagens e hospedagem",
      icon: "plane",
      color: "#0ea5e9",
      targetCents: 600_000,
      currentCents: 180_000,
      deadline: utcDate(currentYear + 1, 7, 1),
      status: GoalStatus.ACTIVE,
      linkedAccountId: "seed_acc_savings",
    },
  });

  await prisma.recurrenceRule.upsert({
    where: { id: "seed_rec_rent" },
    update: {
      description: "Aluguel do Apartamento",
      amountCents: 220_000,
      type: TransactionType.EXPENSE,
      frequency: RecurrenceFrequency.MONTHLY,
      interval: 1,
      dayOfMonth: 10,
      startDate: utcDate(currentYear, 1, 10),
      isActive: true,
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_housing_rent",
    },
    create: {
      id: "seed_rec_rent",
      description: "Aluguel do Apartamento",
      amountCents: 220_000,
      type: TransactionType.EXPENSE,
      frequency: RecurrenceFrequency.MONTHLY,
      interval: 1,
      dayOfMonth: 10,
      startDate: utcDate(currentYear, 1, 10),
      isActive: true,
      accountId: "seed_acc_checking",
      categoryId: "seed_cat_housing_rent",
    },
  });
}

async function main() {
  await seedAccounts();
  await seedCreditCards();
  await seedCategories();
  await seedTags();
  await seedTransactionsAndInvoices();
  await seedPlanningEntities();

  console.log("Seed completed successfully (idempotent).");
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
