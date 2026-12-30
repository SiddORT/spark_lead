import { parseNewLead } from "../lib/new-lead";
import {GetLatestLeadNotesQueryParams, GetLatestLeadNotesResponse} from '@workspace/api-zod';
import {notifyFollowUp,watchFollowUp} from '../lib/follow-up-signals';
import {type Tx, validId, validateLeadStep,syncLead,ProjectError} from "../lib/conversion";
import { Router } from "express";
import { v4 as uuidv4, v5 as uuidv5 } from "uuid";
import { db } from "@workspace/db";
import {
  leadsTable,
  leadNotesTable,
  leadActivitiesTable,
  leadCompaniesTable,
  leadDocumentsTable,
  leadValueHistoryTable,
  leadFollowersTable,
  companiesTable,
  servicesTable,
  usersTable,
  whitelistedUsersTable,
  auditLogTable,
  pipelineStagesTable,
  pipelineStatusesTable,
} from "@workspace/db";
import leadDocumentsRouter from "./lead-documents";
import { eq, inArray, and, or, gte, asc, desc, sql } from "drizzle-orm";
import { requireAuth, requirePermission } from "../lib/auth";
import type { AuthRequest } from "../lib/auth";
import { sendActivityAlertEmail, type ActivityChange } from "../lib/email";

// ── Recipients helper: owner + handler + followers, minus actor, deduped ─────
async function getLeadNotificationRecipientIds(
  leadId: string,
  actorId: string,
): Promise<string[]> {
  const lead = await db
    .select({ leadOwner: leadsTable.leadOwner, dealHandler: leadsTable.dealHandler })
    .from(leadsTable)
    .where(eq(leadsTable.id, leadId))
    .limit(1);
  if (!lead[0]) return [];

  const followers = await db
    .select({ userId: leadFollowersTable.userId })
    .from(leadFollowersTable)
    .where(eq(leadFollowersTable.leadId, leadId));

  const ids = [
    lead[0].leadOwner,
    lead[0].dealHandler,
    ...followers.map((f) => f.userId),
  ].filter((id): id is string => !!id && id !== actorId);

  return Array.from(new Set(ids));
}

// ── Human-readable field labels ───────────────────────────────────────────────
const FIELD_LABELS: Record<string, string> = {
  pipelineStageId:  "Pipeline Stage",
  pipelineStatusId: "Pipeline Status",
  stage:            "Stage",
  leadType:         "Lead Type",
  contactEmail:     "Contact Email",
  phone:            "Phone",
  serviceId:        "Service",
  company:          "Company",
  leadOwner:        "Lead Owner",
  dealHandler:      "Deal Handler",
  dealValue:        "Deal Value",
  value:            "Value",
  followUpDate:     "Follow-up Date",
  nextAction:       "Next Action",
  emotionalState:   "Emotional State",
  decisionRole:     "Decision Role",
  strategicTier:    "Strategic Tier",
  customHook:       "Custom Hook",
  objection:        "Objection",
  outcome:          "Outcome",
  killReason:       "Kill Reason",
  leadKillReason:   "Lead Kill Reason",
  internalRating:   "Internal Rating",
  frictionPoint:    "Friction Point",
  finalValue:       "Final Value",
  closureNote:      "Closure Note",
};

// ── Resolve a raw DB value to a human-readable string ────────────────────────
async function resolveFieldValue(field: string, value: string): Promise<string> {
  if (!value || value === "null" || value === "undefined") return "—";

  if (field === "pipelineStageId") {
    const row = await db.select().from(pipelineStagesTable)
      .where(eq(pipelineStagesTable.id, value)).limit(1);
    return row[0]?.displayName || row[0]?.name || "—";
  }

  if (field === "pipelineStatusId") {
    const row = await db.select().from(pipelineStatusesTable)
      .where(eq(pipelineStatusesTable.id, value)).limit(1);
    return row[0]?.displayName || row[0]?.name || "—";
  }

  if (field === "leadOwner" || field === "dealHandler") {
    const row = await db.select().from(usersTable)
      .where(eq(usersTable.id, value)).limit(1);
    return row[0]?.displayName || row[0]?.email || "—";
  }

  if (field === "serviceId") {
    const row = await db.select().from(servicesTable)
      .where(eq(servicesTable.id, value)).limit(1);
    return row[0]?.name || "—";
  }

  if (field === "dealValue" || field === "value" || field === "finalValue") {
    const num = parseFloat(value);
    if (!isNaN(num)) return `₹${num.toLocaleString("en-IN")}`;
    return value;
  }

  if (field === "followUpDate") {
    try {
      return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    } catch { return value; }
  }

  return value;
}

// ── Resolve raw activity entries into labelled, human-readable changes ────────
async function resolveActivitiesForEmail(
  activities: Array<{ field_name: string; old_value: string; new_value: string }>
): Promise<ActivityChange[]> {
  const resolved: ActivityChange[] = [];
  for (const a of activities) {
    const label    = FIELD_LABELS[a.field_name] || a.field_name;
    const oldValue = await resolveFieldValue(a.field_name, a.old_value);
    const newValue = await resolveFieldValue(a.field_name, a.new_value);
    resolved.push({ label, oldValue, newValue });
  }
  return resolved;
}

const router = Router();

