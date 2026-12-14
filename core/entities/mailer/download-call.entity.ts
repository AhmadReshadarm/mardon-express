import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { DownloadRequest } from './download-request.entity';

export type CustomerResponse = 'positive' | 'negative';

@Entity()
export class DownloadCall {
  @PrimaryGeneratedColumn()
  id: string;

  @ManyToOne(() => DownloadRequest, r => r.calls, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'downloadRequestId' })
  downloadRequest: DownloadRequest;

  @Column()
  downloadRequestId: string;

  @Column({ type: 'timestamp' })
  calledAt: Date;

  @Column({ type: 'boolean', default: false })
  @IsBoolean()
  pickedUp: boolean;

  @Column({ type: 'int', default: 0 })
  @IsInt()
  @Min(0)
  durationSeconds: number;

  @Column({ type: 'varchar', length: 16, nullable: true })
  @IsOptional()
  @IsIn(['positive', 'negative'])
  customerResponse: CustomerResponse | null;

  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  note: string | null;

  @Column({ type: 'boolean', default: false })
  @IsBoolean()
  saleSuccessful: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  constructor(args?: Partial<DownloadCall>) {
    if (args) Object.assign(this, args);
  }
}
