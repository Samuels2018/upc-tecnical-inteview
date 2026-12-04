import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { ProductWrite } from '@upc/contracts';
import { Category } from '../categories/category.entity';
import { SubCategory } from '../categories/sub-category.entity';
import { Product } from './product.entity';
import { ProductsService } from './products.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectDataSource: () => () => undefined,
}));

interface RepoMock {
  findOne: jest.Mock;
  create: jest.Mock;
  save: jest.Mock;
  delete: jest.Mock;
  createQueryBuilder: jest.Mock;
}

function createQueryBuilderMock() {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  };
}

describe('ProductsService', () => {
  const baseInput: ProductWrite = {
    upcCode: '123456789012',
    upcDescription: 'Producto',
    categoryCode: 'BEB',
    subCategoryCode: 'BEB-AGU',
    dateAdded: '2026-01-01T00:00:00Z',
    updatedDate: '2026-01-02T00:00:00Z',
    addedBy: 'admin',
    modifiedBy: 'admin',
  };

  let productRepo: RepoMock;
  let categoryRepo: { findOne: jest.Mock };
  let subCategoryRepo: { findOne: jest.Mock };
  let service: ProductsService;

  const productEntity = {
    id: '22222222-2222-2222-2222-222222222222',
    upcCode: '123456789012',
    upcDescription: 'Producto',
    categoryCode: 'BEB',
    subCategoryCode: 'BEB-AGU',
    dateAdded: new Date('2026-01-01T00:00:00Z'),
    updatedDate: new Date('2026-01-02T00:00:00Z'),
    addedBy: 'admin',
    modifiedBy: 'admin',
    sourceId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    productRepo = {
      findOne: jest.fn(),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(() => createQueryBuilderMock()),
    };
    categoryRepo = { findOne: jest.fn() };
    subCategoryRepo = { findOne: jest.fn() };

    const dataSource = {
      getRepository: jest.fn((entity: unknown) => {
        if (entity === Product) return productRepo;
        if (entity === Category) return categoryRepo;
        if (entity === SubCategory) return subCategoryRepo;
        throw new Error('unexpected repository');
      }),
    };

    service = new ProductsService(dataSource as never);
  });

  it('rejects a duplicate UPC with 409', async () => {
    productRepo.findOne.mockResolvedValue({ ...productEntity, id: 'other' });
    categoryRepo.findOne.mockResolvedValue({ code: 'BEB' });
    subCategoryRepo.findOne.mockResolvedValue({ code: 'BEB-AGU', categoryCode: 'BEB' });

    await expect(service.create(baseInput)).rejects.toThrow(ConflictException);
    await expect(service.create(baseInput)).rejects.toThrow(/already registered/);
  });

  it('rejects when the subcategory belongs to another category', async () => {
    productRepo.findOne.mockResolvedValue(null);
    categoryRepo.findOne.mockResolvedValue({ code: 'BEB' });
    subCategoryRepo.findOne.mockResolvedValue({ code: 'LAC-LEC', categoryCode: 'LAC' });

    const input = { ...baseInput, categoryCode: 'BEB', subCategoryCode: 'LAC-LEC' };

    await expect(service.create(input)).rejects.toThrow(BadRequestException);
    await expect(service.create(input)).rejects.toThrow(/belongs to LAC/);
  });

  it('rejects when the category does not exist', async () => {
    productRepo.findOne.mockResolvedValue(null);
    categoryRepo.findOne.mockResolvedValue(null);

    await expect(service.create(baseInput)).rejects.toThrow(/Category BEB does not exist/);
  });

  it('rejects when the subcategory does not exist', async () => {
    productRepo.findOne.mockResolvedValue(null);
    categoryRepo.findOne.mockResolvedValue({ code: 'BEB' });
    subCategoryRepo.findOne.mockResolvedValue(null);

    await expect(service.create(baseInput)).rejects.toThrow(/Subcategory BEB-AGU does not exist/);
  });

  it('creates a product when UPC is free and taxonomy is consistent', async () => {
    productRepo.findOne.mockResolvedValue(null);
    categoryRepo.findOne.mockResolvedValue({ code: 'BEB' });
    subCategoryRepo.findOne.mockResolvedValue({ code: 'BEB-AGU', categoryCode: 'BEB' });

    const created = await service.create(baseInput);

    expect(created.upcCode).toBe('123456789012');
    expect(created.dateAdded).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(productRepo.save).toHaveBeenCalled();
  });

  it('throws 404 for a missing product', async () => {
    productRepo.findOne.mockResolvedValue(null);

    await expect(service.findOne('22222222-2222-2222-2222-222222222222')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('serializes UPC with 12 digits and ISO UTC dates', async () => {
    productRepo.findOne.mockResolvedValue({
      ...productEntity,
      upcCode: '10433218194',
    });

    const dto = await service.findOne('22222222-2222-2222-2222-222222222222');

    expect(dto.upcCode).toBe('010433218194');
    expect(dto.dateAdded).toBe('2026-01-01T00:00:00Z');
    expect(dto.updatedDate).toBe('2026-01-02T00:00:00Z');
  });

  it('rejects an update that steals another product UPC', async () => {
    productRepo.findOne
      .mockResolvedValueOnce({ ...productEntity, id: 'own-id', upcCode: '111111111111' })
      .mockResolvedValueOnce({ ...productEntity, id: 'other-id', upcCode: '999999999999' });
    categoryRepo.findOne.mockResolvedValue({ code: 'BEB' });
    subCategoryRepo.findOne.mockResolvedValue({ code: 'BEB-AGU', categoryCode: 'BEB' });

    await expect(
      service.update('own-id', { ...baseInput, upcCode: '999999999999' }),
    ).rejects.toThrow(ConflictException);
  });

  it('allows a patch that only changes the description', async () => {
    productRepo.findOne.mockResolvedValue({ ...productEntity, id: 'own-id' });
    categoryRepo.findOne.mockResolvedValue({ code: 'BEB' });
    subCategoryRepo.findOne.mockResolvedValue({ code: 'BEB-AGU', categoryCode: 'BEB' });
    productRepo.save.mockImplementation(async (value: unknown) => value);

    const patched = await service.patch('own-id', { upcDescription: 'Solo texto' });

    expect(patched.upcDescription).toBe('Solo texto');
    expect(patched.upcCode).toBe('123456789012');
  });

  it('deletes an existing product and returns the confirmation', async () => {
    productRepo.findOne.mockResolvedValue(productEntity);
    productRepo.delete.mockResolvedValue({ affected: 1 });

    await expect(service.remove(productEntity.id)).resolves.toEqual({
      id: productEntity.id,
      deleted: true,
    });
    expect(productRepo.delete).toHaveBeenCalledWith({ id: productEntity.id });
  });

  it('throws 404 when deleting a missing product', async () => {
    productRepo.findOne.mockResolvedValue(null);

    await expect(service.remove(productEntity.id)).rejects.toThrow(NotFoundException);
  });
});
