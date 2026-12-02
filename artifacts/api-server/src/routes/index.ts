import { Router, type IRouter } from "express";
import booksRouter from "./books";
import bookstoresRouter from "./bookstores";
import healthRouter from "./health";
import authorBiosRouter from "./author-bios";
import weatherPickRouter from "./weather-pick";

const router: IRouter = Router();

router.use(healthRouter);
router.use(booksRouter);
router.use("/bookstores", bookstoresRouter);
router.use(authorBiosRouter);
router.use(weatherPickRouter);

export default router;
