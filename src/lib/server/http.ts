import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function apiError(error: unknown) {
  if (error instanceof ApiError)
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        error: "Please check the supplied fields.",
        code: "VALIDATION_ERROR",
        issues: error.issues,
      },
      { status: 400 },
    );
  // Never return connection strings, RPC internals or Prisma errors to the browser.
  return NextResponse.json(
    {
      error: "This request could not be completed. Please try again.",
      code: "SERVICE_UNAVAILABLE",
    },
    { status: 503 },
  );
}

export function appOrigin(request: Request): string {
  if (process.env.APP_URL) return new URL(process.env.APP_URL).origin;
  if (process.env.NODE_ENV === "production")
    throw new ApiError(
      503,
      "APP_URL_NOT_CONFIGURED",
      "APP_URL must be configured for wallet authentication.",
    );
  return new URL(request.url).origin;
}

export function requireSameOrigin(request: Request): void {
  if (request.headers.get("origin") !== appOrigin(request))
    throw new ApiError(
      403,
      "ORIGIN_REJECTED",
      "This action must be performed from the Pact application.",
    );
}

export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new ApiError(
      415,
      "JSON_REQUIRED",
      "Send an application/json request.",
    );
  const reader = request.body?.getReader();
  if (!reader)
    throw new ApiError(400, "EMPTY_BODY", "A request body is required.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > 64 * 1024) {
      await reader.cancel();
      throw new ApiError(413, "BODY_TOO_LARGE", "The request is too large.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "The request body is not valid JSON.",
    );
  }
}
