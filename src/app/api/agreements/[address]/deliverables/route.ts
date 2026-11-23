import { NextResponse } from "next/server";
import { commitmentHash, deliverableSchema } from "@/lib/validation";
import { sessionWallet } from "@/lib/server/auth";
import { authoritativeAgreement } from "@/lib/server/agreements";
import { database } from "@/lib/server/db";
import {
  ApiError,
  apiError,
  readJson,
  requireSameOrigin,
} from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ address: string }> },
) {
  try {
    requireSameOrigin(request);
    const wallet = await sessionWallet();
    const { address } = await context.params;
    const input = deliverableSchema.parse(await readJson(request));
    const state = await authoritativeAgreement(address, wallet);
    if (state.freelancer !== wallet)
      throw new ApiError(
        403,
        "FREELANCER_REQUIRED",
        "Only the freelancer can submit deliverables.",
      );
    const milestone = state.milestones[input.milestoneIndex];
    const hash = await commitmentHash(input);
    if (
      !milestone ||
      !milestone.submitted ||
      milestone.submissionHashHex !== hash
    )
      throw new ApiError(
        409,
        "SUBMISSION_NOT_CONFIRMED",
        "This deliverable does not yet match a confirmed on-chain submission. Wait for confirmation, then retry.",
      );
    const db = database();
    if (
      !(await db.agreement.findUnique({
        where: { address },
        select: { address: true },
      }))
    )
      throw new ApiError(
        409,
        "METADATA_NOT_FOUND",
        "The client must save the project details before deliverable links can be stored.",
      );
    const deliverable = await db.deliverable.upsert({
      where: {
        agreementAddress_milestoneIndex_commitmentHash: {
          agreementAddress: address,
          milestoneIndex: input.milestoneIndex,
          commitmentHash: hash,
        },
      },
      create: {
        agreementAddress: address,
        milestoneIndex: input.milestoneIndex,
        url: input.url,
        note: input.note,
        commitmentHash: hash,
        submittedBy: wallet,
      },
      update: {},
    });
    return NextResponse.json(deliverable, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
