import { Injectable } from '@nestjs/common';
import { BankProgram, Prisma, type BankProgramType } from '@prisma/client';
import { PrismaService } from '../infra/prisma/prisma.service';

/**
 * Domain JSON value type exposed to services / DTOs. Accepts any JSON-serializable
 * object (class instance or plain), array, or scalar. The repository casts to
 * Prisma's `InputJsonValue` at the boundary (Constitution Principle X / A8).
 */
export type JsonBlob = object | unknown[] | string | number | boolean | null;

/**
 * Bank-program persistence boundary. Services NEVER touch Prisma directly (Principle X).
 *
 * Spec anchors:
 *   FR-012  — programCode unique
 *   FR-014  — paginated list with filters + search
 *   FR-016  — bilingual case-insensitive search (Postgres tsvector + GIN)
 *   FR-019  — programCode immutable; service ignores it on update
 *   FR-020  — edits NEVER mutate downstream offers (matching feature handles snapshot-on-match)
 *   FR-021  — optimistic version compare-and-swap on every persisted save
 *   FR-027  — count referencing BankOffer rows before delete (matching-feature dependency)
 *
 * Research:
 *   R1   — JSONB blobs for sub-configs, hydrate strings → Decimal at edges (decimal stays string in JSONB)
 *   R14  — version field on every save: `update({ where: { id, version }, data: { ..., version: { increment: 1 } } })`
 *           returns zero rows on mismatch → throw CONFLICT_STALE_DATA at the service layer
 */

/**
 * Domain create input — kept free of Prisma types so services do not have to
 * import `@prisma/client` to call `create()`. The repository casts each JSON
 * field at the Prisma boundary below.
 */
export interface BankProgramCreate {
  programCode: string;
  bankName: string;
  bankId?: string | null;
  friendlyName: string;
  friendlyNameAr?: string | null;
  programNameKey: string;
  programType: string;
  productCategory: string;
  active?: boolean;
  isShariaCompliant?: boolean;
  /** `'product'` or `'own'`; `null`/absent both mean `'own'` (`plansSourceOf`). */
  plansSource?: string | null;
  /** v37.7.0 — `'catalog'` (mirrors the program catalog's DBR caps) or `'own'`; null = own. */
  dbrSource?: string | null;
  /** v37.1.0 — `new` / `used` / `any` on a car program, null otherwise. */
  carCondition?: string | null;
  /** v36.4.0 — stored cases, or `null` for none. */
  cases?: JsonBlob | null;
  operatorNotes?: string | null;
  operatorTips?: readonly string[];
  requiredDocuments?: readonly string[];
  optionalDocuments?: readonly string[];
  tenor: JsonBlob;
  loanLimits: JsonBlob;
  pricing: JsonBlob;
  eligibility: JsonBlob;
  performanceCriteria?: JsonBlob;
  incomeAssumption: JsonBlob;
  fees: JsonBlob;
  /** Feature 011 — sparse dot-path → 'team_estimated'; absent path = bank-stated. */
  valueSources?: JsonBlob;
  createdBy: string;
  updatedBy: string;
}

/** Domain update input — same Prisma-free posture as `BankProgramCreate`. */
export interface BankProgramUpdate {
  bankName?: string;
  bankId?: string | null;
  friendlyName?: string;
  friendlyNameAr?: string | null;
  programNameKey?: string;
  programType?: string;
  productCategory?: string;
  active?: boolean;
  isShariaCompliant?: boolean;
  /** `null` writes "this bank's own", which is what an absent field on a full-replacement
   * PUT has to mean — otherwise a program could take the product's plans and never go back. */
  plansSource?: string | null;
  /** v37.7.0 — `null` writes "this bank's own", for the reason `plansSource` gives. */
  dbrSource?: string | null;
  carCondition?: string | null;
  cases?: JsonBlob | null;
  operatorNotes?: string | null;
  operatorTips?: readonly string[];
  requiredDocuments?: readonly string[];
  optionalDocuments?: readonly string[];
  tenor?: JsonBlob;
  loanLimits?: JsonBlob;
  pricing?: JsonBlob;
  eligibility?: JsonBlob;
  performanceCriteria?: JsonBlob;
  incomeAssumption?: JsonBlob;
  fees?: JsonBlob;
  valueSources?: JsonBlob;
}

