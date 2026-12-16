# CODING_RULES.md — Regras de Engenharia e Arquitetura

Este documento estabelece as regras **obrigatórias e inegociáveis** para todo o desenvolvimento do aplicativo de planejamento e controle financeiro pessoal. Ele deve ser seguido rigorosamente em todas as sessões de implementação, refatoração e testes.

---

## 1. Idioma e Convenções Linguísticas

| Escopo | Idioma Obrigatório | Exemplos |
|---|---|---|
| Código-fonte (arquivos, variáveis, funções, classes, tipos, enums) | **Inglês** | `calculateInvoiceCycle`, `amountCents`, `CreditCardInvoice` |
| Banco de dados (modelos Prisma, tabelas, colunas, índices) | **Inglês** | `credit_card_invoices`, `closing_day`, `archived_at` |
| Comentários de código, JSDoc, testes (descrições `describe`/`it`) | **Inglês** | `// Allocates rounding remainder to the first installment` |
| Interface do usuário (labels, botões, títulos, tooltips, mensagens de erro/sucesso, e-mails, placeholders) | **Português do Brasil (`pt-BR`)** | `"Fatura fechada"`, `"Saldo previsto"`, `"Valor deve ser maior que zero"` |
| Formatação de moeda e datas na UI | **Padrão `pt-BR`** | `R$ 1.250,90`, `16/12/2026`, `Dezembro de 2026` |

- Nunca misture inglês e português no mesmo identificador (ex.: proibido `faturaService`, `calculateSaldo`, `contaId`).
- Mensagens de validação exibidas ao usuário nos schemas Zod e respostas de Server Actions devem estar em `pt-BR` claro e direto.

---

## 2. Integridade Monetária (Regra Absoluta dos Centavos Inteiros)

1. **Armazenamento e Cálculo Exclusivamente em Inteiros (`Cents`):**
   - Todo valor monetário no banco de dados, na camada de domínio, nos serviços e nas APIs **DEVE** ser representado como um número inteiro em centavos.
   - **Proibido** usar `float`, `double`, `Decimal` desnecessário com aritmética JS imprecisa ou valores em reais decimais (`10.50`) em qualquer cálculo.
   - Todo campo, parâmetro ou variável monetária **DEVE** terminar com o sufixo `Cents`:
     - Exemplos válidos: `amountCents`, `initialBalanceCents`, `limitCents`, `totalAmountCents`, `paidAmountCents`, `targetCents`, `currentCents`, `rolloverCents`.
     - Exemplos proibidos: `amount`, `price`, `value`, `balance`, `limit`.

2. **Validação de Inteiro Seguro:**
   - Utilize o branded type `Cents` e os guards de `src/domain/money.ts`:
     - Toda entrada monetária deve ser validada com `z.number().int()` e `Number.isSafeInteger(value)`.
   - Atenção ao limite de `INT4` do PostgreSQL (`2.147.483.647` centavos ≈ R$ 21,47 milhões por registro): os schemas Zod devem limitar valores individuais a um teto seguro (`MAX_TRANSACTION_CENTS = 2_000_000_000`) para garantir 100% de compatibilidade na futura migração para PostgreSQL sem overflow.

3. **Conversão Entrada/Saída sem Floating-Point:**
   - **Proibido:** `Math.round(parseFloat(input) * 100)` ou `Number(input) * 100` (vulnerável a erros IEEE-754 como `19.99 * 100 = 1998.9999999999998`).
   - **Obrigatório:** Converter strings monetárias (`"1.234,56"` ou `"1234.56"`) para centavos via manipulação determinística de strings/dígitos em `parseCurrencyToCents()` dentro de `src/domain/money.ts`.
   - **Formatação:** Converter centavos para exibição (`"R$ 1.234,56"`) **somente** na camada de apresentação usando `formatCentsToBRL()` de `src/lib/format.ts`.

4. **Convenção de Sinal:**
   - `Transaction.amountCents`, `InvoicePayment.amountCents`, `GoalContribution.amountCents`, `RecurrenceRule.amountCents`, `CreditCard.limitCents`, `FinancialGoal.targetCents` são **sempre inteiros estritamente positivos (`> 0`)**.
   - A direção do impacto financeiro (crédito vs débito) é determinada exclusivamente pela semântica do tipo (`TransactionType`, `GoalContributionType`, conta origem vs destino).
   - Exceções explícitas que permitem `0` ou valores negativos:
     - `Account.initialBalanceCents`: pode ser positivo, zero ou negativo (cheque especial).
     - `Budget.limitCents` e `FinancialGoal.currentCents`: inteiros `>= 0`.
     - Saldos calculados em memória (`currentBalanceCents`, `projectedBalanceCents`, `availableLimitCents`): inteiros com sinal.

