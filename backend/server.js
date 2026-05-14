import dotenv from "dotenv";
import app from "./src/app.js";
import { ensureSchema } from "./src/config/db.js";

// Load backend/.env from project root.
dotenv.config();

const port = process.env.PORT || 5000;

async function bootstrap() {
  await ensureSchema();
  app.listen(port, () => {
    console.log(`TalentBridge API running on port ${port}`);
    console.log(`DB_USER loaded: ${process.env.DB_USER || "MISSING"}`);
    console.log(`JWT_SECRET loaded: ${process.env.JWT_SECRET ? "OK" : "MISSING"}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
