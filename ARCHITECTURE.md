# ARCHITECTURE.md — Arquitetura do Sistema Financeiro Pessoal

Este documento define a arquitetura técnica, a organização de diretórios, o schema completo do banco de dados (`prisma/schema.prisma`) e a especificação detalhada dos fluxos críticos de negócio do aplicativo de planejamento e controle financeiro pessoal.

---

## 1. Visão Geral da Arquitetura

### Stack Tecnológica
- **Framework:** Next.js (App Router) com TypeScript estrito
- **UI & Visualização:** Tailwind CSS, shadcn/ui, Lucide Icons, Recharts
- **Persistência:** Prisma ORM (>= 6.2) com SQLite (schema 100% portável para PostgreSQL)
- **Validação:** Zod
- **Testes:** Vitest (testes unitários de domínio + testes de integração de serviços)

### Diagrama de Camadas

```mermaid
flowchart TD
    UI["src/app & src/components\n(Next.js App Router, RSC, Client Forms, Recharts)"]
    Actions["Server Actions & Route Handlers\n(Zod Parsing + ActionResult + revalidatePath)"]
    Schemas["src/schemas\n(Zod Contracts & Inferred DTOs)"]
    Services["src/services\n(Use Cases, Invariants & Prisma $transaction)"]
    Domain["src/domain\n(Pure Business Logic — Zero I/O)"]
    Prisma["src/lib/prisma.ts\n(Prisma Client)"]
    DB[("SQLite (Dev/MVP)\n→ PostgreSQL (Produção)")]

    UI --> Actions
    UI --> Services
    Actions --> Schemas
    Actions --> Services
    Services --> Domain
    Services --> Prisma
    Prisma --> DB
```

### Decisões Arquiteturais Chave

1. **Centavos Inteiros (`Int`):** Todos os valores financeiros são armazenados em centavos (`*Cents`), eliminando imprecisões de ponto flutuante.
2. **Datas Civis Normalizadas em UTC Meia-Noite:** Todas as datas financeiras são armazenadas como `YYYY-MM-DDT00:00:00.000Z` e manipuladas via funções puras em `src/domain/date.ts`, prevenindo erros off-by-one no fuso `America/Sao_Paulo` (UTC-3).
3. **Transferência Atômica em Registro Único:** Uma transferência (`type = TRANSFER`) vincula `accountId` (origem) e `destinationAccountId` (destino) no mesmo registro, evitando transferências "meio-gravadas" e excluindo-as automaticamente dos relatórios de receitas e despesas.
4. **Quitação de Fatura via `InvoicePayment` + `Transaction(TRANSFER)`:** O pagamento de fatura cria uma `Transaction` de débito na conta bancária com `type = TRANSFER` e `categoryId = null`, vinculada a um registro `InvoicePayment`. Suporta pagamento total, pagamento parcial, múltiplos pagamentos e estorno atômico **sem jamais duplicar despesas nos relatórios por categoria**.
5. **Recorrências Virtuais com Materialização Idempotente:** Regras de recorrência (`RecurrenceRule`) projetam ocorrências em memória para exibição no mês e no saldo previsto. O banco só recebe uma `Transaction` real quando a ocorrência é efetivada/lançada, garantida por chave única `(recurrenceRuleId, recurrenceOccurrenceDate)`.
6. **Portabilidade SQLite → PostgreSQL:** Uso de `cuid()`, enums Prisma >= 6.2, tabelas/colunas mapeadas em `snake_case`, ausência de anotações `@db.*` específicas de provedor e coluna `normalizedName` para unicidade case-insensitive de tags.

---

## 2. Árvore de Diretórios Planejada