export interface ListFilters {
  search?: string;
  bankName?: string;
  active?: boolean;
  productCategory?: string;
  programNameKey?: string;
  isShariaCompliant?: boolean;
  acceptedEmploymentType?: string;
  page: number;
  pageSize: number;
}

export interface PagedBankPrograms {
  rows: BankProgram[];
  totalCount: number;
}

/**
 * The three columns that answer "which programs is this request scoped to" —
 * exactly `ProgramScopeRow` plus nothing.
 *
 * A separate read from `findAllActive()` on purpose: that one returns whole rows
 * including every sub-config JSONB blob because the engine prices off them, and
 * the availability question ("does an active program exist for this category /
 * income type / catalog name") has no business dragging tier maps across the wire
 * to answer it.
 */
export interface ActiveProgramScopeRow {
  programNameKey: string | null;
  programType: BankProgramType;
  productCategory: string;
}

@Injectable()
export class BankProgramRepository {
  constructor(private readonly prisma: PrismaService) {}

  // --- Reads ---------------------------------------------------------------

  async findById(id: string): Promise<BankProgram | null> {
    return this.prisma.bankProgram.findUnique({ where: { id } });
  }

  async findByProgramCode(programCode: string): Promise<BankProgram | null> {
    return this.prisma.bankProgram.findUnique({ where: { programCode } });
  }

