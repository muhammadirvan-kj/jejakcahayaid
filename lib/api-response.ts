import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ForbiddenError } from "@/lib/permissions";

export class UnauthorizedError extends Error {
  constructor(message = "Sesi tidak valid. Silakan login kembali.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: unknown
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export function handleApiError(err: unknown, fallbackMessage: string) {
  if (err instanceof UnauthorizedError) {
    return apiError("UNAUTHORIZED", err.message, 401);
  }
  if (err instanceof ForbiddenError) {
    return apiError("FORBIDDEN", err.message, 403);
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return apiError(
      "VALIDATION_ERROR",
      first?.message || "Input tidak valid.",
      400,
      err.issues
    );
  }
  if (err instanceof SyntaxError) {
    return apiError("INVALID_JSON", "Body JSON tidak valid.", 400);
  }
  return apiError("INTERNAL_ERROR", fallbackMessage, 500);
}
