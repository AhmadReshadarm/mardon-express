process.on('unhandledRejection', (reason: any) => {
  const props =
    reason && typeof reason === 'object' ? JSON.stringify(reason, Object.getOwnPropertyNames(reason), 2) : reason;
  console.error('===== UNHANDLED REJECTION =====');
  console.error('name    :', reason?.constructor?.name);
  console.error('message :', reason?.message);
  console.error('status  :', reason?.status);
  console.error('messages:', reason?.messages);
  console.error('props   :', props);
  console.error('stack   :', reason?.stack);
  process.exit(1);
});

import path from 'path';
import 'reflect-metadata';
import { bootstrap } from '../core/bootstrap';
import { ImageApp } from './image.app';
import imageDataSource from './image.data-source';
import sharp from 'sharp';

sharp.cache(false);
sharp.concurrency(1);

const controllerPaths = path.resolve(__dirname, './load-controllers.js');
const { PORT } = process.env;

bootstrap(Number(PORT ?? 8080), ImageApp, controllerPaths, imageDataSource);
