import { singleton } from 'tsyringe';
import { DataSource, Equal, Repository } from 'typeorm';
import { Color } from '../../core/entities';
import { validation } from '../../core/lib/validator';
import { ColorOnlyQueryDTO, ColorQueryDTO } from '../catalog.dtos';
import { PaginationDTO } from '../../core/lib/dto';

@singleton()
export class ColorService {
  private colorRepository: Repository<Color>;

  constructor(dataSource: DataSource) {
    this.colorRepository = dataSource.getRepository(Color);
  }

  // async getColors(queryParams: ColorQueryDTO): Promise<PaginationDTO<Color>> {
  //   const {
  //     name,
  //     category,
  //     parent,
  //     products,
  //     url,
  //     code,
  //     sortBy = 'name',
  //     orderBy = 'DESC',
  //     offset = 0,
  //     limit = 10,
  //   } = queryParams;

  //   const queryBuilder = await this.colorRepository
  //     .createQueryBuilder('color')
  //     .leftJoinAndSelect('color.productVariants', 'productVariant')
  //     .leftJoinAndSelect('productVariant.product', 'product')
  //     .leftJoinAndSelect('product.category', 'category')
  //     .leftJoinAndSelect('category.parent', 'categoryParent');

  //   if (category) {
  //     queryBuilder.andWhere('category.url = :category', { category: `${category}` });
  //   }
  //   if (parent) {
  //     queryBuilder.andWhere('categoryParent.url = :parent', { parent: `${parent}` });
  //   }
  //   if (name) {
  //     queryBuilder.andWhere('color.name LIKE :name', { name: `%${name}%` });
  //   }
  //   if (url) {
  //     queryBuilder.andWhere('color.url LIKE :url', { url: `%${url}%` });
  //   }
  //   if (code) {
  //     queryBuilder.andWhere('color.code = :code', { code: `%${code}%` });
  //   }
  //   if (products) {
  //     queryBuilder.andWhere('product.url IN (:...products)', { products: products });
  //   }

  //   queryBuilder.orderBy(`color.${sortBy}`, orderBy).skip(offset).take(limit);

  //   return {
  //     rows: await queryBuilder.getMany(),
  //     length: await queryBuilder.getCount(),
  //   };
  // }

  async getColors(queryParams: ColorQueryDTO): Promise<PaginationDTO<Color>> {
    const {
      name,
      category,
      parent,
      products,
      url,
      code,
      tags,
      available,
      publish,
      minPrice,
      maxPrice,
      sortBy = 'name',
      orderBy = 'DESC',
      offset = 0,
      limit = 10,
    } = queryParams;

    const tagsList = tags ? (Array.isArray(tags) ? tags : [tags]) : undefined;

    const qb = this.colorRepository.createQueryBuilder('color');

    if (name) qb.andWhere('color.name LIKE :name', { name: `%${name}%` });
    if (url) qb.andWhere('color.url  LIKE :url', { url: `%${url}%` });
    if (code) qb.andWhere('color.code LIKE :code', { code: `%${code}%` });

    // Everything that constrains which variants/products are "in scope"
    const needsProductScope =
      !!category ||
      !!parent ||
      !!products ||
      !!tagsList ||
      !!available ||
      !!publish ||
      minPrice !== undefined ||
      maxPrice !== undefined;

    if (needsProductScope) {
      qb.andWhere(sub => {
        const sqb = sub
          .subQuery()
          .select('1')
          .from('product_variant', 'pv')
          .innerJoin('product', 'p', 'p.id = pv.productId')
          .where('pv.colorId = color.id');

        if (category) {
          sqb
            .innerJoin('category', 'c', 'c.id = p.categoryId')
            .andWhere('c.url = :cCategory', { cCategory: `${category}` });
        }
        if (parent) {
          // closure-table: any ancestor matches
          sqb
            .innerJoin('category', 'c', 'c.id = p.categoryId')
            .innerJoin('category_closure', 'cc', 'cc.id_descendant = c.id')
            .innerJoin('category', 'cp', 'cp.id = cc.id_ancestor')
            .andWhere('cp.url = :cParent', { cParent: `${parent}` });
        }
        if (products) {
          const list = Array.isArray(products) ? products : [products];
          sqb.andWhere('p.url IN (:...cProducts)', { cProducts: list });
        }
        if (tagsList) {
          sqb
            .innerJoin('product_tags_tag', 'pt', 'pt.productId = p.id')
            .innerJoin('tag', 't', 't.id = pt.tagId')
            .andWhere('t.url IN (:...cTags)', { cTags: tagsList });
        }
        if (name) {
          sqb.andWhere('p.name LIKE :cName', { cName: `%${name}%` });
        }
        if (minPrice !== undefined) {
          sqb.andWhere('pv.price >= :cMin', { cMin: Number(minPrice) });
        }
        if (maxPrice !== undefined) {
          sqb.andWhere('pv.price <= :cMax', { cMax: Number(maxPrice) });
        }
        if (available !== undefined) {
          sqb.andWhere('pv.available = :cAvail', { cAvail: available === 'true' });
        }
        if (publish !== undefined) {
          sqb.andWhere('p.publish = :cPub', { cPub: publish === 'true' });
        }

        return `EXISTS ${sqb.getQuery()}`;
      });
    }

    qb.select(['color.id', 'color.name', 'color.url', 'color.code'])
      .orderBy(`color.${sortBy}`, orderBy)
      .skip(offset)
      .take(limit);

    const [rows, length] = await qb.getManyAndCount();
    return { rows, length };
  }

  async getColorsOnly(queryParams: ColorOnlyQueryDTO): Promise<PaginationDTO<Color>> {
    const { name, url, code, sortBy = 'name', orderBy = 'DESC', offset = 0, limit = 10 } = queryParams;

    const queryBuilder = await this.colorRepository.createQueryBuilder('color');

    if (name) {
      queryBuilder.andWhere('color.name LIKE :name', { name: `%${name}%` });
    }
    if (url) {
      queryBuilder.andWhere('color.url LIKE :url', { url: `%${url}%` });
    }
    if (code) {
      queryBuilder.andWhere('color.code = :code', { code: `%${code}%` });
    }

    queryBuilder.orderBy(`color.${sortBy}`, orderBy).skip(offset).take(limit);

    return {
      rows: await queryBuilder.getMany(),
      length: await queryBuilder.getCount(),
    };
  }

  async getColor(id: string): Promise<Color> {
    const color = await this.colorRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return color;
  }

  async getColorsByIds(ids: string[]): Promise<Color[]> {
    const colorsPromises = ids.map(async colorId => {
      return this.getColor(colorId);
    });

    return Promise.all(colorsPromises);
  }

  async createColor(colorDTO: Color): Promise<Color> {
    const newColor = await validation(new Color(colorDTO));

    return this.colorRepository.save(newColor);
  }

  async updateColor(id: string, colorDTO: Color) {
    const color = await this.colorRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return this.colorRepository.save({
      ...color,
      ...colorDTO,
    });
  }

  async removeColor(id: string) {
    const color = await this.colorRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return this.colorRepository.remove(color);
  }
}
