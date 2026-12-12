// import { Request, Response, Router } from 'express';
// import { singleton } from 'tsyringe';
// import { ImageService } from './image.service';
// import multer from './middlewares/multer';
// import { ImageDto } from './image.dto';
// import { DESTINATION, DESTINATION_COMPRESSED } from './config';
// import { Controller, Delete, Get, Middleware, Post } from '../core/decorators';
// import { createDestination, createDestinationCompressed } from './middlewares/create.destination';
// import { isAdmin, isUser, verifyToken } from '../core/middlewares';
// import { HttpStatus } from '../core/lib/http-status';
// import fs from 'fs';
// import axios from 'axios';
// import sharp, { ResizeOptions } from 'sharp';
// import path from 'path';

// @singleton()
// @Controller('/images')
// export class ImageController {
//   constructor(private imageService: ImageService) {}

//   @Get()
//   @Middleware([verifyToken, isAdmin])
//   async getImages(req: Request, resp: Response) {
//     try {
//       const images = await this.imageService.getImages(req.query as any);
//       resp.status(HttpStatus.OK).json(images);
//     } catch (error: any) {
//       resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
//     }
//   }

//   @Get('editor')
//   @Middleware([verifyToken, isAdmin])
//   async getImagesAll(req: Request, resp: Response) {
//     try {
//       const images = await this.imageService.getImages(req.query as any);
//       resp.status(HttpStatus.OK).json(
//         images.rows.map((image, index) => ({
//           url: `/api/images/${image.filename}`,
//           thumb: `/api/images/${image.filename}`,
//           id: image.id,
//           list: images.rows[index],
//         })),
//       );
//     } catch (error: any) {
//       resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
//     }
//   }
//   //
//   @Post()
//   @Middleware([verifyToken, isUser, createDestination, multer.array('files')])
//   async uploadImages(req: Request, resp: Response) {
//     const files: ImageDto[] = (req as any).files ?? [];
//     const imagesConverted: ImageDto[] = [];
//     const conversionPromises: Promise<void>[] = [];

//     try {
//       for (const image of files) {
//         const sections = image.filename.split('.');
//         const baseFilename = sections[0];
//         const webpPath = `./files/${baseFilename}.webp`; // Path for the converted WebP image

//         const conversionPromise = sharp(image.path)
//           .webp({ lossless: false })
//           .toFile(webpPath)
//           .then(() => {
//             imagesConverted.push({
//               filename: `${baseFilename}.webp`, // Store the WebP filename
//               originalname: image.originalname,
//               mimetype: 'image/webp', // Update mimetype
//               size: fs.statSync(webpPath).size, // Get the size of the converted file
//             });
//             // Optionally, you can delete the original file here if you don't need it
//             fs.unlinkSync(image.path!);
//           })
//           .catch(error => {
//             console.error(`Error converting ${image.originalname}:`, error);
//             // If one conversion fails, you might want to handle it (e.g., remove from processing)
//             // For this example, we'll let the Promise.all reject if any fail.
//             throw error; // Re-throw the error to reject the promise
//           });

//         conversionPromises.push(conversionPromise);
//       }

//       await Promise.all(conversionPromises); // Wait for all conversions (and optional deletions) to complete successfully
//       await this.imageService.uploadImages(imagesConverted);
//       resp.json(imagesConverted.map(img => img.filename)); // Respond with the WebP filenames
//     } catch (error) {
//       console.error('Image upload process failed:', error);
//       resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error);
//     } finally {
//       // Optional: Clean up any remaining original files if an error occurred
//       // This might be necessary depending on your error handling strategy.
//       for (const image of files) {
//         if (fs.existsSync(image.path!)) {
//           fs.unlinkSync(image.path!);
//         }
//       }
//     }
//   }

