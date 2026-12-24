import type { PrismaService } from '../prisma/prisma.service';
import { BUILTIN_TEMPLATES } from './template-definitions';
import { seedBuiltinTemplates, TemplatesService } from './templates.service';

describe('TemplatesService', () => {
  it('seeds all 4 built-in templates idempotently', async () => {
    const upsertMock = jest
      .fn()
      .mockImplementation(async ({ where }) => ({ id: `id-${where.slug}` }));
    const countMock = jest.fn().mockResolvedValueOnce(0).mockResolvedValue(4);
    const createManyMock = jest.fn();

    const prismaMock = {
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          projectTemplate: { upsert: upsertMock },
          projectTemplateTask: {
            count: countMock,
            createMany: createManyMock,
          },
        }),
      ),
    } as unknown as PrismaService;

    await seedBuiltinTemplates(prismaMock);

    expect(upsertMock).toHaveBeenCalledTimes(4);
    expect(BUILTIN_TEMPLATES.map((t) => t.name)).toEqual([
      'Software Product Development',
      'Bug Fixing and Maintenance',
      'Website Launch',
      'Mobile Application Development',
    ]);
    // Only the first template had existingCount === 0 in this mock
    expect(createManyMock).toHaveBeenCalledTimes(1);
  });

  it('lists templates with category and ordered tasks', async () => {
    const prismaMock = {
      projectTemplate: {
        count: jest.fn().mockResolvedValue(4),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'tpl-1',
            slug: 'software-product-development',
            name: 'Software Product Development',
            category: 'Product Engineering',
            description: 'Desc',
            defaultKeyPrefix: 'SPD',
            tasks: [{ id: 'tt-1', title: 'Task 1', position: 100 }],
          },
        ]),
      },
    } as unknown as PrismaService;

    const service = new TemplatesService(prismaMock);
    const res = await service.listTemplates();

    expect(res).toHaveLength(1);
    expect(res[0].category).toBe('Product Engineering');
    expect(res[0].taskCount).toBe(1);
  });
});
