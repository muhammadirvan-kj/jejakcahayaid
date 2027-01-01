import "server-only";
import { query } from "@/lib/db";

export async function listFieldDefinitions() {
  const { rows } = await query(
    `SELECT id, key, label, description, field_type, is_required, is_active,
            applies_to, options, validation, group_label, sort_order
     FROM field_definitions
     ORDER BY sort_order ASC, id ASC`
  );
  return rows;
}

export async function createFieldDefinition(input: {
  key: string;
  label: string;
  description: string | null;
  fieldType: string;
  isRequired: boolean;
  appliesTo: string[];
  options: Array<string | { value: string; label: string }> | null;
  validation?: Record<string, unknown> | null;
  groupLabel: string;
}) {
  const { rows } = await query(
    `INSERT INTO field_definitions
       (key, label, description, field_type, is_required, is_active, applies_to, options, validation, group_label, sort_order)
     VALUES ($1,$2,$3,$4::field_type,$5,true,$6,$7::jsonb,$8::jsonb,$9,100)
     RETURNING id, key, label, description, field_type, is_required, is_active, applies_to, options, validation, group_label, sort_order`,
    [
      input.key,
      input.label,
      input.description,
      input.fieldType,
      input.isRequired,
      input.appliesTo,
      input.options ? JSON.stringify(input.options) : null,
      input.validation ? JSON.stringify(input.validation) : null,
      input.groupLabel,
    ]
  );
  return rows[0];
}

export async function updateFieldDefinition(
  id: string,
  input: {
    isActive?: boolean;
    label?: string;
    description?: string | null;
    fieldType?: string;
    groupLabel?: string;
    appliesTo?: string[];
    isRequired?: boolean;
    options?: Array<string | { value: string; label: string }> | null;
    validation?: Record<string, unknown> | null;
  }
) {
  const fields: string[] = [];
  const params: unknown[] = [];

  if (input.isActive !== undefined) {
    params.push(input.isActive);
    fields.push(`is_active = $${params.length}`);
  }
  if (input.label !== undefined) {
    params.push(input.label);
    fields.push(`label = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description);
    fields.push(`description = $${params.length}`);
  }
  if (input.fieldType !== undefined) {
    params.push(input.fieldType);
    fields.push(`field_type = $${params.length}::field_type`);
  }
  if (input.groupLabel !== undefined) {
    params.push(input.groupLabel);
    fields.push(`group_label = $${params.length}`);
  }
  if (input.appliesTo !== undefined) {
    params.push(input.appliesTo);
    fields.push(`applies_to = $${params.length}`);
  }
  if (input.isRequired !== undefined) {
    params.push(input.isRequired);
    fields.push(`is_required = $${params.length}`);
  }
  if (input.options !== undefined) {
    params.push(input.options ? JSON.stringify(input.options) : null);
    fields.push(`options = $${params.length}::jsonb`);
  }
  if (input.validation !== undefined) {
    params.push(input.validation ? JSON.stringify(input.validation) : null);
    fields.push(`validation = $${params.length}::jsonb`);
  }

  if (fields.length === 0) return null;

  params.push(id);
  const { rows } = await query(
    `UPDATE field_definitions
     SET ${fields.join(", ")}, updated_at = NOW()
     WHERE id = $${params.length}
     RETURNING id, key, label, description, field_type, is_required, is_active, applies_to, options, validation, group_label`,
    params
  );
  return rows[0] ?? null;
}

export async function deleteFieldDefinition(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM field_definitions WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] ?? null;
}
