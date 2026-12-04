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
});
