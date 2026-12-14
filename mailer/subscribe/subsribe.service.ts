import { singleton } from 'tsyringe';
import { DataSource, Equal, Repository } from 'typeorm';
import { Subscribe, DownloadRequest, DownloadCall } from '../../core/entities';
import { PaginationDTO } from '../../core/lib/dto';
import { LeadQueryDTO } from 'mailer/mailer.dtos';
// import { DownloadRequest } from 'core/entities/mailer';

@singleton()
export class SubsribeService {
  private subscribeRepository: Repository<Subscribe>;
  private downloadRequestRepository: Repository<DownloadRequest>;
  private downloadCallRepository: Repository<DownloadCall>;

  constructor(dataSource: DataSource) {
    this.subscribeRepository = dataSource.getRepository(Subscribe);
    this.downloadRequestRepository = dataSource.getRepository(DownloadRequest);
    this.downloadCallRepository = dataSource.getRepository(DownloadCall);
  }

  async getSubscribers() {
    return await this.subscribeRepository.find();
  }

  async createSubscribe(newSubscribe: Subscribe): Promise<Subscribe> {
    return this.subscribeRepository.save(newSubscribe);
  }
  // : Promise<Subscribe>
  async getSubscriberByEmail(email: string) {
    return await this.subscribeRepository.findOne({
      where: {
        email: Equal(email),
      },
    });
  }

  // user = await this.userRepository.findOne({
  //   where: {
  //     email: Equal(email),
  //   },
  // });

  async removeSubscribe(email: string): Promise<Subscribe> {
    const mail = await this.subscribeRepository.findOneOrFail({
      where: {
        email: Equal(email),
      },
    });

    return this.subscribeRepository.remove(mail);
  }

  // ---------------- downloads ----------------
  async createDownloadRequest(data: Partial<DownloadRequest>): Promise<DownloadRequest> {
    const entity = new DownloadRequest(data);
    return this.downloadRequestRepository.save(entity);
  }

  async getDownloadRequests(queryParams: LeadQueryDTO): Promise<PaginationDTO<DownloadRequest>> {
    const { sortBy = 'id', orderBy = 'DESC', offset = 0, limit = 10 } = queryParams;
    const queryBUilder = await this.downloadRequestRepository
      .createQueryBuilder('downloadRequest')
      .leftJoinAndSelect('downloadRequest.downloadCall', 'downloadCall');
    const downlaodRequests = await queryBUilder
      .orderBy(`downloadRequest.${sortBy}`, orderBy)
      .skip(offset)
      .take(limit)
      .getMany();
    return {
      rows: downlaodRequests,
      length: await queryBUilder.getCount(),
    };
  }

  // ---- call CRUD ----
  async createDownloadCall(requestId: string, data: Partial<DownloadCall>): Promise<DownloadCall> {
    await this.downloadRequestRepository.findOneOrFail({
      where: { id: requestId },
    });
    const call = new DownloadCall({ ...data, downloadRequestId: requestId });
    return this.downloadCallRepository.save(call);
  }

  async updateDownloadCall(callId: string, data: Partial<DownloadCall>): Promise<DownloadCall> {
    const call = await this.downloadCallRepository.findOneOrFail({
      where: { id: callId },
    });
    Object.assign(call, data);
    return this.downloadCallRepository.save(call);
  }

  async deleteDownloadCall(callId: string): Promise<DownloadCall> {
    const call = await this.downloadCallRepository.findOneOrFail({
      where: { id: callId },
    });
    return this.downloadCallRepository.remove(call);
  }
}
