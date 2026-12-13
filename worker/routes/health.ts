import type { HealthStatus } from "../../shared/types/api";
import { jsonSuccess } from "../lib/responses";

export function handleHealth(): Response {
  return jsonSuccess<HealthStatus>({ status: "healthy" });
}
