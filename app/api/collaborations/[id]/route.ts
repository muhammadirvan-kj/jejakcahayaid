import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";
import {
  deleteCollaboration,
  getCollaborationById,
  updateCollaboration,
} from "@/db/queries/collaborations";
import {
  collaborationPayloadSchema,
  validateCollaborationHierarchy,
} from "../route";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const existing = await getCollaborationById(id);
    if (!existing) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Data kolaborasi tidak ditemukan." } },
        { status: 404 }
      );
    }

    // Ensure user has permission on existing record
    validateCollaborationHierarchy(user, existing.level, existing.region_code);

    const body = await req.json();
    const parsed = collaborationPayloadSchema.parse(body);

    // Ensure user has permission on target level & region
    const normalizedRegion = validateCollaborationHierarchy(
      user,
      parsed.level,
      parsed.region_code
    );

    const updated = await updateCollaboration(id, {
      institutionName: parsed.institution_name,
      category: parsed.category,
      level: parsed.level,
      regionCode: normalizedRegion,
      contactName: parsed.contact_name,
      contactPhone: parsed.contact_phone,
      notes: parsed.notes,
    });

    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/collaborations/[id] PUT error:", err);
    return handleApiError(err, "Gagal memperbarui data kolaborasi.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const existing = await getCollaborationById(id);
    if (!existing) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Data kolaborasi tidak ditemukan." } },
        { status: 404 }
      );
    }

    validateCollaborationHierarchy(user, existing.level, existing.region_code);

    await deleteCollaboration(id);
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    console.error("api/collaborations/[id] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus data kolaborasi.");
  }
}