//   @Get(':fileName')
//   async getImage(req: Request, resp: Response) {
//     const { fileName } = req.params;
//     try {
//       if (!fs.existsSync(`${DESTINATION}/${fileName}`)) {
//         resp.status(HttpStatus.NOT_FOUND).json({ message: 'the file your looking for does not exist' });
//         return;
//       }
//       resp.setHeader('content-Type', 'image/webp');
//       resp.setHeader('Cache-Control', 'public, max-age=31536000');

//       resp.sendFile(fileName, { root: DESTINATION });
//     } catch (error: any) {
//       resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error);
//     }
//   }

//   // @Get('compress/:fileName')
//   // @Middleware([createDestinationCompressed])
//   // async getCompressedImage(req: Request, resp: Response) {
//   //   const { fileName } = req.params;
//   //   const { qlty, width, height, lossless } = req.query;

//   //   try {
//   //     if (!fs.existsSync(`${DESTINATION}/${fileName}`)) {
//   //       resp.status(HttpStatus.NOT_FOUND).json({ message: 'the file your looking for does not exist' });
//   //       return;
//   //     }

//   //     const webp = await sharp(`${DESTINATION}/${fileName}`);
//   //     if (width && height) {
//   //       webp
//   //         .webp({ lossless: Boolean(lossless), quality: Number(qlty) })
//   //         .resize(Number(width), Number(height), { fit: 'inside' })
//   //         .toFile(`${DESTINATION_COMPRESSED}/thumbnail-${fileName}`)
//   //         .then(() => {
//   //           resp.setHeader('content-Type', 'image/webp');
//   //           resp.setHeader('Cache-Control', 'public, max-age=31536000');
//   //           resp.sendFile(`thumbnail-${fileName}`, { root: DESTINATION_COMPRESSED });
//   //         })
//   //         .catch(error => {
//   //           console.log(error);
//   //         });
//   //       return;
//   //     }
//   //     webp
//   //       .webp({ lossless: false, quality: Number(qlty) })
//   //       .toFile(`${DESTINATION_COMPRESSED}/${fileName}`)
//   //       .then(() => {
//   //         resp.setHeader('content-Type', 'image/webp');
//   //         resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
//   //         resp.sendFile(fileName, { root: DESTINATION_COMPRESSED });
//   //       })
//   //       .catch(error => {
//   //         console.log(error);
//   //       });
//   //   } catch (error: any) {
//   //     resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error);
//   //   }
//   // }

//   @Get('compress/:fileName')
//   @Middleware([createDestinationCompressed])
//   async getCompressedImage(req: Request, resp: Response) {
//     const { qlty, width, height, lossless } = req.query;
//     const { fileName } = req.params;

//     try {
//       const inputPath = `${DESTINATION}/${fileName}`;
//       if (!fs.existsSync(inputPath)) {
//         return resp.status(HttpStatus.NOT_FOUND).json({ message: 'File not found' });
//       }

//       let image = sharp(inputPath);

//       // Resize if width is provided // sharp.ResizeOptions
//       if (width) {
//         const resizeOpts: ResizeOptions = { width: Number(width), fit: 'inside' };
//         if (height) resizeOpts.height = Number(height);
//         image = image.resize(resizeOpts);
//       }

//       // Convert to WebP with given quality
//       image = image.webp({
//         lossless: Boolean(lossless),
//         quality: Number(qlty) || 75,
//       });

//       // Save to compressed folder (you might want a unique name per size)
//       const outputFileName = width ? `w${width}-${fileName}` : fileName; //`thumbnail-${fileName}`;
//       const outputPath = `${DESTINATION_COMPRESSED}/${outputFileName}`;

//       await image.toFile(outputPath);

//       resp.setHeader('Content-Type', 'image/webp');
//       resp.setHeader('Cache-Control', 'public, max-age=31536000');
//       resp.sendFile(outputFileName, { root: DESTINATION_COMPRESSED });
//     } catch (error) {
//       console.error(error);
//       resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'Image processing failed' });
//     }
//   }

