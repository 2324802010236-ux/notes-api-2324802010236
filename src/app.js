const express = require('express');
const os = require('os');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const { register, metricsMiddleware } = require('./metrics');

const notesRouter = require('./routes/notes');
const authRouter = require('./routes/auth');

// Chống NoSQL Injection
mongoose.set('sanitizeFilter', true);

const app = express();

// Cấu hình proxy
app.set('trust proxy', 1);

// Thiết lập HTTP header bảo mật
app.use(helmet());
app.use(metricsMiddleware);

// Giới hạn kích thước JSON
app.use(express.json({ limit: '100kb' }));

// Giới hạn yêu cầu xác thực: 20 lần trong 15 phút
app.use('/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20
}), authRouter);

// API kiểm tra trạng thái hệ thống
app.get('/', (req, res) => {
  res.json({
    message: 'Notes API - Cloud Computing',
    hostname: os.hostname(),
    uptime: process.uptime()
  });
});

app.get('/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? 'ok' : 'degraded',
    db: dbUp ? 'up' : 'down',
    uptimeSec: Math.round(process.uptime()),
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || 'local'
  });
});

if (process.env.ENABLE_METRICS === 'true') {
  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  });
}

// API ghi chú
app.use('/notes', notesRouter);

// Xử lý lỗi
app.use((err, req, res, next) => {
  console.error(err);

  const clientError =
    ['ValidationError', 'CastError'].includes(err.name)
    || err.code === 'LIMIT_FILE_SIZE';

  res.status(clientError ? 400 : 500).json({
    error: clientError
      ? err.message
      : 'Lỗi máy chủ nội bộ'
  });
});

module.exports = app;
