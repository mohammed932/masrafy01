/**
 * Every surrogate product offers at least one way, and every seeded program names exactly one.
 *
 * Operator decision (2026-09-06): no product is exempt from "pick exactly one way". Three
 * things make that true and each is pinned here against the REAL blueprint registry and the
 * REAL seed, not against fixtures:
 *
 *   1. A single-way product names its one way `primary` and compiles with NO `waysAre` flag —
 *      byte-identical to before the default flipped (§5.4).
 *   2. The auto cross-sell's two heads fold into ONE way whose slots are the UNION, so a program
 *      on catalog amounts inherits both terms of "the lower of".
 *   3. Every `income_surrogate` entry in `SHEET_PROGRAMS` names a way that its product actually
 *      offers — and for a one-way product, THE one. This is the guard against the seed's literal
 *      and the migration's SQL backfill drifting apart: both must say `primary`.
 */
import { describe, expect, it } from 'vitest';

import { productBlueprint, productBlueprints } from '@/bank-programs/blueprints/product-blueprints';
import { PROGRAM_NAMES } from '@/bank-programs/demo-figures/sheet-figures';
import { SHEET_PROGRAMS } from '@/bank-programs/demo-figures/sheet-programs';
import type { ProductRule } from '@/matching/pipeline/product-rule';
import { waysOfRule } from '@/matching/pipeline/product-rule-ways';
import { compileTemplate, waysOf } from '@/matching/pipeline/product-template';

const withTemplate = productBlueprints().filter((b) => b.template !== null);
const singleWay = withTemplate.filter((b) => waysOf(b.template!).length === 1);

describe('every product offers a way a program can name', () => {
  it('has eight single-way products, one combined and two exclusive — the registry as it stands', () => {
    const shapes = withTemplate.map((b) => [b.key, waysOf(b.template!).length, b.template!.waysAre]);
    // Eight single-way (the club branch ceiling joined them on 2026-10-13). The Suez Canal auto product is the second EXCLUSIVE one: a down-payment
    // way and a savings way, a bank program selling one of them — and the Green product's two
    // divisors are two COLUMNS of the savings way, carried on that way alone, rather than a
    // third way to reach the figure.
    expect(shapes.filter(([, n]) => n === 1)).toHaveLength(8);
    expect(shapes.find(([key]) => key === 'auto_loan_crosssell')?.slice(1)).toEqual([2, 'combined']);
    expect(shapes.find(([key]) => key === 'compound_owner')?.slice(1)).toEqual([5, 'exclusive']);
    expect(shapes.find(([key]) => key === 'down_payment_income')?.slice(1)).toEqual([2, 'exclusive']);
  });

  it.each(singleWay.map((b) => [b.key, b] as const))(
    '%s offers exactly one way, named `primary`, and carries no flag',
    (_key, blueprint) => {
      const rule = compileTemplate(blueprint.template!) as ProductRule;
      expect(waysOfRule(rule).map((way) => way.id)).toEqual(['primary']);
      expect(rule.waysAre).toBeUndefined();
    },
  );

  it('folds the cross-sell into one way whose slots are BOTH terms', () => {
    const rule = compileTemplate(productBlueprint('auto_loan_crosssell')!.template!) as ProductRule;
    expect(rule.waysAre).toBe('combined');
    expect(waysOfRule(rule)).toEqual([{ id: 'primary', slots: ['primary', 'alt'] }]);
  });

  it('still lists the compound guarantee’s five rivals', () => {
    const rule = compileTemplate(productBlueprint('compound_owner')!.template!) as ProductRule;
    expect(rule.waysAre).toBe('exclusive');
    expect(waysOfRule(rule)).toHaveLength(5);
  });
});

/**
 * Names the seed REUSES rather than creates. None today: `compound_owner_4` used to be left out
 * of `PROGRAM_NAMES` on the assumption it already existed, and a database built from the seeds
 * then had no name for the four compound programmes to be filed under.
 */
const PRE_EXISTING_NAMES: Readonly<Record<string, string>> = {};

describe('the seed names, for every surrogate program, a way its product offers', () => {
  const surrogate = SHEET_PROGRAMS.filter((p) => p.dto.programType === 'income_surrogate');

  it('seeds twenty-three surrogate programs and six payslip ones', () => {
    // Seventeen. The three Suez Canal auto programmes that quoted from `down_payment_income`
    // were removed with their catalog names (migration `remove_down_payment_income_programs`);
    // the four the operator created in their place under `car_buyers_program` are seeded
    // (`car-buyers-programs.ts`), so the product is sold on a database built from the seeds.
    // Nineteen since 2026-10-13: FABMISR's club programme and Crédit Agricole's standard
    // teachers programme are sold without a payslip (`club_membership`, `teachers_predefined`).
    // Twenty-three since v37.2.0: each of the four Car Buyers banks sells a New-cars and a
    // Used-cars programme (`car-buyers-programs.ts`), four more.
    expect(surrogate).toHaveLength(23);
    // Two, plus Credit Agricole's three auto programmes — New Car, Used Car and Electric
    // Vehicle. Payslip, so they hold no way and no product: their deposit tiers live in the
    // programme's OWN financed-share grid rather than a product's plan tables, which is what
    // a bank selling one card of its own looks like next to Suez Canal's shared product.
    // Six since 2026-11-22: ADIB's used-car card (`adib-programs.ts`), its rate table keyed
    // on the deposit, the term and the insurance answer.
    expect(SHEET_PROGRAMS.length - surrogate.length).toBe(6);
  });

  it.each(surrogate.map((p) => [p.programCode, p] as const))(
    '%s names a way of the product behind its catalog name',
    (_code, program) => {
      const productKey =
        PROGRAM_NAMES.find((n) => n.key === program.dto.programNameKey)?.productKey ??
        PRE_EXISTING_NAMES[program.dto.programNameKey];
      expect(productKey, `no product known for ${program.dto.programNameKey}`).toBeDefined();
      const blueprint = productBlueprint(productKey!);
      expect(blueprint?.template, `no template for ${productKey}`).toBeTruthy();
      const ways = waysOfRule(compileTemplate(blueprint!.template!) as ProductRule);
      const wayId = program.dto.incomeAssumption.wayId;
      expect(wayId, `${program.programCode} names no way`).toBeDefined();
      expect(ways.map((way) => way.id)).toContain(wayId);
      // For a one-way product the literal and the migration's backfill must agree on THE way.
      if (ways.length === 1) expect(wayId).toBe(ways[0]!.id);
    },
  );

  it('leaves every payslip program without a way — the rule is scoped to surrogate products', () => {
    for (const program of SHEET_PROGRAMS) {
      if (program.dto.programType !== 'income_surrogate') {
        expect(program.dto.incomeAssumption.wayId).toBeUndefined();
      }
    }
  });
});
