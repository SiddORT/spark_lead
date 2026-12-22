import { pool } from "@workspace/db";
import type { Response } from "express";
import { logger } from "./logger";

// A single listening connection per active server, not per user. No record identifiers
// or business data go down the stream; every refetch is independently authorized.
const clients = new Set<Response>();
let listening = false;
async function listen() {
  if (listening) return;
  listening = true;
  try {
    const connection = await pool.connect();
    let released = false;
    function release(error?: Error) {
      if (released) return;
      released = true;
      listening = false;
      connection.release(true);
      if (error) {
        logger.warn({ err: error }, "Follow Up listener stopped");
        for (const client of clients) client.end();
      }
    }
    connection.once("error", release);
    connection.on("notification", () => {
      for (const client of clients) client.write("data: changed\n\n");
    });
    try {
      await connection.query("LISTEN sparklead_follow_up");
    } catch (err) {
      release(err as Error);
      return;
    }
    if (!clients.size) {
      release();
      return;
    }
    const pulse = setInterval(() => {
      if (released || !clients.size) {
        clearInterval(pulse);
        release();
        return;
      }
      for (const client of clients) client.write(": keepalive\n\n");
    }, 20000);
  } catch (err) {
    listening = false;
    logger.warn({ err }, "Cannot connect Follow Up listener");
    for (const client of clients) client.end();
  }
}
export function watchFollowUp(res: Response) {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
  clients.add(res);
  const expiry = setTimeout(() => res.end(), 10 * 60_000);
  res.once("close", () => {
    clients.delete(res);
    clearTimeout(expiry);
  });
  res.write(": connected\n\n");
  void listen();
}
export function notifyFollowUp() {
  void pool
    .query("NOTIFY sparklead_follow_up")
    .catch((err) => logger.warn({ err }, "Follow Up refresh signal failed"));
}
