export const ROLES = ["TENANT", "LANDLORD", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const PROPERTY_TYPES = [
  "APARTMENT",
  "DUPLEX",
  "BUNGALOW",
  "SELF_CONTAIN",
  "MINI_FLAT",
  "SHARED_ROOM",
  "COMMERCIAL",
  "LAND",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  APARTMENT: "Apartment / Flat",
  DUPLEX: "Duplex",
  BUNGALOW: "Bungalow",
  SELF_CONTAIN: "Self-Contain",
  MINI_FLAT: "Mini Flat",
  SHARED_ROOM: "Shared Room",
  COMMERCIAL: "Commercial Space",
  LAND: "Land",
};

export const PURPOSES = ["RENT", "SALE", "SHORTLET"] as const;
export type Purpose = (typeof PURPOSES)[number];

export const PRICE_FREQUENCIES = ["YEARLY", "MONTHLY", "ONE_TIME"] as const;
export type PriceFrequency = (typeof PRICE_FREQUENCIES)[number];

export const LISTING_STATUSES = ["AVAILABLE", "RENTED", "SOLD", "TAKEN_DOWN"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const REVIEW_TYPES = ["REVIEW", "COMPLAINT", "AGENT_REPORT"] as const;
export type ReviewType = (typeof REVIEW_TYPES)[number];

export const RELATIONSHIP_TYPES = ["CHILD", "SPOUSE", "RELATIVE", "CARETAKER", "PROPERTY_MANAGER", "OTHER"] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const RELATIONSHIP_LABELS: Record<RelationshipType, string> = {
  CHILD: "Son / Daughter of the owner",
  SPOUSE: "Spouse of the owner",
  RELATIVE: "Other relative of the owner",
  CARETAKER: "Caretaker",
  PROPERTY_MANAGER: "Property manager",
  OTHER: "Other (not an agent)",
};

export const DOC_TYPES = [
  "C_OF_O",
  "DEED_OF_ASSIGNMENT",
  "GOVERNORS_CONSENT",
  "LAND_USE_CHARGE_RECEIPT",
  "UTILITY_BILL",
  "TENANCY_AGREEMENT",
  "VALID_ID",
  "OTHER",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  C_OF_O: "Certificate of Occupancy (C of O)",
  DEED_OF_ASSIGNMENT: "Deed of Assignment",
  GOVERNORS_CONSENT: "Governor's Consent",
  LAND_USE_CHARGE_RECEIPT: "Land Use Charge (property tax) receipt",
  UTILITY_BILL: "Utility bill in owner's name",
  TENANCY_AGREEMENT: "Existing tenancy agreement naming the owner",
  VALID_ID: "Owner's valid ID (NIN, passport, driver's license)",
  OTHER: "Other proof of ownership",
};

// --- Fair-price benchmarking -------------------------------------------

export const PROOF_TIERS = ["UNVERIFIED", "SELF_REPORTED", "VERIFIED_TENANT", "DOCUMENTED"] as const;
export type ProofTier = (typeof PROOF_TIERS)[number];

// Areas are no longer a fixed list — see src/lib/geography.ts for why, and
// for the per-state suggestions that replaced the old Lagos-only array.

export function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function priceFrequencyLabel(freq: string): string {
  switch (freq) {
    case "YEARLY":
      return "/year";
    case "MONTHLY":
      return "/month";
    default:
      return "";
  }
}

export const PROOF_TIER_LABELS: Record<ProofTier, string> = {
  UNVERIFIED: "Unverified report",
  SELF_REPORTED: "Reported by a logged-in user",
  VERIFIED_TENANT: "Reported by a confirmed past tenant",
  DOCUMENTED: "Backed by a receipt or tenancy agreement",
};

export const PRICE_VERDICTS = [
  "BELOW_MARKET",
  "FAIR",
  "SLIGHTLY_ABOVE",
  "ABOVE_MARKET",
  "HEAVILY_INFLATED",
  "UNKNOWN",
] as const;
export type PriceVerdict = (typeof PRICE_VERDICTS)[number];

export const PRICE_VERDICT_LABELS: Record<PriceVerdict, string> = {
  BELOW_MARKET: "Unusually low — verify it is genuine",
  FAIR: "In line with the market",
  SLIGHTLY_ABOVE: "Slightly above market",
  ABOVE_MARKET: "Above market",
  HEAVILY_INFLATED: "Far above market",
  UNKNOWN: "Not enough data yet",
};

export const CONFIDENCE_LEVELS = ["HIGH", "MEDIUM", "LOW", "INDICATIVE"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  HIGH: "High confidence",
  MEDIUM: "Moderate confidence",
  LOW: "Low confidence — thin data",
  INDICATIVE: "No local data yet",
};

export const FEE_LABELS = {
  agencyFee: "Agency / commission fee",
  agreementFee: "Agreement fee",
  legalFee: "Legal fee",
  cautionFee: "Caution / security deposit",
  serviceCharge: "Service charge (per year)",
  otherFees: "Other fees",
} as const;

export type FeeKey = keyof typeof FEE_LABELS;
export const FEE_KEYS = Object.keys(FEE_LABELS) as FeeKey[];

/**
 * Agency fee ceilings are set per state — see src/lib/tenancy-law.ts. There
 * is no national cap, so there is deliberately no national constant here.
 */

// --- Formal valuation referrals ----------------------------------------

export const REFERRAL_PURPOSES = [
  "MORTGAGE",
  "COURT",
  "PROBATE",
  "COMPANY_ACCOUNTS",
  "INSURANCE",
  "SALE_PURCHASE",
  "RENT_REVIEW",
  "OTHER",
] as const;
export type ReferralPurpose = (typeof REFERRAL_PURPOSES)[number];

export const REFERRAL_PURPOSE_LABELS: Record<ReferralPurpose, string> = {
  MORTGAGE: "A mortgage or bank loan",
  COURT: "A court case or legal dispute",
  PROBATE: "Probate, inheritance or family settlement",
  COMPANY_ACCOUNTS: "Company accounts or an audit",
  INSURANCE: "Insurance cover",
  SALE_PURCHASE: "Buying or selling the property",
  RENT_REVIEW: "A rent review or tenancy dispute",
  OTHER: "Something else",
};

export const REFERRAL_STATUSES = [
  "NEW",
  "MATCHED",
  "ACCEPTED",
  "DECLINED",
  "COMPLETED",
  "CANCELLED",
] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  NEW: "Waiting to be matched",
  MATCHED: "Introduced to a valuer",
  ACCEPTED: "Valuer took it on",
  DECLINED: "Valuer could not take it",
  COMPLETED: "Valuation issued",
  CANCELLED: "Withdrawn",
};

export const VALUER_VERIFICATION_STATUSES = [
  "PENDING",
  "VERIFIED",
  "REJECTED",
  "SUSPENDED",
] as const;
export type ValuerVerificationStatus = (typeof VALUER_VERIFICATION_STATUSES)[number];

export const VALUER_VERIFICATION_LABELS: Record<ValuerVerificationStatus, string> = {
  PENDING: "Registration not yet checked",
  VERIFIED: "ESVARBON registration confirmed",
  REJECTED: "Registration could not be confirmed",
  SUSPENDED: "Suspended from referrals",
};
