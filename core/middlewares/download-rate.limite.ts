import rateLimit from 'express-rate-limit';

export const sendDownloadLeadLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 submissions / min / IP
  message: 'Too many download requests, please try again later.',
});
