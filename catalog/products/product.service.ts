import { injectable } from 'tsyringe';
import { DataSource, Equal, Repository } from 'typeorm';
import { CustomExternalError } from '../../core/domain/error/custom.external.error';
import { ErrorCode } from '../../core/domain/error/error.code';
import { ParameterProducts, Product, ProductVariant, Review, User, Parameter } from '../../core/entities';
import { HttpStatus } from '../../core/lib/http-status';
import { ParameterQueryDTO, ProductDTO, ProductQueryDTO } from '../catalog.dtos';
import { PaginationDTO, RatingDTO } from '../../core/lib/dto';
import axios from 'axios';
import { validation } from '../../core/lib/validator';
interface IndexNowConfig {
  host: string;
  key: string;
  keyLocation: string;
}

@injectable()
export class ProductService {
  private productRepository: Repository<Product>;
  private parameterProductsRepository: Repository<ParameterProducts>;
  private productVariantRepository: Repository<ProductVariant>;
  private parameterRepository: Repository<Parameter>;

  constructor(dataSource: DataSource) {
    this.productRepository = dataSource.getRepository(Product);
    this.parameterProductsRepository = dataSource.getRepository(ParameterProducts);
    this.productVariantRepository = dataSource.getRepository(ProductVariant);
    this.parameterRepository = dataSource.getRepository(Parameter);
  }

  async getProducts(queryParams: ProductQueryDTO): Promise<PaginationDTO<ProductDTO>> {
    const {
      name,
      userHistory,
      publish,
      minPrice,
      maxPrice,
      desc,
      available,
      colors,
      color,
      categories,
      parent,
      category,
      tags,
      tag,
      sortBy = 'name',
      orderBy = 'DESC',
      offset = 0,
      limit = 10,
      image,
    } = queryParams;
    const queryBuilder = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('category.parent', 'categoryParent')
      .leftJoinAndSelect('product.tags', 'tag')
      .leftJoinAndSelect('product.parameterProducts', 'parameterProducts')
      .leftJoinAndSelect('parameterProducts.parameter', 'parameter')
      .leftJoinAndSelect('product.productVariants', 'productVariant')
      .leftJoinAndSelect('productVariant.color', 'color');

    if (name) {
      const trimmedName = name.trim();

      if (trimmedName) {
        const keywords = trimmedName.split(/\s+/).filter(k => k.length > 0);

        if (keywords.length === 1) {
          // Single keyword search
          const keyword = keywords[0];
          queryBuilder.andWhere(
            `(LOWER(product.name) LIKE :keyword 
             OR LOWER(productVariant.artical) LIKE :keyword 
             OR LOWER(product.keywords) LIKE :keyword)`,
            { keyword: `%${keyword.toLowerCase()}%` },
          );
        } else {
          // Multi-keyword search - all must match
          keywords.forEach((keyword, index) => {
            const paramName = `nameKeyword${index}`;
            queryBuilder.andWhere(
              `(LOWER(product.name) LIKE :${paramName} 
               OR LOWER(productVariant.artical) LIKE :${paramName} 
               OR LOWER(product.keywords) LIKE :${paramName})`,
              { [paramName]: `%${keyword.toLowerCase()}%` },
            );
          });
        }
      }
    }

    if (minPrice) {
      queryBuilder.andWhere('productVariant.price >= :minPrice', { minPrice: minPrice });
    }
    if (maxPrice) {
      queryBuilder.andWhere('productVariant.price <= :maxPrice', { maxPrice: maxPrice });
    }
    if (image) {
      queryBuilder.andWhere('productVariant.images LIKE :image', { image: `%${image}%` });
    }
    if (desc) {
      queryBuilder.andWhere('product.desc LIKE :desc', { desc: `%${desc}%` });
    }
    if (publish !== undefined) {
      const publishBool = publish === 'true';
      queryBuilder.andWhere('product.publish = :publish', { publish: publishBool });
    }
    if (available !== undefined) {
      const availableBool = available === 'true';
      queryBuilder.andWhere('productVariant.available = :available', { available: availableBool });
    }
    if (colors) {
      queryBuilder.andWhere('color.url IN (:...colors)', { colors: colors });
    }
    if (color) {
      queryBuilder.andWhere('color.url = :color', { color: color });
    }
    if (parent) {
      queryBuilder.andWhere('categoryParent.url = :parent', { parent: parent });
    }
    if (categories) {
      queryBuilder.andWhere('category.url IN (:...categories)', { categories: categories });
    }
    if (category) {
      queryBuilder.andWhere('category.url = :category', { category: category });
    }
    if (tags) {
      queryBuilder.andWhere('tag.url IN (:...tags)', { tags: tags });
    }
    if (tag) {
      queryBuilder.andWhere('tag.url = :tag', { tag: tag });
    }
    if (userHistory) {
      queryBuilder.andWhere('product.id IN (:...ids)', { ids: userHistory });

      // Add custom ordering based on userHistory array position
      const caseStatements = userHistory
        .map((id, index) => `WHEN product.id = :userHistoryId${index} THEN ${index}`)
        .join(' ');
      const elseCase = userHistory.length;

      queryBuilder
        .addSelect(`CASE ${caseStatements} ELSE ${elseCase} END`, 'custom_order')
        .orderBy('custom_order', 'ASC');

      // Add parameters for each ID in history
      userHistory.forEach((id, index) => {
        queryBuilder.setParameter(`userHistoryId${index}`, id);
      });
    } else {
      // Default sorting when no userHistory is provided
      queryBuilder.orderBy(`product.${sortBy}`, orderBy);
    }

    queryBuilder.skip(offset).take(limit);

    const products = await queryBuilder.getMany();

    // queryBuilder.orderBy(`product.${sortBy}`, orderBy).skip(offset).take(limit);

    // const products = await queryBuilder.getMany();

    // const results = products.map(async product => await this.mergeProduct(product));

    return {
      rows: products, //await Promise.all(results),
      length: await queryBuilder.getCount(),
    };
  }

