import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ForbiddenError } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { deleteMcpApiKey, toggleMcpApiKey } from "@/db/queries/mcp";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  is_active: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "superadmin") {
      throw new ForbiddenError("Hanya Superadmin yang dapat mengubah akses MCP.");
    }
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.parse(body);
    const updated = await toggleMcpApiKey(id, parsed.is_active);
    if (!updated) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "API key tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status API key MCP.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "superadmin") {
      throw new ForbiddenError("Hanya Superadmin yang dapat menghapus akses MCP.");
    }
    const { id } = await context.params;
    const deleted = await deleteMcpApiKey(id);
    if (!deleted) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "API key tidak ditemukan." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus API key MCP.");
  }
}
