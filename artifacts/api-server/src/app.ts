import express, { type Express, type ErrorRequestHandler } from "express";
import { originPolicy } from "./lib/cors-policy";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

const isAllowed = originPolicy(process.env);
const blockedOrigin = new Error("Origin not allowed");

// The same policy handles OPTIONS and actual requests. Return the original
// allowed origin to the browser, not the normalized comparison string.
app.use(cors({
  origin(origin, callback) {
    if (origin === undefined) return callback(null, false);
    if (!isAllowed(origin)) return callback(blockedOrigin);
    callback(null, origin);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Idempotency-Key"],
}));

app.use(express.json());
const requestError: ErrorRequestHandler = (err, req, res, next) => {
  if (err === blockedOrigin) {
    res.status(403).json({ message: "Origin not allowed." });
  } else if (err.type === "entity.parse.failed") {
    req.log.warn("Invalid JSON request");
    res.status(400).json({ message: "Invalid JSON request body." });
  } else {
    next(err);
  }
};
app.use(requestError);
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
