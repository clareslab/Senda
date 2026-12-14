import type { Env } from "./env";
import { app } from "./app";
import { runNotificationRoutine } from "./scheduled";

export default {
  fetch(
    request: Request,
    env: Env,
    context?: ExecutionContext,
  ): Response | Promise<Response> {
    return app.fetch(request, env, context);
  },

  scheduled(
    _controller: ScheduledController,
    env: Env,
    context: ExecutionContext,
  ): void {
    context.waitUntil(
      runNotificationRoutine(env).catch(() => undefined),
    );
  },
} satisfies ExportedHandler<Env>;
