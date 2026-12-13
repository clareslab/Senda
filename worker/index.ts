import type { Env } from "./env";
import { app } from "./app";

export default {
  fetch(
    request: Request,
    env: Env,
    context?: ExecutionContext,
  ): Response | Promise<Response> {
    return app.fetch(request, env, context);
  },
} satisfies ExportedHandler<Env>;