```text
personal-finance-app/
├── CODING_RULES.md
├── ARCHITECTURE.md
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── postcss.config.mjs
├── vitest.config.ts
├── components.json                          # Configuração shadcn/ui
├── .env.example
├── prisma/
│   ├── schema.prisma                        # Schema completo (SQLite -> PostgreSQL)
│   ├── seed.ts                              # Seed inicial (categorias padrão pt-BR, contas exemplo)
│   └── migrations/
├── src/
│   ├── app/
│   │   ├── layout.tsx                       # Root layout (pt-BR, fontes, Toaster, Sidebar)
│   │   ├── globals.css
│   │   ├── page.tsx                         # Dashboard principal (resumo mensal, saldos, gráficos)
│   │   ├── transactions/
│   │   │   ├── page.tsx                     # Extrato unificado com filtros (conta, cartão, categoria, tag, período)
│   │   │   └── actions.ts                   # Server Actions de transações, transferências e parcelamentos
│   │   ├── accounts/
│   │   │   ├── page.tsx                     # Contas/carteiras (Saldo Atual vs Saldo Previsto)
│   │   │   └── actions.ts                   # Server Actions de criação, edição e arquivamento
│   │   ├── credit-cards/
│   │   │   ├── page.tsx                     # Lista de cartões, limites disponíveis e faturas atuais
│   │   │   ├── [id]/
│   │   │   │   └── page.tsx                 # Detalhe do cartão e navegador de faturas mensais
│   │   │   └── actions.ts                   # Server Actions de cartões, compras e pagamento/estorno de fatura
│   │   ├── categories/
│   │   │   ├── page.tsx                     # Gestão de categorias (árvore 2 níveis) e tags
│   │   │   └── actions.ts
│   │   ├── budgets/
│   │   │   ├── page.tsx                     # Orçamento mensal por categoria com rollover
│   │   │   └── actions.ts
│   │   ├── goals/
│   │   │   ├── page.tsx                     # Metas financeiras (caixinhas) e histórico de aportes
│   │   │   └── actions.ts
│   │   ├── recurrences/
│   │   │   ├── page.tsx                     # Regras de recorrência, projeções mensais e efetivação
│   │   │   └── actions.ts
│   │   └── reports/
│   │       └── page.tsx                     # Relatórios (despesas por categoria, fluxo de caixa, evolução patrimonial)
│   ├── components/
│   │   ├── ui/                              # Primitivos gerados pelo shadcn/ui
│   │   ├── layout/                          # Sidebar, Header, MonthSelector, PageHeader
│   │   ├── shared/                          # CurrencyInput, MoneyDisplay, EmptyState, ConfirmDialog
│   │   ├── dashboard/                       # SummaryCards, CashFlowChart, CategoryPieChart, UpcomingBills
│   │   ├── transactions/                    # TransactionTable, TransactionFormDialog, TransferDialog, FilterBar
│   │   ├── accounts/                        # AccountCard, AccountFormDialog
│   │   ├── credit-cards/                    # CreditCardTile, InvoiceSummary, PayInvoiceDialog, CardPurchaseDialog
│   │   ├── categories/                      # CategoryTree, CategoryFormDialog, TagBadgeManager
│   │   ├── budgets/                         # BudgetProgressCard, BudgetFormDialog
│   │   ├── goals/                           # GoalCard, GoalFormDialog, GoalContributionDialog
│   │   └── recurrences/                     # RecurrenceRuleList, RecurrenceFormDialog, ProjectedOccurrencesList
│   ├── domain/                              # REGRAS DE NEGÓCIO PURAS (100% testáveis sem banco)
│   │   ├── money.ts                         # Branded Cents, parseCurrencyToCents, guards inteiros
│   │   ├── date.ts                          # CalendarDate (UTC), addMonthsClamped, lastDayOfMonth, comparisons
│   │   ├── balance-calculator.ts            # Saldo Atual vs Saldo Previsto por conta
│   │   ├── invoice-calculator.ts            # Regra de corte de fatura, datas closing/due, derivação de status
│   │   ├── installment-calculator.ts        # Divisão de parcelas com resíduo na 1ª parcela + sequência de faturas
│   │   ├── budget-calculator.ts             # Cálculo de rollover mensal e agregação pai + filhas
│   │   ├── recurrence-projector.ts          # Projeção virtual de ocorrências mensais e filtragem de exceções
│   │   └── category-rules.ts                # Validação de profundidade máxima (2 níveis) e compatibilidade de tipo
│   ├── services/                            # SERVIÇOS DE APLICAÇÃO (Orquestração + Prisma $transaction)
│   │   ├── account.service.ts
│   │   ├── transaction.service.ts
│   │   ├── credit-card.service.ts
│   │   ├── invoice.service.ts
│   │   ├── category.service.ts
│   │   ├── tag.service.ts
│   │   ├── budget.service.ts
│   │   ├── goal.service.ts
│   │   ├── recurrence.service.ts
│   │   └── report.service.ts
│   ├── schemas/                             # Contratos Zod (validação de entrada)
│   │   ├── common.schema.ts                 # Schemas reutilizáveis (cents, dateString, id, monthYear)
│   │   ├── account.schema.ts
│   │   ├── transaction.schema.ts
│   │   ├── credit-card.schema.ts
│   │   ├── invoice.schema.ts
│   │   ├── category.schema.ts
│   │   ├── tag.schema.ts
│   │   ├── budget.schema.ts
│   │   ├── goal.schema.ts
│   │   └── recurrence.schema.ts
│   └── lib/
│       ├── prisma.ts                        # Singleton do PrismaClient
│       ├── errors.ts                        # DomainError, ValidationError, NotFoundError, BusinessRuleError, ConflictError
│       ├── action-result.ts                 # Tipo ActionResult<T> e helper mapErrorToActionResult
│       ├── format.ts                        # formatCentsToBRL, formatCalendarDateBR, formatMonthYearBR
│       └── utils.ts                         # Helper cn() para Tailwind/shadcn
└── tests/
    ├── helpers/
    │   └── test-db.ts                       # Setup/teardown de banco SQLite isolado para testes de integração
    ├── unit/
    │   └── domain/
    │       ├── money.test.ts
    │       ├── date.test.ts
    │       ├── balance-calculator.test.ts
    │       ├── invoice-calculator.test.ts
    │       ├── installment-calculator.test.ts
    │       ├── budget-calculator.test.ts
    │       ├── recurrence-projector.test.ts
    │       └── category-rules.test.ts
    └── integration/
        └── services/
            ├── account.service.test.ts
            ├── credit-card-installment.service.test.ts
            ├── invoice-payment.service.test.ts
            ├── recurrence.service.test.ts
            └── report.service.test.ts
```

