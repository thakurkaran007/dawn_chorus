import express from "express";
import type { NextFunction, Request, Response } from "express";
import { eventsRouter } from "./routes/events";
import { statsRouter } from "./routes/stats";
import { devicesRouter } from "./routes/devices";
import cors from "cors";

export const app = express();


app.use(
  cors({
    origin: "http://localhost:3000", // or true / an array if you have multiple frontends
  })
);

app.use(express.json());

app.use("/api/events", eventsRouter);
app.use("/api/stats", statsRouter);
app.use("/api/devices", devicesRouter);

app.use((req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Centralized error handler — catches anything thrown/rejected in a route
// that wasn't already turned into a response.
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8080;

app.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`);
});
