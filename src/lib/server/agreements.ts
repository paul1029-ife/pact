import type { Prisma } from "@prisma/client";
import { fetchAgreement } from "@/lib/chain";
import {
  commitmentHash,
  type AgreementMetadata,
  walletAddressSchema,
} from "@/lib/validation";
import { requireParty } from "./auth";
import { database } from "./db";
import { ApiError } from "./http";

export function jsonState(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    ),
  );
}

export async function authoritativeAgreement(address: string, wallet: string) {
  walletAddressSchema.parse(address);
  const state = await fetchAgreement(address);
  if (!state)
    throw new ApiError(
      404,
      "AGREEMENT_NOT_FOUND",
      "This agreement has not been confirmed on Solana Devnet yet.",
    );
  requireParty(wallet, state);
  return state;
}

export async function validateMetadataAgainstChain(
  metadata: AgreementMetadata,
  state: Awaited<ReturnType<typeof authoritativeAgreement>>,
) {
  const hash = await commitmentHash(metadata);
  if (
    state.client !== metadata.client ||
    state.freelancer !== metadata.freelancer ||
    state.mint !== metadata.mint ||
    state.commitmentHex !== hash ||
    state.milestones.length !== metadata.milestones.length ||
    state.milestones.some(
      (milestone, index) =>
        milestone.amount.toString() !== metadata.milestones[index].amount,
    )
  ) {
    throw new ApiError(
      409,
      "COMMITMENT_MISMATCH",
      "These agreement details do not match the immutable terms committed on Solana.",
    );
  }
  return hash;
}

export async function reconcileAgreement(address: string, wallet: string) {
  const state = await authoritativeAgreement(address, wallet);
  const db = database();
  const stored = await db.agreement.findUnique({
    where: { address },
    include: { deliverables: { orderBy: { createdAt: "asc" } } },
  });
  if (!stored)
    throw new ApiError(
      404,
      "METADATA_NOT_FOUND",
      "This agreement exists on-chain, but its project details have not been saved yet. The client can retry saving the original details.",
    );
  await db.chainObservation.upsert({
    where: { agreementAddress: address },
    create: { agreementAddress: address, state: jsonState(state) },
    update: { state: jsonState(state) },
  });
  return {
    ...stored,
    chain: jsonState(state),
    observedAt: new Date().toISOString(),
  };
}
