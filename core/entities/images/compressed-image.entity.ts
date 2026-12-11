import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
@Index(['originalName', 'width', 'height', 'quality', 'lossless'], {
  unique: true,
})
export class CompressedImage {
  @PrimaryGeneratedColumn()
  id: string;

  /** Output filename, e.g. `abc-w405-h405-q100-ll.webp` */
  @Column({ unique: true })
  filename: string;

  /** Original (uncompressed) filename, e.g. `abc.webp` */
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
  size: number;

  @CreateDateColumn()
  createdAt: Date;

  constructor(args?: Partial<CompressedImage>) {
    if (args) Object.assign(this, args);
  }
}