---

## 3. Schema Completo do Prisma (`prisma/schema.prisma`)

> **Nota de Compatibilidade:** Requer **Prisma ORM >= 6.2** para suporte nativo a `enum` no SQLite. Para migrar futuramente para PostgreSQL, basta alterar `provider = "postgresql"` em `datasource db`, apontar `DATABASE_URL` e gerar uma nova migração inicial limpa.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

// ============================================================================
// ENUMS
// ============================================================================

enum AccountType {
  CHECKING
  SAVINGS
  INVESTMENT
  CASH
}

enum TransactionType {
  INCOME
  EXPENSE
  TRANSFER
}

enum TransactionStatus {
  PENDING
  CLEARED
}

enum CategoryType {
  INCOME
  EXPENSE
}

enum InvoiceStatus {
  OPEN
  CLOSED
  PARTIALLY_PAID
  PAID
  OVERDUE
}

enum RecurrenceFrequency {
  DAILY
  WEEKLY
  MONTHLY
  YEARLY
}

enum GoalStatus {
  ACTIVE
  COMPLETED
  ARCHIVED
}

enum GoalContributionType {
  DEPOSIT
  WITHDRAWAL
}

// ============================================================================
// MODELS
// ============================================================================

model Account {
  id                  String      @id @default(cuid())
  name                String
  type                AccountType
  initialBalanceCents Int         @default(0) @map("initial_balance_cents")
  color               String?
  icon                String?
  archivedAt          DateTime?   @map("archived_at")
  createdAt           DateTime    @default(now()) @map("created_at")
  updatedAt           DateTime    @updatedAt @map("updated_at")

  transactions            Transaction[]    @relation("AccountTransactions")
  incomingTransfers       Transaction[]    @relation("DestinationAccountTransactions")
  defaultForCreditCards   CreditCard[]     @relation("CreditCardDefaultPaymentAccount")
  recurrenceRules         RecurrenceRule[] @relation("RecurrenceAccount")
  incomingRecurrenceRules RecurrenceRule[] @relation("RecurrenceDestinationAccount")
  linkedGoals             FinancialGoal[]  @relation("GoalLinkedAccount")

  @@index([archivedAt])
  @@index([type, archivedAt])
  @@map("accounts")
}

model CreditCard {
  id                      String    @id @default(cuid())
  name                    String
  brand                   String?
  lastFourDigits          String?   @map("last_four_digits")
  limitCents              Int       @map("limit_cents")
  closingDay              Int       @map("closing_day")
  dueDay                  Int       @map("due_day")
  color                   String?
  defaultPaymentAccountId String?   @map("default_payment_account_id")
  archivedAt              DateTime? @map("archived_at")
  createdAt               DateTime  @default(now()) @map("created_at")
  updatedAt               DateTime  @updatedAt @map("updated_at")

  defaultPaymentAccount Account?            @relation("CreditCardDefaultPaymentAccount", fields: [defaultPaymentAccountId], references: [id], onDelete: SetNull)
  invoices              CreditCardInvoice[]
  transactions          Transaction[]
  recurrenceRules       RecurrenceRule[]

  @@index([archivedAt])
  @@index([defaultPaymentAccountId])
  @@map("credit_cards")
}

model CreditCardInvoice {
  id               String        @id @default(cuid())
  creditCardId     String        @map("credit_card_id")
  referenceYear    Int           @map("reference_year")
  referenceMonth   Int           @map("reference_month")
  closingDate      DateTime      @map("closing_date")
  dueDate          DateTime      @map("due_date")
  totalAmountCents Int           @default(0) @map("total_amount_cents")
  paidAmountCents  Int           @default(0) @map("paid_amount_cents")
  status           InvoiceStatus @default(OPEN)
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  creditCard   CreditCard       @relation(fields: [creditCardId], references: [id], onDelete: Restrict)
  transactions Transaction[]    @relation("InvoiceTransactions")
  payments     InvoicePayment[]

  @@unique([creditCardId, referenceYear, referenceMonth])
  @@index([creditCardId, status])
  @@index([dueDate, status])
  @@index([referenceYear, referenceMonth])
  @@map("credit_card_invoices")
}

model InvoicePayment {
  id            String   @id @default(cuid())
  invoiceId     String   @map("invoice_id")
  transactionId String   @unique @map("transaction_id")
  amountCents   Int      @map("amount_cents")
  paidAt        DateTime @map("paid_at")
  createdAt     DateTime @default(now()) @map("created_at")

  invoice     CreditCardInvoice @relation(fields: [invoiceId], references: [id], onDelete: Restrict)
  transaction Transaction       @relation("InvoicePaymentTransaction", fields: [transactionId], references: [id], onDelete: Cascade)

  @@index([invoiceId])
  @@index([paidAt])
  @@map("invoice_payments")
}