  /**
   * Another program this bank sells under the same catalog name in the same loan type, or
   * `null`. Keyed by `bankId` when the program has one and by `bankName` otherwise — the id is
   * optional on the DTO, the name never is.
   */
  async findSameNameAtBank(args: {
    bankId: string | null;
    bankName: string;
    productCategory: string;
    programNameKey: string;
    exceptProgramCode?: string;
  }): Promise<Array<{ programCode: string; carCondition: string | null }>> {
    return this.prisma.bankProgram.findMany({
      where: {
        ...(args.bankId !== null ? { bankId: args.bankId } : { bankName: args.bankName }),
        productCategory: args.productCategory,
        programNameKey: args.programNameKey,
        ...(args.exceptProgramCode !== undefined
          ? { programCode: { not: args.exceptProgramCode } }
          : {}),
      },
      select: { programCode: true, carCondition: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findManyPaged(filters: ListFilters): Promise<PagedBankPrograms> {
    const where: Prisma.BankProgramWhereInput = {
      ...(filters.bankName
        ? { bankName: { contains: filters.bankName, mode: 'insensitive' } }
        : {}),
      ...(filters.active !== undefined ? { active: filters.active } : {}),
      ...(filters.productCategory ? { productCategory: filters.productCategory } : {}),
      ...(filters.programNameKey ? { programNameKey: filters.programNameKey } : {}),
      ...(filters.isShariaCompliant !== undefined
        ? { isShariaCompliant: filters.isShariaCompliant }
        : {}),
      ...(filters.acceptedEmploymentType
        ? {
            eligibility: {
              path: ['acceptedEmploymentTypes'],
              array_contains: filters.acceptedEmploymentType,
            } as Prisma.JsonFilter,
          }
        : {}),
    };

    if (filters.search && filters.search.trim().length > 0) {
      // tsvector @@ to_tsquery with prefix matching via :*
      const term = filters.search
        .trim()
        .replace(/[:&|!()]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .join(' & ');
      if (term.length > 0) {
        const matches: Array<{ id: string }> = await this.prisma.$queryRaw(
          Prisma.sql`SELECT id FROM "bank_program" WHERE "searchVector" @@ to_tsquery('simple', ${term + ':*'})`,
        );
        where.id = { in: matches.map((m) => m.id) };
      }
    }

    const [rows, totalCount] = await this.prisma.$transaction([
      this.prisma.bankProgram.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
      this.prisma.bankProgram.count({ where }),
    ]);
    return { rows, totalCount };
  }

  /**
   * Return all active programs (used by matching engine).
   * No pagination — the engine needs the full set.
   */
  async findAllActive(): Promise<Array<BankProgram & { bank: { isFeatured: boolean } | null }>> {
    return this.prisma.bankProgram.findMany({
      where: { active: true },
      orderBy: { updatedAt: 'desc' },
      include: { bank: { select: { isFeatured: true } } },
    });
  }

  /**
   * Active programs projected down to their scope columns only.
   *
   * `active: true` is the whole point and is not optional: the customer-facing
   * availability read must never offer a combination backed only by a program an
   * operator has switched off, because the engine would then match nothing and the
   * customer would have picked their way into an empty result.
   */
  async listActiveScopeRows(): Promise<ActiveProgramScopeRow[]> {
    return this.prisma.bankProgram.findMany({
      where: { active: true },
      select: { programNameKey: true, programType: true, productCategory: true },
    });
  }

  /**
   * Which ANSWER each live program caps or adjusts its maximum by.
   *
   * The join a cap-only product's usage needs, and the only one that can find it. A product
   * that guesses no income is sold through no catalog name — each bank states the maximum it
   * lends against one answer on its own program — so the name-keyed walk every other surface
   * uses reports it as sold by nobody while three banks quote a cap from it.
   *
   * Read as two columns and unpacked in TypeScript rather than filtered in SQL, for the
   * reason `fact-readers.ts` states about the same shape: Postgres cannot index into a JSON
   * array by path, so `maxLoanAdjustments` is unreachable from a path filter and a
   * `factKey`-only query would silently miss every adjustment.
   */
  async capFactsByProgram(): Promise<Array<{ programCode: string; factKeys: string[] }>> {
    const rows = await this.prisma.bankProgram.findMany({
      where: { active: true },
      select: { programCode: true, loanLimits: true },
    });
    return rows.map((row) => {
      const limits = (row.loanLimits ?? {}) as {
        maxLoanByFact?: { factKey?: unknown; columnFactKey?: unknown };
        maxLoanAdjustments?: Array<{ whenFactKey?: unknown }>;
      };
      const keys = new Set<string>();
      // BOTH axes of the table, because either one can be the product's own answer: one sheet
      // caps by city and splits the column by relationship, another does the reverse.
      const table = limits.maxLoanByFact;
      if (typeof table?.factKey === 'string') keys.add(table.factKey);
      if (typeof table?.columnFactKey === 'string') keys.add(table.columnFactKey);
      for (const adjustment of limits.maxLoanAdjustments ?? []) {
        if (typeof adjustment?.whenFactKey === 'string') keys.add(adjustment.whenFactKey);
      }
      return { programCode: row.programCode, factKeys: [...keys] };
    });
  }

  // --- Writes --------------------------------------------------------------

  async create(input: BankProgramCreate, tx?: Prisma.TransactionClient): Promise<BankProgram> {
    const client = tx ?? this.prisma;
    return client.bankProgram.create({
      data: {
        programCode: input.programCode,
        bankName: input.bankName,
        bankId: input.bankId ?? null,
        friendlyName: input.friendlyName,
        friendlyNameAr: input.friendlyNameAr ?? null,
        programNameKey: input.programNameKey,
        programType: input.programType as BankProgramType,
        productCategory: input.productCategory,
        active: input.active ?? true,
        isShariaCompliant: input.isShariaCompliant ?? false,
        plansSource: input.plansSource ?? null,
        dbrSource: input.dbrSource ?? null,
        carCondition: input.carCondition ?? null,
        ...(input.cases != null ? { cases: input.cases as Prisma.InputJsonValue } : {}),
        operatorNotes: input.operatorNotes ?? null,
        operatorTips: [
          ...(input.operatorTips ?? []),
        ] as Prisma.BankProgramCreateInput['operatorTips'],
        requiredDocuments: [
          ...(input.requiredDocuments ?? []),
        ] as Prisma.BankProgramCreateInput['requiredDocuments'],
        optionalDocuments: [
          ...(input.optionalDocuments ?? []),
        ] as Prisma.BankProgramCreateInput['optionalDocuments'],
        tenor: input.tenor as unknown as Prisma.InputJsonValue,
        loanLimits: input.loanLimits as unknown as Prisma.InputJsonValue,
        pricing: input.pricing as unknown as Prisma.InputJsonValue,
        eligibility: input.eligibility as unknown as Prisma.InputJsonValue,
        performanceCriteria: (input.performanceCriteria ??
          Prisma.JsonNull) as unknown as Prisma.InputJsonValue,
        incomeAssumption: input.incomeAssumption as unknown as Prisma.InputJsonValue,
        fees: input.fees as unknown as Prisma.InputJsonValue,
        // `?? {}` rather than leaving it to the column default: a create that sends
        // no markers means "nothing estimated", and being explicit keeps the row's
        // shape identical whether it came through the API or a seed.
        valueSources: (input.valueSources ?? {}) as unknown as Prisma.InputJsonValue,
        createdBy: input.createdBy,
        updatedBy: input.updatedBy,
        version: 1,
      },
    });
  }

  /**
   * Optimistic compare-and-swap update. Returns null on version mismatch (the
   * service then throws CONFLICT_STALE_DATA with the persisted version).
   */
  async updateWithVersion(
    id: string,
    submittedVersion: number,
    data: BankProgramUpdate,
    updatedBy: string,
  ): Promise<BankProgram | null> {
    const prismaData: Prisma.BankProgramUncheckedUpdateInput = {
      updatedBy,
      version: { increment: 1 },
    };
    if (data.bankName !== undefined) prismaData.bankName = data.bankName;
    if (data.bankId !== undefined) prismaData.bankId = data.bankId;
    if (data.friendlyName !== undefined) prismaData.friendlyName = data.friendlyName;
    if (data.friendlyNameAr !== undefined) prismaData.friendlyNameAr = data.friendlyNameAr;
    if (data.programNameKey !== undefined) prismaData.programNameKey = data.programNameKey;
    if (data.programType !== undefined) {
      prismaData.programType = data.programType as BankProgramType;
    }
    if (data.productCategory !== undefined) prismaData.productCategory = data.productCategory;
    if (data.active !== undefined) prismaData.active = data.active;
    if (data.isShariaCompliant !== undefined) prismaData.isShariaCompliant = data.isShariaCompliant;
    if (data.plansSource !== undefined) prismaData.plansSource = data.plansSource;
    if (data.dbrSource !== undefined) prismaData.dbrSource = data.dbrSource;
    if (data.carCondition !== undefined) prismaData.carCondition = data.carCondition;
    if (data.cases !== undefined) {
      prismaData.cases = data.cases === null ? Prisma.DbNull : (data.cases as Prisma.InputJsonValue);
    }
    if (data.operatorNotes !== undefined) prismaData.operatorNotes = data.operatorNotes;
    if (data.operatorTips !== undefined) {
      prismaData.operatorTips = [
        ...data.operatorTips,
      ] as Prisma.BankProgramUpdateInput['operatorTips'];
    }
    if (data.requiredDocuments !== undefined) {
      prismaData.requiredDocuments = [
        ...data.requiredDocuments,
      ] as Prisma.BankProgramUpdateInput['requiredDocuments'];
    }
    if (data.optionalDocuments !== undefined) {
      prismaData.optionalDocuments = [
        ...data.optionalDocuments,
      ] as Prisma.BankProgramUpdateInput['optionalDocuments'];
    }
    if (data.tenor !== undefined) prismaData.tenor = data.tenor as unknown as Prisma.InputJsonValue;
    if (data.loanLimits !== undefined) {
      prismaData.loanLimits = data.loanLimits as unknown as Prisma.InputJsonValue;
    }
    if (data.pricing !== undefined) {
      prismaData.pricing = data.pricing as unknown as Prisma.InputJsonValue;
    }
    if (data.eligibility !== undefined) {
      prismaData.eligibility = data.eligibility as unknown as Prisma.InputJsonValue;
    }
    if (data.performanceCriteria !== undefined) {
      prismaData.performanceCriteria = (data.performanceCriteria ??
        Prisma.JsonNull) as unknown as Prisma.InputJsonValue;
    }
    if (data.incomeAssumption !== undefined) {
      prismaData.incomeAssumption = data.incomeAssumption as unknown as Prisma.InputJsonValue;
    }
    if (data.fees !== undefined) prismaData.fees = data.fees as unknown as Prisma.InputJsonValue;
    if (data.valueSources !== undefined) {
      prismaData.valueSources = data.valueSources as unknown as Prisma.InputJsonValue;
    }

    try {
      return await this.prisma.bankProgram.update({
        where: { id, version: submittedVersion },
        data: prismaData,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        return null;
      }
      throw err;
    }
  }

  /**
   * The programs that MIRROR the program catalog's debt-burden caps, under any of these names
   * (v37.7.0). Read inside the catalog save's transaction, so the rewrite below acts on the
   * rows as they stand when it runs.
   */
  async findDbrFollowers(
    programNameKeys: readonly string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Array<{ id: string; programCode: string; eligibility: unknown }>> {
    if (programNameKeys.length === 0) return [];
    const client = tx ?? this.prisma;
    return client.bankProgram.findMany({
      where: { programNameKey: { in: [...programNameKeys] }, dbrSource: 'catalog' },
      select: { id: true, programCode: true, eligibility: true },
      orderBy: { programCode: 'asc' },
    });
  }

  /**
   * Rewrite one follower's eligibility with the catalog's caps. Bumps `version` like every
   * program save (R14), so a form open on the old figures gets CONFLICT_STALE_DATA rather than
   * writing them back over the catalog's.
   */
  async writeMirroredEligibility(
    id: string,
    eligibility: JsonBlob,
    updatedBy: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.bankProgram.update({
      where: { id },
      data: {
        eligibility: eligibility as unknown as Prisma.InputJsonValue,
        updatedBy,
        version: { increment: 1 },
      },
    });
  }

  /** Every program under one catalog name with whose DBR caps it holds — for the catalog screen. */
  async dbrSourcesUnderName(
    programNameKey: string,
  ): Promise<Array<{ programCode: string; dbrSource: string | null }>> {
    return this.prisma.bankProgram.findMany({
      where: { programNameKey },
      select: { programCode: true, dbrSource: true },
      orderBy: { programCode: 'asc' },
    });
  }

  async toggleWithVersion(
    id: string,
    submittedVersion: number,
    active: boolean,
    updatedBy: string,
  ): Promise<BankProgram | null> {
    try {
      return await this.prisma.bankProgram.update({
        where: { id, version: submittedVersion },
        data: {
          active,
          updatedBy,
          version: { increment: 1 },
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        return null;
      }
      throw err;
    }
  }

  async delete(id: string): Promise<void> {
    await this.prisma.bankProgram.delete({ where: { id } });
  }

  /**
   * Count BankOffer rows referencing this program. The BankOffer model is owned
   * by the future matching feature; this method returns 0 until that model exists.
   * Implemented defensively so the FR-027 guard reads as `count > 0 → refuse`.
   */
  async countOffersReferencing(_programCode: string): Promise<number> {
    // Future: when the matching feature introduces `bank_offer`, query it here.
    // For now: zero offers exist, so delete is always permitted.
    return 0;
  }
}
