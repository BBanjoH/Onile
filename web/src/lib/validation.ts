import { z } from "zod";
import {
  PROPERTY_TYPES,
  PURPOSES,
  PRICE_FREQUENCIES,
  LISTING_STATUSES,
  REVIEW_TYPES,
  ROLES,
  RELATIONSHIP_TYPES,
  DOC_TYPES,
  REFERRAL_PURPOSES,
  REFERRAL_STATUSES,
  VALUER_VERIFICATION_STATUSES,
} from "@/lib/constants";
import { NIGERIAN_STATES } from "@/lib/geography";

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{10,15}$/, "Enter a valid phone number, e.g. 2348012345678");

export const signupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: phoneSchema,
  password: z.string().min(8).max(72),
  role: z.enum(["TENANT", "LANDLORD"] as unknown as [string, ...string[]]).default("TENANT"),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const createPropertySchema = z
  .object({
    title: z.string().trim().min(5).max(150),
    description: z.string().trim().min(20).max(4000),
    propertyType: z.enum(PROPERTY_TYPES),
    purpose: z.enum(PURPOSES),
    price: z.number().int().positive().max(10_000_000_000),
    priceFrequency: z.enum(PRICE_FREQUENCIES),
    address: z.string().trim().min(5).max(300),
    state: z.enum(NIGERIAN_STATES).default("Lagos"),
    area: z.string().trim().min(2).max(100),
    bedrooms: z.number().int().min(0).max(50).optional(),
    bathrooms: z.number().int().min(0).max(50).optional(),
    amenities: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
    imageUrls: z.array(z.string().trim().url()).max(10).default([]),
    postedOnBehalf: z.boolean().default(false),
    ownerName: z.string().trim().max(100).default(""),
    ownerPhone: z.union([phoneSchema, z.literal("")]).default(""),
    posterRelationship: z.enum([...RELATIONSHIP_TYPES, ""] as [string, ...string[]]).default(""),
    confirmIsOwner: z.literal(true, {
      errorMap: () => ({
        message:
          "You must confirm this listing is authorized by the actual owner and that no agency/commission fee is being charged to the tenant",
      }),
    }),
  })
  .refine((data) => !data.postedOnBehalf || data.ownerName.length >= 2, {
    message: "Enter the property owner's name",
    path: ["ownerName"],
  })
  .refine((data) => !data.postedOnBehalf || data.ownerPhone.length >= 10, {
    message: "Enter the property owner's phone number",
    path: ["ownerPhone"],
  })
  .refine((data) => !data.postedOnBehalf || data.posterRelationship.length > 0, {
    message: "Select your relationship to the owner",
    path: ["posterRelationship"],
  });

export const updatePropertySchema = z.object({
  status: z.enum(LISTING_STATUSES).optional(),
  title: z.string().trim().min(5).max(150).optional(),
  description: z.string().trim().min(20).max(4000).optional(),
  price: z.number().int().positive().max(10_000_000_000).optional(),
});

export const createReviewSchema = z
  .object({
    propertyId: z.string().min(1),
    type: z.enum(REVIEW_TYPES),
    rating: z.number().int().min(1).max(5).optional(),
    title: z.string().trim().min(3).max(150),
    body: z.string().trim().min(10).max(3000),
    livedThere: z.boolean().default(true),
    moveInYear: z
      .number()
      .int()
      .min(1990)
      .max(new Date().getFullYear())
      .optional(),
  })
  .refine((data) => data.type !== "REVIEW" || typeof data.rating === "number", {
    message: "A star rating is required for reviews",
    path: ["rating"],
  });

export const searchPropertiesSchema = z.object({
  q: z.string().trim().max(200).optional(),
  state: z.string().trim().max(60).optional(),
  area: z.string().trim().max(100).optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  purpose: z.enum(PURPOSES).optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  bedrooms: z.coerce.number().int().nonnegative().optional(),
});

export const verifyOtpSchema = z.object({
  code: z.string().trim().regex(/^[0-9]{6}$/, "Enter the 6-digit code"),
});

export const submitVerificationDocSchema = z.object({
  docType: z.enum(DOC_TYPES),
  fileUrl: z.string().trim().url(),
});

export const reviewVerificationDocSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewerNote: z.string().trim().max(1000).default(""),
});

export const callVerifySchema = z.object({
  note: z.string().trim().min(5).max(1000),
});

