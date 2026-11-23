import { PublicKey } from "@solana/web3.js";
import { z } from "zod";

export const walletAddressSchema = z.string().refine((value) => {
  try {
    return new PublicKey(value).toBase58() === value;
  } catch {
    return false;
  }
}, "Enter a valid Solana wallet address.");

export const baseUnitsSchema = z
  .string()
  .regex(/^[1-9]\d*$/, "Use a positive whole number of token base units.")
  .refine(
    (value) =>
      /^[1-9]\d*$/.test(value) &&
      value.length <= 20 &&
      BigInt(value) <= 18_446_744_073_709_551_615n,
    "Amount exceeds the token limit.",
  );

export const milestoneSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    description: z.string().trim().max(2000).default(""),
    amount: baseUnitsSchema,
    deadline: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((v) => {
        const date = new Date(`${v}T00:00:00Z`);
        return (
          Number.isFinite(date.getTime()) &&
          date.toISOString().slice(0, 10) === v
        );
      }, "Invalid date.")
      .nullable()
      .default(null),
  })
  .strict();

export const agreementMetadataSchema = z
  .object({
    version: z.literal(1),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(8000),
    client: walletAddressSchema,
    freelancer: walletAddressSchema,
    mint: walletAddressSchema,
    milestones: z.array(milestoneSchema).min(1).max(8),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.client === value.freelancer)
      ctx.addIssue({
        code: "custom",
        path: ["freelancer"],
        message: "Choose a different wallet for the freelancer.",
      });
    if (
      value.milestones.every((item) => /^[1-9]\d*$/.test(item.amount)) &&
      value.milestones.reduce((sum, item) => sum + BigInt(item.amount), 0n) >
        18_446_744_073_709_551_615n
    )
      ctx.addIssue({
        code: "custom",
        path: ["milestones"],
        message: "Total exceeds the token limit.",
      });
  });

export type AgreementMetadata = z.infer<typeof agreementMetadataSchema>;

export const createMetadataSchema = z
  .object({ address: walletAddressSchema, metadata: agreementMetadataSchema })
  .strict();
export const deliverableSchema = z
  .object({
    milestoneIndex: z.number().int().min(0).max(7),
    url: z
      .string()
      .url()
      .max(2000)
      .refine((value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      }, "Use a secure https:// deliverable link."),
    note: z.string().trim().min(1).max(4000),
  })
  .strict();
export type DeliverableInput = z.infer<typeof deliverableSchema>;

/** Stable JSON independent of object insertion order. Arrays retain milestone order. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

export async function commitmentHash(value: unknown): Promise<string> {
  const hash = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalJson(value)),
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Exact decimal conversion: floating point arithmetic is never used for money. */
export function tokenAmountToBaseUnits(
  input: string,
  decimals: number,
): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18)
    throw new Error("Unsupported token decimals.");
  if (!/^\d+(\.\d+)?$/.test(input))
    throw new Error("Enter a positive token amount.");
  const [whole, fraction = ""] = input.split(".");
  if (fraction.length > decimals)
    throw new Error(`Use at most ${decimals} decimal places.`);
  return baseUnitsSchema.parse(
    (
      BigInt(whole) * 10n ** BigInt(decimals) +
      BigInt(fraction.padEnd(decimals, "0") || "0")
    ).toString(),
  );
}
