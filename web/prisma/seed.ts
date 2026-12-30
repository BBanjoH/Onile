import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { normalizeAreaKey } from "../src/lib/geography";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);

  const landlord1 = await prisma.user.upsert({
    where: { email: "tunde.owner@example.com" },
    update: {},
    create: {
      name: "Tunde Adebayo",
      email: "tunde.owner@example.com",
      phone: "2348012345001",
      passwordHash,
      role: "LANDLORD",
      isVerifiedOwner: true,
    },
  });

  const landlord2 = await prisma.user.upsert({
    where: { email: "chioma.owner@example.com" },
    update: {},
    create: {
      name: "Chioma Eze",
      email: "chioma.owner@example.com",
      phone: "2348012345002",
      passwordHash,
      role: "LANDLORD",
      isVerifiedOwner: true,
    },
  });

  const tenant1 = await prisma.user.upsert({
    where: { email: "bisi.tenant@example.com" },
    update: {},
    create: {
      name: "Bisi Okafor",
      email: "bisi.tenant@example.com",
      phone: "2348012345003",
      passwordHash,
      role: "TENANT",
    },
  });

  const tenant2 = await prisma.user.upsert({
    where: { email: "femi.tenant@example.com" },
    update: {},
    create: {
      name: "Femi Balogun",
      email: "femi.tenant@example.com",
      phone: "2348012345004",
      passwordHash,
      role: "TENANT",
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@onile.app" },
    update: {},
    create: {
      name: "Onile Trust & Safety",
      email: "admin@onile.app",
      phone: "2348012345099",
      passwordHash,
      role: "ADMIN",
    },
  });

  // A caretaker account posting honestly on behalf of an elderly relative
  // who doesn't use a smartphone — the "posted on behalf" flow.
  const caretaker = await prisma.user.upsert({
    where: { email: "yusuf.caretaker@example.com" },
    update: {},
    create: {
      name: "Yusuf Bello",
      email: "yusuf.caretaker@example.com",
      phone: "2348055512345",
      passwordHash,
      role: "LANDLORD",
    },
  });

  // An account behaving like an agent: posts under one phone number while
  // claiming a series of different "owners" — this is the pattern the
  // duplicate-phone fraud signal is built to catch.
  const suspiciousAgent = await prisma.user.upsert({
    where: { email: "kunle.suspicious@example.com" },
    update: {},
    create: {
      name: "Kunle Okonji",
      email: "kunle.suspicious@example.com",
      phone: "2348099990001",
      passwordHash,
      role: "LANDLORD",
    },
  });

  const propertiesData = [
    {
      title: "Newly Renovated 2 Bedroom Flat, Off Admiralty Way",
      description:
        "Bright, well-ventilated 2 bedroom flat in a quiet estate off Admiralty Way. All rooms ensuite, fitted kitchen, 24/7 estate security, and backup generator for common areas. Direct from the owner — no agent fees.",
      propertyType: "APARTMENT" as const,
      purpose: "RENT" as const,
      price: 3_500_000,
      priceFrequency: "YEARLY",
      address: "12 Admiralty Close, Lekki Phase 1",
      area: "Lekki Phase 1",
      bedrooms: 2,
      bathrooms: 2,
      amenities: "24/7 Security,Backup Generator,Fitted Kitchen,Parking Space",
      landlordId: landlord1.id,
    },
    {
      title: "Self-Contained Studio Near UNILAG",
      description:
        "Compact self-contain, ideal for students or young professionals. Water and light included in service charge. Owner lives on-site, so response time on repairs is quick.",
      propertyType: "SELF_CONTAIN" as const,
      purpose: "RENT" as const,
      price: 550_000,
      priceFrequency: "YEARLY",
      address: "8 Herbert Macaulay Way, Yaba",
      area: "Yaba",
      bedrooms: 1,
      bathrooms: 1,
      amenities: "Water Included,Prepaid Meter",
      landlordId: landlord2.id,
    },
    {
      title: "3 Bedroom Terrace Duplex, Magodo Phase 2",
      description:
        "Serene family home in a gated GRA scheme. Boys' quarters included, ample parking for 3 cars, and a small garden. Owner relocating abroad, open to rent or outright sale.",
      propertyType: "DUPLEX" as const,
      purpose: "SALE" as const,
      price: 145_000_000,
      priceFrequency: "ONE_TIME",
      address: "22 Shangisha Road, Magodo Phase 2",
      area: "Magodo",
      bedrooms: 3,
      bathrooms: 4,
      amenities: "BQ,Gated Estate,Garden,Parking Space",
      landlordId: landlord1.id,
    },
    {
      title: "Mini Flat in Surulere, Close to National Stadium",
      description:
        "Tidy mini flat on the first floor of a 6-unit block. Good road network, close to markets and bus stops. Direct from the family that owns the building.",
      propertyType: "MINI_FLAT" as const,
      purpose: "RENT" as const,
      price: 900_000,
      priceFrequency: "YEARLY",
      address: "15 Bode Thomas Street, Surulere",
      area: "Surulere",
      bedrooms: 1,
      bathrooms: 1,
      amenities: "Tarred Road Access,Water Borehole",
      landlordId: landlord2.id,
    },
    {
      title: "Shortlet 1 Bedroom Apartment, Ikeja GRA",
      description:
        "Fully furnished shortlet apartment for short stays — great for relocation while you house-hunt. Wi-Fi, DSTV, and 24-hour electricity from inverter/solar.",
      propertyType: "APARTMENT" as const,
      purpose: "SHORTLET" as const,
      price: 45_000,
      priceFrequency: "MONTHLY",
      address: "5 Oduduwa Crescent, Ikeja GRA",
      area: "Ikeja GRA",
      bedrooms: 1,
      bathrooms: 1,
      amenities: "Furnished,Wi-Fi,DSTV,Inverter/Solar",
      landlordId: landlord1.id,
    },
    {
      title: "Room in Family House for Rent, Ogba",
      description:
        "A clean room in a family compound, posted by the owner's son on his behalf — Alhaji Bello is retired and doesn't use a smartphone, but his number below is verified and he's aware of every inquiry.",
      propertyType: "SHARED_ROOM" as const,
      purpose: "RENT" as const,
      price: 350_000,
      priceFrequency: "YEARLY",
      address: "9 Ogunlana Street, Ogba",
      area: "Ogba",
      bedrooms: 1,
      bathrooms: 1,
      amenities: "Water Borehole,Shared Kitchen",
      landlordId: caretaker.id,
      postedOnBehalf: true,
      ownerName: "Alhaji Musa Bello",
      ownerPhone: "2348099990001",
      posterRelationship: "CHILD",
      ownerPhoneVerifiedAt: new Date(),
    },
    {
      title: "Spacious 4 Bedroom Duplex, Ajah — Owner Relocating",
      description: "Well-maintained duplex, owner traveling and open to serious tenants only.",
      propertyType: "DUPLEX" as const,
      purpose: "RENT" as const,
      price: 4_200_000,
      priceFrequency: "YEARLY",
      address: "14 Addo Road, Ajah",
      area: "Ajah",
      bedrooms: 4,
      bathrooms: 4,
      amenities: "Gated Estate,Parking Space",
      landlordId: suspiciousAgent.id,
    },
    {
      title: "3 Bedroom Flat, Gbagada — Quiet Family Compound",
      description: "Posted on behalf of the property manager's client; serious inquiries only.",
      propertyType: "APARTMENT" as const,
      purpose: "RENT" as const,
      price: 2_100_000,
      priceFrequency: "YEARLY",
      address: "31 Diya Street, Gbagada",
      area: "Gbagada",
      bedrooms: 3,
      bathrooms: 3,
      amenities: "Parking Space",
      landlordId: suspiciousAgent.id,
      postedOnBehalf: true,
      ownerName: "Grace Adigun",
      ownerPhone: "2348099990001",
      posterRelationship: "PROPERTY_MANAGER",
    },
  ];

  const properties = [];
  for (const data of propertiesData) {
    const existing = await prisma.property.findFirst({ where: { title: data.title } });
    const property =
      existing ??
      (await prisma.property.create({
        data: {
          ...data,
          images: {
            create: [{ url: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2" }],
          },
        },
      }));
    properties.push(property);
  }

  // Verification-tier demo data: a pending doc, an approved (highest-trust)
  // doc, and a call-verified listing, so all three trust badges show up.
  const [lekkiFlat, yabaStudio, magoduDuplex, , , , ajahDuplexAgent] = properties;

  const pendingDocExists = await prisma.propertyVerificationDocument.findFirst({
    where: { propertyId: lekkiFlat.id, docType: "C_OF_O" },
  });
  if (!pendingDocExists) {
    await prisma.propertyVerificationDocument.create({
      data: {
        propertyId: lekkiFlat.id,
        docType: "C_OF_O",
        fileUrl: "https://example.com/docs/lekki-c-of-o.jpg",
        status: "PENDING",
        submittedById: landlord1.id,
      },
    });
  }

  const approvedDocExists = await prisma.propertyVerificationDocument.findFirst({
    where: { propertyId: magoduDuplex.id, docType: "C_OF_O" },
  });
  if (!approvedDocExists) {
    await prisma.propertyVerificationDocument.create({
      data: {
        propertyId: magoduDuplex.id,
        docType: "C_OF_O",
        fileUrl: "https://example.com/docs/magodo-c-of-o.jpg",
        status: "APPROVED",
        reviewerNote: "Certificate of Occupancy matches the property address and the owner's name.",
        submittedById: landlord1.id,
        reviewedById: admin.id,
        reviewedAt: new Date(),
      },
    });
  }

  if (!yabaStudio.ownerCallVerifiedAt) {
    await prisma.property.update({
      where: { id: yabaStudio.id },
      data: {
        ownerCallVerifiedAt: new Date(),
        ownerCallVerifiedById: admin.id,
        ownerCallNote: "Called the owner directly on the number listed on her account, confirmed ownership and authorization.",
      },
    });
  }

  const agentReportExists = await prisma.review.findFirst({
    where: { propertyId: ajahDuplexAgent.id, type: "AGENT_REPORT", authorId: tenant2.id },
  });
  if (!agentReportExists) {
    await prisma.review.create({
      data: {
        propertyId: ajahDuplexAgent.id,
        authorId: tenant2.id,
        type: "AGENT_REPORT",
        title: "This looks like an agent, not an owner",
        body: "I called this number about a different 'Ajah' listing last month too, but the person gave a different owner's name that time. Feels like an agent posing as several different landlords.",
        livedThere: false,
      },
    });
  }

  const reviewsSeed = [
    {
      propertyIndex: 0,
      authorId: tenant1.id,
      type: "REVIEW" as const,
      rating: 4,
      title: "Lived here for a year, mostly good",
      body: "Estate security is solid and the landlord fixed our plumbing issue within 2 days of reporting. Only downside is street noise from the main road in the evening.",
      livedThere: true,
      moveInYear: 2023,
    },
    {
      propertyIndex: 1,
      authorId: tenant2.id,
      type: "COMPLAINT" as const,
      rating: 2,
      title: "Water supply inconsistent",
      body: "The listing says water is included, but the borehole pump broke for 3 weeks and management was slow to fix it. Otherwise the room itself is fine and secure.",
      livedThere: true,
      moveInYear: 2024,
    },
    {
      propertyIndex: 3,
      authorId: tenant1.id,
      type: "REVIEW" as const,
      rating: 5,
      title: "Great value, responsive owner",
      body: "Direct dealing with the landlord saved us a lot of money versus what agents around Surulere were quoting. No issues in 8 months.",
      livedThere: true,
      moveInYear: 2024,
    },
  ];

  for (const r of reviewsSeed) {
    const property = properties[r.propertyIndex];
    const exists = await prisma.review.findFirst({
      where: { propertyId: property.id, authorId: r.authorId, title: r.title },
    });
    if (!exists) {
      await prisma.review.create({
        data: {
          propertyId: property.id,
          authorId: r.authorId,
          type: r.type,
          rating: r.rating,
          title: r.title,
          body: r.body,
          livedThere: r.livedThere,
          moveInYear: r.moveInYear,
        },
      });
    }
  }


  // --- Achieved-price evidence ----------------------------------------
  //
  // The dataset the fair-price benchmark is built from: what people report
  // actually paying, as opposed to what landlords ask. Seeded so the gap is
  // visible on day one — e.g. the Lekki Phase 1 two-bedroom listing above
  // asks 3.5m/year, while the achieved evidence for that area and type
  // clusters well below it once fees are counted on both sides.

  const evidenceTenants = [];
  for (const [i, name] of [
    "Ngozi Eze",
    "Seyi Balogun",
    "Aisha Mohammed",
    "Chidi Okafor",
    "Tolu Ayinde",
    "Hauwa Bello",
  ].entries()) {
    evidenceTenants.push(
      await prisma.user.upsert({
        where: { email: `tenant${i + 3}@example.com` },
        update: {},
        create: {
          name,
          email: `tenant${i + 3}@example.com`,
          phone: `23480123460${i + 10}`,
          passwordHash,
          role: "TENANT",
        },
      }),
    );
  }
  const evidenceSubmitters = [tenant1, tenant2, ...evidenceTenants];

  const thisYear = new Date().getFullYear();
  type EvidenceSeed = {
    state?: string;
    area: string;
    propertyType: string;
    bedrooms: number | null;
    annualRent: number;
    agencyFee?: number;
    agreementFee?: number;
    cautionFee?: number;
    serviceCharge?: number;
    yearsAgo: number;
    proofTier: string;
    propertyIndex?: number;
    bySelfInterested?: boolean;
    excludedReason?: string;
    /** Receipt attached but not yet reviewed — populates the admin queue. */
    pendingReceipt?: boolean;
  };

  const evidenceData: EvidenceSeed[] = [
    // Lekki Phase 1, 2-bed flats — enough evidence to reach high confidence,
    // and the comparison set for the 3.5m listing seeded above.
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 2_800_000, agencyFee: 280_000, agreementFee: 280_000, cautionFee: 300_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 2_600_000, agencyFee: 260_000, agreementFee: 260_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT", propertyIndex: 0 },
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 3_000_000, agencyFee: 150_000, agreementFee: 300_000, serviceCharge: 200_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 2_750_000, agreementFee: 137_500, yearsAgo: 1, proofTier: "VERIFIED_TENANT" },
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 2_500_000, agencyFee: 250_000, yearsAgo: 1, proofTier: "SELF_REPORTED" },
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 3, annualRent: 4_200_000, agencyFee: 420_000, agreementFee: 420_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    // A landlord reporting a high figure on their own listing: recorded,
    // but kept out of the median because it is undocumented and
    // self-interested. Demonstrates the anti-gaming rule.
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 4_100_000, yearsAgo: 0, proofTier: "SELF_REPORTED", propertyIndex: 0, bySelfInterested: true },
    // An entry an admin has excluded, so the moderation trail is visible.
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 5_000_000, yearsAgo: 0, proofTier: "UNVERIFIED", excludedReason: "Figure contradicted by two receipts for the same building" },

    { area: "Yaba", propertyType: "SELF_CONTAIN", bedrooms: 1, annualRent: 480_000, agencyFee: 48_000, agreementFee: 48_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },
    { area: "Yaba", propertyType: "SELF_CONTAIN", bedrooms: 1, annualRent: 520_000, agreementFee: 52_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { area: "Yaba", propertyType: "SELF_CONTAIN", bedrooms: 1, annualRent: 450_000, agencyFee: 45_000, yearsAgo: 1, proofTier: "SELF_REPORTED" },

    { area: "Magodo", propertyType: "DUPLEX", bedrooms: 3, annualRent: 5_500_000, agencyFee: 550_000, agreementFee: 550_000, serviceCharge: 250_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { area: "Magodo", propertyType: "DUPLEX", bedrooms: 3, annualRent: 6_000_000, agreementFee: 300_000, yearsAgo: 1, proofTier: "VERIFIED_TENANT" },

    { area: "Surulere", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_400_000, agencyFee: 140_000, agreementFee: 140_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },
    { area: "Surulere", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_250_000, agencyFee: 125_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },
    { area: "Surulere", propertyType: "MINI_FLAT", bedrooms: 1, annualRent: 850_000, agencyFee: 85_000, yearsAgo: 1, proofTier: "SELF_REPORTED" },

    { area: "Ogba", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_200_000, agencyFee: 120_000, agreementFee: 120_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { area: "Ogba", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_350_000, yearsAgo: 2, proofTier: "VERIFIED_TENANT" },

    { area: "Ajah", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_600_000, agencyFee: 160_000, agreementFee: 160_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },
    { area: "Gbagada", propertyType: "APARTMENT", bedrooms: 3, annualRent: 2_400_000, agencyFee: 240_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },
    { area: "Ikeja GRA", propertyType: "APARTMENT", bedrooms: 3, annualRent: 4_500_000, agencyFee: 450_000, agreementFee: 450_000, yearsAgo: 0, proofTier: "DOCUMENTED" },

    // A poisoning attempt that the automatic defences do NOT catch: the
    // submitter is not the landlord of any listing here (an agent on a tenant
    // account, say), so nothing marks it as self-interested. It is a genuine
    // like-for-like outlier and should reach a human at /admin/evidence.
    // Winsorizing already stops it moving the Lekki median much on its own —
    // the queue is the second line of defence, not the first.
    { area: "Lekki Phase 1", propertyType: "APARTMENT", bedrooms: 2, annualRent: 5_500_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },

    // --- Other states ---------------------------------------------------
    //
    // Markets outside Lagos, so the national benchmark has something to work
    // with and the state scoping is exercised rather than merely asserted.
    { state: "FCT (Abuja)", area: "Gwarinpa", propertyType: "APARTMENT", bedrooms: 3, annualRent: 4_000_000, agencyFee: 400_000, agreementFee: 400_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { state: "FCT (Abuja)", area: "Gwarinpa", propertyType: "APARTMENT", bedrooms: 3, annualRent: 3_600_000, agencyFee: 360_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },
    { state: "FCT (Abuja)", area: "Lugbe", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_500_000, agreementFee: 75_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },
    { state: "FCT (Abuja)", area: "Maitama", propertyType: "DUPLEX", bedrooms: 4, annualRent: 15_000_000, agencyFee: 1_500_000, yearsAgo: 0, proofTier: "DOCUMENTED" },

    { state: "Rivers", area: "GRA Phase 2", propertyType: "APARTMENT", bedrooms: 3, annualRent: 2_800_000, agencyFee: 280_000, agreementFee: 280_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { state: "Rivers", area: "GRA Phase 2", propertyType: "APARTMENT", bedrooms: 3, annualRent: 3_000_000, agencyFee: 300_000, yearsAgo: 1, proofTier: "VERIFIED_TENANT" },
    { state: "Rivers", area: "Rumuokoro", propertyType: "APARTMENT", bedrooms: 2, annualRent: 900_000, agencyFee: 90_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },

    { state: "Oyo", area: "Bodija", propertyType: "APARTMENT", bedrooms: 3, annualRent: 1_200_000, agencyFee: 120_000, agreementFee: 120_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { state: "Oyo", area: "Bodija", propertyType: "APARTMENT", bedrooms: 3, annualRent: 1_000_000, agreementFee: 100_000, yearsAgo: 1, proofTier: "VERIFIED_TENANT" },
    { state: "Oyo", area: "Akobo", propertyType: "SELF_CONTAIN", bedrooms: 1, annualRent: 250_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },

    { state: "Enugu", area: "Independence Layout", propertyType: "APARTMENT", bedrooms: 3, annualRent: 1_400_000, agencyFee: 140_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },
    { state: "Enugu", area: "New Haven", propertyType: "APARTMENT", bedrooms: 2, annualRent: 800_000, agencyFee: 80_000, yearsAgo: 0, proofTier: "DOCUMENTED" },

    // A deliberate name collision. "Sabon Gari" is a real area in several
    // northern states, and these two markets price completely differently.
    // If state scoping ever regressed, the Kano benchmark would be dragged
    // by Taraba evidence and vice versa — so the test suite checks exactly
    // this pair.
    { state: "Kano", area: "Sabon Gari", propertyType: "APARTMENT", bedrooms: 2, annualRent: 700_000, agencyFee: 70_000, yearsAgo: 0, proofTier: "DOCUMENTED" },
    { state: "Kano", area: "Sabon Gari", propertyType: "APARTMENT", bedrooms: 2, annualRent: 650_000, agencyFee: 65_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },
    { state: "Taraba", area: "Sabon Gari", propertyType: "APARTMENT", bedrooms: 2, annualRent: 300_000, yearsAgo: 0, proofTier: "SELF_REPORTED" },
    { state: "Taraba", area: "Sabon Gari", propertyType: "APARTMENT", bedrooms: 2, annualRent: 280_000, yearsAgo: 0, proofTier: "VERIFIED_TENANT" },

    // Receipts attached but not yet reviewed. Until an admin opens them these
    // count at ordinary weight rather than the highest, so the people who did
    // the most to evidence their figure are the ones being under-counted —
    // which is why they lead the queue at /admin/evidence.
    { area: "Surulere", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_300_000, agencyFee: 130_000, agreementFee: 130_000, yearsAgo: 0, proofTier: "SELF_REPORTED", pendingReceipt: true },
    { area: "Ajah", propertyType: "APARTMENT", bedrooms: 2, annualRent: 1_500_000, agreementFee: 75_000, yearsAgo: 0, proofTier: "SELF_REPORTED", pendingReceipt: true },
  ];

  for (const [i, e] of evidenceData.entries()) {
    const startedYear = thisYear - e.yearsAgo;
    const startedMonth = ((i * 5) % 12) + 1;
    // Resolve the submitter before the idempotency check, not after: a
    // self-interested row is created as the landlord, so looking it up as the
    // rotating tenant would never find it and every re-seed would add another
    // copy of the same landlord's inflated figure.
    const submitterId = e.bySelfInterested
      ? properties[e.propertyIndex ?? 0].landlordId
      : evidenceSubmitters[i % evidenceSubmitters.length].id;
    const existing = await prisma.rentEvidence.findFirst({
      where: {
        submittedById: submitterId,
        state: e.state ?? "Lagos",
        area: e.area,
        propertyType: e.propertyType,
        startedYear,
        startedMonth,
      },
    });
    if (existing) continue;
    await prisma.rentEvidence.create({
      data: {
        state: e.state ?? "Lagos",
        area: e.area,
        areaKey: normalizeAreaKey(e.area),
        propertyType: e.propertyType,
        purpose: "RENT",
        bedrooms: e.bedrooms,
        annualRent: e.annualRent,
        agencyFee: e.agencyFee ?? 0,
        agreementFee: e.agreementFee ?? 0,
        cautionFee: e.cautionFee ?? 0,
        serviceCharge: e.serviceCharge ?? 0,
        startedYear,
        startedMonth,
        proofTier: e.proofTier,
        proofUrl:
          e.proofTier === "DOCUMENTED" || e.pendingReceipt
            ? "https://example.com/receipts/tenancy-receipt.pdf"
            : "",
        bySelfInterested: e.bySelfInterested ?? false,
        submittedById: submitterId,
        propertyId: e.propertyIndex !== undefined ? properties[e.propertyIndex].id : null,
        excludedAt: e.excludedReason ? new Date() : null,
        excludedReason: e.excludedReason ?? "",
      },
    });
  }


  // --- Demo valuers -----------------------------------------------------
  //
  // DELIBERATELY AND OBVIOUSLY FICTIONAL. These are placeholders so the
  // referral screens have something to show in development.
  //
  // Every registration number below is prefixed "DEMO" and every firm name
  // says so, because a plausible-looking ESVARBON number attached to a
  // plausible-looking firm is not harmless test data: it could be taken for
  // a real registered practitioner by someone about to pay for a valuation.
  // Replace all of these with firms whose registration has actually been
  // checked against the ESVARBON register before this goes anywhere near
  // real users.

  const valuerSeeds = [
    {
      firmName: "DEMO ONLY — Adeyemi & Partners (not a real firm)",
      contactName: "Demo Contact",
      esvarbonNumber: "DEMO-NOT-REAL-0001",
      niesvNumber: "DEMO-0001",
      phone: "2348000000001",
      email: "demo1@example.invalid",
      statesCovered: "Lagos,Ogun",
      specialisms: "MORTGAGE,SALE_PURCHASE,COURT",
      verificationStatus: "VERIFIED",
      verificationNote: "Demo record only — no registration was checked, because this firm does not exist.",
    },
    {
      firmName: "DEMO ONLY — Capital Valuers Abuja (not a real firm)",
      contactName: "Demo Contact",
      esvarbonNumber: "DEMO-NOT-REAL-0002",
      niesvNumber: "DEMO-0002",
      phone: "2348000000002",
      email: "demo2@example.invalid",
      statesCovered: "FCT (Abuja),Nasarawa,Niger",
      specialisms: "",
      verificationStatus: "VERIFIED",
      verificationNote: "Demo record only — no registration was checked, because this firm does not exist.",
    },
    {
      firmName: "DEMO ONLY — Awaiting Check Ltd (not a real firm)",
      contactName: "Demo Contact",
      esvarbonNumber: "DEMO-NOT-REAL-0003",
      niesvNumber: "",
      phone: "2348000000003",
      email: "demo3@example.invalid",
      statesCovered: "Rivers,Delta",
      specialisms: "PROBATE",
      verificationStatus: "PENDING",
      verificationNote: "",
    },
  ];

  for (const v of valuerSeeds) {
    const existing = await prisma.valuer.findUnique({ where: { esvarbonNumber: v.esvarbonNumber } });
    if (existing) continue;
    await prisma.valuer.create({
      data: {
        ...v,
        verifiedAt: v.verificationStatus === "VERIFIED" ? new Date() : null,
        active: v.verificationStatus === "VERIFIED",
      },
    });
  }

  console.log("Seed complete.");
  console.log("Demo accounts (password: password123):");
  console.log("  Landlord:  tunde.owner@example.com");
  console.log("  Landlord:  chioma.owner@example.com");
  console.log("  Caretaker: yusuf.caretaker@example.com (posts on behalf of an elderly relative)");
  console.log("  Suspicious agent: kunle.suspicious@example.com (triggers duplicate-phone fraud signal)");
  console.log("  Tenant:    bisi.tenant@example.com");
  console.log("  Tenant:    femi.tenant@example.com");
  console.log("  Admin:     admin@onile.app (Trust & Safety dashboard at /admin)");
  console.log(`Achieved-rent evidence rows: ${await prisma.rentEvidence.count()}`);
  console.log(`Demo valuers (fictional — replace before real use): ${await prisma.valuer.count()}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
