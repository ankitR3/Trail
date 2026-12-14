import { Router } from 'express';
import pullsRouter from './routers/pulls';

const v1: Router = Router();

v1.use('/', pullsRouter);

export default v1;