  async getSitemapProducts(limit: number, offset: number): Promise<{ url: string; updatedAt: Date }[]> {
    const rows = await this.productRepository
      .createQueryBuilder('product')
      .select(['product.url', 'product.updatedAt'])
      .where('product.publish = :publish', { publish: true })
      .orderBy('product.id', 'ASC')
      .skip(offset)
      .take(limit)
      .getMany();

    return rows.map(p => ({ url: p.url, updatedAt: p.updatedAt }));
  }

  async getVkFeedProducts(): Promise<
    {
      id: string;
      name: string;
      url: string;
      price: number;
      categoryId: string;
      description: string;
      picture: string;
      available: boolean;
    }[]
  > {
    const products = await this.productRepository
      .createQueryBuilder('product')
      .leftJoin('product.productVariants', 'pv') // only first variant needed
      .leftJoin('product.category', 'category')
      .select([
        'product.id',
        'product.name',
        'product.url',
        'product.desc',
        'product.publish',
        'category.id',
        'pv.price',
        'pv.images',
        'pv.available',
      ])
      .where('pv.price IS NOT NULL') // ignore products without variant
      .where('product.publish = :publish', { publish: true })
      .orderBy('product.id', 'ASC')
      .getMany();

    return products.map(product => {
      const variant = product.productVariants?.[0];
      return {
        id: product.id,
        name: product.name.slice(0, 100), // VK limit
        url: `https://nbhoz.ru/product/${product.url}`,
        price: variant?.price ?? 0,
        categoryId: product.category?.id ?? '',
        description: product.desc?.includes('|') ? product.desc.split('|')[1] : (product.desc ?? ''),
        picture: variant?.images ? `https://nbhoz.ru/api/images/${variant.images.split(', ')[0]}` : '',
        available: variant?.available ?? true,
      };
    });
  }

