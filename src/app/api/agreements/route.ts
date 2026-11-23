import { NextResponse } from "next/server";
import { createMetadataSchema } from "@/lib/validation";
import { sessionWallet } from "@/lib/server/auth";
import {
  authoritativeAgreement,
  jsonState,
  validateMetadataAgainstChain,
} from "@/lib/server/agreements";
import { database } from "@/lib/server/db";
import {
  ApiError,
  apiError,
  readJson,
  requireSameOrigin,
} from "@/lib/server/http";

export const runtime = "nodejs";
export async function GET() {
  try {
    const wallet = await sessionWallet();
    const agreements = await database().agreement.findMany({
      where: { OR: [{ client: wallet }, { freelancer: wallet }] },
      include: { deliverables: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json(agreements, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const wallet = await sessionWallet();
    const { address, metadata } = createMetadataSchema.parse(
      await readJson(request),
    );
    if (wallet !== metadata.client)
      throw new ApiError(
        403,
        "CLIENT_REQUIRED",
        "Only the client can save agreement details.",
      );
    const state = await authoritativeAgreement(address, wallet);
    const metadataHash = await validateMetadataAgainstChain(metadata, state);
    const db = database();
    const stored = await db.agreement.upsert({
      where: { address },
      create: {
        address,
        client: metadata.client,
        freelancer: metadata.freelancer,
        mint: metadata.mint,
        metadataHash,
        metadata: jsonState(metadata),
      },
      update: {},
      include: { deliverables: { orderBy: { createdAt: "asc" } } },
    });
    if (stored.metadataHash !== metadataHash)
      throw new ApiError(
        409,
        "IMMUTABLE_METADATA",
        "The saved project details cannot be changed after initialization.",
      );
    await db.chainObservation.upsert({
      where: { agreementAddress: address },
      create: { agreementAddress: address, state: jsonState(state) },
      update: { state: jsonState(state) },
    });
    return NextResponse.json(stored, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
