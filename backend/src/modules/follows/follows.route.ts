import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import {
  followController,
  unfollowController,
  listRequestsController,
  approveController,
  declineController,
} from "./follows.controller.ts";

export const followsRouter = Router();

followsRouter.post("/:username", requireAuth, followController);
followsRouter.delete("/:username", requireAuth, unfollowController);
followsRouter.get("/requests/incoming", requireAuth, listRequestsController);
followsRouter.post("/requests/:username/approve", requireAuth, approveController);
followsRouter.post("/requests/:username/decline", requireAuth, declineController);