model Category {
  id         String       @id @default(cuid())
  name       String
  type       CategoryType
  icon       String?
  color      String?
  parentId   String?      @map("parent_id")
  archivedAt DateTime?    @map("archived_at")
  createdAt  DateTime     @default(now()) @map("created_at")
  updatedAt  DateTime     @updatedAt @map("updated_at")

  parent          Category?        @relation("CategoryHierarchy", fields: [parentId], references: [id], onDelete: Restrict)
  children        Category[]       @relation("CategoryHierarchy")
  transactions    Transaction[]
  budgets         Budget[]
  recurrenceRules RecurrenceRule[]

  @@index([type, archivedAt])
  @@index([parentId])
  @@map("categories")
}

model Tag {
  id             String   @id @default(cuid())
  name           String
  normalizedName String   @unique @map("normalized_name")
  color          String?
  createdAt      DateTime @default(now()) @map("created_at")

  transactions TransactionTag[]

  @@map("tags")
}

model Transaction {
  id                       String            @id @default(cuid())
  description              String
  notes                    String?
  amountCents              Int               @map("amount_cents")
  type                     TransactionType
  status                   TransactionStatus @default(CLEARED)
  date                     DateTime
  purchaseDate             DateTime?         @map("purchase_date")
  accountId                String?           @map("account_id")
  destinationAccountId     String?           @map("destination_account_id")
  creditCardId             String?           @map("credit_card_id")
  invoiceId                String?           @map("invoice_id")
  categoryId               String?           @map("category_id")
  installmentGroupId       String?           @map("installment_group_id")
  installmentNumber        Int?              @map("installment_number")
  installmentTotal         Int?              @map("installment_total")
  recurrenceRuleId         String?           @map("recurrence_rule_id")
  recurrenceOccurrenceDate DateTime?         @map("recurrence_occurrence_date")
  createdAt                DateTime          @default(now()) @map("created_at")
  updatedAt                DateTime          @updatedAt @map("updated_at")

  account            Account?           @relation("AccountTransactions", fields: [accountId], references: [id], onDelete: Restrict)
  destinationAccount Account?           @relation("DestinationAccountTransactions", fields: [destinationAccountId], references: [id], onDelete: Restrict)
  creditCard         CreditCard?        @relation(fields: [creditCardId], references: [id], onDelete: Restrict)
  invoice            CreditCardInvoice? @relation("InvoiceTransactions", fields: [invoiceId], references: [id], onDelete: Restrict)
  category           Category?          @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  recurrenceRule     RecurrenceRule?    @relation(fields: [recurrenceRuleId], references: [id], onDelete: SetNull)
  invoicePayment     InvoicePayment?    @relation("InvoicePaymentTransaction")
  goalContribution   GoalContribution?  @relation("GoalContributionTransaction")
  tags               TransactionTag[]

  @@unique([recurrenceRuleId, recurrenceOccurrenceDate])
  @@index([date])
  @@index([accountId, status, date])
  @@index([destinationAccountId, status, date])
  @@index([creditCardId, invoiceId])
  @@index([invoiceId])
  @@index([categoryId, type, date])
  @@index([type, date])
  @@index([installmentGroupId])
  @@map("transactions")
}

model TransactionTag {
  transactionId String @map("transaction_id")
  tagId         String @map("tag_id")

  transaction Transaction @relation(fields: [transactionId], references: [id], onDelete: Cascade)
  tag         Tag         @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([transactionId, tagId])
  @@index([tagId])
  @@map("transaction_tags")
}

model Budget {
  id              String   @id @default(cuid())
  categoryId      String   @map("category_id")
  year            Int
  month           Int
  limitCents      Int      @map("limit_cents")
  rolloverEnabled Boolean  @default(false) @map("rollover_enabled")
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")

  category Category @relation(fields: [categoryId], references: [id], onDelete: Restrict)

  @@unique([categoryId, year, month])
  @@index([year, month])
  @@map("budgets")
}

model FinancialGoal {
  id              String     @id @default(cuid())
  name            String
  description     String?
  icon            String?
  color           String?
  targetCents     Int        @map("target_cents")
  currentCents    Int        @default(0) @map("current_cents")
  deadline        DateTime?
  status          GoalStatus @default(ACTIVE)
  linkedAccountId String?    @map("linked_account_id")
  archivedAt      DateTime?  @map("archived_at")
  createdAt       DateTime   @default(now()) @map("created_at")
  updatedAt       DateTime   @updatedAt @map("updated_at")

  linkedAccount Account?           @relation("GoalLinkedAccount", fields: [linkedAccountId], references: [id], onDelete: SetNull)
  contributions GoalContribution[]

  @@index([status, archivedAt])
  @@index([linkedAccountId])
  @@map("financial_goals")
}

model GoalContribution {
  id            String               @id @default(cuid())
  goalId        String               @map("goal_id")
  type          GoalContributionType
  amountCents   Int                  @map("amount_cents")
  date          DateTime
  note          String?
  transactionId String?              @unique @map("transaction_id")
  createdAt     DateTime             @default(now()) @map("created_at")

  goal        FinancialGoal @relation(fields: [goalId], references: [id], onDelete: Cascade)
  transaction Transaction?  @relation("GoalContributionTransaction", fields: [transactionId], references: [id], onDelete: SetNull)

  @@index([goalId, date])
  @@map("goal_contributions")
}

