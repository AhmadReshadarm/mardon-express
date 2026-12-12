import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
@Index(['originalName', 'width', 'height', 'quality', 'lossless'], {
  unique: true,
})
export class CompressedImage {
  @PrimaryGeneratedColumn()
  id: string;

  @Column({ unique: true })
  filename: string;

  @Column()
  originalName: string;

  @Column({ type: 'int', nullable: true })
  width: number | null;

  @Column({ type: 'int', nullable: true })
  height: number | null;

  @Column({ type: 'int' })
  quality: number;

  @Column({ type: 'boolean', default: false })
  lossless: boolean;

  @Column({ type: 'bigint' })
  size: string; // TypeORM returns bigint as string in Postgres

  @CreateDateColumn()
  createdAt: Date;

  constructor(args?: Partial<CompressedImage>) {
    if (args) Object.assign(this, args);
  }
}
