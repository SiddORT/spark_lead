import { CreateLeadBody } from "@workspace/api-zod";
import { ProjectError, validId } from "./conversion";

export function parseNewLead(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ProjectError("Expected a lead object.");
  }
  const fields: Record<string, unknown> = { ...input };
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value !== "string") continue;
    if (value.includes("\0"))
      throw new ProjectError("Invalid character in lead details.");
    if (!value.trim()) fields[key] = null;
  }
  for (const key of ["dealValue", "finalValue"]) {
    const value = fields[key];
    if (typeof value === "number" && Number.isFinite(value))
      fields[key] = String(value);
  }
  const parsed = CreateLeadBody.safeParse(fields);
  if (!parsed.success) {
    throw new ProjectError(
      parsed.error.issues[0]?.path[0] === "leadName"
        ? "Lead name is required."
        : "Invalid lead details. Check the submitted fields.",
    );
  }
  const data = parsed.data;
  const companyIds = [
    ...new Set(
      (data.companyIds ?? [])
        .filter((id) => id.trim())
        .map((id) => id.toLowerCase()),
    ),
  ];
  if (
    companyIds.some((id) => !validId(id)) ||
    (data.serviceId && !validId(data.serviceId))
  ) {
    throw new ProjectError("Choose a valid service and companies.");
  }
  const day = data.followUpDate;
  if (
    day &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      day.startsWith("0000") ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day)
  ) {
    throw new ProjectError("Choose a valid follow-up date (YYYY-MM-DD).");
  }
  return { ...data, leadName: data.leadName.trim(), companyIds };
}
