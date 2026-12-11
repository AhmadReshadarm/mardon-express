export interface MailOptionsDTO {
  to: string;
  subject: string;
  html: string;
  attachments?: any;
}

export interface LeadQueryDTO {
  readonly sortBy?: string;
  readonly orderBy?: 'DESC' | 'ASC';
  readonly offset?: number;
  readonly limit?: number;
}