// Apply the existing list visibility rule to exports and individual lead operations too.
// Validate new choices only: historical assignments must survive unrelated edits.
async function validateAssignments(tx: Tx, data: Partial<typeof leadsTable.$inferSelect>, old?: typeof leadsTable.$inferSelect) {
  const ids = new Set<string>();
  for (const key of ["leadOwner", "dealHandler"] as const) {
    const id = data[key];
    if (id == null || id === "" || id === old?.[key]) continue;
    if (!validId(id)) throw new ProjectError("Choose an active lead owner or handler.");
    ids.add(id);
  }
  if (!ids.size) return;
  const active = await tx.select({id: usersTable.id}).from(usersTable)
    .innerJoin(whitelistedUsersTable, eq(whitelistedUsersTable.email, usersTable.email))
    .where(and(inArray(usersTable.id, [...ids]), eq(whitelistedUsersTable.status, "active"))).for("share");
  if (active.length !== ids.size) throw new ProjectError("Choose an active lead owner or handler.");
}

function leadScope({role, userId}: NonNullable<AuthRequest['user']>) {
  const handler = eq(leadsTable.dealHandler, userId);
  if (role === 'deal_handler') return handler;
  if (role === 'manager' || role === 'lead_owner') return or(eq(leadsTable.leadOwner, userId), handler);
  return undefined;
}


async function getLeadWithRelations(leadId: string, reader: Pick<Tx, "select"> = db) {
  const lead = await reader
    .select()
    .from(leadsTable)
    .where(eq(leadsTable.id, leadId))
    .limit(1);
  if (!lead[0]) return null;

  const linkedCompanies = await reader
    .select({ company: companiesTable })
    .from(leadCompaniesTable)
    .leftJoin(companiesTable, eq(leadCompaniesTable.companyId, companiesTable.id))
    .where(eq(leadCompaniesTable.leadId, leadId));

  let serviceName: string | null = null;
  if (lead[0].serviceId) {
    const svc = await reader
      .select()
      .from(servicesTable)
      .where(eq(servicesTable.id, lead[0].serviceId))
      .limit(1);
    serviceName = svc[0]?.name || null;
  }

  let stageInfo: any = null;
  if (lead[0].pipelineStageId) {
    const st = await reader.select().from(pipelineStagesTable).where(eq(pipelineStagesTable.id, lead[0].pipelineStageId!)).limit(1);
    stageInfo = st[0] || null;
  }

  let statusInfo: any = null;
  if (lead[0].pipelineStatusId) {
    const st = await reader.select().from(pipelineStatusesTable).where(eq(pipelineStatusesTable.id, lead[0].pipelineStatusId!)).limit(1);
    statusInfo = st[0] || null;
  }

  // Compute activeFollowUpDate from latest note with a followUpDate set
  const latestNoteWithDate = await reader
    .select({ followUpDate: leadNotesTable.followUpDate })
    .from(leadNotesTable)
    .where(and(eq(leadNotesTable.leadId, leadId), sql`${leadNotesTable.followUpDate} IS NOT NULL`))
    .orderBy(desc(leadNotesTable.createdAt))
    .limit(1);
  const activeFollowUpDate = latestNoteWithDate[0]?.followUpDate ?? lead[0].followUpDate ?? null;

  return {
    ...lead[0],
    serviceName,
    companies: linkedCompanies.map((lc) => lc.company).filter(Boolean),
    stageInfo,
    statusInfo,
    activeFollowUpDate,
  };
}

function formatLead(lead: any) {
  const stage = lead.stageInfo;
  const status = lead.statusInfo;
  const isClosed = (status?.isWon === true) || (status?.isLost === true);
  // Closed leads are removed from all follow-up surfaces
  const activeFollowUpDate = isClosed
    ? null
    : (lead.activeFollowUpDate ?? lead.followUpDate ?? null);
  return {
    id: lead.id,
    leadName: lead.leadName,
    createdBy: lead.createdBy,
    // ─── New pipeline fields ───
    pipelineStageId:  lead.pipelineStageId  || null,
    pipelineStatusId: lead.pipelineStatusId || null,
    stageName:        stage?.displayName    || null,
    stageColor:       stage?.color          || null,
    stageSortOrder:   stage?.sortOrder      || null,
    stageIsTerminal:  stage?.isTerminal     ?? null,
    statusName:       status?.displayName   || null,
    statusColor:      status?.color         || null,
    statusIsWon:      status?.isWon         ?? false,
    statusIsLost:     status?.isLost        ?? false,
    // ─── Legacy (kept for backward compat) ───
    stage: lead.stage,
    outcome: lead.outcome,
    leadType: lead.leadType,
    contactEmail: lead.contactEmail,
    phone: lead.phone,
    serviceId: lead.serviceId,
    serviceName: lead.serviceName || null,
    company: lead.company,
    leadOwner: lead.leadOwner,
    dealHandler: lead.dealHandler,
    dealValue: lead.dealValue,
    value: lead.value,
    description: lead.description || null,
    followUpDate: lead.followUpDate,
    activeFollowUpDate,
    nextAction: lead.nextAction,
    sourceContext: lead.sourceContext,
    internalRating: lead.internalRating,
    resolvedAt: lead.resolvedAt?.toISOString?.() || (typeof lead.resolvedAt === "string" ? lead.resolvedAt : null),
    leadKillReason: lead.leadKillReason || null,
    finalValue: lead.finalValue || null,
    valueUpdatedAt: lead.valueUpdatedAt?.toISOString?.() || null,
    valueUpdatedBy: lead.valueUpdatedBy || null,
    closureNote: lead.closureNote || null,
    companies: (lead.companies || []).map((c: any) => ({
      id: c?.id,
      name: c?.name,
      industry: c?.industry || null,
      notes: c?.notes || null,
      createdBy: c?.createdBy || null,
      createdAt: c?.createdAt?.toISOString?.() || new Date().toISOString(),
    })),
    createdAt: lead.createdAt?.toISOString?.() || lead.createdAt,
    updatedAt: lead.updatedAt?.toISOString?.() || lead.updatedAt,
  };
}

