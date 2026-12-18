import type { NextFunction, Response } from "express";
import {
  db,
  leadsTable,
  userRolesTable,
  leadDocumentsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { getPermissionsForRole, type AuthRequest } from "./auth";
import { validId } from "./conversion";

export async function documentAccess(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const user = req.user!;
  const [entry] = await db
    .select()
    .from(userRolesTable)
    .where(eq(userRolesTable.userId, user.userId));
  const role = entry?.role ?? "member";
  const perms = (await getPermissionsForRole(role)).leads;
  if (
    !perms?.read ||
    (req.method !== "GET" && req.method !== "HEAD" && !perms.update)
  ) {
    res.status(403).json({ message: "Access denied." });
    return;
  }
  const path = req.params.path;
  let id = req.params.leadId;
  if (path) {
    const fileUrl =
      "/api/storage/objects/" + (Array.isArray(path) ? path.join("/") : path);
    const [doc] = await db
      .select({ leadId: leadDocumentsTable.leadId })
      .from(leadDocumentsTable)
      .where(eq(leadDocumentsTable.fileUrl, fileUrl));
    id = doc?.leadId;
  }
  if (!id && req.path === "/uploads/request-url") return next();
  if (validId(id)) {
    const [lead] = await db
      .select({ owner: leadsTable.leadOwner, handler: leadsTable.dealHandler })
      .from(leadsTable)
      .where(eq(leadsTable.id, id));
    if (
      lead &&
      (role === "admin" ||
        lead.handler === user.userId ||
        (role !== "deal_handler" && lead.owner === user.userId))
    )
      return next();
  }
  res.status(404).json({ message: "Document or lead not found." });
}