5. **Divisão Monetária (Parcelamentos e Rateios):**
   - Nunca usar divisão em ponto flutuante sem controle de resto.
   - Sempre usar quociente inteiro (`Math.floor(totalCents / count)`) + resto (`totalCents % count`), alocando o resto integralmente na **1ª parcela**.
   - Invariante obrigatório testado em Vitest: `installments.reduce((acc, v) => acc + v, 0) === totalCents`.

---

## 3. Datas Financeiras e Fuso Horário

1. **Datas Civis (`DateOnly`) sem Deriva de Fuso Horário:**
   - Datas financeiras (`date`, `purchaseDate`, `closingDate`, `dueDate`, `startDate`, `endDate`, `deadline`, `occurrenceDate`) representam **datas civis de calendário**, não instantes exatos com hora.
   - Na fronteira da aplicação (formulários, Zod, Server Actions, JSON), trafegue datas como strings ISO de data pura (`"YYYY-MM-DD"`).
   - No banco de dados (Prisma `DateTime`), persista sempre normalizado para **UTC meia-noite (`YYYY-MM-DDT00:00:00.000Z`)**.

2. **Proibição de Métodos Locais de `Date`:**
   - **Proibido** chamar `.getDate()`, `.getMonth()`, `.getFullYear()`, `.setDate()` ou `.setMonth()` diretamente sobre datas de domínio (causa erro off-by-one em `America/Sao_Paulo` UTC-3 e bugs de estouro de mês como `31/01 + 1 mês = 03/03`).
   - **Obrigatório** usar exclusivamente os utilitários puros em `src/domain/date.ts` (que operam sobre `{ year, month, day }` e métodos UTC, com clamping explícito para o último dia válido do mês).

3. **Data "Hoje" (`today`):**
   - Funções de domínio **nunca** chamam `new Date()` internamente. Elas sempre recebem `referenceDate: CalendarDate` por parâmetro (injeção de dependência de relógio) para garantir 100% de determinismo em testes Vitest.

---

## 4. Arquitetura em Camadas e Separação de Responsabilidades

O fluxo de dependências é estritamente **unidirecional**:

```text
src/app/ (UI, Pages, Layouts, Server Actions, Route Handlers)
  ├──▶ src/components/ (UI Components, Forms, Charts)
  ├──▶ src/schemas/    (Zod Input Validation)
  └──▶ src/services/   (Application Services & Prisma Transactions)
         ├──▶ src/domain/ (Pure Business Rules & Calculations — Zero I/O)
         └──▶ src/lib/prisma.ts (Database Client)
```

### Regras Estritas por Camada

- **`src/domain/` (Núcleo Puro de Negócio):**
  - Funções puras, determinísticas e sem efeitos colaterais (zero Prisma, zero `fetch`, zero `new Date()`, zero React/Next.js).
  - Contém: aritmética monetária, calendário/clamping, cálculo de ciclo de fatura, algoritmo de parcelamento, cálculo de saldos atual/previsto, cálculo de orçamento com rollover, projeção de recorrências e validação de hierarquia de categorias.
  - Deve atingir cobertura de testes unitários próxima de **100%** com Vitest.

- **`src/services/` (Serviços de Aplicação):**
  - Única camada autorizada a importar `prisma` (`src/lib/prisma.ts`).
  - Responsável por: validar regras de integridade que dependem do banco, abrir `prisma.$transaction(...)` para operações compostas, acionar funções de `src/domain/`, manter invariantes entre tabelas e lançar erros tipados de domínio (`DomainError`).
  - Nunca importa módulos de `next/navigation`, `next/cache`, React ou componentes de UI.

- **`src/schemas/` (Contratos e Validação Zod):**
  - Define todos os schemas de entrada para criação, edição e filtros.
  - Exporta tanto o schema Zod quanto o tipo TypeScript inferido (`z.infer<typeof ...>`).

