import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';
import { OneToMany } from 'typeorm';
import { DownloadCall } from './download-call.entity';

export type DownloadFormat = 'excel' | 'pdf' | 'price-list';
export type DeviceType = 'mobile' | 'tablet' | 'desktop' | 'unknown';

@Entity()
export class DownloadRequest {
  @PrimaryGeneratedColumn()
  id: string;

  @Column()
  @IsNotEmpty()
  @Matches(/^\+?[0-9]{10,15}$/, {
    message: 'phone must be a valid phone number',
  })
  phone: string;

  @Column()
  @IsNotEmpty()
  @IsString()
  city: string;

  @Column({ type: 'varchar', length: 16 })
  @IsNotEmpty()
  format: DownloadFormat;

  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  sourcePage?: string;

  @Column()
  @IsNotEmpty()
  requestedData: string;

  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  referrer?: string;

  @Column({ type: 'varchar', length: 16, default: 'unknown' })
  deviceType: DeviceType;

  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  userAgent?: string;

  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => DownloadCall, call => call.downloadRequest)
  calls: DownloadCall[];

  constructor(args?: Partial<DownloadRequest>) {
    if (args) Object.assign(this, args);
  }
}
