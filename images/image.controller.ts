import { Request, Response, Router } from 'express';
import { singleton } from 'tsyringe';
import { ImageService } from './image.service';
import multer from './middlewares/multer';
import { ImageDto } from './image.dto';
import { DESTINATION, DESTINATION_COMPRESSED } from './config';
import { Controller, Delete, Get, Middleware, Post } from '../core/decorators';
import { createDestination, createDestinationCompressed } from './middlewares/create.destination';
import { isAdmin, isUser, verifyToken } from '../core/middlewares';
import { HttpStatus } from '../core/lib/http-status';
import fs from 'fs';
import axios from 'axios';
import sharp, { ResizeOptions } from 'sharp';
// import path from 'path';

// const generationLocks = new Map<string, Promise<void>>();

// function generateOnce(outputPath: string, fn: () => Promise<void>): Promise<void> {
//   const existing = generationLocks.get(outputPath);
//   if (existing) return existing;
//   const p = fn().finally(() => generationLocks.delete(outputPath));
//   generationLocks.set(outputPath, p);
//   return p;
// }

// function buildOutputFileName(
//   fileName: string,
//   width: number | null,
//   height: number | null,
//   quality: number,
//   lossless: boolean,
// ): string {
//   const base = fileName.replace(/\.[^./\\]+$/, ''); // strip original extension
//   return `${base}-w${width ?? 0}-h${height ?? 0}-q${quality}-${lossless ? 'll' : 'l'}.webp`;
// }

@singleton()
@Controller('/images')
export class ImageController {
  constructor(private imageService: ImageService) {}

  @Get()
  @Middleware([verifyToken, isAdmin])
  async getImages(req: Request, resp: Response) {
    try {
      const images = await this.imageService.getImages(req.query as any);
      resp.status(HttpStatus.OK).json(images);
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
    }
  }

  @Get('editor')
  @Middleware([verifyToken, isAdmin])
  async getImagesAll(req: Request, resp: Response) {
    try {
      const images = await this.imageService.getImages(req.query as any);
      resp.status(HttpStatus.OK).json(
        images.rows.map((image, index) => ({
          url: `/api/images/${image.filename}`,
          thumb: `/api/images/${image.filename}`,
          id: image.id,
          list: images.rows[index],
        })),
      );
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
    }
  }