router.get('/follow-up-changes', requireAuth, requirePermission('leads','read'), (_req,res)=>watchFollowUp(res));

router.get('/latest-notes', requireAuth, requirePermission('leads','read'), async(req:AuthRequest,res)=>{
  const params=GetLatestLeadNotesQueryParams.safeParse(req.query);
  const ids=params.success ? params.data.ids.split(',') : [];
  if(!ids.length || ids.length>100 || !ids.every(validId)){
    res.status(400).json({message:'Expected one to 100 lead IDs'});
    return;
  }
  const rows=await db.selectDistinctOn([leadNotesTable.leadId],{
    id:leadNotesTable.id,leadId:leadNotesTable.leadId,userId:leadNotesTable.userId,
    content:leadNotesTable.content,createdAt:leadNotesTable.createdAt,
    followUpDate:leadNotesTable.followUpDate,authorName:usersTable.displayName,
  }).from(leadNotesTable)
    .innerJoin(leadsTable,eq(leadsTable.id,leadNotesTable.leadId))
    .leftJoin(usersTable,eq(usersTable.id,leadNotesTable.userId))
    .where(and(inArray(leadsTable.id,ids),leadScope(req.user!)))
    .orderBy(leadNotesTable.leadId,desc(leadNotesTable.createdAt),desc(leadNotesTable.id));
  res.set('Cache-Control','private, no-store').json(GetLatestLeadNotesResponse.parse(rows.map(row=>({
    ...row,createdAt:row.createdAt.toISOString(),authorName:row.authorName||'Unknown',
  }))));
});

router.use((req,res,next)=>{
  if(['PATCH','POST','DELETE'].includes(req.method) && /^\/(?:[^/]+(?:\/notes(?:\/[^/]+)?)?)?\/?$/.test(req.path)){
    res.once('finish',()=>{if(res.statusCode<300)notifyFollowUp()});
  }
  next();
});