- **`src/app/` e `src/components/` (Camada de Interface):**
  - **Proibido** importar `prisma` diretamente em páginas, componentes ou Server Actions.
  - **Proibido** implementar regras de cálculo financeiro (ex.: regra de corte de fatura, divisão de parcelas, rollover, cálculo de saldo) dentro de componentes React ou Server Actions.
  - **Server Actions (`src/app/**/actions.ts`):** Apenas validam o payload com Zod, invocam o método correspondente em `src/services/`, convertem `DomainError` para `ActionResult<T>` padronizado e chamam `revalidatePath()`.

---

## 5. Padrões de TypeScript e Qualidade de Código

1. **TypeScript Estrito (`tsconfig.json`):**
   - `strict: true`
   - `noUncheckedIndexedAccess: true`
   - `noImplicitReturns: true`
   - `noFallthroughCasesInSwitch: true`
   - **Proibido:** `any`, `@ts-ignore`, `@ts-expect-error` sem justificativa documentada, e casts inseguros (`as unknown as ...`).

2. **Imutabilidade e `const`:**
   - Priorize `const` em 100% das declarações; use `let` apenas quando estritamente inevitável (nunca `var`).
   - Prefira `readonly` em propriedades de DTOs e `readonly T[]` em parâmetros de funções de domínio.
   - Nunca faça mutação em objetos/arrays recebidos como parâmetro; retorne novas estruturas.

3. **Funções Pequenas e Responsabilidade Única (SRP):**
   - Cada função deve fazer **uma única coisa bem feita** (alvo: até 30–40 linhas).
   - Prefira *early returns* (cláusulas de guarda) em vez de blocos `if/else` profundamente aninhados.
   - Extraia validações, mapeadores e subcálculos para funções auxiliares nomeadas e legíveis.

4. **Tratamento de Erros Padronizado:**
   - Use hierarquia de erros em `src/lib/errors.ts`:
     - `DomainError` (base)
     - `ValidationError` (dados inválidos)
     - `NotFoundError` (entidade inexistente)
     - `BusinessRuleError` (violação de regra de negócio, ex.: 3º nível de categoria, pagamento excedendo fatura, categoria arquivada)
     - `ConflictError` (duplicidade, ex.: tag existente ou recorrência já materializada)
   - Server Actions retornam sempre o tipo discriminado:
     ```ts
     export type ActionResult<T> =
       | { readonly ok: true; readonly data: T }
       | { readonly ok: false; readonly error: string; readonly fieldErrors?: Record<string, readonly string[]> };
     ```

---

## 6. Convenções de Nomenclatura e Organização de Arquivos

- **Arquivos e pastas:** `kebab-case` (ex.: `invoice-calculator.ts`, `credit-card.service.ts`, `transaction-form.tsx`).
- **Sufixos semânticos obrigatórios:**
  - Serviços: `*.service.ts`
  - Schemas Zod: `*.schema.ts`
  - Testes unitários/integração: `*.test.ts`
  - Server Actions: `actions.ts` (ou `*.actions.ts`)
- **Identificadores no código:**
  - `PascalCase`: tipos, interfaces, enums, classes de erro, componentes React, modelos Prisma.
  - `camelCase`: variáveis, funções, métodos, propriedades, hooks (`use*`).
  - `SCREAMING_SNAKE_CASE`: constantes globais e valores de enums (`CHECKING`, `EXPENSE`, `PARTIALLY_PAID`).
- **Prisma (`schema.prisma`):**
  - Modelos em `PascalCase` singular (`CreditCardInvoice`).
  - Tabelas mapeadas em `snake_case` plural (`@@map("credit_card_invoices")`).
  - Colunas mapeadas em `snake_case` (`@map("amount_cents")`).

---

## 7. Regras de Banco de Dados, Atomicidade e Portabilidade (SQLite → PostgreSQL)

1. **Versão do Prisma:**
   - Utilizar **Prisma ORM >= 6.2**, que suporta `enum` nativamente em SQLite (validado pelo Prisma Client e armazenado como texto, migrando diretamente para `ENUM` no PostgreSQL).

2. **Atomicidade Obrigatória (`prisma.$transaction`):**
   - Toda operação que modifica mais de um registro ou tabela **DEVE** ser executada dentro de `prisma.$transaction(async (tx) => { ... })`.
   - Obrigatório em: compras no cartão (criação + atualização do total da fatura), parcelamentos (N transações + N faturas), pagamento/estorno de fatura, exclusão/edição de transações de cartão, arquivamento em cascata de categoria pai e aportes/resgates em metas.