  async getGoogleFeedProducts(): Promise<
    {
      id: string;
      title: string;
      description: string;
      link: string;
      imageLink: string;
      additionalImages: string[];
      price: number;
      googleProductCategory: string;
      artical: string;
    }[]
  > {
    const products = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.productVariants', 'pv')
      .leftJoin('product.category', 'category')
      .leftJoin('category.parent', 'parent')
      .select([
        'product.id',
        'product.name',
        'product.desc',
        'product.url',
        'product.publish',
        'category.name',
        'parent.name',
        'pv.artical',
        'pv.price',
        'pv.images',
      ])
      .where('product.publish = :publish', { publish: true })
      .orderBy('product.id', 'ASC')
      .getMany();

    return products
      .filter(p => {
        const firstVariant = p.productVariants?.[0];
        return firstVariant && firstVariant.price !== 1;
      })
      .map(p => {
        const variant = p.productVariants[0];
        const images = this.getProductVariantsImages(p.productVariants);
        return {
          id: p.id,
          title: p.name,
          description: p.desc?.includes('|') ? p.desc.split('|')[1] : (p.desc ?? ''),
          link: `https://nbhoz.ru/product/${p.url}`,
          imageLink: images[0] ? `https://nbhoz.ru/api/images/${images[0]}` : '',
          additionalImages: images.slice(1).map(img => `https://nbhoz.ru/api/images/${img}`),
          price: variant.price,
          googleProductCategory: `${(p.category as any)?.parent?.name} > ${(p.category as any)?.name}`,
          artical: variant.artical,
        };
      });
  }

  async getYandexFeedProducts(): Promise<
    {
      id: string;
      name: string;
      url: string;
      price: number;
      categoryId: string;
      description: string;
      images: string[];
    }[]
  > {
    const products = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.productVariants', 'pv')
      .leftJoin('product.category', 'category')
      .select([
        'product.id',
        'product.name',
        'product.desc',
        'product.url',
        'product.publish',
        'category.id',
        'pv.price',
        'pv.images',
      ])
      .where('product.publish = :publish', { publish: true })
      .orderBy('product.id', 'ASC')
      .getMany();

    return products
      .filter(p => {
        const firstVariant = p.productVariants?.[0];
        return firstVariant && firstVariant.price !== 1;
      })
      .map(p => {
        const images = this.getProductVariantsImages(p.productVariants);
        return {
          id: p.id,
          name: p.name,
          url: `https://nbhoz.ru/product/${p.url}`,
          price: p.productVariants[0].price,
          categoryId: p.category.id,
          description: p.desc?.includes('|') ? p.desc.split('|')[1] : (p.desc ?? ''),
          images: images.map(img => `https://nbhoz.ru/api/images/${img}`),
        };
      });
  }

  async getYandexWebmasterProducts(): Promise<
    {
      id: string;
      name: string;
      url: string;
      price: number;
      categoryId: string;
      description: string;
      images: string[];
      params: { name: string; value: string }[];
    }[]
  > {
    // Load all parameters once (lightweight)
    const allParams = await this.getParameters({ limit: 10000 });
    const paramMap = new Map<string, string>(); // id -> name
    allParams.rows.forEach(param => paramMap.set(param.id, param.name));

    const products = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.productVariants', 'pv')
      .leftJoinAndSelect('product.parameterProducts', 'pp')
      .leftJoin('product.category', 'category')
      .select([
        'product.id',
        'product.name',
        'product.desc',
        'product.url',
        'product.publish',
        'category.id',
        'pv.price',
        'pv.images',
        'pv.available',
        'pp.parameterId',
        'pp.value',
      ])
      .where('product.publish = :publish', { publish: true })
      .where('pv.available = :available', { available: true })
      .orderBy('product.id', 'ASC')
      .getMany();

    return products
      .filter(p => {
        const firstVariant = p.productVariants?.[0];
        return firstVariant && firstVariant.price !== 1;
      })
      .map(p => {
        const images = this.getProductVariantsImages(p.productVariants);
        const params = (p.parameterProducts || [])
          .filter(pp => pp.value && pp.value !== '-' && pp.value !== '_' && pp.value !== '')
          .map(pp => ({
            name: paramMap.get(pp.parameterId) || '',
            value: pp.value,
          }));
        return {
          id: p.id,
          name: p.name,
          url: `https://nbhoz.ru/product/${p.url}`,
          price: p.productVariants[0].price,
          categoryId: p.category.id,
          description: p.desc ?? '',
          images: images.map(img => `https://nbhoz.ru/api/images/${img}`),
          params,
        };
      });
  }

