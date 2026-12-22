import { Router, type IRouter } from "express";
import { CreateRoomResponse } from "@workspace/api-zod";
import { createRoom } from "../game/store";

const router: IRouter = Router();

router.post("/rooms", async (_req, res): Promise<void> => {
  res.status(201).json(CreateRoomResponse.parse({ code: await createRoom() }));
});

export default router;
