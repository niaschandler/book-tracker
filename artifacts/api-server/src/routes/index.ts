import { Router, type IRouter } from "express";
import booksRouter from "./books";
import healthRouter from "./health";
import authorBiosRouter from "./author-bios";

const router: IRouter = Router();

router.use(healthRouter);
router.use(booksRouter);
router.use(authorBiosRouter);

export default router;
