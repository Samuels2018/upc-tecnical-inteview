import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  createProductSchema,
  type Product as ProductDto,
  type ProductWriteInput,
  patchProductSchema,
  updateProductSchema,
} from '@upc/contracts';
import { z } from 'zod';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { type ProductListQuery, ProductsService } from './products.service';

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  categoryCode: z.string().trim().min(1).max(8).optional(),
  subCategoryCode: z.string().trim().min(1).max(16).optional(),
  search: z.string().trim().min(1).max(255).optional(),
});

/**
 * Product CRUD.
 *
 * Mutations require the token in the body (`token` field) and the `admin` role.
 * Reads accept `Authorization: Bearer` and allow `admin` or `manager`.
 * `GET /products/:id/delete` is the convenience delete required by the brief.
 */
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  findAll(
    @Query(new ZodValidationPipe(listQuerySchema))
    query: ProductListQuery,
  ): Promise<ProductDto[]> {
    return this.products.findAll(query);
  }

  @Get(':id/delete')
  @Roles('admin')
  removeViaGet(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<{ id: string; deleted: true }> {
    return this.products.remove(id);
  }

  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<ProductDto> {
    return this.products.findOne(id);
  }

  @Post()
  @Roles('admin')
  create(
    @Body(new ZodValidationPipe(createProductSchema))
    body: ProductWriteInput & { token: string },
  ): Promise<ProductDto> {
    const { token: _token, ...input } = body;

    return this.products.create(input);
  }

  @Put(':id')
  @Roles('admin')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateProductSchema))
    body: ProductWriteInput & { token: string },
  ): Promise<ProductDto> {
    const { token: _token, ...input } = body;

    return this.products.update(id, input);
  }

  @Patch(':id')
  @Roles('admin')
  patch(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(patchProductSchema))
    body: Partial<ProductWriteInput> & { token: string },
  ): Promise<ProductDto> {
    const { token: _token, ...input } = body;

    return this.products.patch(id, input);
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<{ id: string; deleted: true }> {
    return this.products.remove(id);
  }
}