model RecurrenceRule {
  id                   String              @id @default(cuid())
  description          String
  amountCents          Int                 @map("amount_cents")
  type                 TransactionType
  frequency            RecurrenceFrequency @default(MONTHLY)
  interval             Int                 @default(1)
  dayOfMonth           Int?                @map("day_of_month")
  startDate            DateTime            @map("start_date")
  endDate              DateTime?           @map("end_date")
  isActive             Boolean             @default(true) @map("is_active")
  accountId            String?             @map("account_id")
  destinationAccountId String?             @map("destination_account_id")
  creditCardId         String?             @map("credit_card_id")
  categoryId           String?             @map("category_id")
  createdAt            DateTime            @default(now()) @map("created_at")
  updatedAt            DateTime            @updatedAt @map("updated_at")

  account            Account?              @relation("RecurrenceAccount", fields: [accountId], references: [id], onDelete: Restrict)
  destinationAccount Account?              @relation("RecurrenceDestinationAccount", fields: [destinationAccountId], references: [id], onDelete: Restrict)
  creditCard         CreditCard?           @relation(fields: [creditCardId], references: [id], onDelete: Restrict)
  category           Category?             @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  transactions       Transaction[]
  exceptions         RecurrenceException[]

  @@index([isActive, startDate, endDate])
  @@index([accountId])
  @@index([creditCardId])
  @@map("recurrence_rules")
}

model RecurrenceException {
  id               String   @id @default(cuid())
  recurrenceRuleId String   @map("recurrence_rule_id")
  occurrenceDate   DateTime @map("occurrence_date")
  reason           String?
  createdAt        DateTime @default(now()) @map("created_at")

  recurrenceRule RecurrenceRule @relation(fields: [recurrenceRuleId], references: [id], onDelete: Cascade)

  @@unique([recurrenceRuleId, occurrenceDate])
  @@map("recurrence_exceptions")
}
```

### Matriz de Invariantes da Tabela `Transaction` (Garantidos na Camada de Serviços)

Como o Prisma não expressa `CHECK` constraints compostas entre colunas de forma portátil, `TransactionService` e `InvoiceService` garantem obrigatoriamente uma das 4 combinações válidas abaixo:

| Cenário | `type` | `accountId` | `destinationAccountId` | `creditCardId` | `invoiceId` | `categoryId` | `invoicePayment` |
|---|---|---|---|---|---|---|---|
| Receita / Despesa em Conta | `INCOME` \| `EXPENSE` | Obrigatório | `null` | `null` | `null` | Obrigatório (`type` compatível) | `null` |
| Transferência entre Contas | `TRANSFER` | Obrigatório (origem) | Obrigatório (`!= accountId`) | `null` | `null` | `null` | `null` |
| Compra (ou Estorno) no Cartão | `EXPENSE` (ou `INCOME` estorno) | `null` | `null` | Obrigatório | Obrigatório | Obrigatório | `null` |
| Pagamento de Fatura | `TRANSFER` | Obrigatório (conta pagadora) | `null` | `null` | `null` | `null` | Obrigatório (1:1) |

---

## 4. Detalhamento dos Fluxos Críticos

### 4.1. Algoritmo de Cálculo da Fatura do Cartão de Crédito (`src/domain/invoice-calculator.ts`)

#### Convenção de Competência da Fatura
No padrão bancário brasileiro, uma fatura é identificada pelo **mês e ano de vencimento** (`referenceYear`, `referenceMonth`):
- Se `dueDay > closingDay` (ex.: fecha dia 10, vence dia 17): fechamento e vencimento ocorrem no **mesmo mês**.
- Se `dueDay <= closingDay` (ex.: fecha dia 25, vence dia 5): o vencimento ocorre no **mês seguinte** ao fechamento.

#### Regra de Corte (Cutoff)
> **Compras realizadas no dia do fechamento (`day >= effectiveClosingDay`) ou depois entram na fatura seguinte.**

#### Algoritmo Passo a Passo

1. **Clamping de Dia no Mês:**
   $$\text{effectiveDay}(y, m, d) = \min\big(d,\ \text{lastDayOfMonth}(y, m)\big)$$
   Garante funcionamento exato quando `closingDay` ou `dueDay` for 29, 30 ou 31 em meses mais curtos (ex.: fevereiro com 28 ou 29 dias).

2. **Determinação do Mês de Fechamento (`closingYM`):**
   - Dada `purchaseDate = (pYear, pMonth, pDay)`:
   - Calcula `effectiveClosingDay = effectiveDay(pYear, pMonth, card.closingDay)`.
   - Se `pDay < effectiveClosingDay`:
     - `closingYM = (pYear, pMonth)` *(ainda entra no fechamento do mês atual)*
   - Caso contrário (`pDay >= effectiveClosingDay`):
     - `closingYM = addMonths(pYear, pMonth, 1)` *(corte já ocorreu; vai para o próximo fechamento)*

3. **Determinação do Mês de Referência / Vencimento (`referenceYM`):**
   - Se `card.dueDay > card.closingDay`:
     - `referenceYM = closingYM`
   - Caso contrário (`card.dueDay <= card.closingDay`):
     - `referenceYM = addMonths(closingYM.year, closingYM.month, 1)`

4. **Cálculo das Datas Exatas da Fatura (`closingDate` e `dueDate`):**
   - `closingDate = makeUtcDate(closingYM.year, closingYM.month, effectiveDay(closingYM.year, closingYM.month, card.closingDay))`
   - `dueDate = makeUtcDate(referenceYM.year, referenceYM.month, effectiveDay(referenceYM.year, referenceYM.month, card.dueDay))`

5. **Derivação de Status da Fatura (`deriveInvoiceStatus`):**
   - Se `totalAmountCents > 0 && paidAmountCents >= totalAmountCents` → `PAID`
   - Senão, se `today > dueDate && paidAmountCents < totalAmountCents` → `OVERDUE`
   - Senão, se `paidAmountCents > 0` → `PARTIALLY_PAID`
   - Senão, se `today >= closingDate` → `CLOSED`
   - Senão (`today < closingDate`) → `OPEN`

#### Tabela de Casos de Borda (Verificação)

| Cartão (`closingDay` / `dueDay`) | Data da Compra | `effectiveClosingDay` | Fechamento (`closingDate`) | Vencimento (`dueDate`) | Fatura (`year-month`) |
|---|---|---|---|---|---|
| Fecha 10 / Vence 17 | `2026-03-09` | 10 (`9 < 10`) | `2026-03-10` | `2026-03-17` | `2026-03` |
| Fecha 10 / Vence 17 | `2026-03-10` | 10 (`10 >= 10`) | `2026-04-10` | `2026-04-17` | `2026-04` |
| Fecha 25 / Vence 05 | `2026-03-24` | 25 (`24 < 25`) | `2026-03-25` | `2026-04-05` | `2026-04` |
| Fecha 25 / Vence 05 | `2026-03-25` | 25 (`25 >= 25`) | `2026-04-25` | `2026-05-05` | `2026-05` |
| Fecha 25 / Vence 05 | `2026-12-26` | 25 (`26 >= 25`) | `2027-01-25` | `2027-02-05` | `2027-02` |
| Fecha 31 / Vence 10 | `2026-02-27` | 28 (`27 < 28`) | `2026-02-28` | `2026-03-10` | `2026-03` |
| Fecha 31 / Vence 10 | `2026-02-28` | 28 (`28 >= 28`) | `2026-03-31` | `2026-04-10` | `2026-04` |

---

### 4.2. Algoritmo de Parcelamento (`src/domain/installment-calculator.ts` + `CreditCardService`)

#### 1. Divisão Inteira com Resíduo na 1ª Parcela
Dados `totalAmountCents > 0` e `installmentTotal >= 2`:

```ts
const baseInstallmentCents = Math.floor(totalAmountCents / installmentTotal);
const remainderCents = totalAmountCents % installmentTotal;