  async getYandexWebmasterRssProducts(): Promise<
    {
      name: string;
      url: string;
      description: string;
      image: string;
      artical: string;
    }[]
  > {
    const products = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.productVariants', 'pv')
      .select([
        'product.id',
        'product.name',
        'product.desc',
        'product.url',
        'product.publish',
        'pv.artical',
        'pv.images',
        'pv.price',
      ])
      .where('product.publish = :publish', { publish: true })
      .orderBy('product.id', 'ASC')
      .getMany();

    return products
      .filter(p => {
        const firstVariant = p.productVariants?.[0];
        return firstVariant && firstVariant.price !== 1;
      })
      .map(p => {
        const images = this.getProductVariantsImages(p.productVariants);
        return {
          name: p.name,
          url: `https://nbhoz.ru/product/${p.url}`,
          description: p.desc?.includes('|') ? p.desc.split('|')[1] : (p.desc ?? ''),
          image: images[0] ? `https://nbhoz.ru/api/images/${images[0]}` : '',
          artical: p.productVariants[0].artical,
        };
      });
  }

  // async getProductsPriceRange(
  //   queryParams: ProductQueryDTO,
  // ): Promise<{ minPrice: number; maxPrice: number } | undefined> {
  //   const { name, parent, categories } = queryParams;
  //   const queryBuilder = await this.productRepository
  //     .createQueryBuilder('product')
  //     .leftJoinAndSelect('product.category', 'category')
  //     .leftJoinAndSelect('product.productVariants', 'productVariant')
  //     .leftJoinAndSelect('category.parent', 'categoryParent');

  //   if (name) {
  //     queryBuilder.andWhere('product.name LIKE :name', { name: `%${name}%` });
  //   }
  //   if (parent) {
  //     queryBuilder.andWhere('categoryParent.url = :parent', { parent: parent });
  //   }
  //   if (categories) {
  //     queryBuilder.andWhere('category.url IN (:...categories)', { categories: categories });
  //   }
  //   //  TODO add price rang based on tags, colors
  //   return queryBuilder
  //     .select('MIN(productVariant.price)', 'minPrice')
  //     .addSelect('MAX(productVariant.price)', 'maxPrice')
  //     .getRawOne();
  // }

