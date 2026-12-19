import { raw, type Router } from "express";
import { db, projectDocuments as docs, usersTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  requirePermission,
  type AuthRequest,
  type JwtPayload,
} from "../lib/auth";
import { ensure, record, revision, rights } from "../lib/delivery";
import { validId, type Tx } from "../lib/conversion";
import type { Project } from "@workspace/api-zod";
import {
  ObjectStorageService,
  parseObjectPath,
  objectStorageClient,
} from "../lib/objectStorage";
function file(id: string) {
  const { bucketName, objectName } = parseObjectPath(
    `${new ObjectStorageService().getPrivateObjectDir()}/project-documents/${id}`,
  );
  return objectStorageClient.bucket(bucketName).file(objectName);
}
const mimeTypes: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain",
  csv: "text/csv",
};
export function projectFiles(
  router: Router,
  read: (tx: Tx, u: JwtPayload, id: string, lock?: boolean) => Promise<Project>,
) {
  const root = "/:id/documents";
  router.get(root, async (req: AuthRequest, res) => {
    (await rights(req.user!))("view_files", "delete_files");
    await db.transaction((tx) => read(tx, req.user!, req.params.id));
    res.json(
      await db
        .select()
        .from(docs)
        .where(eq(docs.projectId, req.params.id))
        .orderBy(desc(docs.createdAt)),
    );
  });
  router.post(
    root,
    requirePermission("projects", "upload_files"),
    raw({ type: "application/octet-stream", limit: "20mb" }),
    async (req: AuthRequest, res) => {
      const u = req.user!,
        name = req.query.name,
        id = randomUUID();
      ensure(
        typeof name === "string" &&
          name.trim() &&
          name.length <= 240 &&
          !/[\\/\x00-\x1f]/.test(name),
        "Invalid filename.",
      );
      ensure(
        Buffer.isBuffer(req.body) && req.body.length,
        "Choose a non-empty file up to 20 MB.",
      );
      const mime =
        mimeTypes[name.split(".").pop()!.toLowerCase()] ||
        "application/octet-stream";
      const args = {
        revision: Number(req.query.revision),
        requestId: String(req.query.requestId),
      };
      revision(await db.transaction((tx) => read(tx, u, req.params.id)), args);
      const object = file(id);
      await object.save(req.body, { resumable: false, contentType: mime });
      try {
        await db.transaction(async (tx) => {
          const p = await read(tx, u, req.params.id, true);
          revision(p, args);
          const [actor] = await tx
            .select({ name: usersTable.displayName })
            .from(usersTable)
            .where(eq(usersTable.id, u.userId));
          await tx
            .insert(docs)
            .values({
              id,
              projectId: p.id,
              name,
              size: req.body.length,
              mime,
              uploader: actor.name,
            });
          await record(
            tx,
            u,
            p,
            args.requestId,
            "Document uploaded",
            name,
            {},
            id,
          );
        });
      } catch (e) {
        await object.delete({ ignoreNotFound: true });
        throw e;
      }
      res.status(201).json({ id });
    },
  );
  router.get(
    root + "/:doc",
    requirePermission("projects", "view_files"),
    async (req: AuthRequest, res) => {
      await db.transaction((tx) => read(tx, req.user!, req.params.id));
      ensure(validId(req.params.doc), "Invalid file.");
      const [d] = await db
        .select()
        .from(docs)
        .where(
          and(eq(docs.projectId, req.params.id), eq(docs.id, req.params.doc)),
        );
      ensure(d, "File unavailable.", 404);
      const object = file(d.id);
      ensure((await object.exists())[0], "File unavailable.", 404);
      res.set({
        "Content-Type": d.mime,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "attachment",
        "Content-Security-Policy": "sandbox; default-src 'none'",
      });
      object
        .createReadStream()
        .on("error", () => res.destroy())
        .pipe(res);
    },
  );
  router.delete(
    root + "/:doc",
    requirePermission("projects", "delete_files"),
    async (req: AuthRequest, res) => {
      const u = req.user!,
        id = req.params.doc;
      ensure(validId(id), "Invalid file.");
      await db.transaction(async (tx) => {
        const p = await read(tx, u, req.params.id, true);
        revision(p, req.body);
        const [d] = await tx
          .delete(docs)
          .where(and(eq(docs.projectId, p.id), eq(docs.id, id)))
          .returning();
        ensure(d, "Already removed.", 404);
        await record(
          tx,
          u,
          p,
          req.body.requestId,
          "Document deleted",
          d.name,
          {},
          id,
        );
      });
      await file(id).delete({ ignoreNotFound: true });
      res.json({ success: true });
    },
  );
}
