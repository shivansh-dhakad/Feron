import { Router, type RequestHandler } from "express";
import { AppError } from "../../lib/errors.js";
import { asyncHandler } from "../../middleware/async-handler.js";
import type { AuthController } from "./auth.controller.js";

export function authRoutes(
  controller: AuthController,
  requireAuth: RequestHandler,
  csrfGuard: RequestHandler,
  enableDemoLogin = false,
): Router {
  const router = Router();

  router.get("/csrf", controller.csrf);
  if (enableDemoLogin) {
    router.post(
      "/demo-login",
      (req, _res, next) => {
        const address = req.socket.remoteAddress?.replace(/^::ffff:/i, "");
        if (address === "::1" || address === "127.0.0.1" || address?.startsWith("127.")) {
          next();
          return;
        }
        next(new AppError("NOT_FOUND", "Not found"));
      },
      csrfGuard,
      asyncHandler(controller.demoLogin),
    );
  }
  router.post("/register", csrfGuard, asyncHandler(controller.register));
  router.post("/verify-email", csrfGuard, asyncHandler(controller.verifyEmail));
  router.post("/resend-verification", csrfGuard, asyncHandler(controller.resendVerification));
  router.post("/login", csrfGuard, asyncHandler(controller.login));
  router.post("/forgot-password", csrfGuard, asyncHandler(controller.forgotPassword));
  router.post("/reset-password", csrfGuard, asyncHandler(controller.resetPassword));

  router.get("/me", requireAuth, asyncHandler(controller.me));
  router.patch("/profile", requireAuth, csrfGuard, asyncHandler(controller.updateProfile));
  router.post("/logout", requireAuth, csrfGuard, asyncHandler(controller.logout));
  router.post("/switch-organization", requireAuth, csrfGuard, asyncHandler(controller.switchOrganization));
  router.get("/sessions", requireAuth, asyncHandler(controller.listSessions));
  router.delete("/sessions/:sessionId", requireAuth, csrfGuard, asyncHandler(controller.revokeSession));
  router.post("/sessions/revoke-others", requireAuth, csrfGuard, asyncHandler(controller.revokeOtherSessions));

  return router;
}
