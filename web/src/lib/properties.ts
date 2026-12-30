import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { getPropertyTrustTier } from "@/lib/verification";
import { priceSignalsForListings } from "@/lib/valuation";

export type PropertySearchFilters = {
  q?: string;
  state?: string;
  area?: string;
  propertyType?: string;
  purpose?: string;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
};

export async function searchProperties(filters: PropertySearchFilters) {
  const { q, state, area, propertyType, purpose, minPrice, maxPrice, bedrooms } = filters;

  const where: Prisma.PropertyWhereInput = { status: "AVAILABLE" };
  if (state) where.state = state;
  if (area) where.area = { contains: area };
  if (propertyType) where.propertyType = propertyType;
  if (purpose) where.purpose = purpose;
  if (bedrooms !== undefined) where.bedrooms = { gte: bedrooms };
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    };
  }
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { description: { contains: q } },
      { address: { contains: q } },
      { area: { contains: q } },
    ];
  }

  const properties = await prisma.property.findMany({
    where,
    include: {
      images: true,
      reviews: { select: { rating: true } },
      landlord: { select: { name: true, isVerifiedOwner: true } },
      verificationDocs: { select: { status: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const priceSignals = await priceSignalsForListings(properties);

  return properties.map((p) => {
    const ratings = p.reviews.map((r) => r.rating).filter((r): r is number => typeof r === "number");
    const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    const { reviews: _reviews, ...rest } = p;
    return {
      ...rest,
      avgRating,
      reviewCount: ratings.length,
      trustTier: getPropertyTrustTier(p),
      priceSignal: priceSignals.get(p.id) ?? null,
    };
  });
}

export async function getPropertyById(id: string) {
  const property = await prisma.property.findUnique({
    where: { id },
    include: {
      images: true,
      landlord: { select: { id: true, name: true, phone: true, isVerifiedOwner: true, createdAt: true } },
      reviews: {
        include: { author: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      verificationDocs: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!property) return null;

  const ratings = property.reviews.map((r) => r.rating).filter((r): r is number => typeof r === "number");
  const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;

  const priceSignals = await priceSignalsForListings([property]);

  return {
    ...property,
    avgRating,
    reviewCount: ratings.length,
    trustTier: getPropertyTrustTier(property),
    priceSignal: priceSignals.get(property.id) ?? null,
  };
}
