import { singleton } from 'tsyringe';
import { DataSource, Repository } from 'typeorm';
import { Image } from '../core/entities';
// import { CompressedImage } from '../core/entities';
import { ImageDto, ImageQueryDTO } from './image.dto';
import { PaginationDTO } from '../core/lib/dto';
// import { DESTINATION_COMPRESSED } from './config';
// import fs from 'fs';
// import path from 'path';
@singleton()
export class ImageService {
  private imageRepository: Repository<Image>;
  // private compressedRepository: Repository<CompressedImage>;
  constructor(dataSource: DataSource) {
    this.imageRepository = dataSource.getRepository(Image);
    // this.compressedRepository = dataSource.getRepository(CompressedImage);
  }

  async getImages(queryParams: ImageQueryDTO): Promise<PaginationDTO<Image>> {
    const {
      filename,
      originalName,
      mimeType,
      size,
      sortBy = 'id',
      orderBy = 'DESC',
      offset = 0,
      limit = 10,
    } = queryParams;

    const queryBuilder = await this.imageRepository.createQueryBuilder('image');

    if (filename) {
      queryBuilder.andWhere('image.filename LIKE :filename', { filename: `%${filename}%` });
    }
    if (originalName) {
      queryBuilder.andWhere('image.originalName LIKE :originalName', { originalName: `%${originalName}%` });
    }
    if (mimeType) {
      queryBuilder.andWhere('image.mimeType LIKE :mimeType', { mimeType: `%${mimeType}%` });
    }
    if (size) {
      queryBuilder.andWhere('image.size LIKE :size', { size: `%${size}%` });
    }

    queryBuilder.orderBy(`image.${sortBy}`, orderBy).skip(offset).take(limit);
    return {
      rows: await queryBuilder.getMany(),
      length: await queryBuilder.getCount(),
    };
  }

  async removeImage(fileName: string) {
    const image = await this.imageRepository.findOneOrFail({
      where: {
        filename: fileName,
      },
    });
    // await this.removeAllCompressedForOriginal(fileName);
    return this.imageRepository.remove(image);
  }

  async uploadImages(newImages: ImageDto[]): Promise<void> {
    const imagePromises = newImages.map(image => {
      //
      return this.imageRepository.save({
        filename: image.filename,
        originalName: image.originalname,
        mimeType: image.mimetype,
        size: image.size,
      });
    });
    await Promise.all(imagePromises);
  }
  // ---- record (called fire-and-forget from the controller) ----
  // async recordCompressed(args: {
  //   filename: string;
  //   originalName: string;
  //   width: number | null;
  //   height: number | null;
  //   quality: number;
  //   lossless: boolean;
  //   size: number;
  // }): Promise<void> {
  //   try {
  //     await this.compressedRepository
  //       .createQueryBuilder()
  //       .insert()
  //       .into(CompressedImage)
  //       .values({ ...args, size: args.size })
  //       .orIgnore() // ON CONFLICT DO NOTHING — idempotent
  //       .execute();
  //   } catch (e) {
  //     console.warn('[compressed] insert failed', e);
  //   }
  // }
  // // ---- find variants of one original ----
  // async getCompressedByOriginal(originalName: string): Promise<CompressedImage[]> {
  //   return this.compressedRepository.find({ where: { originalName } });
  // }

  // // ---- list, admin ----
  // async getCompressedImages(page: { offset?: number; limit?: number } = {}) {
  //   const [rows, length] = await this.compressedRepository.findAndCount({
  //     order: { createdAt: 'DESC' },
  //     take: page.limit ?? 50,
  //     skip: page.offset ?? 0,
  //   });
  //   return { rows, length };
  // }

  // // ---- delete a compressed variant (also removes the file) ----
  // async removeCompressed(id: string): Promise<void> {
  //   const row = await this.compressedRepository.findOneOrFail({ where: { id } });
  //   const filePath = path.join(DESTINATION_COMPRESSED, row.filename);
  //   try {
  //     await fs.promises.unlink(filePath);
  //   } catch {
  //     /* file already gone — fine */
  //   }
  //   await this.compressedRepository.remove(row);
  // }

  // // ---- called when an original image is deleted ----
  // async removeAllCompressedForOriginal(originalName: string): Promise<number> {
  //   const variants = await this.compressedRepository.find({
  //     where: { originalName },
  //   });
  //   let removed = 0;
  //   for (const v of variants) {
  //     try {
  //       await fs.promises.unlink(path.join(DESTINATION_COMPRESSED, v.filename));
  //       removed++;
  //     } catch {
  //       /* ignore — file already gone */
  //     }
  //   }
  //   await this.compressedRepository.delete({ originalName });
  //   return removed;
  // }

  // ====================================================================
  //                           👇 Cron job 👇
  // ====================================================================
  // async sweepOrphans(): Promise<{ missing: number; untracked: number }> {
  //   const rows = await this.compressedRepository.find();
  //   const onDisk = new Set(await fs.promises.readdir(DESTINATION_COMPRESSED));

  //   // DB rows whose file is gone
  //   const missing: CompressedImage[] = [];
  //   for (const r of rows) {
  //     if (!onDisk.has(r.filename)) missing.push(r);
  //   }
  //   if (missing.length) {
  //     await this.compressedRepository.remove(missing);
  //   }

  //   // Files on disk that no DB row references (plus stray .tmp files)
  //   const tracked = new Set(rows.map(r => r.filename));
  //   let untracked = 0;
  //   const now = Date.now();
  //   for (const file of onDisk) {
  //     if (file.endsWith('.tmp')) {
  //       // stale tmp from crashed generations — remove if older than 1h
  //       const full = path.join(DESTINATION_COMPRESSED, file);
  //       try {
  //         const st = await fs.promises.stat(full);
  //         if (now - st.mtimeMs > 3_600_000) await fs.promises.unlink(full);
  //       } catch {
  //         /* ignore */
  //       }
  //       continue;
  //     }
  //     if (!tracked.has(file)) untracked++;
  //   }

  //   return { missing: missing.length, untracked };
  // }
  // ====================================================================
  //                          👆 Cron job 👆
  // ====================================================================
}
