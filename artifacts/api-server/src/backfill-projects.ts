import { db, pool } from "@workspace/db";
import { convert } from "./lib/conversion";
try {
  console.info("Converted:", await db.transaction((tx) => convert(tx)));
} finally {
  await pool.end();
}
