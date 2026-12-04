import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const schema = z.object({
    name: z.string().min(1),
    count: z.coerce.number().int().positive(),
  });

  it('returns parsed data on success', () => {
    const pipe = new ZodValidationPipe(schema);
    expect(pipe.transform({ name: 'a', count: '3' })).toEqual({ name: 'a', count: 3 });
  });

  it('throws 400 with detailed issues on failure', () => {
    const pipe = new ZodValidationPipe(schema);

    try {
      pipe.transform({ name: '', count: -1 });
      fail('expected BadRequestException');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse() as {
        message: string;
        details: unknown[];
      };
      expect(response.message).toBe('Validation failed');
      expect(Array.isArray(response.details)).toBe(true);
      expect(response.details.length).toBeGreaterThan(0);
    }
  });

  it('lists every failing field path in details', () => {
    const pipe = new ZodValidationPipe(schema);

    try {
      pipe.transform({ name: '', count: 0 });
      fail('expected BadRequestException');
    } catch (error) {
      const response = (error as BadRequestException).getResponse() as {
        details: Array<{ path: string[] }>;
      };
      const paths = response.details.map((issue) => issue.path.join('.'));
      expect(paths).toContain('name');
      expect(paths).toContain('count');
    }
  });

  it('accepts empty optional objects when the schema allows them', () => {
    const optional = z.object({ limit: z.number().int().optional() }).optional();
    const pipe = new ZodValidationPipe(optional);
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(pipe.transform({})).toEqual({});
  });
});