// Parcela 1 recebe o resíduo de arredondamento:
const firstInstallmentCents = baseInstallmentCents + remainderCents;
// Parcelas 2..N recebem o valor base:
const regularInstallmentCents = baseInstallmentCents;
```

**Exemplos verificados:**
- R$ 100,00 (`10000` centavos) em 3x: `base = 3333`, `remainder = 1` → `[3334, 3333, 3333]` (soma = `10000`).
- R$ 250,00 (`25000` centavos) em 6x: `base = 4166`, `remainder = 4` → `[4170, 4166, 4166, 4166, 4166, 4166]` (soma = `25000`).
- R$ 120,00 (`12000` centavos) em 4x: `base = 3000`, `remainder = 0` → `[3000, 3000, 3000, 3000]` (soma = `12000`).

#### 2. Encadeamento de Faturas sem Pulos (Decisão Crítica)
- Calculamos a fatura da **1ª parcela** (`firstInvoiceCycle`) **uma única vez** aplicando `calculateInvoiceCycle(purchaseDate, card.closingDay, card.dueDay)`.
- Para cada parcela $i \in \{1, \dots, N\}$, o ciclo da fatura é obtido diretamente somando $(i - 1)$ meses a `(firstInvoiceCycle.referenceYear, firstInvoiceCycle.referenceMonth)` e derivando `closingDate` e `dueDate` daquele ciclo.
- **Por que não somar meses na `purchaseDate` e recalcular o corte a cada parcela?** Porque em datas próximas ao fim do mês (ex.: compra em `28/02` com `closingDay = 29`), reexecutar o corte mês a mês poderia pular uma fatura ou colocar duas parcelas na mesma fatura. Avançar diretamente o `(referenceYear, referenceMonth)` garante **1 parcela por fatura consecutiva** em 100% dos casos.
- Cada parcela $i$ armazena:
  - `purchaseDate`: data original da compra (idêntica em todas as $N$ parcelas);
  - `date`: data de competência da parcela (para parcela 1: `purchaseDate`; para parcela $i > 1$: `addMonthsClamped(purchaseDate, i - 1)` ajustada ao mês da fatura correspondente, permitindo que relatórios mensais por competência contabilizem exatamente 1 parcela por mês);
  - `installmentGroupId`: mesmo identificador gerado (`cuid()`) vinculando as $N$ parcelas;
  - `installmentNumber`: $i$;
  - `installmentTotal`: $N$;
  - `description`: descrição base (a UI exibe o sufixo visual `(${installmentNumber}/${installmentTotal})`).

#### 3. Fluxo Transacional no Banco (`prisma.$transaction`)

```mermaid
sequenceDiagram
    participant Client as UI / Server Action
    participant Svc as CreditCardService
    participant Dom as Domain Calculators
    participant DB as Prisma ($transaction)

    Client->>Svc: createCreditCardPurchase(input)
    Svc->>DB: Validate active CreditCard & EXPENSE Category
    Svc->>Dom: splitInstallments(totalCents, count)
    Svc->>Dom: calculateInvoiceCycle(purchaseDate, closingDay, dueDay)
    Svc->>Dom: buildConsecutiveInvoiceCycles(firstCycle, count)
    Svc->>DB: BEGIN $transaction
    loop For each installment i = 1..N
        DB->>DB: upsert CreditCardInvoice(cardId, year, month)
        DB->>DB: create Transaction(type=EXPENSE, installmentGroupId, invoiceId, tags)
        DB->>DB: increment invoice.totalAmountCents += installmentCents
        DB->>DB: update invoice.status (OPEN / CLOSED / OVERDUE)
    end
    Svc->>DB: COMMIT $transaction
    Svc-->>Client: Return created transactions & affected invoices