  async getProductsPriceRange(
    queryParams: ProductQueryDTO,
  ): Promise<{ minPrice: number; maxPrice: number } | undefined> {
    const { name, parent, categories, tags, colors, available, publish } = queryParams;

    const qb = this.productRepository
      .createQueryBuilder('product')
      // Use `leftJoin` (NOT `leftJoinAndSelect`): we only aggregate
      // `productVariant.price`, so none of the joined columns need to be
      // selected / hydrated. This is the "heavy data load" fix.
      .leftJoin('product.productVariants', 'productVariant');

    // ---- Product-level filters (must mirror ProductService.getProducts) ----

    if (name) {
      const trimmedName = name.trim();
      if (trimmedName) {
        // Same keyword semantics as getProducts: per-keyword match across
        // name / artical / keywords, AND across keywords.
        const keywords = trimmedName.split(/\s+/).filter(k => k.length > 0);
        keywords.forEach((kw, i) => {
          const param = `priceKw${i}`;
          qb.andWhere(
            `(LOWER(product.name) LIKE :${param}
            OR LOWER(productVariant.artical) LIKE :${param}
            OR LOWER(product.keywords) LIKE :${param})`,
            { [param]: `%${kw.toLowerCase()}%` },
          );
        });
      }
    }

    if (publish !== undefined) {
      qb.andWhere('product.publish = :publish', { publish: publish === 'true' });
    }

    if (parent || categories) {
      qb.innerJoin('product.category', 'category');
      if (parent) {
        // Closure-table: match categories in the subtree of `parent`.
        // If your products query matches only direct children (TypeORM's
        // `@TreeParent()` join typically adds `depth = 1` in the closure),
        // add `AND cc.depth = 1` below to match.
        qb.innerJoin('category_closure', 'cc', 'cc.id_descendant = category.id')
          .innerJoin('category', 'cp', 'cp.id = cc.id_ancestor')
          .andWhere('cp.url = :parent', { parent });
      }
      if (categories) {
        qb.andWhere('category.url IN (:...categories)', { categories });
      }
    }

    if (tags) {
      const tagsList = Array.isArray(tags) ? tags : [tags];
      qb.andWhere(sub => {
        const exists = sub
          .subQuery()
          .select('1')
          .from('product_tags_tag', 'pt')
          .innerJoin('tag', 't', 't.id = pt.tagId')
          .where('pt.productId = product.id')
          .andWhere('t.url IN (:...tags)', { tags: tagsList })
          .getQuery();
        return `EXISTS ${exists}`;
      });
    }

    // ---- Variant-level filters ----
    // Color is a property of the variant, so it must be a join + WHERE,
    // not EXISTS — otherwise we'd keep the other variants' prices in the
    // aggregate (the products query drops them, so min/max would be wrong).
    if (colors) {
      const colorsList = Array.isArray(colors) ? colors : [colors];
      qb.innerJoin('productVariant.color', 'color').andWhere('color.url IN (:...colors)', { colors: colorsList });
    }

    if (available !== undefined) {
      qb.andWhere('productVariant.available = :available', {
        available: available === 'true',
      });
    }

    return qb
      .select('MIN(productVariant.price)', 'minPrice')
      .addSelect('MAX(productVariant.price)', 'maxPrice')
      .getRawOne();
  }

  async getProduct(id: string): Promise<ProductDTO> {
    const product = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.tags', 'tag')
      .leftJoinAndSelect('category.parameters', 'parameter')
      .leftJoinAndSelect('product.parameterProducts', 'parameterProducts')
      .leftJoinAndSelect('product.productVariants', 'productVariant')
      .leftJoinAndSelect('productVariant.color', 'color')
      .where('product.id = :id', { id: id })
      .getOne();

    if (!product) {
      throw new CustomExternalError([ErrorCode.ENTITY_NOT_FOUND], HttpStatus.NOT_FOUND);
    }

    // return this.mergeProduct(product);
    return product;
  }

  createParameters = async (parameters: ParameterProducts[], id: string, counter: number) => {
    if (parameters.length > counter) {
      parameters[counter].productId = id;
      await this.parameterProductsRepository.save(parameters[counter]);
      counter = counter + 1;
      this.createParameters(parameters, id, counter);
    }
  };

  async createProductVariant(variant: ProductVariant, product: Product) {
    variant.product = product;
    return await this.productVariantRepository.save(variant);
  }

  async getProductByUrl(url: string): Promise<ProductDTO> {
    const product = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('category.parent', 'categoryParent')
      .leftJoinAndSelect('product.tags', 'tag')
      .leftJoinAndSelect('product.parameterProducts', 'parameterProducts')
      .leftJoinAndSelect('parameterProducts.parameter', 'parameter')
      .leftJoinAndSelect('product.productVariants', 'productVariant')
      .leftJoinAndSelect('productVariant.color', 'color')
      .where('product.url = :url', { url: url })
      .getOne();

    if (!product) {
      throw new CustomExternalError([ErrorCode.ENTITY_NOT_FOUND], HttpStatus.NOT_FOUND);
    }

    // return await this.mergeProduct(product);
    return product;
  }

  async createProduct(newProduct: Product): Promise<Product> {
    const created = await this.productRepository.save(new Product(newProduct));
    let counter = 0;
    if (newProduct.productVariants) {
      // });
      counter = 0;

      const addAllVariants = async (variants: ProductVariant[], product: Product) => {
        if (variants.length > counter) {
          await this.createProductVariant(variants[counter], product);
          counter = counter + 1;
          addAllVariants(variants, product);
        }
      };
      addAllVariants(newProduct.productVariants, created);
    }

    if (newProduct.parameterProducts) {
      counter = 0;
      await this.createParameters(newProduct.parameterProducts, created.id, counter);
    }

    return created;
  }

