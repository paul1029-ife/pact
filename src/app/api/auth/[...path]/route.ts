import { NextResponse } from "next/server";
import { getAuth, isNeonAuthConfigured } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Handler = (request: Request, context: { params: Promise<{ path: string[] }> }) => Promise<Response>;
const notConfigured = () =>
  NextResponse.json(
    { error: "Accounts aren't enabled on this deployment.", code: "AUTH_NOT_CONFIGURED" },
    { status: 503 },
  );
// Proxy every Better Auth endpoint to the branch's Managed Auth service.
const forward =
  (method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH"): Handler =>
  (request, context) =>
    isNeonAuthConfigured()
      ? (getAuth().handler()[method] as Handler)(request, context)
      : Promise.resolve(notConfigured());

export const GET = forward("GET");
export const POST = forward("POST");
export const PUT = forward("PUT");
export const DELETE = forward("DELETE");
export const PATCH = forward("PATCH");