//   @Delete(':fileName')
//   @Middleware([verifyToken, isAdmin])
//   async deleteImage(req: Request, resp: Response) {
//     const { fileName } = req.params;
//     let endpoints = [
//       `${process.env.PRODUCT_DB}/products?image=${fileName}`,
//       // `${process.env.PRODUCT_DB}/brands?image=${fileName}`,
//       `${process.env.PRODUCT_DB}/categories?image=${fileName}`,
//     ];

//     await axios
//       .all(endpoints.map(endpoint => axios.get(endpoint)))
//       .then(
//         axios.spread(async ({ data: products }, { data: categories }) => {
//           if (products.length > 0 || categories.length > 0) {
//             resp.status(HttpStatus.FORBIDDEN).json({ products, categories });
//             return;
//           }
//           const removed = await this.imageService.removeImage(fileName);
//           fs.unlink(`${DESTINATION}/${fileName}`, err => {
//             if (err) {
//               resp.status(HttpStatus.NOT_FOUND).json(err);
//               return;
//             }
//             resp.status(HttpStatus.OK).json(removed);
//           });
//         }),
//       )
//       .catch(error => {
//         resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(`${error}`);
//       });
//   }
// }

// ===========================================================================
//                                👆 Old version
// ===========================================================================

import { Request, Response } from 'express';
import { singleton } from 'tsyringe';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import sharp from 'sharp';
import { ImageService } from './image.service';
import multer from './middlewares/multer';
import { ImageDto } from './image.dto';
import { DESTINATION, DESTINATION_COMPRESSED } from './config';
import { Controller, Delete, Get, Middleware, Post } from '../core/decorators';
import { createDestination, createDestinationCompressed } from './middlewares/create.destination';
import { isAdmin, isUser, verifyToken } from '../core/middlewares';
import { HttpStatus } from '../core/lib/http-status';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Prevents two concurrent requests for the same missing variant from both
// running sharp on the same source. Works within a single Node process;
// for multi-worker (PM2 cluster) deployments the atomic rename below still
// prevents corruption — you may just do the work twice occasionally.
const generationLocks = new Map<string, Promise<void>>();

function generateOnce(outputPath: string, fn: () => Promise<void>): Promise<void> {
  const existing = generationLocks.get(outputPath);
  if (existing) return existing;
  const p = Promise.resolve()
    .then(() => fn())
    .finally(() => generationLocks.delete(outputPath));
  generationLocks.set(outputPath, p);
  return p;
}

function isSafeFileName(name: string): boolean {
  return Boolean(name) && !/[/\\]|\.\./.test(name);
}

/**
 * Deterministic output name encodes every variant parameter, so
 * `fs.existsSync` alone is the cache check. Same request → same filename.
 *   abc.webp?width=405&height=405&qlty=100&lossless=true
 *   → abc-w405-h405-q100-ll.webp
 */