```

#### 4. Regras de Alteração/Exclusão de Parcelas
- Excluir uma compra parcelada oferece ao usuário: excluir **esta parcela**, **esta e as futuras** ou **todo o parcelamento** (`installmentGroupId`).
- Qualquer exclusão que envolva uma fatura com status `PAID` é bloqueada por `BusinessRuleError` (exige estornar o pagamento da fatura antes).
- A exclusão sempre ocorre em `prisma.$transaction`, decrementando `totalAmountCents` de cada fatura afetada e recalculando seu status.

---

### 4.3. Algoritmo de Pagamento de Fatura (`src/services/invoice.service.ts`)

#### Objetivo
Quitar (total ou parcialmente) uma `CreditCardInvoice` debitando a conta bancária escolhida **sem duplicar despesas nos relatórios por categoria** e restaurando imediatamente o limite disponível do cartão.

#### Fluxo Atômico (`payInvoice`)

```mermaid
sequenceDiagram
    participant Client as UI / Server Action
    participant Svc as InvoiceService
    participant DB as Prisma ($transaction)

    Client->>Svc: payInvoice({ invoiceId, accountId, amountCents, paidAt })
    Svc->>DB: BEGIN $transaction
    DB->>Svc: Load Invoice + CreditCard + Source Account
    Note over Svc: Guards:<br/>1. Account exists & archivedAt == null<br/>2. Invoice status != PAID<br/>3. 0 < amountCents <= (totalAmountCents - paidAmountCents)
    Svc->>DB: Create Transaction (type=TRANSFER, status=CLEARED, accountId, destinationAccountId=null, categoryId=null)
    Svc->>DB: Create InvoicePayment (invoiceId, transactionId, amountCents, paidAt)
    Svc->>DB: Update CreditCardInvoice (paidAmountCents += amountCents, recalculate status)
    Svc->>DB: COMMIT $transaction
    Svc-->>Client: Return InvoicePayment & updated Invoice
