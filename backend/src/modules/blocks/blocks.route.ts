import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.ts";
import { blockController, unblockController, listBlocksController } from "./blocks.controller.ts";

export const blocksRouter = Router();

blocksRouter.get("/", requireAuth, listBlocksController);
blocksRouter.post("/:username", requireAuth, blockController);
blocksRouter.delete("/:username", requireAuth, unblockController);