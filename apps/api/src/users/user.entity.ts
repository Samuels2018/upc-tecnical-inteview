import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export const USER_ROLES = ['admin', 'manager'] as const;

export type UserRole = (typeof USER_ROLES)[number];

/**
 * Application user. The brief explicitly asks the catalog editor to be able to
 * read the password, so it is stored in plain text. This is a deliberate
 * trade-off for the challenge, documented in the technical decisions file.
 */
@Entity({ name: 'users' })
@Unique('uq_users_username', ['username'])
@Check('ck_users_role', `"role" IN ('admin', 'manager')`)
export class User {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  username!: string;

  @Column({ type: 'varchar', length: 255 })
  password!: string;

  @Column({ type: 'varchar', length: 16 })
  role!: UserRole;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
