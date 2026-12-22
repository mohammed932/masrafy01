import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { ok, okPaginated } from '../common/pagination/paginated.response.dto';
import { CreateBankProgramDto } from './dto/create-bank-program.dto';
import { UpdateBankProgramDto } from './dto/update-bank-program.dto';
import { ToggleBankProgramDto } from './dto/toggle-bank-program.dto';
import { ListBankProgramsQuery } from './dto/list-bank-programs.query';
import { DuplicateBankProgramDto } from './dto/duplicate-bank-program.dto';
import { IncomeRuleCheckDto, IncomeRuleDraftCheckDto } from './dto/income-rule-check.dto';
import {
  SetProgramNameIncomeRuleDto,
  SetSurrogateProductActiveDto,
  SetSurrogateProductCapDefaultsDto,
  SetSurrogateProductLoanAmountDefaultsDto,
  SetSurrogateProductRateDefaultsDto,
  SetSurrogateProductIScoreDefaultsDto,
  SetSurrogateProductTenorDefaultsDto,
  SetSurrogateProductDbrDefaultsDto,
  SetSurrogateProductPlanDefaultsDto,
  SetSurrogateProductTemplateDto,
} from './dto/program-name-income-rule.dto';
import { BankProgramsService } from './bank-programs.service';
import { BlueprintService } from './blueprints/blueprint.service';
import { ProductAsksService } from './asks/product-asks.service';
import { AttachProductAskDto } from './dto/product-asks.dto';
import { SurrogateProductLifecycleService } from './products/surrogate-product-lifecycle.service';
import {
  CheckSurrogateProductDto,
  CreateSurrogateProductDto,
  RenameSurrogateProductDto,
  SetProductGroupsDto,
} from './products/surrogate-product-lifecycle.dto';
import { QuestionFactLinkService } from './asks/question-fact-link.service';
import { LinkQuestionFactDto } from './dto/question-facts.dto';
import { BankProgramNotFoundException } from '../common/errors/domain.exceptions';

interface ActorCtx {
  id: string;
  sourceIp: string | null;
}

