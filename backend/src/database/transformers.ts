import { ValueTransformer } from 'typeorm';

/** PostgreSQL returns NUMERIC as a string ("1500.00"). The frontend expects a number. */
export const moneyTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value == null ? value : Number(value)),
};