  @Post()
  @Middleware([verifyToken, isUser, createDestination, multer.array('files')])
  async uploadImages(req: Request, resp: Response) {
    const files: ImageDto[] = (req as any).files ?? [];
    const imagesConverted: ImageDto[] = [];
    const conversionPromises: Promise<void>[] = [];

    try {
      for (const image of files) {
        const sections = image.filename.split('.');
        const baseFilename = sections[0];
        const webpPath = `./files/${baseFilename}.webp`;

        const conversionPromise = sharp(image.path)
          .webp({ lossless: false })
          .toFile(webpPath)
          .then(() => {
            imagesConverted.push({
              filename: `${baseFilename}.webp`,
              originalname: image.originalname,
              mimetype: 'image/webp',
              size: fs.statSync(webpPath).size,
            });
            fs.unlinkSync(image.path!);
          })
          .catch(error => {
            console.error(`Error converting ${image.originalname}:`, error);

            throw error;
          });

        conversionPromises.push(conversionPromise);
      }

      await Promise.all(conversionPromises);
      await this.imageService.uploadImages(imagesConverted);
      resp.json(imagesConverted.map(img => img.filename));
    } catch (error) {
      console.error('Image upload process failed:', error);
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error);
    } finally {
      for (const image of files) {
        if (fs.existsSync(image.path!)) {
          fs.unlinkSync(image.path!);
        }
      }
    }
  }

  @Get(':fileName')
  async getImage(req: Request, resp: Response) {
    const { fileName } = req.params;
    try {
      if (!fs.existsSync(`${DESTINATION}/${fileName}`)) {
        resp.status(HttpStatus.NOT_FOUND).json({ message: 'the file your looking for does not exist' });
        return;
      }
      resp.setHeader('content-Type', 'image/webp');
      resp.setHeader('Cache-Control', 'public, max-age=31536000');

      resp.sendFile(fileName, { root: DESTINATION });
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error);
    }
  }

  // @Get('compress/:fileName')
  // @Middleware([createDestinationCompressed])
  // async getCompressedImage(req: Request, resp: Response) {
  //   const { fileName } = req.params;
  //   const { qlty, width, height, lossless } = req.query;

  //   try {
  //     if (!fs.existsSync(`${DESTINATION}/${fileName}`)) {
  //       resp.status(HttpStatus.NOT_FOUND).json({ message: 'the file your looking for does not exist' });
  //       return;
  //     }

  //     const webp = await sharp(`${DESTINATION}/${fileName}`);
  //     if (width && height) {
  //       webp
  //         .webp({ lossless: Boolean(lossless), quality: Number(qlty) })
  //         .resize(Number(width), Number(height), { fit: 'inside' })
  //         .toFile(`${DESTINATION_COMPRESSED}/thumbnail-${fileName}`)
  //         .then(() => {
  //           resp.setHeader('content-Type', 'image/webp');
  //           resp.setHeader('Cache-Control', 'public, max-age=31536000');
  //           resp.sendFile(`thumbnail-${fileName}`, { root: DESTINATION_COMPRESSED });
  //         })
  //         .catch(error => {
  //           console.log(error);
  //         });
  //       return;
  //     }
  //     webp
  //       .webp({ lossless: false, quality: Number(qlty) })
  //       .toFile(`${DESTINATION_COMPRESSED}/${fileName}`)
  //       .then(() => {
  //         resp.setHeader('content-Type', 'image/webp');
  //         resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  //         resp.sendFile(fileName, { root: DESTINATION_COMPRESSED });
  //       })
  //       .catch(error => {
  //         console.log(error);
  //       });
  //   } catch (error: any) {
  //     resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error);
  //   }
  // }
  // ==========================================================================================================
  @Get('compress/:fileName')
  @Middleware([createDestinationCompressed])
  async getCompressedImage(req: Request, resp: Response) {
    const { qlty, width, height, lossless } = req.query;
    const { fileName } = req.params;

    try {
      const inputPath = `${DESTINATION}/${fileName}`;
      if (!fs.existsSync(inputPath)) {
        return resp.status(HttpStatus.NOT_FOUND).json({ message: 'File not found' });
      }

      let image = sharp(inputPath);

      // Resize if width is provided
      if (width) {
        const resizeOpts: ResizeOptions = { width: Number(width), fit: 'inside' };
        if (height) resizeOpts.height = Number(height);
        image = image.resize(resizeOpts);
      }

      // Convert to WebP with given quality
      image = image.webp({
        lossless: Boolean(lossless),
        quality: Number(qlty) || 75,
      });

      // Save to compressed folder (you might want a unique name per size)
      const outputFileName = width ? `w${width}-${fileName}` : fileName; //`thumbnail-${fileName}`;
      const outputPath = `${DESTINATION_COMPRESSED}/${outputFileName}`;

      await image.toFile(outputPath);

      resp.setHeader('Content-Type', 'image/webp');
      resp.setHeader('Cache-Control', 'public, max-age=31536000');
      resp.sendFile(outputFileName, { root: DESTINATION_COMPRESSED });
    } catch (error) {
      console.error(error);
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'Image processing failed' });
    }
  }
  // ==================================================================================================================

  // @Get('compress/:fileName')
  // @Middleware([createDestinationCompressed])
  // async getCompressedImage(req: Request, resp: Response) {
  //   const { fileName } = req.params;

  //   // ---- 1. Sanitize filename (path-traversal guard) ----
  //   if (!fileName || /[/\\]|\.\./.test(fileName)) {
  //     return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid file name' });
  //   }

  //   // ---- 2. Parse and normalize params ----
  //   const width = req.query.width ? Number(req.query.width) : null;
  //   const height = req.query.height ? Number(req.query.height) : null;
  //   const quality = req.query.qlty ? Number(req.query.qlty) : 75;
  //   const lossless = req.query.lossless === 'true';

  //   if (
  //     (width !== null && (!Number.isFinite(width) || width <= 0 || width > 5000)) ||
  //     (height !== null && (!Number.isFinite(height) || height <= 0 || height > 5000)) ||
  //     !Number.isFinite(quality) ||
  //     quality < 1 ||
  //     quality > 100
  //   ) {
  //     return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid image parameters' });
  //   }

  //   // ---- 3. Deterministic output path ----
  //   const outputFileName = buildOutputFileName(fileName, width, height, quality, lossless);
  //   const outputPath = path.join(DESTINATION_COMPRESSED, outputFileName);

  //   // ---- 4. FAST PATH: file already on disk → serve it ----
  //   if (fs.existsSync(outputPath)) {
  //     resp.setHeader('Content-Type', 'image/webp');
  //     resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  //     return resp.sendFile(outputFileName, { root: DESTINATION_COMPRESSED });
  //   }

  //   // ---- 5. Input must exist ----
  //   const inputPath = path.join(DESTINATION, fileName);
  //   if (!fs.existsSync(inputPath)) {
  //     return resp.status(HttpStatus.NOT_FOUND).json({ message: 'File not found' });
  //   }

  //   // ---- 6. Slow path: generate once, atomically ----
  //   try {
  //     await generateOnce(outputPath, async () => {
  //       let image = sharp(inputPath);

  //       if (width) {
  //         image = image.resize({
  //           width,
  //           height: height ?? undefined,
  //           fit: 'inside',
  //         });
  //       }

  //       image = image.webp({ lossless, quality });

  //       // Atomic write: temp file → rename. If the server dies mid-write,
  //       // a partial file is never visible to fs.existsSync().
  //       const tmpPath = `${outputPath}.${process.pid}.${Date.now()}.tmp`;
  //       await image.toFile(tmpPath);
  //       await fs.promises.rename(tmpPath, outputPath);

  //       // Optional: record in DB for cleanup/analytics — see Part 2.
  //       // Fire-and-forget, never blocks the response.
  //       fs.promises
  //         .stat(outputPath)
  //         .then(stat =>
  //           this.imageService
  //             .recordCompressed({
  //               filename: outputFileName,
  //               originalName: fileName,
  //               width,
  //               height,
  //               quality,
  //               lossless,
  //               size: stat.size,
  //             })
  //             .catch(e => console.warn('[compressed] record failed', e)),
  //         )
  //         .catch(() => {});
  //     });

  //     resp.setHeader('Content-Type', 'image/webp');
  //     resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  //     resp.sendFile(outputFileName, { root: DESTINATION_COMPRESSED });
  //   } catch (error) {
  //     console.error('[compress] generation failed', error);
  //     resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'Image processing failed' });
  //   }
  // }

  @Delete(':fileName')
  @Middleware([verifyToken, isAdmin])
  async deleteImage(req: Request, resp: Response) {
    const { fileName } = req.params;
    let endpoints = [
      `${process.env.PRODUCT_DB}/products?image=${fileName}`,
      // `${process.env.PRODUCT_DB}/brands?image=${fileName}`,
      `${process.env.PRODUCT_DB}/categories?image=${fileName}`,
    ];

    await axios
      .all(endpoints.map(endpoint => axios.get(endpoint)))
      .then(
        axios.spread(async ({ data: products }, { data: categories }) => {
          if (products.length > 0 || categories.length > 0) {
            resp.status(HttpStatus.FORBIDDEN).json({ products, categories });
            return;
          }
          const removed = await this.imageService.removeImage(fileName);
          fs.unlink(`${DESTINATION}/${fileName}`, err => {
            if (err) {
              resp.status(HttpStatus.NOT_FOUND).json(err);
              return;
            }
            resp.status(HttpStatus.OK).json(removed);
          });
        }),
      )
      .catch(error => {
        resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(`${error}`);
      });
  }
}
