/**
 * What the law says about letting fees, state by state.
 *
 * Tenancy is legislated at state level in Nigeria, so there is no national
 * agency-fee cap to apply. A rule that holds in Lagos says nothing about
 * Kano, and telling a tenant in Kano that their agent has breached a 5%
 * ceiling would be inventing law — which would discredit every other figure
 * on the page, including the ones that are right.
 *
 * So the default is explicitly "nothing known", and the product says nothing
 * about the law in a state until someone has checked it. An empty entry here
 * is not an oversight to be filled with a guess; it is the honest state of
 * our knowledge.
 */

export type LawStatus =
  /** On the statute book and in force. */
  | "IN_FORCE"
  /** Passed by the legislature but not yet signed, so not yet law. */
  | "AWAITING_ASSENT"
  /** We have not established what applies here. */
  | "NONE_KNOWN";

export type TenancyRule = {
  /** Ceiling on agency/commission fee as a percent of annual rent. */
  agencyFeeCapPercent: number | null;
  status: LawStatus;
  /** Shown to the user verbatim. Must state its own uncertainty. */
  note: string;
};

const NONE_KNOWN: TenancyRule = {
  agencyFeeCapPercent: null,
  status: "NONE_KNOWN",
  note: "",
};

/**
 * Only states whose rules someone has actually checked appear here.
 *
 * VERIFICATION STATUS: the Lagos entry is drawn from press reporting of a
 * bill passed by the Lagos State House of Assembly in December 2026 and
 * awaiting the Governor's assent. The gazetted text has not been read.
 * Until it has, the cap is presented to users as pending rather than
 * binding, and must not be described as being in force.
 */
const RULES: Record<string, TenancyRule> = {
  Lagos: {
    agencyFeeCapPercent: 5,
    status: "AWAITING_ASSENT",
    note:
      "A Lagos tenancy reform passed by the State House of Assembly in December 2026 would cap agency fees at 5% of annual rent. It awaited the Governor's assent when this was written, so check the current gazetted law before relying on it.",
  },
};

export function tenancyRuleFor(state: string): TenancyRule {
  return RULES[state] ?? NONE_KNOWN;
}

/**
 * Whether a quoted agency fee exceeds a cap we can actually point to.
 * Returns false wherever no rule is known, so silence is the default rather
 * than an accusation.
 */
export function agencyFeeExceedsCap(state: string, agencyFeePercent: number | null): boolean {
  const rule = tenancyRuleFor(state);
  if (rule.agencyFeeCapPercent === null || agencyFeePercent === null) return false;
  return agencyFeePercent > rule.agencyFeeCapPercent;
}

/** States for which a rule has been researched — used to prompt for the rest. */
export function statesWithKnownRules(): string[] {
  return Object.keys(RULES);
}