function buildOutputFileName(
  fileName: string,
  width: number | null,
  height: number | null,
  quality: number,
  lossless: boolean,
): string {
  const base = fileName.replace(/\.[^./\\]+$/, '');
  return `${base}-w${width ?? 0}-h${height ?? 0}-q${quality}-${lossless ? 'll' : 'l'}.webp`;
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

@singleton()
@Controller('/images')
export class ImageController {
  constructor(private imageService: ImageService) {}

  // ---- list (admin) -------------------------------------------------------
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

  // ---- editor picker ------------------------------------------------------
  @Get('editor')
  @Middleware([verifyToken, isAdmin])
  async getImagesAll(req: Request, resp: Response) {
    try {
      const images = await this.imageService.getImages(req.query as any);
      resp.status(HttpStatus.OK).json(
        images.rows.map(image => ({
          url: `/api/images/${image.filename}`,
          thumb: `/api/images/${image.filename}`,
          id: image.id,
          list: image,
        })),
      );
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
    }
  }

  // ---- upload -------------------------------------------------------------
  @Post()
  @Middleware([verifyToken, isUser, createDestination, multer.array('files')])
  async uploadImages(req: Request, resp: Response) {
    const files: ImageDto[] = (req as any).files ?? [];
    const converted: ImageDto[] = [];
    const failures: string[] = [];

    await Promise.allSettled(
      files.map(async image => {
        const sourcePath = image.path;
        if (!sourcePath) {
          failures.push(image.originalname);
          return;
        }

        const baseFilename = image.filename.split('.')[0];
        const webpPath = path.join(DESTINATION, `${baseFilename}.webp`);

        try {
          await sharp(sourcePath).webp({ lossless: false }).toFile(webpPath);
          const stat = await fs.promises.stat(webpPath);
          converted.push({
            filename: `${baseFilename}.webp`,
            originalname: image.originalname,
            mimetype: 'image/webp',
            size: stat.size,
          });
        } catch (error) {
          console.error(`Error converting ${image.originalname}:`, error);
          failures.push(image.originalname);
        } finally {
          // Always clean the multer-uploaded original.
          try {
            await fs.promises.unlink(sourcePath);
          } catch {
            /* file already gone — fine */
          }
        }
      }),
    );

    if (converted.length > 0) {
      try {
        await this.imageService.uploadImages(converted);
      } catch (error) {
        console.error('Failed to persist converted images:', error);
        return resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ message: 'DB write failed', error: `${error}` });
      }
    }

    if (failures.length > 0) {
      return resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        message: 'Some images failed to process',
        failures,
        succeeded: converted.map(img => img.filename),
      });
    }

    resp.json(converted.map(img => img.filename));
  }

  // ---- compressed (cache-aware) ------------------------------------------
  @Get('compress/:fileName')
  @Middleware([createDestinationCompressed])
  async getCompressedImage(req: Request, resp: Response) {
    const { fileName } = req.params;

    // 1) sanitize
    if (!isSafeFileName(fileName)) {
      return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid file name' });
    }

    // 2) parse + validate params
    const width = req.query.width ? Number(req.query.width) : null;
    const height = req.query.height ? Number(req.query.height) : null;
    const quality = req.query.qlty ? Number(req.query.qlty) : 75;
    const lossless = req.query.lossless === 'true'; // ← was Boolean(...)

    if (
      (width !== null && (!Number.isFinite(width) || width <= 0 || width > 5000)) ||
      (height !== null && (!Number.isFinite(height) || height <= 0 || height > 5000)) ||
      !Number.isFinite(quality) ||
      quality < 1 ||
      quality > 100
    ) {
      return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid image parameters' });
    }

    // 3) deterministic output path
    const outputFileName = buildOutputFileName(fileName, width, height, quality, lossless);
    const outputPath = path.join(DESTINATION_COMPRESSED, outputFileName);

    // 4) input must exist (checked BEFORE cache so we never serve stale files
    //    after the original is deleted)
    const inputPath = path.join(DESTINATION, fileName);
    if (!fs.existsSync(inputPath)) {
      return resp.status(HttpStatus.NOT_FOUND).json({ message: 'File not found' });
    }

    // 5) FAST PATH — file already on disk
    if (fs.existsSync(outputPath)) {
      resp.setHeader('Content-Type', 'image/webp');
      resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return resp.sendFile(outputFileName, { root: DESTINATION_COMPRESSED });
    }

    // 6) SLOW PATH — generate once, atomically
    try {
      await generateOnce(outputPath, async () => {
        let image = sharp(inputPath);

        if (width) {
          image = image.resize({
            width,
            height: height ?? undefined,
            fit: 'inside',
          });
        }

        image = image.webp({ lossless, quality });

        // Atomic write — a partially-written file is never visible to
        // fs.existsSync(), so concurrent reads can't grab a truncated webp.
        const tmpPath = `${outputPath}.${process.pid}.${Date.now()}.tmp`;
        await image.toFile(tmpPath);
        await fs.promises.rename(tmpPath, outputPath);

        // Fire-and-forget — record in DB for cleanup / analytics only.
        // Never on the request's critical path.
        fs.promises
          .stat(outputPath)
          .then(stat =>
            this.imageService
              .recordCompressed({
                filename: outputFileName,
                originalName: fileName,
                width,
                height,
                quality,
                lossless,
                size: stat.size,
              })
              .catch(e => console.warn('[compressed] record failed', e)),
          )
          .catch(() => {});
      });

      resp.setHeader('Content-Type', 'image/webp');
      resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      resp.sendFile(outputFileName, { root: DESTINATION_COMPRESSED });
    } catch (error) {
      console.error('[compress] generation failed', error);
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'Image processing failed' });
    }
  }

  // ---- single original (served last — wildcard route) --------------------
  @Get(':fileName')
  async getImage(req: Request, resp: Response) {
    const { fileName } = req.params;

    if (!isSafeFileName(fileName)) {
      return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid file name' });
    }

    const fullPath = path.join(DESTINATION, fileName);
    if (!fs.existsSync(fullPath)) {
      return resp.status(HttpStatus.NOT_FOUND).json({ message: 'The file you are looking for does not exist' });
    }

    resp.setHeader('Content-Type', 'image/webp');
    resp.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    resp.sendFile(fileName, { root: DESTINATION });
  }

  // ---- delete -------------------------------------------------------------
  @Delete(':fileName')
  @Middleware([verifyToken, isAdmin])
  async deleteImage(req: Request, resp: Response) {
    const { fileName } = req.params;

    if (!isSafeFileName(fileName)) {
      return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid file name' });
    }

    const endpoints = [
      `${process.env.PRODUCT_DB}/products?image=${fileName}`,
      `${process.env.PRODUCT_DB}/categories?image=${fileName}`,
    ];

    try {
      const [productsResp, categoriesResp] = await Promise.all(endpoints.map(url => axios.get(url)));

      const products = productsResp.data;
      const categories = categoriesResp.data;

      if ((Array.isArray(products) && products.length > 0) || (Array.isArray(categories) && categories.length > 0)) {
        return resp.status(HttpStatus.FORBIDDEN).json({ products, categories });
      }

      const removed = await this.imageService.removeImageWithVariants(fileName);
      resp.status(HttpStatus.OK).json(removed);
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(`${error?.message ?? error}`);
    }
  }

  // ---- list every compressed variant (admin) -----------------------------
  @Get('compressed')
  @Middleware([verifyToken, isAdmin])
  async getAllCompressed(req: Request, resp: Response) {
    try {
      const offset = Number(req.query.offset ?? 0);
      const limit = Math.min(Number(req.query.limit ?? 5000), 20000);
      const result = await this.imageService.getCompressedImages({
        offset,
        limit,
      });
      resp.status(HttpStatus.OK).json(result);
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
    }
  }

  // ---- list variants of a single original (admin) ------------------------
  @Get(':fileName/compressed')
  @Middleware([verifyToken, isAdmin])
  async getCompressedByOriginal(req: Request, resp: Response) {
    const { fileName } = req.params;
    if (!isSafeFileName(fileName)) {
      return resp.status(HttpStatus.BAD_REQUEST).json({ message: 'Invalid file name' });
    }
    try {
      const rows = await this.imageService.getCompressedByOriginal(fileName);
      resp.status(HttpStatus.OK).json(rows);
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
    }
  }

  // ---- delete one compressed variant (admin) -----------------------------
  @Delete('compressed/:id')
  @Middleware([verifyToken, isAdmin])
  async deleteCompressed(req: Request, resp: Response) {
    const { id } = req.params;
    try {
      await this.imageService.removeCompressed(id);
      resp.status(HttpStatus.OK).json({ success: true, id });
    } catch (error: any) {
      resp.status(HttpStatus.INTERNAL_SERVER_ERROR).json(error.message);
    }
  }
}