3. **Soft-Delete (`archivedAt`) Obrigatório:**
   - Entidades com histórico (`Account`, `Category`, `CreditCard`, `FinancialGoal`) **nunca** sofrem `DELETE` físico quando possuem registros vinculados.
   - Sempre defina `archivedAt = new Date()` para arquivar e `archivedAt = null` para restaurar.
   - Consultas de listagem ativa e seletores de formulários **DEVEM** filtrar `archivedAt: null` por padrão; consultas históricas (extratos antigos, relatórios passados) **DEVEM** continuar exibindo o nome da conta/categoria arquivada normalmente.

4. **Portabilidade SQLite → PostgreSQL:**
   - Chaves primárias: `String @id @default(cuid())` (evita diferenças de `SERIAL`/`AUTOINCREMENT`).
   - **Proibido** usar anotações nativas específicas de provedor (`@db.Text`, `@db.VarChar`, `@db.Timestamptz`) enquanto o schema compartilhar SQLite.
   - **Proibido** usar `mode: "insensitive"` em filtros Prisma (não suportado no SQLite); para unicidade e busca case-insensitive (ex.: `Tag`), mantenha uma coluna normalizada (`normalizedName`) em lowercase/trimmed gerenciada pelo serviço.
   - Evite `$queryRaw` / `$executeRaw`; quando inevitável no futuro, isole em um adaptador dedicado.

---

## 8. Regras de UI/UX (Next.js App Router + Tailwind + shadcn/ui + Recharts)

- **Server Components por padrão:** Páginas e containers de leitura de dados devem ser React Server Components. Use `"use client"` apenas nas folhas interativas (formulários, modais, tabelas filtráveis, gráficos Recharts).
- **Tipografia Numérica:** Todo valor monetário em tabelas, cards e extratos deve usar a classe Tailwind `tabular-nums` e alinhamento consistente (alinhado à direita em tabelas).
- **Feedback Claro:** Ações mutáveis devem exibir estado de carregamento (`disabled` / spinner), feedback de sucesso/erro (toast) e diálogo de confirmação antes de arquivar, excluir parcelas ou estornar pagamento de fatura.
- **Acessibilidade:** Todos os inputs devem ter `<label>` associado, atributos `aria-invalid` em erros e navegação funcional por teclado.

---

## 9. Regras de Testes (Vitest)

1. **Testes Unitários Obrigatórios (`tests/unit/`):**
   - Toda regra em `src/domain/` deve ter testes cobrindo casos felizes e casos de borda antes de considerar a feature concluída:
     - `money.test.ts`: parsing de formatos pt-BR/US, rejeição de floats/NaN/negativos inválidos, formatação BRL.
     - `date.test.ts`: adição de meses com clamping (31/01 → 28/02 ou 29/02 em bissexto), virada de ano, ausência de drift de timezone.
     - `invoice-calculator.test.ts`: compra antes/no dia/depois do fechamento, `dueDay > closingDay`, `dueDay <= closingDay`, fechamento dia 31 em fevereiro, virada dezembro → janeiro.
     - `installment-calculator.test.ts`: divisão exata, divisão com resto (`10000 / 3`, `25000 / 6`, `100 / 7`), invariante de soma, encadeamento consecutivo de faturas sem pulos.
     - `balance-calculator.test.ts`: saldo atual (somente efetivados até hoje) vs saldo previsto (incluindo pendentes e recorrências projetadas do mês), transferências entrada/saída, isolamento de compras no cartão.
     - `budget-calculator.test.ts`: rollover habilitado vs desabilitado, cadeia de meses, agregação de categoria pai + filhas.
     - `recurrence-projector.test.ts`: projeção mensal sem poluir banco, clamping de `dayOfMonth`, respeito a `startDate`/`endDate`, exclusão de ocorrências materializadas ou puladas (`RecurrenceException`).
     - `category-rules.test.ts`: bloqueio de 3º nível, bloqueio de reparenting de categoria com filhos, compatibilidade de `CategoryType`.

2. **Testes de Integração de Serviços (`tests/integration/`):**
   - Fluxos críticos em `src/services/` (parcelamento, pagamento/estorno de fatura, relatórios sem duplicação de despesas, transferências, idempotência de recorrências) devem ser testados contra um banco SQLite isolado de teste.

3. **Critério de Conclusão (Definition of Done):**
   - `pnpm tsc --noEmit` (ou `npm run typecheck`) passa com **zero erros**.
   - `pnpm test` (Vitest) passa com **100% dos testes verdes**.
   - `pnpm lint` passa sem erros.
