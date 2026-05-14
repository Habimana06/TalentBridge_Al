import express from "express";
import cors from "cors";
import routes from "./routes/index.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorMiddleware.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "4mb" }));

app.get("/health", (_req, res) => res.json({ status: "ok", service: "talentbridge-api" }));
app.use("/api", routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
