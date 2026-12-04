import { NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectDataSource: () => () => undefined,
}));

describe('CategoriesService', () => {
  const categories = [
    {
      code: 'BEB',
      subCategories: [
        { code: 'BEB-AGU', categoryCode: 'BEB' },
        { code: 'BEB-ENE', categoryCode: 'BEB' },
      ],
    },
    { code: 'LAC', subCategories: [{ code: 'LAC-LEC', categoryCode: 'LAC' }] },
  ];

  function makeService(find: jest.Mock, findOne: jest.Mock): CategoriesService {
    const dataSource = {
      getRepository: jest.fn(() => ({ find, findOne })),
    };
    return new CategoriesService(dataSource as never);
  }

  it('maps categories with nested subcategories', async () => {
    const find = jest.fn().mockResolvedValue(categories);
    const service = makeService(find, jest.fn());

    const result = await service.findAll();

    expect(find).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      {
        code: 'BEB',
        subCategories: [
          { code: 'BEB-AGU', categoryCode: 'BEB' },
          { code: 'BEB-ENE', categoryCode: 'BEB' },
        ],
      },
      {
        code: 'LAC',
        subCategories: [{ code: 'LAC-LEC', categoryCode: 'LAC' }],
      },
    ]);
  });

  it('returns subcategories for an existing category', async () => {
    const find = jest.fn();
    const findOne = jest.fn().mockResolvedValue(categories[0]);
    const service = makeService(find, findOne);

    const result = await service.findSubCategories('BEB');

    expect(findOne).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      { code: 'BEB-AGU', categoryCode: 'BEB' },
      { code: 'BEB-ENE', categoryCode: 'BEB' },
    ]);
  });

  it('throws 404 for an unknown category', async () => {
    const service = makeService(jest.fn(), jest.fn().mockResolvedValue(null));

    await expect(service.findSubCategories('NOPE')).rejects.toThrow(NotFoundException);
    await expect(service.findSubCategories('NOPE')).rejects.toThrow(/does not exist/);
  });

  it('returns an empty subcategory list when the category has none', async () => {
    const service = makeService(
      jest.fn(),
      jest.fn().mockResolvedValue({ code: 'EMPTY', subCategories: [] }),
    );

    await expect(service.findSubCategories('EMPTY')).resolves.toEqual([]);
  });
});
