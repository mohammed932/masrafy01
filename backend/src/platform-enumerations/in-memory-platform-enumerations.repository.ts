import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { LoanCategory } from '@prisma/client';
import type { CatalogIncomeRules } from '@/matching/pipeline/income-rule-inherit';
import type { IScoreTiers } from '@/matching/pipeline/iscore';
import type { QuestionLockScope } from '@/questionnaire/validation/question-scope';
import {
  EnumerationMember,
  EnumerationType,
  PlatformEnumerationsRepository,
  type EnumerationTypeDefinition,
  type EnumerationTypeDefinitions,
  type SurrogateFactBinding,
} from './platform-enumerations.repository';

/**
 * In-memory stub for feature 002 (research.md R4).
 * Seeds the initial enumeration members at boot. Feature 003 will replace
 * this implementation with a Postgres-backed registry behind the same interface.
 *
 * Fail-fast contract: if ANY required enumeration type is empty at boot, throw.
 * Mirrors the eventual registry's fail-closed behaviour (FR-010 ENUMERATION_REGISTRY_UNAVAILABLE).
 */
@Injectable()
export class InMemoryPlatformEnumerationsRepository
  extends PlatformEnumerationsRepository
  implements OnModuleInit
{
  private readonly logger = new Logger(InMemoryPlatformEnumerationsRepository.name);
  private readonly members: Map<string, Map<string, EnumerationMember>> = new Map();

  onModuleInit(): void {
    this.seed();
    this.verify();
    this.logger.log(
      `PlatformEnumerations stub loaded with ${this.totalMemberCount()} members across ${this.members.size} types`,
    );
  }

  async isAvailable(): Promise<boolean> {
    return this.members.size > 0;
  }

  async isActiveMember(type: string, key: string): Promise<boolean> {
    const member = this.members.get(type)?.get(key);
    return Boolean(member?.active && !member.deprecated);
  }

  async isDeprecatedMember(type: string, key: string): Promise<boolean> {
    return this.members.get(type)?.get(key)?.deprecated === true;
  }

  async getActiveMembers(type: string): Promise<EnumerationMember[]> {
    const all = this.members.get(type);
    if (!all) {
      return [];
    }
    return Array.from(all.values()).filter((m) => m.active && !m.deprecated);
  }

  /**
   * This stub seeds none of the categorised types, so the set is always empty.
   * Note that on a categorised type empty means PARKED, so a caller enforcing
   * assignment would reject everything here — which is moot: nothing wires this
   * class up (it is feature-002 scaffolding kept for reference).
   */
  async memberCategories(): Promise<LoanCategory[]> {
    return [];
  }

  /**
   * This stub seeds no `surrogate_fact` members, so no rule can be keyed by a fact
   * here. Empty is the honest answer AND the safe one: the resolver reads a missing
   * fact as `rule_unconfigured`, never as a zero income.
   */
  async surrogateFactRegistry(): Promise<SurrogateFactBinding[]> {
    return [];
  }

  /** No questions in this stub, so no fact table can name a valid key. */
  async questionOptionCodes(): Promise<string[]> {
    return [];
  }

  /**
   * This stub seeds no catalog income rules and no surrogate products. Empty means
   * every program that inherits resolves to `rule_unconfigured` — a stated reason —
   * rather than to a figure this stub invented.
   *
   * Nothing to resolve, so no product link is walked here. If this stub ever seeds a
   * catalog name, it must resolve `surrogateProductKey` the way the Postgres repository
   * does — including the switched-off case, which resolves to a `withheld` marker rather
   * than to an absent rule — or a linked name will silently read as ruleless. It must also
   * carry the product's `tenorDefaults` onto the resolution, or a program that states no
   * duration of its own reads as having none at all rather than as inheriting one.
   */
  async programNameIncomeRules(): Promise<CatalogIncomeRules> {
    return new Map();
  }

  /** No I-Score classes in this stub: every program quotes at the neutral 100%. */
  async platformIScoreTiers(): Promise<IScoreTiers | undefined> {
    return undefined;
  }

  /**
   * This stub seeds no catalog names, so nothing can be linked to a product and the
   * retire refusal it backs never fires. Empty, not a throw: an empty list is the true
   * answer here, whereas a throw would make the stub refuse a retire it has no opinion on.
   */
  async programNamesLinkedTo(): Promise<string[]> {
    return [];
  }

  /**
   * Empty, not a throw: a rule that asks for a value's parent and is handed nothing
   * reports `no_matching_row` — a stated reason — which is the honest answer for a stub
   * registry that files nothing under a parent.
   */
  /**
   * The program axis is OFF in the stub, always: its inputs are derived from `bank_program` rows
   * and the ask table, and this stub holds neither — it exists to serve the ENGINE. `null` is the
   * answer the real repository gives an unknown name: the baseline is served (the fixed questions
   * and the money core), and nothing is invented.
   */
  async narrowingScopeFor(): Promise<null> {
    return null;
  }

  /** No registry, no programmes: only the engine's own inputs and the fixed set lock. */
  async questionLockScopeFor(): Promise<QuestionLockScope> {
    return { incomeProof: true, incomeSurrogate: false };
  }

  async platformQuestionCodes(): Promise<readonly string[]> {
    return [];
  }

  /** No programmes in this stub, so nothing is offered and the contract has no path to walk. */
  async offeredProgramFlows(): Promise<
    readonly { category: LoanCategory; programNameKey: string | null }[]
  > {
    return [];
  }

  async questionAdditions(): Promise<readonly string[]> {
    return [];
  }

  async replaceQuestionAdditions(): Promise<null> {
    return null;
  }

  async productParentKeyMaps(): Promise<Map<string, Record<string, string>>> {
    return new Map();
  }

  async productParentKeys(): Promise<Record<string, string>> {
    return {};
  }

  async setProductParentKeys(): Promise<number> {
    throw new Error('setProductParentKeys: not supported by the in-memory repository');
  }

  async questionOrder(): Promise<readonly string[]> {
    return [];
  }

  async replaceQuestionOrder(): Promise<null> {
    return null;
  }

  async askScopedQuestionCodes(): Promise<readonly string[]> {
    return [];
  }

  async enumerationParentKeys(): Promise<Readonly<Record<string, string>>> {
    return {};
  }

  /**
   * This stub is READ-only and seeds no catalog names, so the income-rule endpoints
   * are unreachable against it. Throwing beats returning a plausible empty row: a
   * silent `null` would be read as "the name does not exist" and answered with an
   * `UNKNOWN` the operator cannot act on.
   */
  async findProgramName(): Promise<never> {
    throw new Error('in-memory enumeration registry has no catalog program names');
  }

  async setProgramNameIncomeRule(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** No archetypes in this stub, exactly as there are no catalog names. */
  async findSurrogateProduct(): Promise<never> {
    throw new Error('in-memory enumeration registry has no surrogate products');
  }

  async setSurrogateProductIncomeRule(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the rule write above. */
  async setSurrogateProductCapDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the cap-defaults write above. */
  async setSurrogateProductDbrDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  async setProgramNameDbrDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the two writes above. */
  async setSurrogateProductTenorDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the three writes above. */
  async setSurrogateProductPlanDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the four writes above. */
  async setSurrogateProductLoanAmountDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the five writes above. */
  async setSurrogateProductIScoreDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Read-only stub, exactly as the six writes above. */
  async setSurrogateProductRateDefaults(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /**
   * Empty, not a throw, for the same reason `programFigureKeysUnderProduct` below is: it
   * backs a REFUSAL, and "no program is reading this product's duration" is the true answer
   * in a registry holding no programs. A throw would turn a safety check into an outage on
   * the fallback path.
   */
  async programsInheritingTenor(): Promise<string[]> {
    return [];
  }

  /** Empty, not a throw — see `programsInheritingTenor` directly above. */
  async programsInheritingLoanAmounts(): Promise<string[]> {
    return [];
  }

  /** Empty, not a throw — see `programsInheritingTenor` above. */
  async programsInheritingRate(): Promise<string[]> {
    return [];
  }

  /**
   * Empty, not a throw — see `programsInheritingTenor` above. It backs no refusal, only the
   * product screen's reach line, and "no program reads these tiers" is the true answer in a
   * registry holding no programs.
   */
  async programsInheritingIScoreTiers(): Promise<string[]> {
    return [];
  }

  /**
   * Empty, not a throw: "which programs have typed figures under this product" has a true
   * answer in a registry with no programs, and it backs a REFUSAL — a throw here would turn
   * a safety check into an outage on the fallback path.
   */
  async programFigureKeysUnderProduct(): Promise<[]> {
    return [];
  }

  /**
   * Empty, not a throw — unlike the two above. A LIST of products is a question with a
   * true answer here ("none"), whereas reading or writing a specific one is a request
   * this stub cannot honour and must not appear to.
   */
  async listSurrogateProducts(): Promise<[]> {
    return [];
  }

  /** No bank programs in this stub, so no name is read by one. */
  async programsUnderName(): Promise<[]> {
    return [];
  }

  /**
   * No catalog names in this stub, so nothing resolves. An EMPTY map, never a map of keys
   * to themselves: the caller's own fallback already renders the key, and inventing labels
   * here would make the stub look like it knows names it does not have.
   */
  async programNameLabels(): Promise<Map<string, { labelEn: string; labelAr: string }>> {
    return new Map();
  }

  /** Read-only stub, exactly as `setProgramNameIncomeRule` above. */
  async setParentKeysBulk(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  /** Nothing in this stub carries a parent, so nothing is filed under one. */
  async countChildren(): Promise<number> {
    return 0;
  }

  /**
   * The KINDS this stub holds, derived from the members it seeded rather than restated.
   *
   * Deriving rather than listing keeps the two in step by construction: a type added to
   * `seed()` gets a definition for free, and one removed cannot leave a definition behind.
   * Every kind reads as no parent axis and not deletable, which is what the stub already
   * behaves like — `setParentKeysBulk` throws and there is no delete path at all.
   */
  async typeDefinitions(): Promise<EnumerationTypeDefinitions> {
    const defs = new Map<string, EnumerationTypeDefinition>();
    let sortOrder = 0;
    for (const type of this.members.keys()) {
      sortOrder += 10;
      defs.set(type, {
        key: type,
        labelAr: type,
        labelEn: type,
        descriptionAr: null,
        descriptionEn: null,
        icon: null,
        exampleAr: null,
        exampleEn: null,
        parentTypeKey: null,
        fallbackParentKey: null,
        deletable: false,
        onValuesRail: true,
        surrogateProductKey: null,
        mirrorQuestionId: null,
        systemOnly: true,
        active: true,
        sortOrder,
      });
    }
    return defs;
  }

  async insertTypeDefinition(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  async updateTypeDefinition(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  async deleteTypeDefinition(): Promise<never> {
    throw new Error('in-memory enumeration registry is read-only');
  }

  async countRowsOfType(type: string): Promise<number> {
    return this.members.get(type)?.size ?? 0;
  }

  private add(type: EnumerationType, key: string, labelAr: string, labelEn: string): void {
    let bucket = this.members.get(type);
    if (!bucket) {
      bucket = new Map();
      this.members.set(type, bucket);
    }
    bucket.set(key, {
      type,
      key,
      labelAr,
      labelEn,
      parentKey: null,
      active: true,
      deprecated: false,
      categories: [],
    });
  }

  private totalMemberCount(): number {
    let n = 0;
    for (const bucket of this.members.values()) {
      n += bucket.size;
    }
    return n;
  }

  private seed(): void {
    // transfer types — the four an applicant can actually answer. Bank-internal
    // payroll grades (Cat-A/B/C) were dropped: nothing could ever produce them.
    this.add('transfer_type', 'payroll', 'تحويل راتب', 'Payroll');
    this.add(
      'transfer_type',
      'salary_transfer_letter',
      'خطاب تحويل راتب',
      'Salary Transfer Letter',
    );
    this.add('transfer_type', 'income_transfer_letter', 'خطاب تحويل دخل', 'Income Transfer Letter');
    this.add('transfer_type', 'none', 'بدون تحويل راتب', 'No salary transfer');

    // employment types — the applicant answers a DETAILED key; bank programs
    // underwrite in the coarse buckets `salaried` / `self_employed` / `retired`.
    // `coarseEmploymentType()` bridges the two at match time.
    this.add('employment_type', 'salaried', 'موظف', 'Salaried');
    this.add('employment_type', 'self_employed', 'صاحب عمل حر', 'Self-Employed');
    this.add('employment_type', 'government_employee', 'موظف حكومي', 'Government employee');
    this.add('employment_type', 'private_employee', 'موظف قطاع خاص', 'Private-sector employee');
    this.add('employment_type', 'business_owner', 'صاحب عمل', 'Business owner');
    this.add('employment_type', 'freelancer', 'مستقل', 'Freelancer');
    this.add('employment_type', 'retired', 'متقاعد', 'Retired');

    // property types (mortgage / compound)
    this.add('property_type', 'apartment', 'شقة', 'Apartment');
    this.add('property_type', 'twin_house', 'توين هاوس', 'Twin House');
    this.add('property_type', 'villa', 'فيلا', 'Villa');

    // professor ranks
    this.add('professor_rank', 'lecturer', 'مدرس', 'Lecturer');
    this.add('professor_rank', 'assistant_professor', 'أستاذ مساعد', 'Assistant Professor');
    this.add('professor_rank', 'professor', 'أستاذ', 'Professor');

    // military grades (placeholder — operator can expand)
    this.add('military_grade', 'officer', 'ضابط', 'Officer');
    this.add('military_grade', 'senior_officer', 'ضابط أقدم', 'Senior Officer');
    this.add('military_grade', 'general', 'لواء', 'General');

    // product categories — Constitution v1.7.0 / Principle II strict scope-lock:
    // ONLY the four constitution-allowed retail loan categories. Adjacent
    // non-loan products (wealth, clubs) and cross-sell SKUs are intentionally
    // excluded per operator decision (see migration
    // 20260526110000_wipe_non_loan_product_categories).
    this.add('product_category', 'personal', 'قرض شخصي', 'Personal');
    this.add('product_category', 'mortgage', 'قرض عقاري', 'Mortgage');
    this.add('product_category', 'car', 'قرض سيارة', 'Car');
    this.add('product_category', 'business', 'قرض الأعمال', 'Business');

    // company types (Bankers program)
    this.add('company_type', 'commercial_bank', 'بنك تجاري', 'Commercial Bank');
    this.add('company_type', 'public_bank', 'بنك حكومي', 'Public Bank');

    // required documents
    // The National ID is its two sides only — mirrors `20260602120100_seed_national_id_doc_types`
    // and `20261222100000_national_id_front_back_only`, which deleted the single `national_id`.
    this.add(
      'required_document',
      'NATIONAL_ID_FRONT',
      'بطاقة الرقم القومي - الوجه الأمامي',
      'National ID - Front',
    );
    this.add(
      'required_document',
      'NATIONAL_ID_BACK',
      'بطاقة الرقم القومي - الوجه الخلفي',
      'National ID - Back',
    );
    this.add('required_document', 'salary_certificate', 'شهادة راتب', 'Salary Certificate');
    this.add('required_document', 'hr_letter', 'خطاب موارد بشرية', 'HR Letter');
    this.add('required_document', 'bank_statement', 'كشف حساب بنكي', 'Bank Statement');
    this.add('required_document', 'commercial_register', 'سجل تجاري', 'Commercial Register');
    this.add('required_document', 'tax_card', 'بطاقة ضريبية', 'Tax Card');
    this.add('required_document', 'utility_bill', 'إيصال مرافق', 'Utility Bill');
    this.add('required_document', 'property_deed', 'سند ملكية', 'Property Deed');
    // Mirrors migration `20260905090100_doctor_documents`. Kept in step deliberately: a
    // program naming a key this stub does not hold is refused by `validateAgainstRegistry`
    // in exactly the tests that use the stub.
    this.add('required_document', 'syndicate_card', 'كارنيه النقابة', 'Syndicate ID card');
    this.add(
      'required_document',
      'medical_facility_licence',
      'رخصة تشغيل منشأة طبية',
      'Medical facility operating licence',
    );
    this.add(
      'required_document',
      'professional_practice_certificate',
      'شهادة مزاولة المهنة',
      'Certificate of professional practice',
    );
    // Mirrors migration `20260908120100_scb_auto_documents` — the four Suez Canal auto sheets
    // ask for these, and the stub must hold them or the seven SCB programs are refused here
    // while saving cleanly against a real database.
    this.add('required_document', 'price_quotation', 'عرض سعر السيارة', 'Price quotation');
    this.add(
      'required_document',
      'down_payment_receipt',
      'إيصال الدفعة المقدمة',
      'Down payment receipt',
    );
    this.add(
      'required_document',
      'home_ownership_contract',
      'عقد ملكية الوحدة',
      'Home ownership contract',
    );
    this.add('required_document', 'proforma_invoice', 'فاتورة مبدئية', 'Proforma invoice');
    // Mirrors migration `20260912090100_car_insurance_document`. Same reason as the four
    // above: a programme naming a key this stub does not hold is refused here while saving
    // cleanly against a real database.
    this.add(
      'required_document',
      'car_insurance_policy',
      'وثيقة تأمين السيارة',
      'Car insurance policy',
    );
  }

  private verify(): void {
    const required: EnumerationType[] = [
      'transfer_type',
      'employment_type',
      'product_category',
      'required_document',
    ];
    for (const t of required) {
      const bucket = this.members.get(t);
      if (!bucket || bucket.size === 0) {
        throw new Error(
          `PlatformEnumerations stub failed to seed required type '${t}'. ` +
            `This violates the fail-fast contract from research.md R4.`,
        );
      }
    }
  }
}
