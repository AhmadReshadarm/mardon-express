import { singleton } from 'tsyringe';
import { DataSource, Equal, Repository } from 'typeorm';
import { Tag } from '../../core/entities';
import { validation } from '../../core/lib/validator';
import { TagOnlyQueryDTO, TagQueryDTO } from '../catalog.dtos';
import { PaginationDTO } from '../../core/lib/dto';

@singleton()
export class TagService {
  private tagRepository: Repository<Tag>;

  constructor(dataSource: DataSource) {
    this.tagRepository = dataSource.getRepository(Tag);
  }

  // async getTags(queryParams: TagQueryDTO): Promise<PaginationDTO<Tag>> {
  //   const {
  //     name,
  //     products,
  //     url,
  //     parent,
  //     children,
  //     sortBy = 'name',
  //     orderBy = 'DESC',
  //     offset = 0,
  //     limit = 10,
  //   } = queryParams;

  //   const queryBuilder = await this.tagRepository
  //     .createQueryBuilder('tag')
  //     .leftJoinAndSelect('tag.products', 'product')
  //     .leftJoinAndSelect('product.category', 'category')
  //     .leftJoinAndSelect('category.parent', 'categoryParent');

  //   if (name) {
  //     queryBuilder.andWhere('tag.name LIKE :name', { name: `%${name}%` });
  //   }
  //   if (url) {
  //     queryBuilder.andWhere('tag.url LIKE :url', { url: `%${url}%` });
  //   }
  //   if (products) {
  //     queryBuilder.andWhere('product.url IN (:...products)', { products: JSON.parse(products) });
  //   }
  //   if (parent) {
  //     queryBuilder.andWhere('categoryParent.url = :parent', { parent: `${parent}` });
  //   }
  //   if (children) {
  //     queryBuilder.andWhere('category.url = :children', { children: `${children}` });
  //   }
  //   queryBuilder.orderBy(`tag.${sortBy}`, orderBy).skip(offset).take(limit);

  //   return {
  //     rows: await queryBuilder.getMany(),
  //     length: await queryBuilder.getCount(),
  //   };
  // }

  async getTags(queryParams: TagQueryDTO): Promise<PaginationDTO<Tag>> {
    const {
      name,
      products,
      url,
      parent,
      children,
      colors,
      available,
      publish,
      minPrice,
      maxPrice,
      sortBy = 'name',
      orderBy = 'DESC',
      offset = 0,
      limit = 10,
    } = queryParams;

    const colorsList = colors ? (Array.isArray(colors) ? colors : [colors]) : undefined;

    const qb = this.tagRepository.createQueryBuilder('tag');

    if (name) qb.andWhere('tag.name LIKE :name', { name: `%${name}%` });
    if (url) qb.andWhere('tag.url  LIKE :url', { url: `%${url}%` });

    const needsProductScope =
      !!children ||
      !!parent ||
      !!products ||
      !!colorsList ||
      !!available ||
      !!publish ||
      minPrice !== undefined ||
      maxPrice !== undefined;

    if (needsProductScope) {
      qb.andWhere(sub => {
        const sqb = sub
          .subQuery()
          .select('1')
          .from('product_tags_tag', 'pt')
          .innerJoin('product', 'p', 'p.id = pt.productId')
          .where('pt.tagId = tag.id');

        if (children) {
          sqb
            .innerJoin('category', 'c', 'c.id = p.categoryId')
            .andWhere('c.url = :tChildren', { tChildren: `${children}` });
        }
        if (parent) {
          sqb
            .innerJoin('category', 'c', 'c.id = p.categoryId')
            .innerJoin('category_closure', 'cc', 'cc.id_descendant = c.id')
            .innerJoin('category', 'cp', 'cp.id = cc.id_ancestor')
            .andWhere('cp.url = :tParent', { tParent: `${parent}` });
        }
        if (products) {
          const list = Array.isArray(products) ? products : JSON.parse(products as any);
          sqb.andWhere('p.url IN (:...tProducts)', { tProducts: list });
        }
        if (colorsList) {
          sqb
            .innerJoin('product_variant', 'pv', 'pv.productId = p.id')
            .innerJoin('color', 'cl', 'cl.id = pv.colorId')
            .andWhere('cl.url IN (:...tColors)', { tColors: colorsList });
        }
        if (name) {
          sqb.andWhere('p.name LIKE :tName', { tName: `%${name}%` });
        }
        if (minPrice !== undefined || maxPrice !== undefined) {
          // Price/availability live on the variant — join once
          if (!colorsList) {
            sqb.innerJoin('product_variant', 'pv', 'pv.productId = p.id');
          }
          if (minPrice !== undefined) {
            sqb.andWhere('pv.price >= :tMin', { tMin: Number(minPrice) });
          }
          if (maxPrice !== undefined) {
            sqb.andWhere('pv.price <= :tMax', { tMax: Number(maxPrice) });
          }
          if (available !== undefined) {
            sqb.andWhere('pv.available = :tAvail', { tAvail: available === 'true' });
          }
        } else if (available !== undefined) {
          sqb
            .innerJoin('product_variant', 'pv', 'pv.productId = p.id')
            .andWhere('pv.available = :tAvail', { tAvail: available === 'true' });
        }
        if (publish !== undefined) {
          sqb.andWhere('p.publish = :tPub', { tPub: publish === 'true' });
        }

        return `EXISTS ${sqb.getQuery()}`;
      });
    }

    qb.select(['tag.id', 'tag.name', 'tag.url']).orderBy(`tag.${sortBy}`, orderBy).skip(offset).take(limit);

    const [rows, length] = await qb.getManyAndCount();
    return { rows, length };
  }

  async getTagsOnly(queryParams: TagOnlyQueryDTO): Promise<PaginationDTO<Tag>> {
    const { name, url, sortBy = 'name', orderBy = 'DESC', offset = 0, limit = 10 } = queryParams;

    const queryBuilder = await this.tagRepository.createQueryBuilder('tag');

    if (name) {
      queryBuilder.andWhere('tag.name LIKE :name', { name: `%${name}%` });
    }
    if (url) {
      queryBuilder.andWhere('tag.url LIKE :url', { url: `%${url}%` });
    }

    queryBuilder.orderBy(`tag.${sortBy}`, orderBy).skip(offset).take(limit);

    return {
      rows: await queryBuilder.getMany(),
      length: await queryBuilder.getCount(),
    };
  }

  async getTag(id: string): Promise<Tag> {
    const tag = await this.tagRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });
    return tag;
  }

  async getTagsByIds(ids: string[]): Promise<Tag[]> {
    const tagsPromises = ids.map(async tagId => {
      return this.getTag(tagId);
    });

    return Promise.all(tagsPromises);
  }

  async createTag(tagDTO: Tag): Promise<Tag> {
    const newTag = await validation(new Tag(tagDTO));

    return this.tagRepository.save(newTag);
  }

  async updateTag(id: string, tagDTO: Tag) {
    const tag = await this.tagRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return this.tagRepository.save({
      ...tag,
      ...tagDTO,
    });
  }

  async removeTag(id: string) {
    const tag = await this.tagRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return this.tagRepository.remove(tag);
  }
}