router.get("/export/csv", requireAuth, requirePermission("leads", "read"), requirePermission("leads", "export"), async (req: AuthRequest, res) => {
  try {
    const leads = await db.select().from(leadsTable).where(leadScope(req.user!)).orderBy(desc(leadsTable.createdAt));

    const headers = [
      "Lead Name", "Contact Email", "Phone", "Lead Type",
      "Stage", "Status",
      "Service", "Companies", "Lead Owner", "Deal Handler",
      "Deal Value", "Follow-up Date", "Next Action", "Created"
    ];

    const rows = await Promise.all(
      leads.map(async (lead) => {
        let serviceName = "";
        if (lead.serviceId) {
          const svc = await db.select().from(servicesTable).where(eq(servicesTable.id, lead.serviceId)).limit(1);
          serviceName = svc[0]?.name || "";
        }
        const linkedCompanies = await db
          .select({ name: companiesTable.name })
          .from(leadCompaniesTable)
          .leftJoin(companiesTable, eq(leadCompaniesTable.companyId, companiesTable.id))
          .where(eq(leadCompaniesTable.leadId, lead.id));

        let stageName = "";
        if (lead.pipelineStageId) {
          const st = await db.select().from(pipelineStagesTable).where(eq(pipelineStagesTable.id, lead.pipelineStageId)).limit(1);
          stageName = st[0]?.displayName || "";
        }
        let statusName = "";
        if (lead.pipelineStatusId) {
          const st = await db.select().from(pipelineStatusesTable).where(eq(pipelineStatusesTable.id, lead.pipelineStatusId)).limit(1);
          statusName = st[0]?.displayName || "";
        }

        return [
          lead.leadName,
          lead.contactEmail || "",
          lead.phone || "",
          lead.leadType || "",
          stageName,
          statusName,
          serviceName,
          linkedCompanies.map((c) => c.name).join("; "),
          lead.leadOwner || "",
          lead.dealHandler || "",
          lead.dealValue || "",
          lead.followUpDate || "",
          lead.nextAction || "",
          lead.createdAt.toISOString(),
        ];
      })
    );

    const csvContent = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const today = new Date().toISOString().split("T")[0];
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Disposition", `attachment; filename=leads-${today}.csv`);
    res.send(csvContent);
  } catch (err) {
    req.log.error({ err }, "Export CSV error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.get("/", requireAuth, requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const leads = await db.select().from(leadsTable).where(leadScope(req.user!)).orderBy(desc(leadsTable.createdAt));

    // Fetch all pipeline stages/statuses once (batch for performance)
    const allStages = await db.select().from(pipelineStagesTable);
    const allStatuses = await db.select().from(pipelineStatusesTable);

    // Batch-fetch latest note followUpDate per lead
    const leadIds = leads.map((l) => l.id);
    const notesWithDates = leadIds.length > 0
      ? await db
          .select({ leadId: leadNotesTable.leadId, followUpDate: leadNotesTable.followUpDate, createdAt: leadNotesTable.createdAt })
          .from(leadNotesTable)
          .where(and(inArray(leadNotesTable.leadId, leadIds), sql`${leadNotesTable.followUpDate} IS NOT NULL`))
          .orderBy(desc(leadNotesTable.createdAt))
      : [];
    // Build map: leadId → latest note followUpDate
    const latestNoteFollowUpMap = new Map<string, string>();
    for (const n of notesWithDates) {
      if (!latestNoteFollowUpMap.has(n.leadId) && n.followUpDate) {
        latestNoteFollowUpMap.set(n.leadId, n.followUpDate);
      }
    }

    // Limit both lookups to the leads already visible to this viewer.
    const links = leadIds.length ? await db
      .select({ leadId: leadCompaniesTable.leadId, company: companiesTable })
      .from(leadCompaniesTable)
      .leftJoin(companiesTable, eq(leadCompaniesTable.companyId, companiesTable.id))
      .where(inArray(leadCompaniesTable.leadId, leadIds)) : [];
    const byLead = new Map<string, typeof links>();
    for (const link of links) {
      const group = byLead.get(link.leadId);
      if (group) group.push(link);
      else byLead.set(link.leadId, [link]);
    }
    const serviceIds = [...new Set(leads.flatMap(l => l.serviceId ? [l.serviceId] : []))];
    const services = serviceIds.length ? await db
      .select({ id: servicesTable.id, name: servicesTable.name })
      .from(servicesTable).where(inArray(servicesTable.id, serviceIds)) : [];
    const names = new Map(services.map(s => [s.id, s.name]));

    const result = leads.map(lead => {
      const linkedCompanies = byLead.get(lead.id) ?? [];
      const serviceName = lead.serviceId ? names.get(lead.serviceId) || null : null;
      const stageInfo = lead.pipelineStageId
        ? allStages.find((s) => s.id === lead.pipelineStageId) || null
        : null;
      const statusInfo = lead.pipelineStatusId
        ? allStatuses.find((s) => s.id === lead.pipelineStatusId) || null
        : null;
      return formatLead({
        ...lead,
        serviceName,
        companies: linkedCompanies.map((lc) => lc.company),
        stageInfo,
        statusInfo,
        activeFollowUpDate: latestNoteFollowUpMap.get(lead.id) ?? lead.followUpDate ?? null,
      });
    });

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Get leads error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/", requireAuth, requirePermission("leads", "create"), async (req: AuthRequest, res) => {
  try {
    const key = req.get("Idempotency-Key");
    if (key !== undefined && !validId(key)) {
      res.status(400).json({ message: "Invalid submission identifier." });
      return;
    }
    // One creation event per actor and submission. Its unique key is claimed
    // inside the lead transaction so even concurrent retries roll back fully.
    const eventId = key ? uuidv5(`lead-create:${key.toLowerCase()}`, req.user!.userId) : uuidv4();
    const { companyIds, ...data } = parseNewLead(req.body);
    const leadId = uuidv4();

    const response = await db.transaction(async (tx) => {
      await validateAssignments(tx, data);
      const isWon = await validateLeadStep(tx, data.pipelineStageId || null, data.pipelineStatusId || null);
      await tx.insert(leadsTable).values({
        id: leadId,
        leadName: data.leadName,
        description: data.description || null,
        createdBy: req.user!.userId,
        stage: "discovery",
        pipelineStageId: data.pipelineStageId || null,
        pipelineStatusId: data.pipelineStatusId || null,
        leadType: data.leadType || null,
        contactEmail: data.contactEmail || null,
        phone: data.phone || null,
        serviceId: data.serviceId || null,
        company: data.company || null,
        leadOwner: data.leadOwner || null,
        dealHandler: data.dealHandler || null,
        dealValue: data.dealValue || null,
        finalValue: data.finalValue == null ? null : String(data.finalValue),
        closureNote: data.closureNote || null,
        followUpDate: data.followUpDate || null,
        nextAction: data.nextAction || null,
        sourceContext: data.sourceContext || null,
      });

      if (companyIds && companyIds.length > 0) {
        await tx.insert(leadCompaniesTable).values(
          companyIds.map((cId: string) => ({
            id: uuidv4(),
            leadId,
            companyId: cId,
          }))
        );
      }

      const [created] = await tx.insert(leadActivitiesTable).values({
        id: eventId,
        leadId,
        userId: req.user!.userId,
        action: "created",
      }).onConflictDoNothing({ target: leadActivitiesTable.id }).returning({ id: leadActivitiesTable.id });
      if (!created) {
        throw new ProjectError("This draft was already saved. No duplicate was created. Check the Dashboard before making further changes.", 409);
      }

      // A newly inserted lead has no prior project to seal. Only a Won status
      // needs project conversion here; edits still reconcile existing projects.
      if (isWon) await syncLead(tx, leadId, req.user!.userId);
      const lead = await getLeadWithRelations(leadId, tx);
      if (!lead) throw new Error("Created lead could not be read");
      return formatLead(lead);
    });
    res.status(201).json(response);
  } catch (err) {
    if(err instanceof ProjectError){res.status(err.status).json({message:err.message});return;}
    const error = err as { cause?: { code?: string }; code?: string };
    const code = error.cause?.code ?? error.code;
    if (code === "23503") {
      res.status(400).json({ message: "A selected record no longer exists. Refresh and select it again." });
      return;
    }
    req.log.error({ code }, "Create lead error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.use("/:id", requireAuth, async (req: AuthRequest, res, next) => {
  const scope = leadScope(req.user!);
  if (!scope) return next();
  const [visible] = await db.select({ id: leadsTable.id }).from(leadsTable)
    .where(and(eq(leadsTable.id, req.params.id), scope));
  if (!visible) {
    res.status(404).json({ message: 'Lead not found' });
    return;
  }
  next();
});

router.get("/:id", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const lead = await getLeadWithRelations(req.params.id);
    if (!lead) {
      res.status(404).json({ message: "Lead not found" });
      return;
    }
    res.json(formatLead(lead));
  } catch (err) {
    req.log.error({ err }, "Get lead error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.patch("/:id", requirePermission("leads", "update"), async (req: AuthRequest, res) => {
  try {
    const activities = await db.transaction(async (tx) => {

      const existing = await tx
        .select()
        .from(leadsTable)
        .where(and(eq(leadsTable.id, req.params.id), leadScope(req.user!)))
        .limit(1).for("update");

      if (!existing[0]) {
        throw new ProjectError("Lead not found",404);
      }

      const old = existing[0];
      const { companyIds, ...updateData } = req.body;

      await validateAssignments(tx, updateData, old);
      if(updateData.pipelineStageId!==undefined||updateData.pipelineStatusId!==undefined)await validateLeadStep(tx,updateData.pipelineStageId===undefined?old.pipelineStageId:updateData.pipelineStageId,updateData.pipelineStatusId===undefined?old.pipelineStatusId:updateData.pipelineStatusId);
      // Track changes for activity log
      const activities: any[] = [];
      const trackableFields = [
        "pipelineStageId", "pipelineStatusId",
        "stage", "leadType", "contactEmail", "phone", "serviceId", "company",
        "leadOwner", "dealHandler", "dealValue", "value", "followUpDate",
        "nextAction", "emotionalState", "decisionRole", "strategicTier",
        "customHook", "objection", "outcome", "killReason", "leadKillReason", "internalRating", "frictionPoint",
        "finalValue", "closureNote"
      ];

      for (const field of trackableFields) {
        if (updateData[field] !== undefined) {
          const oldVal = (old as any)[field];
          const newVal = updateData[field];
          if (String(oldVal) !== String(newVal)) {
            activities.push({ field_name: field, old_value: String(oldVal || ""), new_value: String(newVal || "") });
          }
        }
      }

      // Auto-set resolved_at when moving to a terminal pipeline status or legacy outcome change
      // Also auto-clear followUpDate on closure so closed leads don't appear in the follow-up system
      let autoResolvedAt: Date | undefined;
      let autoClearFollowUp = false;
      if (updateData.pipelineStatusId) {
        const newStatus = await tx.select().from(pipelineStatusesTable)
          .where(eq(pipelineStatusesTable.id, updateData.pipelineStatusId)).limit(1);
        if (newStatus[0] && (newStatus[0].isWon || newStatus[0].isLost)) {
          if (!old.resolvedAt) autoResolvedAt = new Date();
          autoClearFollowUp = true;
        }
      } else if (updateData.outcome && updateData.outcome !== "wip" && !old.resolvedAt) {
        autoResolvedAt = new Date();
        autoClearFollowUp = true;
      }

      const dbUpdate: any = { updatedAt: new Date() };
      if (updateData.leadName !== undefined) dbUpdate.leadName = updateData.leadName;
      if (updateData.description !== undefined) dbUpdate.description = updateData.description || null;
      if (updateData.pipelineStageId !== undefined) dbUpdate.pipelineStageId = updateData.pipelineStageId;
      if (updateData.pipelineStatusId !== undefined) dbUpdate.pipelineStatusId = updateData.pipelineStatusId;
      if (updateData.stage !== undefined) dbUpdate.stage = updateData.stage;
      if (updateData.leadType !== undefined) dbUpdate.leadType = updateData.leadType;
      if (updateData.contactEmail !== undefined) dbUpdate.contactEmail = updateData.contactEmail;
      if (updateData.phone !== undefined) dbUpdate.phone = updateData.phone;
      if (updateData.serviceId !== undefined) dbUpdate.serviceId = updateData.serviceId;
      if (updateData.company !== undefined) dbUpdate.company = updateData.company;
      if (updateData.leadOwner !== undefined) dbUpdate.leadOwner = updateData.leadOwner;
      if (updateData.dealHandler !== undefined) dbUpdate.dealHandler = updateData.dealHandler;
      if (updateData.dealValue !== undefined) dbUpdate.dealValue = updateData.dealValue;
      if (updateData.value !== undefined) dbUpdate.value = updateData.value;
      if (updateData.followUpDate !== undefined) dbUpdate.followUpDate = updateData.followUpDate;
      if (updateData.nextAction !== undefined) dbUpdate.nextAction = updateData.nextAction;
      if (updateData.sourceContext !== undefined) dbUpdate.sourceContext = updateData.sourceContext;
      if (updateData.emotionalState !== undefined) dbUpdate.emotionalState = updateData.emotionalState;
      if (updateData.decisionRole !== undefined) dbUpdate.decisionRole = updateData.decisionRole;
      if (updateData.strategicTier !== undefined) dbUpdate.strategicTier = updateData.strategicTier;
      if (updateData.customHook !== undefined) dbUpdate.customHook = updateData.customHook;
      if (updateData.objection !== undefined) dbUpdate.objection = updateData.objection;
      if (updateData.outcome !== undefined) dbUpdate.outcome = updateData.outcome;
      if (updateData.killReason !== undefined) dbUpdate.killReason = updateData.killReason;
      if (updateData.leadKillReason !== undefined) dbUpdate.leadKillReason = updateData.leadKillReason || null;
      if (updateData.internalRating !== undefined) dbUpdate.internalRating = updateData.internalRating;
      if (updateData.frictionPoint !== undefined) dbUpdate.frictionPoint = updateData.frictionPoint;
      if (updateData.resolvedAt !== undefined) dbUpdate.resolvedAt = updateData.resolvedAt;
      if (autoResolvedAt) dbUpdate.resolvedAt = autoResolvedAt;
      if (autoClearFollowUp) dbUpdate.followUpDate = null;
      if (updateData.closureNote !== undefined) dbUpdate.closureNote = updateData.closureNote || null;

      // finalValue: track change + auto-set valueUpdatedAt/By
      let valueHistoryEntry: any = null;
      if (updateData.finalValue !== undefined) {
        const oldFinal = old.finalValue;
        const newFinal = updateData.finalValue === 0 ? "0" : updateData.finalValue || null;
        if (String(oldFinal || "") !== String(newFinal || "")) {
          valueHistoryEntry = {
            id: uuidv4(),
            leadId: req.params.id,
            oldValue: oldFinal || old.dealValue || null,
            newValue: newFinal,
            changedBy: req.user!.userId,
            reason: "Won Adjustment",
          };
        }
        dbUpdate.finalValue = newFinal;
        dbUpdate.valueUpdatedAt = new Date();
        dbUpdate.valueUpdatedBy = req.user!.userId;
      }

      await tx.update(leadsTable).set(dbUpdate).where(eq(leadsTable.id, req.params.id));

      // Insert value history after lead update
      if (valueHistoryEntry) {
        await tx.insert(leadValueHistoryTable).values(valueHistoryEntry);
      }

      if (companyIds !== undefined) {
        const uniqueCompanyIds: string[] = [...new Set<string>((companyIds as string[]).filter(Boolean))];
        await tx.delete(leadCompaniesTable).where(eq(leadCompaniesTable.leadId, req.params.id));
        if (uniqueCompanyIds.length > 0) {
          await tx.insert(leadCompaniesTable).values(
            uniqueCompanyIds.map((cId: string) => ({
              id: uuidv4(),
              leadId: req.params.id,
              companyId: cId,
            }))
          );
        }
      }

      // Log activities
      if (activities.length > 0) {
        await tx.insert(leadActivitiesTable).values(
          activities.map((a) => ({
            id: uuidv4(),
            leadId: req.params.id,
            userId: req.user!.userId,
            action: "field_update",
            fieldName: a.field_name,
            oldValue: a.old_value,
            newValue: a.new_value,
          }))
        );

      }
      await syncLead(tx,req.params.id,req.user!.userId);
      return activities;
    });
    if(activities.length){
      // Send activity alert emails — owner + handler + followers, minus actor, deduped
      const updated = await db.select().from(leadsTable).where(eq(leadsTable.id, req.params.id)).limit(1);
      if (updated[0]) {
        const actorId = req.user!.userId;
        const recipientIds = await getLeadNotificationRecipientIds(req.params.id, actorId);
        if (recipientIds.length > 0) {
          const actor = await db.select().from(usersTable).where(eq(usersTable.id, actorId)).limit(1);
          const resolvedChanges = await resolveActivitiesForEmail(activities);
          for (const recipientId of recipientIds) {
            try {
              const user = await db.select().from(usersTable).where(eq(usersTable.id, recipientId)).limit(1);
              if (user[0]?.email) {
                await sendActivityAlertEmail({
                  recipientEmail: user[0].email,
                  leadName: updated[0].leadName,
                  changes: resolvedChanges,
                  actorName: actor[0]?.displayName || req.user!.email,
                });
              }
            } catch {
              // ignore email errors
            }
          }
        }
      }
    }

    const lead = await getLeadWithRelations(req.params.id);
    res.json(formatLead(lead));
  } catch (err) {
    if(err instanceof ProjectError){res.status(err.status).json({message:err.message});return;}
    req.log.error({ err }, "Update lead error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.delete("/:id", requirePermission("leads", "delete"), async (req: AuthRequest, res) => {
  try {
    const lead = await db.select().from(leadsTable).where(eq(leadsTable.id, req.params.id)).limit(1);
    if (!lead[0]) {
      res.status(404).json({ message: "Lead not found" });
      return;
    }

    await db.transaction(async (tx) => {

      await tx.insert(auditLogTable).values({
        id: uuidv4(),
        userId: req.user!.userId,
        action: "delete",
        resource: "leads",
        resourceId: req.params.id,
        details: { leadName: lead[0].leadName },
    });

    const removed = await tx.delete(leadsTable).where(and(eq(leadsTable.id, req.params.id), leadScope(req.user!))).returning({id: leadsTable.id});
    if (!removed.length) throw new ProjectError('Lead not found', 404);

    });
    res.json({ success: true, message: "Lead deleted" });
  } catch (err) {
    if (err instanceof ProjectError) return void res.status(err.status).json({ message: err.message });
    if ((err as any)?.cause?.constraint?.startsWith('projects_lead_id') || (err as any)?.constraint?.startsWith('projects_lead_id')) {res.status(409).json({message:'This lead is linked to a project and cannot be deleted.'});return;}
    req.log.error({ err }, "Delete lead error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// Notes
router.get("/:id/notes", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const notes = await db
      .select({note:leadNotesTable,authorName:usersTable.displayName})
      .from(leadNotesTable)
      .leftJoin(usersTable,eq(leadNotesTable.userId,usersTable.id))
      .where(eq(leadNotesTable.leadId, req.params.id))
      .orderBy(leadNotesTable.createdAt,leadNotesTable.id);
    const result=notes.map(({note,authorName})=>({
      ...note,createdAt:note.createdAt.toISOString(),authorName:authorName||'Unknown',
    }));
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Get notes error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/:id/notes", requirePermission("leads", "create"), async (req: AuthRequest, res) => {
  try {
    const { content, stageContext, followUpDate } = req.body;
    if (!content) {
      res.status(400).json({ message: "Content is required" });
      return;
    }

    // Idempotency guard: reject a duplicate note with identical content from the
    // same user for the same lead submitted within the last 5 seconds.
    const fiveSecondsAgo = new Date(Date.now() - 5000);
    const recentDuplicate = await db
      .select()
      .from(leadNotesTable)
      .where(
        and(
          eq(leadNotesTable.leadId, req.params.id),
          eq(leadNotesTable.userId, req.user!.userId),
          eq(leadNotesTable.content, content),
          gte(leadNotesTable.createdAt, fiveSecondsAgo),
        ),
      )
      .limit(1);

    if (recentDuplicate.length > 0) {
      // Return the existing note silently — idempotent response
      res.status(201).json(recentDuplicate[0]);
      return;
    }

    const noteId = uuidv4();
    await db.insert(leadNotesTable).values({
      id: noteId,
      leadId: req.params.id,
      userId: req.user!.userId,
      content,
      stageContext: stageContext || null,
      followUpDate: followUpDate || null,
    });

    await db.insert(leadActivitiesTable).values({
      id: uuidv4(),
      leadId: req.params.id,
      userId: req.user!.userId,
      action: "note_added",
      noteContent: content,
      newValue: followUpDate || null,
    });

    // Bump the lead's updatedAt so the table re-sorts to top
    await db.update(leadsTable).set({ updatedAt: new Date() }).where(eq(leadsTable.id, req.params.id));

    const note = await db.select().from(leadNotesTable).where(eq(leadNotesTable.id, noteId)).limit(1);
    const author = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);

    // Send activity alert — owner + handler + followers, minus actor, deduped
    const lead = await db.select().from(leadsTable).where(eq(leadsTable.id, req.params.id)).limit(1);
    if (lead[0]) {
      const actorId = req.user!.userId;
      const recipientIds = await getLeadNotificationRecipientIds(req.params.id, actorId);
      for (const recipientId of recipientIds) {
        try {
          const user = await db.select().from(usersTable).where(eq(usersTable.id, recipientId)).limit(1);
          if (user[0]?.email) {
            await sendActivityAlertEmail({
              recipientEmail: user[0].email,
              leadName: lead[0].leadName,
              changes: [{ label: "Note Added", oldValue: "", newValue: content, isNote: true }],
              actorName: author[0]?.displayName || req.user!.email,
            });
          }
        } catch {
          // ignore email errors
        }
      }
    }

    res.status(201).json({
      id: note[0].id,
      leadId: note[0].leadId,
      userId: note[0].userId,
      content: note[0].content,
      stageContext: note[0].stageContext,
      followUpDate: note[0].followUpDate || null,
      createdAt: note[0].createdAt.toISOString(),
      authorName: author[0]?.displayName || "Unknown",
    });
  } catch (err) {
    req.log.error({ err }, "Add note error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.patch("/:id/notes/:noteId", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const { content } = req.body;
    const note = await db.select().from(leadNotesTable).where(eq(leadNotesTable.id, req.params.noteId)).limit(1);

    if (!note[0] || note[0].leadId !== req.params.id) {
      res.status(404).json({ message: "Note not found" });
      return;
    }

    if (note[0].userId !== req.user!.userId && req.user!.role !== "admin") {
      res.status(403).json({ message: "Not authorized to edit this note" });
      return;
    }

    await db.update(leadNotesTable).set({ content }).where(eq(leadNotesTable.id, req.params.noteId));

    const updated = await db.select().from(leadNotesTable).where(eq(leadNotesTable.id, req.params.noteId)).limit(1);
    const author = await db.select().from(usersTable).where(eq(usersTable.id, updated[0].userId)).limit(1);

    res.json({
      id: updated[0].id,
      leadId: updated[0].leadId,
      userId: updated[0].userId,
      content: updated[0].content,
      stageContext: updated[0].stageContext,
      createdAt: updated[0].createdAt.toISOString(),
      authorName: author[0]?.displayName || "Unknown",
    });
  } catch (err) {
    req.log.error({ err }, "Update note error");
    res.status(500).json({ message: "Internal server error" });
  }
});

router.delete("/:id/notes/:noteId", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const note = await db.select().from(leadNotesTable).where(eq(leadNotesTable.id, req.params.noteId)).limit(1);

    if (!note[0] || note[0].leadId !== req.params.id) {
      res.status(404).json({ message: "Note not found" });
      return;
    }

    if (note[0].userId !== req.user!.userId && req.user!.role !== "admin") {
      res.status(403).json({ message: "Not authorized to delete this note" });
      return;
    }

    await db.delete(leadNotesTable).where(eq(leadNotesTable.id, req.params.noteId));
    // Bump the lead's updatedAt on note deletion too
    await db.update(leadsTable).set({ updatedAt: new Date() }).where(eq(leadsTable.id, req.params.id));
    res.json({ success: true, message: "Note deleted" });
  } catch (err) {
    req.log.error({ err }, "Delete note error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// Activities
router.get("/:id/activities", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const activities = await db
      .select()
      .from(leadActivitiesTable)
      .where(eq(leadActivitiesTable.leadId, req.params.id))
      .orderBy(leadActivitiesTable.createdAt);

    const result = await Promise.all(
      activities.map(async (a) => {
        const actor = await db.select().from(usersTable).where(eq(usersTable.id, a.userId)).limit(1);
        return {
          id: a.id,
          leadId: a.leadId,
          userId: a.userId,
          action: a.action,
          fieldName: a.fieldName,
          oldValue: a.oldValue,
          newValue: a.newValue,
          noteContent: a.noteContent,
          createdAt: a.createdAt.toISOString(),
          actorName: actor[0]?.displayName || "Unknown",
        };
      })
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Get activities error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// Value history
router.get("/:id/value-history", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const history = await db
      .select({
        id: leadValueHistoryTable.id,
        leadId: leadValueHistoryTable.leadId,
        oldValue: leadValueHistoryTable.oldValue,
        newValue: leadValueHistoryTable.newValue,
        changedAt: leadValueHistoryTable.changedAt,
        reason: leadValueHistoryTable.reason,
        changedByName: usersTable.displayName,
      })
      .from(leadValueHistoryTable)
      .leftJoin(usersTable, eq(leadValueHistoryTable.changedBy, usersTable.id))
      .where(eq(leadValueHistoryTable.leadId, req.params.id))
      .orderBy(desc(leadValueHistoryTable.changedAt));

    res.json(history.map((h) => ({
      ...h,
      changedAt: h.changedAt.toISOString(),
    })));
  } catch (err) {
    req.log.error({ err }, "Get value history error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// ── Followers ────────────────────────────────────────────────────────────────

// GET /leads/:id/followers — list followers with user details
router.get("/:id/followers", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: leadFollowersTable.id,
        userId: leadFollowersTable.userId,
        createdAt: leadFollowersTable.createdAt,
        displayName: usersTable.displayName,
        email: usersTable.email,
      })
      .from(leadFollowersTable)
      .leftJoin(usersTable, eq(leadFollowersTable.userId, usersTable.id))
      .where(eq(leadFollowersTable.leadId, req.params.id))
      .orderBy(leadFollowersTable.createdAt);

    res.json(
      rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        displayName: r.displayName || "Unknown",
        email: r.email || "",
        createdAt: r.createdAt.toISOString(),
      })),
    );
  } catch (err) {
    req.log.error({ err }, "Get followers error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// POST /leads/:id/follow — follow this lead
router.post("/:id/follow", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const actorId = req.user!.userId;
    const leadId  = req.params.id;

    const lead = await db.select().from(leadsTable).where(eq(leadsTable.id, leadId)).limit(1);
    if (!lead[0]) {
      res.status(404).json({ message: "Lead not found" });
      return;
    }

    // Owner/handler already receive updates — block following
    if (lead[0].leadOwner === actorId || lead[0].dealHandler === actorId) {
      res.status(400).json({ message: "You already receive updates for this lead as Owner or Handler." });
      return;
    }

    // Race-safe idempotent insert: rely on the unique (lead_id, user_id) index.
    // .returning() yields the inserted row only when a real insert happened;
    // on conflict we get an empty array and skip activity + email side effects.
    const inserted = await db
      .insert(leadFollowersTable)
      .values({ id: uuidv4(), leadId, userId: actorId })
      .onConflictDoNothing({
        target: [leadFollowersTable.leadId, leadFollowersTable.userId],
      })
      .returning({ id: leadFollowersTable.id });

    if (inserted.length === 0) {
      res.status(200).json({ success: true, alreadyFollowing: true });
      return;
    }

    // Activity log (only on a real follow event)
    const actor = await db.select().from(usersTable).where(eq(usersTable.id, actorId)).limit(1);
    await db.insert(leadActivitiesTable).values({
      id: uuidv4(),
      leadId,
      userId: actorId,
      action: "follower_added",
      newValue: actor[0]?.displayName || actor[0]?.email || "User",
    });

    // Notify owner + handler (minus actor, deduped)
    const recipientIds = Array.from(
      new Set(
        [lead[0].leadOwner, lead[0].dealHandler].filter(
          (id): id is string => !!id && id !== actorId,
        ),
      ),
    );
    for (const recipientId of recipientIds) {
      try {
        const user = await db.select().from(usersTable).where(eq(usersTable.id, recipientId)).limit(1);
        if (user[0]?.email) {
          await sendActivityAlertEmail({
            recipientEmail: user[0].email,
            leadName: lead[0].leadName,
            changes: [
              {
                label: "New Follower",
                oldValue: "",
                newValue: `${actor[0]?.displayName || req.user!.email} started following this lead`,
                isNote: true,
              },
            ],
            actorName: actor[0]?.displayName || req.user!.email,
          });
        }
      } catch {
        // ignore email errors
      }
    }

    res.status(201).json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Follow lead error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// DELETE /leads/:id/follow — unfollow this lead
router.delete("/:id/follow", requirePermission("leads", "read"), async (req: AuthRequest, res) => {
  try {
    const actorId = req.user!.userId;
    const leadId  = req.params.id;

    const existing = await db
      .select()
      .from(leadFollowersTable)
      .where(and(eq(leadFollowersTable.leadId, leadId), eq(leadFollowersTable.userId, actorId)))
      .limit(1);

    if (!existing[0]) {
      res.status(200).json({ success: true, notFollowing: true });
      return;
    }

    await db
      .delete(leadFollowersTable)
      .where(and(eq(leadFollowersTable.leadId, leadId), eq(leadFollowersTable.userId, actorId)));

    const actor = await db.select().from(usersTable).where(eq(usersTable.id, actorId)).limit(1);
    await db.insert(leadActivitiesTable).values({
      id: uuidv4(),
      leadId,
      userId: actorId,
      action: "follower_removed",
      newValue: actor[0]?.displayName || actor[0]?.email || "User",
    });

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Unfollow lead error");
    res.status(500).json({ message: "Internal server error" });
  }
});

// Mount documents sub-router
router.use("/:leadId/documents", leadDocumentsRouter);

export default router;
