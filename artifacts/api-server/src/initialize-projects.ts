import { db, pool } from "@workspace/db";
import { initializePipeline } from "./lib/project-defaults";
const apply = process.argv.includes("--apply");
try {
  if (
    apply &&
    (process.env.NODE_ENV === "production" ||
      process.env.REPLIT_DEPLOYMENT === "1")
  )
    throw new Error("Development use only");
  console.info(
    apply ? "Initialized:" : "Preview:",
    await db.transaction((tx) => initializePipeline(tx, apply)),
  );
} finally {
  await pool.end();
}