```

#### Garantias Contábeis e de Relatórios

1. **Impacto na Conta Bancária (`Account`):**
   - A `Transaction` criada possui `accountId = sourceAccountId`, `type = TRANSFER`, `status = CLEARED` e `destinationAccountId = null`.
   - O cálculo de saldo da conta trata toda `TRANSFER` onde `accountId === account.id` como **saída (`-amountCents`)**. Portanto, o saldo da conta corrente é reduzido imediatamente pelo valor pago.

2. **Zero Duplicação em Relatórios por Categoria e Totais de Despesa:**
   - As compras originais no cartão já foram registradas com `type = EXPENSE` e `categoryId = <categoria>` (ex.: *Alimentação*, *Transporte*).
   - Todos os relatórios de despesas por categoria e orçamentos consultam exclusivamente `WHERE type = 'EXPENSE'` (e opcionalmente abatem estornos de cartão).
   - Como o pagamento da fatura tem `type = TRANSFER` e `categoryId = null`, ele é **estruturalmente invisível** para relatórios por categoria e somas de despesas, aparecendo apenas no extrato da conta bancária e no fluxo de caixa de movimentações.

3. **Restauração de Limite Disponível do Cartão:**
   - Para qualquer `CreditCard`, a dívida em aberto é:
     $$\text{usedLimitCents} = \sum_{\text{invoice} \in \text{unpaidInvoices}} \max\big(0,\ \text{invoice.totalAmountCents} - \text{invoice.paidAmountCents}\big)$$
   - O limite disponível é:
     $$\text{availableLimitCents} = \text{card.limitCents} - \text{usedLimitCents}$$
   - Ao registrar o `InvoicePayment` e incrementar `paidAmountCents`, o `availableLimitCents` aumenta imediatamente no valor exato pago.

4. **Estorno de Pagamento (`reverseInvoicePayment`):**
   - Em uma única `prisma.$transaction`: remove o `InvoicePayment` e sua `Transaction` vinculada, decrementa `invoice.paidAmountCents` e recalcula `invoice.status` com `deriveInvoiceStatus`.

---

### 4.4. Resumo dos Demais Fluxos Essenciais

#### Saldos de Conta (`src/domain/balance-calculator.ts`)
Para uma conta `A` no mês de referência `(year, month)` com data atual `today`:
- **Impacto líquido de uma transação efetiva/pendente na conta `A`:**
  - `INCOME` com `accountId === A.id`: `+amountCents`
  - `EXPENSE` com `accountId === A.id`: `-amountCents`
  - `TRANSFER` com `accountId === A.id`: `-amountCents` (inclui transferências de saída e pagamentos de fatura)
  - `TRANSFER` com `destinationAccountId === A.id`: `+amountCents`
  - *(Compras no cartão de crédito têm `accountId = null` e nunca alteram o saldo bancário diretamente.)*
- **Saldo Atual (`currentBalanceCents`):**
  - `A.initialBalanceCents` + soma do impacto líquido de todas as transações com `status = CLEARED` e `date <= today`.
- **Saldo Previsto (`projectedBalanceCents`):**
  - `A.initialBalanceCents` + soma do impacto líquido de todas as transações `CLEARED` ou `PENDING` com `date <= endOfMonth(year, month)` + soma do impacto líquido das ocorrências virtuais projetadas de `RecurrenceRule` ativas vinculadas a `A` ainda não materializadas até `endOfMonth(year, month)`.

#### Categorias Hierárquicas (Máximo 2 Níveis — `src/domain/category-rules.ts`)
- Ao criar ou atualizar uma categoria com `parentId != null`:
  1. A categoria pai deve existir e não estar arquivada.
  2. A categoria pai deve ter `parentId === null` (bloqueia 3º nível).
  3. A categoria filha deve ter o mesmo `CategoryType` (`INCOME` ou `EXPENSE`) da categoria pai.
  4. Em edição, uma categoria que já possui filhas (`children.length > 0`) não pode receber um `parentId`.
- Ao arquivar uma categoria pai (`archivedAt = now`), todas as filhas ativas também são arquivadas na mesma transação.

#### Orçamentos Mensais com Rollover (`src/domain/budget-calculator.ts`)
- **Gasto realizado (`spentCents`) de uma categoria no mês `(year, month)`:**
  - Para categoria folha: soma de `amountCents` das transações `EXPENSE` (conta ou cartão) no mês com aquela `categoryId`.
  - Para categoria pai: soma das transações diretamente na categoria pai **mais** todas as suas categorias filhas.
- **Cálculo de Rollover (`rolloverEnabled`):**
  - Se `rolloverEnabled === false`: `rolloverInCents = 0`.
  - Se `rolloverEnabled === true`: percorre retroativamente os meses consecutivos anteriores enquanto existir um `Budget` para a mesma categoria com `rolloverEnabled === true`, acumulando o saldo positivo não utilizado:
    $$\text{rolloverOut}_m = \max\big(0,\ (\text{limitCents}_m + \text{rolloverIn}_m) - \text{spentCents}_m\big)$$
  - Limite efetivo do mês: `effectiveLimitCents = limitCents + rolloverInCents`.
  - Saldo restante do mês: `remainingCents = effectiveLimitCents - spentCents` *(negativo indica estouro de orçamento)*.

#### Recorrências Virtuais e Materialização Idempotente (`src/domain/recurrence-projector.ts` + `RecurrenceService`)
- **Projeção (`projectForMonth(rules, year, month, materializedKeys, skippedKeys)`):**
  - Para cada `RecurrenceRule` com `isActive = true` cujo intervalo `[startDate, endDate]` intersecta o mês `(year, month)`:
    - Calcula a(s) `occurrenceDate`(s) válidas dentro do mês (aplicando `effectiveDay(year, month, dayOfMonth)` para `MONTHLY`/`YEARLY`).
    - Descarta ocorrências que já existem em `Transaction` (`recurrenceRuleId + recurrenceOccurrenceDate`) ou em `RecurrenceException` (puladas pelo usuário).
    - Retorna objetos virtuais marcados com `isProjected: true` para exibição no extrato previsto, calendário e cálculo de Saldo Previsto.
- **Materialização (`materializeOccurrence(ruleId, occurrenceDate)`):**
  - Cria a `Transaction` real (e, se for recorrência no cartão de crédito, calcula a fatura correta via `invoice-calculator.ts` e atualiza `CreditCardInvoice.totalAmountCents`) dentro de `prisma.$transaction`.
  - A restrição `@@unique([recurrenceRuleId, recurrenceOccurrenceDate])` garante idempotência absoluta mesmo em cliques duplos ou chamadas concorrentes.