export const resolveReviewSchema = z.object({
  moderatorNote: z.string().trim().max(1000).default(""),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;

export const ROLE_VALUES = ROLES;

// --- Fair-price benchmarking -------------------------------------------

const naira = z.number().int().nonnegative().max(10_000_000_000);

/**
 * The fees that hide the real cost of a let. Every one is optional because
 * a user checking a quote often knows the rent and only some of the fees —
 * demanding all of them would push them out of the funnel entirely.
 */
const feesSchema = z
  .object({
    agencyFee: naira.default(0),
    agreementFee: naira.default(0),
    legalFee: naira.default(0),
    cautionFee: naira.default(0),
    serviceCharge: naira.default(0),
    otherFees: naira.default(0),
  })
  .default({});

export const priceCheckSchema = z.object({
  propertyId: z.string().trim().min(1).optional(),
  // Shown on the printable report to identify the property. Capped short
  // because it is a label, not a description, and it appears on a page
  // anyone holding the link can open.
  reference: z.string().trim().max(120).default(""),
  state: z.enum(NIGERIAN_STATES),
  // Free text, because no closed list of Nigerian neighbourhoods is both
  // complete and honest — see src/lib/geography.ts. Matching is done on a
  // normalized key within the state.
  area: z.string().trim().min(2).max(100),
  propertyType: z.enum(PROPERTY_TYPES),
  purpose: z.enum(PURPOSES).default("RENT"),
  bedrooms: z.number().int().min(0).max(50).nullable().optional(),
  price: z.number().int().positive().max(10_000_000_000),
  priceFrequency: z.enum(PRICE_FREQUENCIES).default("YEARLY"),
  fees: feesSchema,
});

/**
 * An achieved-price submission: what someone actually paid.
 *
 * Deliberately absent: proofTier and bySelfInterested. Both are decided
 * server-side — a client that could name its own evidence tier could mint
 * DOCUMENTED weight at will, which is the whole dataset's attack surface.
 */
export const createRentEvidenceSchema = z
  .object({
    propertyId: z.string().trim().min(1).optional(),
    state: z.enum(NIGERIAN_STATES),
    area: z.string().trim().min(2).max(100),
    propertyType: z.enum(PROPERTY_TYPES),
    purpose: z.enum(PURPOSES).default("RENT"),
    bedrooms: z.number().int().min(0).max(50).nullable().optional(),
    price: z.number().int().positive().max(10_000_000_000),
    priceFrequency: z.enum(PRICE_FREQUENCIES).default("YEARLY"),
    fees: feesSchema,
    startedYear: z
      .number()
      .int()
      .min(2010)
      .max(new Date().getFullYear()),
    startedMonth: z.number().int().min(1).max(12).default(1),
    proofUrl: z.union([z.string().trim().url(), z.literal("")]).default(""),
  })
  .refine(
    (d) =>
      d.startedYear < new Date().getFullYear() ||
      d.startedMonth <= new Date().getMonth() + 1,
    { message: "That tenancy start date is in the future", path: ["startedMonth"] },
  );

export const moderateRentEvidenceSchema = z.object({
  action: z.enum(["PROMOTE_DOCUMENTED", "EXCLUDE", "REINSTATE"]),
  reason: z.string().trim().max(1000).default(""),
});

export type PriceCheckInput = z.infer<typeof priceCheckSchema>;
export type CreateRentEvidenceInput = z.infer<typeof createRentEvidenceSchema>;

// --- Formal valuation referrals ----------------------------------------

export const createReferralSchema = z.object({
  purpose: z.enum(REFERRAL_PURPOSES),
  purposeNote: z.string().trim().max(1000).default(""),

  state: z.enum(NIGERIAN_STATES),
  area: z.string().trim().min(2).max(100),
  propertyType: z.enum(PROPERTY_TYPES),
  bedrooms: z.number().int().min(0).max(50).nullable().optional(),
  address: z.string().trim().max(300).default(""),

  contactName: z.string().trim().min(2).max(100),
  contactPhone: phoneSchema,
  contactEmail: z.union([z.string().trim().email(), z.literal("")]).default(""),

  priceCheckId: z.string().trim().min(1).optional(),

  // Not a formality. These details are passed to an outside professional, so
  // the request is refused without an explicit, affirmative agreement rather
  // than a pre-ticked box or a line of small print.
  consentToShare: z.literal(true, {
    errorMap: () => ({
      message:
        "Please confirm we may pass your name and phone number to a registered valuer — we cannot make an introduction otherwise",
    }),
  }),
});

export const createValuerSchema = z.object({
  firmName: z.string().trim().min(2).max(150),
  contactName: z.string().trim().min(2).max(100),
  // Free-form because ESVARBON numbering is not something to guess a format
  // for; an over-strict pattern would reject real practitioners.
  esvarbonNumber: z.string().trim().min(3).max(60),
  niesvNumber: z.string().trim().max(60).default(""),
  phone: phoneSchema,
  email: z.string().trim().email(),
  statesCovered: z.array(z.enum(NIGERIAN_STATES)).min(1, "Choose at least one state"),
  specialisms: z.array(z.enum(REFERRAL_PURPOSES)).default([]),
});

export const reviewValuerSchema = z.object({
  verificationStatus: z.enum(VALUER_VERIFICATION_STATUSES),
  verificationNote: z.string().trim().max(1000).default(""),
  active: z.boolean().optional(),
});

export const updateReferralSchema = z.object({
  status: z.enum(REFERRAL_STATUSES).optional(),
  valuerId: z.string().trim().min(1).nullable().optional(),
  statusNote: z.string().trim().max(1000).default(""),
});

export const referralFeeSchema = z
  .object({
    action: z.enum(["QUOTE", "MARK_PAID", "WAIVE", "REFUND", "ISSUE_PACK"]),
    // Kobo, so whole numbers only. Money in floating point accumulates error.
    feeKobo: z.number().int().nonnegative().max(100_000_000).optional(),
    note: z.string().trim().max(500).default(""),
  })
  .refine((d) => d.action !== "QUOTE" || typeof d.feeKobo === "number", {
    message: "Give the amount to quote, in kobo",
    path: ["feeKobo"],
  })
  .refine((d) => d.action !== "REFUND" || d.note.trim().length >= 5, {
    // A refund with no stated reason cannot later be told apart from an
    // error, and this is money going back to a person.
    message: "Record why the money is going back",
    path: ["note"],
  });
