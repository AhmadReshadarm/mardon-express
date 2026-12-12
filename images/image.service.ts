// import { singleton } from 'tsyringe';
// import { DataSource, Repository } from 'typeorm';
// import { Image } from '../core/entities';
// import { ImageDto, ImageQueryDTO } from './image.dto';
// import { PaginationDTO } from '../core/lib/dto';
// @singleton()
// export class ImageService {
//   private imageRepository: Repository<Image>;

//   constructor(dataSource: DataSource) {
//     this.imageRepository = dataSource.getRepository(Image);
//   }

//   async getImages(queryParams: ImageQueryDTO): Promise<PaginationDTO<Image>> {
//     const {
//       filename,
//       originalName,
//       mimeType,
//       size,
//       sortBy = 'id',
//       orderBy = 'DESC',
//       offset = 0,
//       limit = 10,
//     } = queryParams;

//     const queryBuilder = await this.imageRepository.createQueryBuilder('image');

//     if (filename) {
//       queryBuilder.andWhere('image.filename LIKE :filename', { filename: `%${filename}%` });
//     }
//     if (originalName) {
//       queryBuilder.andWhere('image.originalName LIKE :originalName', { originalName: `%${originalName}%` });
//     }
//     if (mimeType) {
//       queryBuilder.andWhere('image.mimeType LIKE :mimeType', { mimeType: `%${mimeType}%` });
//     }
//     if (size) {
//       queryBuilder.andWhere('image.size LIKE :size', { size: `%${size}%` });
//     }

//     queryBuilder.orderBy(`image.${sortBy}`, orderBy).skip(offset).take(limit);
//     return {
//       rows: await queryBuilder.getMany(),
//       length: await queryBuilder.getCount(),
//     };
//   }

//   async removeImage(fileName: string) {
//     const image = await this.imageRepository.findOneOrFail({
//       where: {
//         filename: fileName,
//       },
//     });
//     return this.imageRepository.remove(image);
//   }

//   async uploadImages(newImages: ImageDto[]): Promise<void> {
//     const imagePromises = newImages.map(image => {
//       //
//       return this.imageRepository.save({
//         filename: image.filename,
//         originalName: image.originalname,
//         mimeType: image.mimetype,
//         size: image.size,
//       });
//     });
//     await Promise.all(imagePromises);
//   }
// }

// ===========================================================================
//                            👆 Old verion
// ===========================================================================

import { singleton } from 'tsyringe';
import { DataSource, Repository } from 'typeorm';
import fs from 'fs';
import path from 'path';
import { Image, CompressedImage } from '../core/entities';
import { CompressedImageQueryDTO, ImageDto, ImageQueryDTO } from './image.dto';
import { PaginationDTO } from '../core/lib/dto';
import { DESTINATION, DESTINATION_COMPRESSED } from './config';

@singleton()
export class ImageService {
  private imageRepository: Repository<Image>;
  private compressedRepository: Repository<CompressedImage>;

  constructor(dataSource: DataSource) {
    this.imageRepository = dataSource.getRepository(Image);
    this.compressedRepository = dataSource.getRepository(CompressedImage);
  }

  // ---- existing -----------------------------------------------------------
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

    const qb = this.imageRepository.createQueryBuilder('image');

    if (filename)
      qb.andWhere('image.filename LIKE :filename', {
        filename: `%${filename}%`,
      });
    if (originalName)
      qb.andWhere('image.originalName LIKE :originalName', {
        originalName: `%${originalName}%`,
      });
    if (mimeType)
      qb.andWhere('image.mimeType LIKE :mimeType', {
        mimeType: `%${mimeType}%`,
      });
    if (size) qb.andWhere('image.size LIKE :size', { size: `%${size}%` });

    qb.orderBy(`image.${sortBy}`, orderBy).skip(offset).take(limit);

    return {
      rows: await qb.getMany(),
      length: await qb.getCount(),
    };
  }

  async uploadImages(newImages: ImageDto[]): Promise<void> {
    await Promise.all(
      newImages.map(image =>
        this.imageRepository.save({
          filename: image.filename,
          originalName: image.originalname,
          mimeType: image.mimetype,
          size: image.size,
        }),
      ),
    );
  }

  // ---- compressed tracking (off the request path) -------------------------
  async recordCompressed(args: {
    filename: string;
    originalName: string;
    width: number | null;
    height: number | null;
    quality: number;
    lossless: boolean;
    size: number;
  }): Promise<void> {
    try {
      await this.compressedRepository
        .createQueryBuilder()
        .insert()
        .into(CompressedImage)
        .values({
          ...args,
          size: String(args.size), // bigint column — TypeORM expects a string
        })
        .orIgnore() // ON CONFLICT DO NOTHING — safe on races
        .execute();
    } catch (e) {
      console.warn('[compressed] insert failed', e);
    }
  }

  async getCompressedByOriginal(originalName: string): Promise<CompressedImage[]> {
    return this.compressedRepository.find({ where: { originalName } });
  }

  async getCompressedImages(
    queryParams: CompressedImageQueryDTO,
  ): Promise<{ rows: CompressedImage[]; length: number }> {
    const { sortBy = 'id', orderBy = 'DESC', offset = 0, limit = 5000 } = queryParams;
    const queryBuilder = await this.compressedRepository.createQueryBuilder('compressedImage');
    queryBuilder.orderBy(`compressedImage.${sortBy}`, orderBy).skip(offset).take(limit);
    const rows = await queryBuilder.getMany();
    const length = await queryBuilder.getCount();

    return { rows, length };
  }

  async removeAllCompressedForOriginal(originalName: string): Promise<number> {
    const variants = await this.compressedRepository.find({
      where: { originalName },
    });
    let removed = 0;
    for (const v of variants) {
      try {
        await fs.promises.unlink(path.join(DESTINATION_COMPRESSED, v.filename));
        removed++;
      } catch {
        /* file already gone — still delete the DB row */
      }
    }
    if (variants.length) {
      await this.compressedRepository.delete({ originalName });
    }
    return removed;
  }

  // ---- delete original + every compressed variant -------------------------
  async removeImageWithVariants(fileName: string): Promise<Image> {
    const image = await this.imageRepository.findOneOrFail({
      where: { filename: fileName },
    });

    // 1) variants (DB + disk)
    await this.removeAllCompressedForOriginal(fileName);

    // 2) original file (disk)
    try {
      await fs.promises.unlink(path.join(DESTINATION, fileName));
    } catch {
      /* already gone */
    }

    // 3) DB row
    return this.imageRepository.remove(image);
  }

  async removeCompressed(id: string): Promise<CompressedImage> {
    const row = await this.compressedRepository.findOneOrFail({ where: { id } });
    try {
      await fs.promises.unlink(path.join(DESTINATION_COMPRESSED, row.filename));
    } catch {
      /* file already gone — still drop the row */
    }
    await this.compressedRepository.remove(row);
    return row;
  }
}