@ApiTags('bank-programs-admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/bank-programs')
export class BankProgramsController {
  constructor(
    private readonly service: BankProgramsService,
    private readonly blueprints: BlueprintService,
    private readonly asks: ProductAsksService,
    private readonly lifecycle: SurrogateProductLifecycleService,
    private readonly questionFacts: QuestionFactLinkService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List bank programs (paginated, filterable, searchable)' })
  @ApiResponse({ status: 200, description: 'Paginated list of bank programs.' })
  async list(@Query() query: ListBankProgramsQuery) {
    const result = await this.service.list(query);
    return okPaginated(
      result.rows,
      result.pagination.page,
      result.pagination.pageSize,
      result.pagination.totalCount,
    );
  }

  /**
   * The surrogate-product library — the pre-defined no-payslip products a catalog name
   * links to.
   *
   * On THIS controller, beside the program-name pair above and for the identical reason:
   * everything that decides whether a calculation is acceptable lives in this module, and
   * moving the check into `platform-enumerations` would make the two circular. The rows
   * are enumerations; the RULES on them are bank-program machinery.
   *
   * DECLARED BEFORE `@Get(':programCode')`, and it has to be. Nest matches in
   * declaration order and `:programCode` is a single segment, so below it every request
   * for `surrogate-products` resolves as a bank program with that code and comes back
   * `BANK_PROGRAM_NOT_FOUND` — which is what it did. The `program-names/...` routes
   * escape this only by being three segments deep.
   */
  @Get('surrogate-products')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: 'Every surrogate product, with the proof it reads and the names that sell it',
  })
  async listSurrogateProducts() {
    return ok(await this.service.listSurrogateProducts());
  }

  /**
   * The starter shapes an operator picks from when creating a product.
   *
   * SHAPES ONLY — no labels, no examples, no figures. The admin names them from its own
   * dictionary in both locales; an English label on this response would be English on the
   * wire (Principle III / A2).
   *
   * Declared before `surrogate-products/:key` for the reason the whole block is declared
   * before `:programCode`: a single-segment param below it would swallow this path.
   */
  @Get('surrogate-product-templates')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: 'The starter shapes for a no-payslip product' })
  listSurrogateProductTemplates() {
    return ok(this.service.surrogateProductTemplateStarters());
  }

  /**
   * The predefined products — one entry per product, with what each would have to CREATE.
   *
   * Declared with the rest of the `surrogate-product*` block and before
   * `surrogate-products/:key`, for the reason that block states: a single-segment param
   * below would swallow this path.
   */
  @Get('product-blueprints')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: 'The predefined no-payslip products, and what each one still needs set up',
    description:
      'Structure and existence only. The product names are the DEFAULT for the name box; ' +
      "every other word an operator reads is the admin bundle's, keyed by these keys.",
  })
  async listProductBlueprints() {
    return ok(await this.blueprints.list());
  }

  @Get('surrogate-products/:key/template')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: 'The friendly form behind a product, and what it compiles to',
    description:
      'Returns `advanced: true` rather than an error when the calculation was authored ' +
      'through the raw step editor: the screen has to SAY that, and a refusal on a read ' +
      'would leave it with nothing to say it about.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  async getSurrogateProductTemplate(@Param('key') key: string) {
    return ok(await this.service.getSurrogateProductTemplate(key));
  }

  @Post('surrogate-products/:key/template/preview')
  @HttpCode(200)
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: 'What the friendly form would compile to — nothing is saved',
    description:
      'The step list a save of this form would produce, carrying the figures sent (or the ' +
      'stored ones) pruned to the steps it still has. The product page reads it after every ' +
      'change so the figure boxes match the form before Save.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({ status: 422, description: 'PRODUCT_TEMPLATE_INVALID' })
  async previewSurrogateProductTemplate(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductTemplateDto,
  ) {
    return ok(await this.service.previewSurrogateProductTemplate(key, body));
  }

  @Put('surrogate-products/:key/template')
  @Roles('super_admin')
  @ApiOperation({
    summary: 'Save the friendly form, and the calculation it compiles to',
    description:
      'The form and the compiled rule are written in one statement, so they cannot drift. ' +
      'Refused when recompiling would orphan figures a bank has already typed — the ' +
      'refusal names those programs.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({ status: 409, description: 'PRODUCT_TEMPLATE_ORPHANS_FIGURES' })
  @ApiResponse({
    status: 422,
    description:
      'PRODUCT_TEMPLATE_INVALID — the form itself. Plus every rule code the raw path ' +
      'raises, because the compiled rule goes through the same validation.',
  })
  async setSurrogateProductTemplate(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductTemplateDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.service.setSurrogateProductTemplate(key, body, this.actor(user, req)));
  }

  @Get('surrogate-products/:key')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: "One surrogate product's calculation, and every bank program reachable through it",
    description:
      'The reachability walk (product → catalog names → bank programs) is what makes ' +
      '"who is affected if I change this" answerable BEFORE the operator changes it.',
  })
  @ApiResponse({ status: 404, description: 'PROGRAM_NAME_KEY_UNKNOWN' })
  async getSurrogateProduct(@Param('key') key: string) {
    return ok(await this.service.getSurrogateProduct(key));
  }

  @Put('surrogate-products/:key/income-rule')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's calculation",
    description:
      'Reaches every catalog name linked to this product, and every bank program under ' +
      'those names that takes catalog amounts. A figures-only write keeps the stored ' +
      'structure, so the screen can save an edited table without re-posting a step list ' +
      'it merely rendered.',
  })
  @ApiResponse({ status: 404, description: 'PROGRAM_NAME_KEY_UNKNOWN' })
  @ApiResponse({
    status: 422,
    description:
      'PRODUCT_RULE_INVALID | INCOME_RULE_EMPTY | INCOME_RULE_INCOME_INVALID | ' +
      'INCOME_RULE_DUPLICATE_KEY | INCOME_RULE_UNKNOWN_KEY | INCOME_RULE_BANDS_INVALID | ' +
      'INCOME_RULE_DBR_OVERRIDE_INVALID | INCOME_RULE_FACT_UNAVAILABLE | ' +
      'VALUE_SOURCE_PATH_UNKNOWN | VALUE_SOURCE_VALUE_INVALID — the same rule codes a ' +
      "bank program's own save raises.",
  })
  async setSurrogateProductIncomeRule(
    @Param('key') key: string,
    @Body() body: SetProgramNameIncomeRuleDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.service.setSurrogateProductIncomeRule(key, body, this.actor(user, req)));
  }

  @Put('surrogate-products/:key/cap-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's default maximum-loan amounts",
    description:
      'AMOUNTS ONLY. The grid — which answer keys the rows, which keys the columns, and ' +
      'what happens to an applicant with no row — comes from the product blueprint and is ' +
      'resolved on every read, so a row keyed outside it is refused here. An empty `rows` ' +
      'clears the defaults. A program takes these once, when it is created, and stores its ' +
      'own copy: editing them moves no program that has already saved.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 422,
    description:
      'SURROGATE_PRODUCT_NO_CAP — this product declares no maximum-loan grid. Plus ' +
      "MAX_LOAN_BY_FACT_INVALID, the same code a bank program's own table raises, with " +
      '`cap_row_not_declared` for a row outside the declared grid.',
  })
  async setSurrogateProductCapDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductCapDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.service.setSurrogateProductCapDefaults(key, body, this.actor(user, req)));
  }

  @Put('surrogate-products/:key/dbr-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's debt-burden caps",
    description:
      'The flat DBR cap (required) and one cap per kind of applicant (salaried / ' +
      'self_employed / retired) for every bank program selling this product. MIRRORED ' +
      "(v37.7.0): each program under a linked name that follows the catalog (`dbrSource = " +
      "'catalog'`) is rewritten to these figures in the same save, so a change moves their " +
      'live quotes; a program on its own figures is never written.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_FAILED — a cap outside (0, 100] or an unknown kind of applicant.',
  })
  async setSurrogateProductDbrDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductDbrDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.service.setSurrogateProductDbrDefaults(key, body, this.actor(user, req)));
  }

  /**
   * Declared with the rest of the `surrogate-products` block and BEFORE `@Get(':programCode')`,
   * for the reason the whole block states: a single-segment param route would otherwise
   * swallow these.
   */
  @Put('surrogate-products/:key/tenor-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's default loan duration",
    description:
      'The months every bank program under this product falls back to when it states none ' +
      'of its own. INHERITED, not copied: a change here moves every one of them, unlike the ' +
      'cap defaults beside it. A bank that states its own duration always wins. `tenor: ' +
      'null` clears it, and that is the one refusal — clearing leaves an inheriting program ' +
      'with no term at all, and a loan with no term cannot be priced.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'SURROGATE_PRODUCT_TENOR_IN_USE — the clear was refused because bank programs are ' +
      'reading this duration. Meta carries `count` and `programCodes`.',
  })
  @ApiResponse({
    status: 422,
    description:
      'PROGRAM_RANGE_INVALID — the minimum is above the maximum (`meta.field` is ' +
      '`tenorDefaults`).',
  })
  async setSurrogateProductTenorDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductTenorDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(
      await this.service.setSurrogateProductTenorDefaults(key, body, this.actor(user, req)),
    );
  }

  /**
   * Declared in the same block and before `@Get(':programCode')`, for the same reason.
   */
  @Put('surrogate-products/:key/iscore-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's default I-Score tiers",
    description:
      'The share of the worked-out figure every bank program under this product counts at ' +
      'each bureau score, when it states no table of its own. INHERITED, not copied, ' +
      'exactly as the duration beside it: a change here moves every one of them, and a bank ' +
      'that scores differently states its own and wins — including a flat 100% table, which ' +
      'is how it opts out. `tiers: null` clears them, and there is NO refusal for that: ' +
      'cleared tiers leave a program multiplying by 100%, which is a priceable quote.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 422,
    description:
      'INCOME_RULE_BANDS_INVALID — the tiers must start at 0, leave the top range open and ' +
      'have no gap or overlap (`meta.reason` is `first_band_not_zero`, `last_band_not_open`, ' +
      '`gap`, `overlap`, `unordered` or `edge_not_decimal`). INCOME_RULE_EMPTY when the ' +
      'table is present but has no rows — send `null` to clear it instead.',
  })
  async setSurrogateProductIScoreDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductIScoreDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(
      await this.service.setSurrogateProductIScoreDefaults(key, body, this.actor(user, req)),
    );
  }

  /**
   * Declared in the same block and before `@Get(':programCode')`, for the same reason.
   */
  @Put('surrogate-products/:key/loan-amount-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's default loan size",
    description:
      'The floor and ceiling every bank program under this product falls back to when it ' +
      'states none of its own. INHERITED, not copied, exactly as the duration beside it: a ' +
      'change here moves every one of them, and a bank that states its own always wins. ' +
      '`loanAmounts: null` clears it, and that is the one refusal — clearing leaves an ' +
      'inheriting program with no size at all, and a loan with no size cannot be quoted.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'SURROGATE_PRODUCT_LOAN_AMOUNTS_IN_USE — the clear was refused because bank programs ' +
      'are reading these amounts. Meta carries `count` and `programCodes`.',
  })
  @ApiResponse({
    status: 422,
    description:
      'PROGRAM_RANGE_INVALID — the minimum is above the maximum, or the maximum is zero ' +
      '(`meta.field` is `loanAmountDefaults`).',
  })
  async setSurrogateProductLoanAmountDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductLoanAmountDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(
      await this.service.setSurrogateProductLoanAmountDefaults(key, body, this.actor(user, req)),
    );
  }

  /**
   * Declared in the same block and before `@Get(':programCode')`, for the same reason.
   */
  @Put('surrogate-products/:key/rate-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's default interest rate",
    description:
      'The price every bank program under this product quotes when it states none of its ' +
      'own — the rate, the basis it is charged on, and the variable-rate disclosure, as ONE ' +
      'statement. INHERITED, not copied, exactly as the duration and the size beside it: a ' +
      'change here re-prices every one of them, and a bank that prices differently states ' +
      'its own and wins. Since the bank-program wizard stopped asking for a rate, this is ' +
      'where a price is typed. `rate: null` clears it, and that is the one refusal — ' +
      'clearing leaves an inheriting program with no price at all.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'SURROGATE_PRODUCT_RATE_IN_USE — the clear was refused because bank programs are ' +
      'priced at this rate. Meta carries `count` and `programCodes`.',
  })
  @ApiResponse({
    status: 422,
    description:
      'INVALID_VARIABLE_RATE_CONFIGURATION — a variable rate with no effective figure, or a ' +
      'fixed one carrying both (`meta.field` is `baseRate` or `currentEffectiveRate`). The ' +
      "same rule, and the same code, a bank program's own pricing is held to.",
  })
  async setSurrogateProductRateDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductRateDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.service.setSurrogateProductRateDefaults(key, body, this.actor(user, req)));
  }

  /**
   * Declared in the same block and before `@Get(':programCode')`, for the same reason.
   */
  @Put('surrogate-products/:key/plan-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a surrogate product's default plan tables",
    description:
      'The rate, the longest term, the financed share and the floor every bank program that ' +
      'opted in falls back to, each keyed by the share the applicant puts down. INHERITED, ' +
      'but only by a program whose `plansSource` is `product` — a blank grid on a program ' +
      'already means "this bank does not price by that", so absence is never read as ' +
      'consent. `plans: null` clears them, and unlike the duration beside it that is NOT ' +
      'refused: a cleared table leaves each program on its own rate, floor and share, all ' +
      'of which still exist, so nothing stops quoting.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 422,
    description:
      'FACT_GRID_INVALID — a grid names a fact the registry cannot serve, a key the bound ' +
      "question does not carry, or a figure outside its slot's value kind (`meta.fieldPath` " +
      'is `planDefaults.<slot>`).',
  })
  async setSurrogateProductPlanDefaults(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductPlanDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.service.setSurrogateProductPlanDefaults(key, body, this.actor(user, req)));
  }

  /**
   * Switch a surrogate product ON or OFF — the operator's ONE lifecycle action on a product.
   *
   * Products are not created or deleted from the admin any more: the eleven predefined ones
   * are put in by `npm run seed:blueprints`, and what an operator decides is which of them
   * this platform sells.
   *
   * OFF STOPS IT BEING USED ANYWHERE, including by catalog names already linked to it. Every
   * bank program reachable through those names comes back LISTED, carrying
   * `SURROGATE_PRODUCT_RETIRED` instead of figures — a stated reason, never a program
   * silently dropped from the shortlist (A33). It takes effect on the very next quote:
   * `programNameIncomeRules()` is uncached by contract.
   *
   * The consequence is stated on the screen BEFORE the operator confirms, against the list
   * of affected names and program codes this controller's `GET :key` already returns. There
   * is no 409 to hit — the refusal that used to block this (`SURROGATE_PRODUCT_IN_USE`) is
   * gone, because a linked name is the normal state and a product that can never be switched
   * off would be the result.
   *
   * DELEGATES to `PlatformEnumerationsAdminService.update`, so the audit event, the cache
   * invalidation and the remaining retire guards stay one implementation.
   *
   * `active` ONLY, never `deprecate`: `updateById` clears `deprecatedAt` on neither, so a
   * deprecated product could never be switched back on. Deprecation stays where it is, on
   * the generic enumerations endpoint.
   *
   * Two consequences worth knowing, both stated rather than papered over:
   *   · while a product is off, RE-SENDING `surrogateProductKey` for an already-linked name
   *     is refused (a link may only be made to a live product). The stored link is untouched
   *     and `setIncomeBases` never re-resolves it, so a linked name stays otherwise savable;
   *   · a cap-only product's QUESTION stops being read, because its fact is deactivated with
   *     it — so each bank's own cap table falls back to whatever that bank chose for an
   *     answer it has no row for (`onNoMatch`). For every other product the questions keep
   *     being asked: deactivating one republishes the questionnaire and cannot un-ask an
   *     answered question, and an unused question costs a screen where a withheld
   *     calculation costs a wrong loan amount.
   *
   * Declared with the other `surrogate-products` routes, BEFORE `@Get(':programCode')` — the
   * trap this controller documents at the top.
   */
  @Put('surrogate-products/:key/active')
  @Roles('super_admin')
  @ApiOperation({
    summary: 'Switch a surrogate product on or off',
    description:
      'OFF withholds the calculation from every catalog name linked to it, so their bank ' +
      'programs stop matching and report `SURROGATE_PRODUCT_RETIRED`. Issued offers are ' +
      'untouched — they carry their own frozen figures. Nothing is deleted.',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  async setSurrogateProductActive(
    @Param('key') key: string,
    @Body() body: SetSurrogateProductActiveDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(
      await this.service.setSurrogateProductActive(key, body.active, this.actor(user, req)),
    );
  }

  // --- PRODUCT LIFECYCLE (v33.0.0) ------------------------------------------
  // Create / rename / delete / test. Declared with the rest of the `surrogate-products`
  // block and BEFORE `@Post(':programCode')`, which would otherwise take the bare
  // `POST surrogate-products` as a program code.

  @Post('surrogate-products')
  @Roles('super_admin')
  @ApiOperation({
    summary: 'Create a no-payslip product — blank, from a starter, as a copy, or cap-only',
    description:
      'The key follows from the English name and never changes. The product is created OFF; ' +
      'it goes live through `PUT …/active` once it has a calculation and asks something.',
  })
  @ApiResponse({ status: 409, description: 'ENUMERATION_KEY_DUPLICATE — the name is taken' })
  @ApiResponse({ status: 422, description: 'PRODUCT_BLUEPRINT_UNKNOWN / VALIDATION_FAILED' })
  async createSurrogateProduct(
    @Body() body: CreateSurrogateProductDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.lifecycle.create(body, this.actor(user, req)));
  }

  @Put('surrogate-products/:key/labels')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Rename a no-payslip product (both locales; the key stays)' })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  async renameSurrogateProduct(
    @Param('key') key: string,
    @Body() body: RenameSurrogateProductDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    await this.lifecycle.rename(key, body, this.actor(user, req));
    return ok(await this.service.getSurrogateProduct(key));
  }

  @Get('surrogate-products/:key/groups')
  @ApiOperation({
    summary: 'A no-payslip product own classes for one value list (groups per product)',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  async surrogateProductGroups(@Param('key') key: string, @Query('valueType') valueType: string) {
    return ok(await this.lifecycle.groups(key, valueType ?? ''));
  }

  @Put('surrogate-products/:key/groups')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: 'Move values between classes for this product only; null = the shared class again',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 422,
    description: 'ENUMERATION_PARENT_UNKNOWN | ENUMERATION_PARENT_NOT_APPLICABLE',
  })
  async setSurrogateProductGroups(
    @Param('key') key: string,
    @Body() body: SetProductGroupsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.lifecycle.setGroups(key, body, this.actor(user, req)));
  }

  @Delete('surrogate-products/:key')
  @Roles('super_admin')
  @ApiOperation({
    summary: 'Delete a no-payslip product nothing quotes from',
    description:
      'Refused with `SURROGATE_PRODUCT_IN_USE` (naming the names, programs and cap programs) ' +
      'while anything uses it — switch it off instead. Facts only it read go with it; its ' +
      'questions stay in the pool.',
  })
  @ApiResponse({ status: 409, description: 'SURROGATE_PRODUCT_IN_USE' })
  async deleteSurrogateProduct(
    @Param('key') key: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.lifecycle.delete(key, this.actor(user, req)));
  }

  @Get('surrogate-products/:key/check')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: 'What the test panel asks: the answers this calculation reads' })
  async surrogateProductCheckInputs(@Param('key') key: string) {
    return ok(await this.lifecycle.checkInputs(key));
  }

  @Post('surrogate-products/:key/check')
  @Roles('super_admin', 'sales_manager')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Run sample answers through the product’s calculation and figures',
    description: 'Persists nothing. The figure before any bank’s own DBR, cap and rate.',
  })
  async checkSurrogateProduct(@Param('key') key: string, @Body() body: CheckSurrogateProductDto) {
    return ok(await this.lifecycle.check(key, body));
  }

  /**
   * WHAT THIS PRODUCT ASKS THE APPLICANT — the board step ① renders, in one response.
   *
   * The product's ask set, the WHOLE active question pool, and per ask both who else reads
   * it and whether it can be removed here. One read rather than three, and not because it
   * is fewer round trips: the three existing reads cannot be composed. The question pool
   * sits on a controller scoped to `super_admin` alone, the fact registry reaches the admin
   * through a per-session client cache that a tick cannot invalidate, and "which other
   * products read this fact" is answerable only from the ask table. Three answers that can
   * disagree about the state one click produced is exactly what this avoids.
   *
   * Declared with the rest of the `surrogate-products` block and before `:programCode`.
   */
  @Get('surrogate-products/:key/asks')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({
    summary: 'What a surrogate product asks, and every pool question it could ask',
  })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  async getProductAsks(@Param('key') key: string) {
    return ok(await this.asks.board(key));
  }

  /**
   * Tick a pool question: this product starts reading its answer.
   *
   * ADDRESSED BY THE QUESTION, because that is what the operator picked and the fact may
   * not exist yet — the detach below is addressed by the FACT, because that is what exists
   * and what the screen already renders. One address for both would force one of them to
   * name something that is not there.
   *
   * ONE COMPOSITE CALL. The server creates or joins the fact, binds it and records the ask.
   * The product's programs then ask the question on their own (`question-scope.ts`, v32.0.0);
   * nothing about the questionnaire itself changes, so nothing is published.
   *
   * REUSE FIRST. A question already answered by a fact joins THAT fact rather than minting
   * a second key over one answer, which is what makes ticking a platform fact or one a
   * blueprint already asks for a safe, non-destructive act.
   */
  @Put('surrogate-products/:key/asks/:questionCode')
  @Roles('super_admin')
  @ApiOperation({ summary: "Make a surrogate product read a pool question's answer" })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description: 'SURROGATE_FACT_AMBIGUOUS_FOR_QUESTION | SURROGATE_FACT_KEY_TAKEN',
  })
  @ApiResponse({
    status: 422,
    description:
      'SURROGATE_FACT_QUESTION_INACTIVE | SURROGATE_FACT_QUESTION_TYPE_INVALID | ' +
      'SURROGATE_FACT_KEY_RESERVED',
  })
  async attachProductAsk(
    @Param('key') key: string,
    @Param('questionCode') questionCode: string,
    @Body() body: AttachProductAskDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.asks.attach(key, questionCode, body, this.actor(user, req)));
  }

  /**
   * Untick: this product stops reading the answer.
   *
   * DETACHES ONLY. The question stays in the pool and the loan types that ask it are
   * untouched — narrowing that set belongs on `/questionnaire/categories`, where it is the
   * whole point of the surface, and doing it from here would silently stop asking a question
   * some other product reads. Nothing is published.
   *
   * The FACT ROW goes too only when nothing is left of it: no other product asks it, nothing
   * anywhere reads it, this product authored it, and it is not one of the platform's own.
   * Otherwise the row survives and only this product's ask goes.
   *
   * Idempotent: unticking an ask that is not there returns the unchanged board, because a
   * double-click must not be a 404.
   */
  @Delete('surrogate-products/:key/asks/:factKey')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Stop a surrogate product reading a fact' })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description: 'PRODUCT_ASK_READ_BY_OWN_RULE | ENUMERATION_IN_USE',
  })
  @ApiResponse({ status: 422, description: 'PRODUCT_ASK_BLUEPRINT_OWNED' })
  async detachProductAsk(
    @Param('key') key: string,
    @Param('factKey') factKey: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.asks.detach(key, factKey, this.actor(user, req)));
  }

  /**
   * "Fix all": act on every fact the engine needs for this product that is not covered —
   * tick the ones with a question, create the question for the ones without (optional, in
   * the product's loan types, shaped by how its tables read it), publish once. Facts that
   * cannot be acted on come back in `skipped` with their typed reason.
   *
   * Declared BEFORE `needed/:factKey` and `:programCode`, and it has to be.
   */
  @Put('surrogate-products/:key/needed')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Ask every fact the engine needs for a surrogate product' })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  async askAllNeeded(
    @Param('key') key: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.asks.askNeeded(key, null, this.actor(user, req)));
  }

  /**
   * "Ask it" / "Create question" on one fact the engine needs for this product.
   *
   * Addressed by the FACT, because that is what the tables and the calculation name — the
   * question may not exist yet. See `ProductAsksService.askNeeded`.
   */
  @Put('surrogate-products/:key/needed/:factKey')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Ask one fact the engine needs for a surrogate product' })
  @ApiResponse({ status: 404, description: 'SURROGATE_PRODUCT_NOT_FOUND' })
  @ApiResponse({
    status: 422,
    description: 'NEEDED_FACT_SHAPE_UNKNOWN | VALIDATION_FAILED (not needed / already covered)',
  })
  async askOneNeeded(
    @Param('key') key: string,
    @Param('factKey') factKey: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.asks.askNeeded(key, factKey, this.actor(user, req)));
  }

  /**
   * Feature 012 — what reads each question's answer, for every active pool question.
   *
   * Declared BEFORE `@Get(':programCode')`, and it has to be: Nest matches in declaration
   * order, and `question-facts` is a perfectly good programme code to a route that comes first.
   */
  @Get('question-facts')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: "What reads every question's answer (Used by)" })
  async listQuestionFacts() {
    return ok(await this.questionFacts.usage());
  }

  @Get('question-facts/:questionCode')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: "What reads one question's answer, and the figures it could answer" })
  @ApiResponse({ status: 404, description: 'QUESTION_NOT_FOUND' })
  async getQuestionFact(@Param('questionCode') questionCode: string) {
    return ok(await this.questionFacts.detail(questionCode));
  }

  /**
   * Link a question to a calculation figure. Body `{}` — the figure is the question's own
   * (reuse-first, else created under the question code); `{ factKey }` — an existing unbound
   * figure. Writes ONLY the binding (and the fact row when new); where the figure is used is
   * typed on the bank-programme or product table the screen opens next.
   */
  @Put('question-facts/:questionCode')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Make a question answer a calculation figure' })
  @ApiResponse({ status: 404, description: 'QUESTION_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'QUESTION_FACT_ALREADY_LINKED | SURROGATE_FACT_KEY_TAKEN | SURROGATE_FACT_AMBIGUOUS_FOR_QUESTION',
  })
  @ApiResponse({
    status: 422,
    description:
      'SURROGATE_FACT_SHAPE_MISMATCH | SURROGATE_FACT_KEY_RESERVED | SURROGATE_FACT_QUESTION_TYPE_INVALID',
  })
  async linkQuestionFact(
    @Param('questionCode') questionCode: string,
    @Body() body: LinkQuestionFactDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.questionFacts.link(questionCode, body.factKey, this.actor(user, req)));
  }

  /** Unlink. Refused (`ENUMERATION_IN_USE`) while anything reads the figure or a product asks it. */
  @Delete('question-facts/:questionCode')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Stop a question answering its calculation figure' })
  @ApiResponse({ status: 409, description: 'ENUMERATION_IN_USE' })
  async unlinkQuestionFact(
    @Param('questionCode') questionCode: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(await this.questionFacts.unlink(questionCode, this.actor(user, req)));
  }

  @Get(':programCode')
  @ApiOperation({ summary: "Fetch a single bank program's full configuration" })
  @ApiResponse({ status: 200, description: 'Bank program detail.' })
  @ApiResponse({ status: 404, description: 'BANK_PROGRAM_NOT_FOUND' })
  async findOne(@Param('programCode') programCode: string) {
    const program = await this.service.findOne(programCode);
    return ok(program);
  }

  @Post()
  @Roles('super_admin', 'sales_manager')
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new bank program (admin or super_admin)' })
  @ApiResponse({ status: 201, description: 'Program created.' })
  @ApiResponse({
    status: 409,
    description: 'PROGRAM_CODE_ALREADY_IN_USE | BANK_PROGRAM_NAME_TAKEN',
  })
  @ApiResponse({
    status: 422,
    description:
      'INVALID_VARIABLE_RATE_CONFIGURATION | INVALID_QUALITATIVE_REVIEW_CEILING | QUALITATIVE_REVIEW_CEILING_BELOW_BASE | DERIVATION_ARITHMETIC_MISMATCH | UNKNOWN_ENUMERATION_KEY | DEPRECATED_ENUMERATION_KEY | VALIDATION_FAILED',
  })
  @ApiResponse({ status: 503, description: 'ENUMERATION_REGISTRY_UNAVAILABLE' })
  async create(
    @Body() body: CreateBankProgramDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const program = await this.service.create(body, this.actor(user, req));
    return ok(program);
  }

  @Post(':programCode')
  @Roles('super_admin', 'sales_manager')
  async update(
    @Param('programCode') programCode: string,
    @Body() body: UpdateBankProgramDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const program = await this.service.update(programCode, body, this.actor(user, req));
    return ok(program);
  }

  /**
   * The catalog program name's income rule.
   *
   * On THIS controller, not on `admin/enumerations`, even though the row it writes is
   * an enumeration: every piece of machinery that decides whether a rule is acceptable
   * — `IncomeAssumptionConfigDto`, `validateIncomeRule`, the registry context it needs,
   * the typed 422s — lives in this module, and moving the check the other way would
   * make bank-programs and platform-enumerations circular. The audit event is still
   * `PLATFORM_ENUMERATION_UPDATED`, so the change reads where an operator looks for it.
   *
   * Addressed by the catalog KEY rather than the enumeration id: it is what a bank
   * program stores, what the catalog URL carries, and what an operator recognises.
   */
  @Get('program-names/:programNameKey/income-rule')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: "A catalog program name's income proof, figures, and who reads them" })
  @ApiResponse({ status: 404, description: 'PROGRAM_NAME_KEY_UNKNOWN' })
  async getProgramNameIncomeRule(@Param('programNameKey') programNameKey: string) {
    return ok(await this.service.getProgramNameIncomeRule(programNameKey));
  }

  @Put('program-names/:programNameKey/income-rule')
  @Roles('super_admin')
  @ApiOperation({
    summary:
      'Set what a catalog program name reads its income from, and the figures banks start from',
    description:
      'One name states ONE income proof; every surrogate program filed under it reads that one, ' +
      'and a bank may change only the AMOUNTS. `incomeRule: null` says the name states nothing ' +
      'again, which blocks the next surrogate program from being filed under it until someone ' +
      'decides. Both the proof change and the clear are refused while surrogate programs are ' +
      'still reading it — their tables are keyed by the old proof.',
  })
  @ApiResponse({ status: 404, description: 'PROGRAM_NAME_KEY_UNKNOWN' })
  @ApiResponse({
    status: 422,
    description:
      'PROGRAM_NAME_RULE_LINKED (the name takes its calculation from a surrogate product ' +
      '— edit the product instead) | ' +
      'INCOME_PROOF_IN_USE | INCOME_RULE_EMPTY | INCOME_RULE_INCOME_INVALID | ' +
      'INCOME_RULE_DUPLICATE_KEY | INCOME_RULE_UNKNOWN_KEY | INCOME_RULE_BANDS_INVALID | ' +
      'INCOME_RULE_DBR_OVERRIDE_INVALID | INCOME_RULE_FACT_UNAVAILABLE | ' +
      'VALUE_SOURCE_PATH_UNKNOWN | VALUE_SOURCE_VALUE_INVALID — the same rule codes a bank ' +
      "program's own save raises, so the catalog can never accept a table a program is then " +
      'refused for.',
  })
  async setProgramNameIncomeRule(
    @Param('programNameKey') programNameKey: string,
    @Body() body: SetProgramNameIncomeRuleDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(
      await this.service.setProgramNameIncomeRule(programNameKey, body, this.actor(user, req)),
    );
  }

  @Put('program-names/:programNameKey/dbr-defaults')
  @Roles('super_admin')
  @ApiOperation({
    summary: "Set a catalog program name's own debt-burden caps",
    description:
      'v37.7.0 — the flat DBR cap (required) and one cap per kind of applicant (salaried / ' +
      'self_employed / retired) for a name that sells no surrogate product. MIRRORED: every ' +
      "bank program under the name that follows the catalog (`dbrSource = 'catalog'`) is " +
      'rewritten to these figures in the same save, so a change moves their live quotes; a ' +
      'program on its own figures is never written.',
  })
  @ApiResponse({ status: 404, description: 'PROGRAM_NAME_KEY_UNKNOWN' })
  @ApiResponse({
    status: 422,
    description:
      "PROGRAM_NAME_RULE_LINKED — the name sells a surrogate product; that product's caps are " +
      "the catalog's. Edit the product instead.",
  })
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_FAILED — a cap outside (0, 100] or an unknown kind of applicant.',
  })
  async setProgramNameDbrDefaults(
    @Param('programNameKey') programNameKey: string,
    @Body() body: SetSurrogateProductDbrDefaultsDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    return ok(
      await this.service.setProgramNameDbrDefaults(programNameKey, body, this.actor(user, req)),
    );
  }

  @Post('income-rule/check')
  @Roles('super_admin', 'sales_manager')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Run a sample applicant against an UNSAVED program\u2019s income rule',
    description:
      'The CREATE wizard\u2019s panel. Identical to the sibling route below in every respect ' +
      'except where the program comes from: there is no saved row yet, so the draft carries the ' +
      'tenor, limits, pricing, eligibility and fees a quote reads. Same snapshot mapper, same ' +
      'validator, same quoteProgram — a draft check and a saved check cannot disagree, because ' +
      'they are one code path after the snapshot. Persists nothing (FR-029).',
  })
  @ApiResponse({ status: 200, description: 'Check result — figures, or a stated reason.' })
  @ApiResponse({
    status: 422,
    description: 'The same rule codes the save path raises, plus VALIDATION_FAILED.',
  })
  async checkIncomeRuleDraft(@Body() body: IncomeRuleDraftCheckDto) {
    return ok(await this.service.checkIncomeRuleDraft(body));
  }

  @Post(':programCode/income-rule/check')
  @Roles('super_admin', 'sales_manager')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Run a sample applicant against the ON-SCREEN income rule (persists nothing)',
    description:
      'Feature 011 / FR-026 – FR-031. The draft rule travels in the BODY so unsaved edits are ' +
      'what gets evaluated (FR-028). Nothing is written: no application, no lead, no offer ' +
      '(FR-029). Overlays the draft on the saved program snapshot and calls the SAME ' +
      'quoteProgram the matching simulator calls, which is what makes agreement with the ' +
      'simulator structural rather than asserted (FR-030 / SC-007). A resolved income of null ' +
      'is a STATED reason, never a zero (FR-031). `qualifies` is derived from the quote figures ' +
      'alone — no eligibility rule is consulted (FR-027, A33).',
  })
  @ApiResponse({ status: 200, description: 'Check result — figures, or a stated reason.' })
  @ApiResponse({ status: 404, description: 'BANK_PROGRAM_NOT_FOUND' })
  @ApiResponse({
    status: 422,
    description:
      'INCOME_RULE_EMPTY | INCOME_RULE_INCOME_INVALID | INCOME_RULE_DUPLICATE_KEY | ' +
      'INCOME_RULE_UNKNOWN_KEY | INCOME_RULE_BANDS_INVALID | INCOME_RULE_DBR_OVERRIDE_INVALID | ' +
      'VALIDATION_FAILED — the same codes the save path raises, so an unsaveable rule cannot ' +
      'appear to work here.',
  })
  async checkIncomeRule(
    @Param('programCode') programCode: string,
    @Body() body: IncomeRuleCheckDto,
  ) {
    const result = await this.service.checkIncomeRule(programCode, body);
    return ok(result);
  }

  @Post(':programCode/duplicate')
  @Roles('super_admin')
  @HttpCode(201)
  @ApiOperation({ summary: 'Duplicate a program into a new inactive draft (FR-013)' })
  @ApiResponse({ status: 201, description: 'Draft copy created.' })
  @ApiResponse({ status: 404, description: 'BANK_PROGRAM_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description: 'PROGRAM_CODE_ALREADY_IN_USE | BANK_PROGRAM_NAME_TAKEN',
  })
  async duplicate(
    @Param('programCode') programCode: string,
    @Body() body: DuplicateBankProgramDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const program = await this.service.duplicate(programCode, body, this.actor(user, req));
    return ok(program);
  }

  @Post(':programCode/toggle')
  @Roles('super_admin', 'sales_manager')
  @ApiOperation({ summary: 'Toggle a program active/inactive' })
  @ApiResponse({ status: 200, description: 'Toggled.' })
  @ApiResponse({ status: 409, description: 'CONFLICT_STALE_DATA' })
  async toggle(
    @Param('programCode') programCode: string,
    @Body() body: ToggleBankProgramDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const program = await this.service.toggle(
      programCode,
      body.active,
      body.version,
      this.actor(user, req),
    );
    return ok(program);
  }

  @Delete(':programCode')
  @Roles('super_admin')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a bank program (super_admin only)' })
  @ApiResponse({ status: 204, description: 'Deleted.' })
  @ApiResponse({ status: 409, description: 'BANK_PROGRAM_HAS_OFFERS' })
  async delete(
    @Param('programCode') programCode: string,
    @Headers('x-confirm-program-code') confirmHeader: string | undefined,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ): Promise<void> {
    if (!confirmHeader || confirmHeader !== programCode) {
      throw new BankProgramNotFoundException({ programCode });
    }
    await this.service.deleteByCode(programCode, this.actor(user, req));
  }

  private actor(user: JwtPayload, req: Request): ActorCtx {
    return {
      id: user.sub,
      sourceIp: this.readClientIp(req),
    };
  }

  private readClientIp(req: Request): string | null {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0]?.trim() ?? null;
    }
    return req.ip ?? null;
  }
}