  async updateProduct(id: string, productDTO: Product) {
    const product = await this.productRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
      relations: ['productVariants'],
    });

    const { parameterProducts, productVariants, ...others } = productDTO;

    await this.productRepository.save({
      ...product,
      ...others,
    });

    if (parameterProducts) {
      // await validation(parameterProducts);

      if (product.parameterProducts) {
        await Promise.all(
          product.parameterProducts.map(async parameterProduct => {
            await this.parameterProductsRepository.remove(parameterProduct);
          }),
        );
      }
      let counter = 0;
      await this.createParameters(parameterProducts, product.id, counter);
    }

    let variants: ProductVariant[] = [];

    if (productVariants) {
      // await validation(productVariants);

      product.productVariants?.forEach(variant => {
        const curVariant = productDTO.productVariants?.find(({ id }) => variant.id == id?.toString());

        if (!curVariant) {
          this.productVariantRepository.remove(variant);
          product.productVariants = product.productVariants?.filter(curVariant => curVariant.id !== variant.id);
        }
      });

      variants = product.productVariants;

      for (const variantDTO of productDTO.productVariants) {
        const variant = await this.productVariantRepository.findOne({
          where: {
            id: Equal(variantDTO.id),
          },
        });

        if (!variant) {
          const variantData = new ProductVariant({ ...(variantDTO as any) });
          const newVariant = await this.createProductVariant(variantData, product);
          variants.push(newVariant);
        }

        if (variant) {
          await this.productVariantRepository.update(variant.id, { ...variant, ...variantDTO });
        }
      }
    }

    return {
      ...productDTO,
      id: product.id,
      productVariants: variants.map(variant => {
        const { product, ...others } = variant;
        return {
          ...others,
        };
      }),
    };
  }

  async removeProduct(id: string) {
    const product = await this.productRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return this.productRepository.remove(product);
  }

  // async getReviewsByProductId(id: string): Promise<PaginationDTO<Review> | null> {
  //   const reviews = await axios.get(`${process.env.REVIEWS_DB}/reviews/`, {
  //     params: {
  //       productId: id,
  //       merge: 'false',
  //       limit: 100000,
  //     },
  //   });

  //   return reviews.data.length > 0 ? reviews.data : null;
  // }

  // async getQuestionsByProductId(id: string): Promise<PaginationDTO<Review> | null> {
  //   const reviews = await axios.get(`${process.env.QUESTIONS_DB}/questions/`, {
  //     params: {
  //       productId: id,
  //       merge: 'false',
  //       limit: 100000,
  //     },
  //   });

  //   return reviews.data.length > 0 ? reviews.data : null;
  // }

  // async getProductRatingFromReviews(reviews: PaginationDTO<Review>): Promise<RatingDTO | null> {
  //   let counter: number = 0;
  //   let totalRating: number = 0;

  //   const rating: RatingDTO = {
  //     '1': 0,
  //     '2': 0,
  //     '3': 0,
  //     '4': 0,
  //     '5': 0,
  //     'avg': 0,
  //   };

  //   reviews.rows.map((review: Review) => {
  //     const index = String(review.rating);
  //     rating[index as keyof typeof rating] += 1;

  //     totalRating += review.rating;
  //     counter += 1;
  //   });

  //   rating.avg = +(totalRating / counter).toFixed(2);
  //   return rating;
  // }

  // async mergeProduct(product: Product): Promise<any> {
  //   const rawReviews = (await this.getReviewsByProductId(product.id)) as any;
  //   const rawQuestions = (await this.getQuestionsByProductId(product.id)) as any;
  //   const rating = rawReviews ? await this.getProductRatingFromReviews(rawReviews) : null;
  //   const reviews = [];

  //   const users = {} as any;
  //   if (Array.isArray(rawReviews?.rows)) {
  //     for (const review of rawReviews?.rows) {
  //       if (!users[review.userId]) {
  //         users[review.userId] = await this.getUserById(review.userId);
  //       }

  //       const comments = [];

  //       for (const comment of review.comments) {
  //         if (!users[comment.userId]) {
  //           users[comment.userId] = await this.getUserById(comment.userId);
  //         }

  //         comments.push({
  //           ...comment,
  //           user: users[comment.userId],
  //         });
  //       }

  //       reviews.push({
  //         ...review,
  //         user: users[review.userId],
  //         comments: comments,
  //       });
  //     }
  //   }

  //   const questions = [];

  //   if (Array.isArray(rawQuestions?.rows)) {
  //     for (const question of rawQuestions?.rows) {
  //       if (!users[question.userId]) {
  //         users[question.userId] = await this.getUserById(question.userId);
  //       }

  //       const comments = [];

  //       for (const comment of question.comments) {
  //         if (!users[comment.userId]) {
  //           users[comment.userId] = await this.getUserById(comment.userId);
  //         }

  //         comments.push({
  //           ...comment,
  //           user: users[comment.userId],
  //         });
  //       }

  //       questions.push({
  //         ...question,
  //         user: users[question.userId],
  //         comments: comments,
  //       });
  //     }
  //   }

  //   return {
  //     ...product,
  //     rating: rating,
  //     reviews: reviews,
  //     questions: questions,
  //   };
  // }

  async getUserById(id: string): Promise<User | undefined> {
    try {
      const res = await axios.get(`${process.env.USERS_DB}/users/inner/${id}`, {
        data: { secretKey: process.env.INNER_AUTH_CALL_SECRET_KEY },
      });

      return res.data;
    } catch (e: any) {
      if (e.name === 'AxiosError' && e.response.status === 403) {
        throw new CustomExternalError([ErrorCode.FORBIDDEN], HttpStatus.FORBIDDEN);
      }
    }
  }

  async getParameter(id: string): Promise<Parameter> {
    const parameter = await this.parameterRepository.findOneOrFail({
      where: {
        id: Equal(id),
      },
    });

    return parameter;
  }

  getProductVariantsImages(productVariants?: ProductVariant[]) {
    let images: string[] = [];
    productVariants?.forEach(variant => {
      const variantImages = variant.images ? variant.images.split(', ') : [];
      images = images.concat(variantImages);
    });
    return images;
  }

  async getParameters(queryParams: ParameterQueryDTO): Promise<PaginationDTO<Parameter>> {
    const { name, categories, sortBy = 'id', orderBy = 'ASC', offset = 0, limit = 500 } = queryParams;

    const queryBuilder = await this.parameterRepository.createQueryBuilder('parameter');

    if (name) {
      queryBuilder.andWhere('parameter.name LIKE :name', { name: `%${name}%` });
    }
    if (categories) {
      queryBuilder.andWhere('category.url IN (:...categories)', { categories: JSON.parse(categories) });
    }

    queryBuilder.orderBy(`parameter.${sortBy}`, orderBy).skip(offset).take(limit);

    return {
      rows: await queryBuilder.getMany(),
      length: await queryBuilder.getCount(),
    };
  }

  async submitUrls(
    urls: string[],
    config: IndexNowConfig,
  ): Promise<{ success: boolean; status?: number; error?: string }> {
    const { host, key, keyLocation } = config;

    if (!urls.length) {
      console.log('IndexNow: url list is empty, skipping submission');
      return { success: true };
    }

    const payload = { host, key, keyLocation, urlList: urls };

    try {
      const response = await axios.post('https://api.indexnow.org/indexnow', payload, {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        timeout: 10000,
      });

      const ok = response.status === 200 || response.status === 202;
      if (!ok) {
        console.log(`IndexNow: unexpected response status ${response.status}`);
      }
      return { success: ok, status: response.status };
    } catch (error: any) {
      const status = error?.response?.status;
      const message = error?.response?.data?.message || error?.message || 'Unknown error';
      console.log(`IndexNow: request failed (status: ${status ?? 'N/A'}) - ${message}`);
      return { success: false, status, error: message };
    }
  }
}
