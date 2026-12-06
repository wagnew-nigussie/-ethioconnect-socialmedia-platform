import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { optionalAuth } from "../../middleware/optional-auth.ts";
import { followersController, followingController } from "./lists.controller.ts";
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
followsRouter.get("/:username/followers", optionalAuth, followersController);
followsRouter.get("/:username/following", optionalAuth, followingController);
followsRouter.get("/requests/incoming", requireAuth, listRequestsController);
followsRouter.post("/requests/:username/approve", requireAuth, approveController);
followsRouter.post("/requests/:username/decline", requireAuth, declineController);